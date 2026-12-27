-- All tenant reads are authorised again by RLS. The snapshot avoids PostgREST's
-- per-table row limit hiding invoices from large imported reports.
create function public.nova_snapshot() returns jsonb language sql stable security invoker set search_path=public,pg_temp as $$
 select jsonb_build_object(
 'org',to_jsonb(o),'role',(select role from profiles where id=auth.uid()),
 'customers',coalesce((select jsonb_agg(to_jsonb(c)||jsonb_build_object('invoices',coalesce(i.items,'[]'::jsonb)) order by c.name)
   from customers c left join (select customer_id,jsonb_agg(jsonb_build_object('id',id,'number',number,'invoice_date',invoice_date,'due_date',due_date,'status',status,'pending_paise',pending_paise,'dispute_note',dispute_note,'dispute_open',dispute_open) order by due_date,number) items from invoices v group by customer_id) i on i.customer_id=c.id),'[]'),
 'today',coalesce(nova_today(),'[]'),
 'imports',coalesce((select jsonb_agg(to_jsonb(i) order by created_at desc) from imports i),'[]'),
 'activities',coalesce((select jsonb_agg(to_jsonb(a) order by created_at desc) from activities a),'[]'),
 'customer_aliases',coalesce((select jsonb_agg(a) from customer_aliases a),'[]'),
 'mobile_consents',coalesce((select jsonb_agg(a) from mobile_consents a),'[]'),
 'stopped_numbers',coalesce((select jsonb_agg(a) from stopped_numbers a),'[]'),
 'templates', (select jsonb_agg(jsonb_build_object('language',lang,'body',coalesce(t.body,nova_template(lang)))) from unnest(array['en','hi','mr']) lang left join templates t on t.language=lang),
 'audit_log',coalesce((select jsonb_agg(a order by created_at desc) from audit_log a),'[]')
 ) from organisations o
$$;
alter table public.audit_log drop constraint if exists audit_log_action_code_check;
alter table public.audit_log drop constraint if exists audit_log_target_type_check;
alter table public.audit_log add constraint valid_code check(action_code ~ '^[a-z_]{1,48}$');

create table nova_private.deletions (
 kind text not null check(kind in ('organisation','customer')), org uuid not null, target uuid primary key,
 actor uuid not null, happened_at timestamptz not null default now()
);
create table nova_private.recovery (id boolean primary key check(id), locked boolean not null);
insert into nova_private.recovery values (true,false);
alter table nova_private.deletions enable row level security;
alter table nova_private.recovery enable row level security;

-- Prevent bypass of the restore lock by restricting the original function.
alter function public.nova_followup(jsonb) rename to followup_core;
revoke all on function public.followup_core(jsonb) from public,authenticated,anon;
create function public.nova_followup(p jsonb) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare org uuid:=nova_private.current_org(); r jsonb;
begin
 if org is null or org is distinct from (p->>'org')::uuid then raise insufficient_privilege; end if;
 if p->>'action' in ('preview','opened','copy') and not exists(select from nova_private.recovery where locked=false) then
 raise exception 'Messaging is paused until recovery is verified.'; end if;
 r:=public.followup_core(p);
 if nova_private.is_admin() and not (r ? 'error') then
 insert into public.audit_log(organisation_id,actor_profile_id,action_code,target_type,target_id)
 values(org,auth.uid(),'followup_'||(p->>'action'),'customer',(p->>'id')::uuid);
 end if;
 return r;
end $$;

create function nova_private.erase(kind text, tenant uuid, target uuid) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if kind not in ('customer','organisation') or tenant is null or target is null then raise insufficient_privilege;end if;
 delete from activities where organisation_id=tenant and (kind='organisation' or customer_id=target);
 delete from invoices where organisation_id=tenant and (kind='organisation' or customer_id=target);
 delete from customer_aliases where organisation_id=tenant and (kind='organisation' or customer_id=target);
 delete from mobile_consents where organisation_id=tenant and (kind='organisation' or customer_id=target);
 delete from customers where organisation_id=tenant and (kind='organisation' or id=target);
 if kind='organisation' then
  delete from stopped_numbers where organisation_id=tenant;
  delete from templates where organisation_id=tenant;
  delete from imports where organisation_id=tenant;
  delete from audit_log where organisation_id=tenant;
  delete from profiles where organisation_id=tenant;
  delete from organisations where id=tenant;
 end if;
end $$;
revoke all on function nova_private.erase(text,uuid,uuid) from public,anon,authenticated;

create function public.nova_manage(p jsonb) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare tenant uuid:=nova_private.current_org(); cmd text:=p->>'action'; item jsonb; target uuid:=coalesce((p->>'id')::uuid,tenant);
 kind text:='organisation'; doc jsonb; nm text:=btrim(p->>'name'); role_name text:=nova_private.actor_role();
begin
 if tenant is null or tenant is distinct from (p->>'org')::uuid or (role_name<>'owner' and not nova_private.is_admin()) then raise insufficient_privilege; end if;
 perform 1 from organisations where id=tenant for update;
 if cmd='settings' then
  if nm is null or length(nm) not between 1 and 100 or jsonb_typeof(p->'templates') is distinct from 'array' or jsonb_array_length(p->'templates')<>3 then raise exception 'Check your business name and templates.';end if;
  update organisations set business_name=nm,default_credit_days=(p->>'credit')::int,call_overdue_days=(p->>'days')::int,call_open_count=(p->>'opens')::int,updated_at=now() where id=tenant;
  for item in select value from jsonb_array_elements(p->'templates') loop
   if length(item->>'body')>3000 or (item->>'body') not like '%STOP%' or (item->>'body') not like '%{total}%' or
   regexp_replace(item->>'body','\{(customer|business|total|bill_list|oldest_due_date)\}','','g') ~ '[{}]' then raise exception 'Keep STOP and {total}. Use only supported placeholders.';end if;
   insert into templates(organisation_id,language,body) values(tenant,item->>'language',item->>'body')
    on conflict(organisation_id,language) do update set body=excluded.body,updated_at=now();
  end loop;
 elsif not nova_private.is_admin() then raise insufficient_privilege;
 elsif cmd='export' then
  select jsonb_build_object('organisation',to_jsonb(o),'profiles',(select jsonb_agg(a) from profiles a where organisation_id=tenant)) into doc from organisations o where id=tenant;
  foreach nm in array array['customers','customer_aliases','mobile_consents','stopped_numbers','invoices','imports','templates','activities','audit_log'] loop
   execute format('select $1 || jsonb_build_object($2::text,coalesce(jsonb_agg(a),''[]''::jsonb)) from public.%I a where organisation_id=$3',nm) into doc using doc,nm,tenant;
  end loop;
 elsif cmd in ('correct','delete_customer','delete_organisation') then
  if cmd<>'delete_organisation' then
   kind:='customer';
   if not exists(select from customers where organisation_id=tenant and id=target) then raise insufficient_privilege;end if;
  elsif target<>tenant then raise insufficient_privilege;end if;
  if cmd='correct' then
   insert into customer_aliases(organisation_id,customer_id,alias_name,approved_by) select tenant,id,name,auth.uid() from customers where id=target and normalised_name<>lower(nm) on conflict do nothing;
   if exists(select from customer_aliases where organisation_id=tenant and normalised_alias=lower(nm) and customer_id<>target) then raise exception 'That name is already linked to a different customer.';end if;
   update customers set name=nm,updated_at=now() where id=target and organisation_id=tenant;
  else
   if p->>'confirm' is distinct from 'DELETE' then raise exception 'Type DELETE to confirm.';end if;
   insert into nova_private.deletions(kind,org,target,actor) values(kind,tenant,target,auth.uid());
   perform nova_private.erase(kind,tenant,target);
   if kind='organisation' then return jsonb_build_object('deleted',true);end if;
  end if;
 else raise insufficient_privilege;end if;
 insert into audit_log(organisation_id,actor_profile_id,action_code,target_type,target_id) values(tenant,auth.uid(),cmd,kind,target);
 return coalesce(doc,'{"ok":true}'::jsonb);
end $$;
revoke all on function public.nova_snapshot(), public.nova_manage(jsonb),public.nova_followup(jsonb) from public,anon;
grant execute on function public.nova_snapshot(),public.nova_manage(jsonb),public.nova_followup(jsonb) to authenticated;

-- Operator only. A failed reconciliation leaves messaging locked.
create function nova_private.reconcile(doc jsonb) returns void language plpgsql security definer set search_path='' as $$
declare d record;
begin
 if not exists(select from nova_private.recovery where locked) or
 jsonb_typeof(doc->'stops') is distinct from 'array' or jsonb_typeof(doc->'deleted') is distinct from 'array'
 then raise exception 'Recovery lock and current manifest required'; end if;
 insert into public.stopped_numbers select s.* from jsonb_populate_recordset(null::public.stopped_numbers,doc->'stops') s
 where exists(select from public.organisations o where o.id=s.organisation_id)
 on conflict(organisation_id,mobile) do nothing;
 for d in select * from jsonb_populate_recordset(null::nova_private.deletions,doc->'deleted') loop
   insert into nova_private.deletions values(d.kind,d.org,d.target,d.actor,d.happened_at) on conflict do nothing;
   perform nova_private.erase(d.kind,d.org,d.target);
 end loop;
end $$;
revoke all on function nova_private.reconcile(jsonb) from public,authenticated,anon;
