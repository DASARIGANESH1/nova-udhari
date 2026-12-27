alter table public.customers add column pending_mobile text check(pending_mobile ~ '^91[0-9]{10}$');
alter table public.imports
  add column fingerprint bytea,
  add column correction boolean not null default false,
  add column reconciled boolean not null default false,
  add column missing_count integer not null default 0,
  add unique(organisation_id, report_date, fingerprint);
alter table public.audit_log drop constraint audit_log_action_code_check;
alter table public.audit_log add constraint audit_log_action_code_check check(action_code in
  ('organisation_created','organisation_switched','profile_created','staff_activated','staff_deactivated',
   'report_imported','contact_changed','bill_verified','contacts_merged','baseline_reset'));

-- Move all invoice, activity and correction links together on explicit merge.
do $$
declare k record;
begin
  for k in select conname from pg_constraint where conrelid='public.activities'::regclass
    and confrelid in ('public.invoices'::regclass,'public.activities'::regclass)
  loop
    execute format('alter table public.activities alter constraint %I deferrable initially deferred', k.conname);
  end loop;
end $$;

create function nova_private.mobile(v text) returns text
language sql immutable strict set search_path='' as $$
 select case when m ~ '^(0|[+]?91)?[0-9]{10}$' then '91'||right(m,10) end
 from (select regexp_replace(v,'[[:space:]-]','','g') m) s
$$;

create function nova_private.bill_date(v text) returns date
language plpgsql strict stable set search_path='' as $$
begin
  if v ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then return v::date;
  elsif v ~ '^[0-9]{1,2}[-/][0-9]{1,2}[-/][0-9]{4}$' then return to_date(v,'DD-MM-YYYY');
  elsif v ~ '^[0-9]{1,2}-[a-zA-Z]{3}-[0-9]{2}$' then
    return to_date(left(v,-2)||case when right(v,2)::int<70 then '20' else '19' end||right(v,2),'DD-Mon-YYYY');
  elsif v ~ '^[0-9]{1,5}([.][0-9]+)?$' and floor(v::numeric)>=61 then
    return date '1899-12-30' + floor(v::numeric)::int;
  end if;
  return null;
exception when data_exception then return null;
end $$;

create function nova_private.paise(v text) returns bigint
language plpgsql immutable strict set search_path='' as $$
declare s text:=regexp_replace(v,'[₹$£€[:space:]]','','g');
begin
  if s ~ '^[+-]?([0-9]+|[0-9]{1,3}(,[0-9]{3})+|[0-9]{1,2}(,[0-9]{2})+,[0-9]{3})([.][0-9]{1,2})?$' then
    return (replace(s,',','')::numeric*100)::bigint;
  end if;
  return null;
exception when data_exception then return null;
end $$;

-- Summing positive overdue balances and all credits per customer gives the
-- same total as oldest-first allocation without rewriting any invoice.
create function nova_private.baseline(o uuid) returns bigint
language sql stable set search_path='' as $$
  select coalesce(sum(net),0)::bigint from (
    select greatest(sum(pending_paise),0) net from public.invoices
    where organisation_id=o and status='open' and not dispute_open
      and (pending_paise<0 or due_date < (now() at time zone 'Asia/Kolkata')::date)
    group by customer_id
  ) q
$$;

create function nova_private.batch(p jsonb, contacts boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  o uuid:=nova_private.current_org();
  settings public.organisations;
  report date:=nova_private.bill_date(p->>'reportDate');
  is_full boolean:=not contacts and coalesce(p->'full'='true'::jsonb,false);
  preview boolean:=coalesce(p->'preview'='true'::jsonb,false);
  mapping jsonb:=coalesce(p->'mapping','{}'::jsonb);
  result jsonb; errs jsonb; total int; accepted int; missing int:=0;
  safe boolean; correction boolean:=false; sig bytea; prev public.imports; batch_id uuid:=gen_random_uuid();
begin
  if o is null or o is distinct from (p->>'org')::uuid then raise insufficient_privilege; end if;
  select * into strict settings from public.organisations where id=o for update;
  total:=jsonb_array_length(p->'rows');
  if exists (select from jsonb_each(p) where key in ('preview','full','correction') and jsonb_typeof(value)<>'boolean')
    then return jsonb_build_object('error','Check report confirmation options.'); end if;
  if total is null or total not between 1 and 25000 or octet_length(p::text)>12582912
    then return jsonb_build_object('error','Select a non-empty file with up to 25,000 rows.'); end if;
  if not contacts then
    if report is null or report > (now() at time zone 'Asia/Kolkata')::date then
      return jsonb_build_object('error','Enter a valid report date, no later than today.');
    end if;
    if report < settings.last_import_report_date then
      return jsonb_build_object('error','This report is older than the latest import.');
    end if;
    if jsonb_typeof(mapping)<>'object' or octet_length(mapping::text)>4096
      or exists(select from jsonb_each(mapping) where key not in ('name','number','date','due','original','mobile','pending')
        or jsonb_typeof(value) not in ('string','number','null')) then
      return jsonb_build_object('error','Check the column mapping.');
    end if;
    sig:=sha256(convert_to(jsonb_build_array(is_full,p->'rows')::text,'UTF8'));
    select * into prev from public.imports where organisation_id=o and report_date=report and fingerprint=sig;
    if found then
      return jsonb_build_object('duplicate',true,'needsCorrection',false,'id',prev.id,'accepted',prev.rows_ok,
        'rejected',prev.rows_rejected,'errors',prev.errors,'missing',prev.missing_count,'reconciled',prev.reconciled);
    end if;
    correction:=coalesce(report=settings.last_import_report_date,false);
  end if;

  -- Parse to a transaction-local staging table. Only safe error codes and line numbers survive.
  create temporary table nova_rows on commit drop as
  with input as (
    select ord, case when r->>'row' ~ '^[0-9]{1,7}$' then (r->>'row')::int else ord+1 end as line,
      case when jsonb_typeof(r->'name')='string' then btrim(r->>'name') end as nm,
      case when jsonb_typeof(r->'number') in ('string','number') then btrim(r->>'number') end as num,
      nova_private.bill_date(btrim(r->>'date')) as dt, nullif(btrim(r->>'due'),'') as due_raw,
      nullif(btrim(r->>'original'),'') as orig_raw, nova_private.paise(r->>'pending') as amt,
      nullif(btrim(r->>'mobile'),'') as mob_raw,
      case when contacts then nullif(lower(btrim(r->>'language')),'') end as lang
    from jsonb_array_elements(p->'rows') with ordinality j(r,ord)
  ), resolved as (
    select i.*, coalesce(c.id,a.customer_id) cid, nova_private.mobile(mob_raw) mob,
      nova_private.bill_date(due_raw) due, nova_private.paise(orig_raw) orig
    from input i
    left join public.customers c on c.organisation_id=o and c.normalised_name=lower(i.nm)
    left join public.customer_aliases a on a.organisation_id=o and a.normalised_alias=lower(i.nm)
  ), checked as (
    select r.*, coalesce(cid::text,'new:'||lower(nm)) as customer_key,
      case when nm is null or length(nm) not between 1 and 200 then 'Invalid customer name'
        when not contacts and (num is null or length(num) not between 1 and 128) then 'Invalid invoice number'
        when not contacts and dt is null then 'Invalid invoice date' end as identity_error
    from resolved r
  )
  select *, case
    when identity_error is not null then identity_error
    when mob_raw is not null and mob is null then 'Invalid mobile number'
    when lang not in ('en','hi','mr') then 'Invalid language'
    when not contacts and amt is null then 'Invalid pending amount'
    when not contacts and orig_raw is not null and orig is null then 'Invalid original amount'
    when not contacts and due_raw is not null and due is null then 'Invalid due date'
    when row_number() over(partition by customer_key,lower(num),dt order by ord)>1 then 'Duplicate row'
    end as reason
  from checked;
  select count(*) filter(where reason is null),
    coalesce(jsonb_agg(jsonb_build_object('row',line,'reason',reason) order by ord) filter(where reason is not null),'[]'),
    is_full and bool_and(identity_error is null)
    into accepted,errs,safe from pg_temp.nova_rows;
  safe:=safe and accepted>0;
  if safe then
    select count(*) into missing from public.invoices i
      where organisation_id=o and status not in ('paid_confirmed','to_verify')
        and not exists(select from pg_temp.nova_rows r where r.cid=i.customer_id and lower(r.num)=i.normalized_invoice_number and r.dt=i.invoice_date);
  end if;
  result:=jsonb_build_object('accepted',accepted,'rejected',total-accepted,'errors',errs,
    'missing',missing,'reconciled',safe,'duplicate',false,'needsCorrection',correction and p->'correction' is distinct from 'true'::jsonb);
  if preview or accepted=0 or (result->>'needsCorrection')::boolean then
    drop table pg_temp.nova_rows;
    return result;
  end if;

  -- Choose one contact per resolved identity. A changed number waits for human approval.
  with first_contact as (
    select distinct on (customer_key) * from pg_temp.nova_rows where reason is null
    order by customer_key,(mob is null),ord
  )
  insert into public.customers as c(organisation_id,name,mobile,language)
    select o,coalesce(existing.name,r.nm),r.mob,coalesce(r.lang,existing.language,'en')
    from first_contact r left join public.customers existing on existing.id=r.cid and existing.organisation_id=o
  on conflict(organisation_id,normalised_name) do update set
    mobile=coalesce(c.mobile,excluded.mobile),
    pending_mobile=case when c.mobile<>excluded.mobile then excluded.mobile else c.pending_mobile end,
    language=excluded.language,updated_at=now();

  if not contacts then
    insert into public.imports(id,organisation_id,user_id,report_date,is_full_report,file_name,column_map,
      rows_total,rows_ok,rows_rejected,errors,status,completed_at,fingerprint,correction,reconciled,missing_count)
    values (batch_id,o,auth.uid(),report,is_full,'Local report',mapping,total,accepted,total-accepted,errs,
      'completed',now(),sig,correction,safe,missing);
    if safe then
      update public.invoices i set status='to_verify',updated_at=now()
      where organisation_id=o and status not in ('paid_confirmed','to_verify')
        and not exists(select from pg_temp.nova_rows r where r.cid=i.customer_id and lower(r.num)=i.normalized_invoice_number and r.dt=i.invoice_date);
    end if;
    insert into public.invoices as i(organisation_id,customer_id,number,invoice_date,due_date,pending_paise,original_paise,last_import_id)
      select o,coalesce(r.cid,c.id),r.num,r.dt,coalesce(r.due,r.dt+settings.default_credit_days),r.amt,r.orig,batch_id
      from pg_temp.nova_rows r left join public.customers c on c.organisation_id=o and c.normalised_name=lower(r.nm)
      where reason is null
    on conflict(organisation_id,customer_id,normalized_invoice_number,invoice_date) do update set
      due_date=excluded.due_date,pending_paise=excluded.pending_paise,original_paise=coalesce(excluded.original_paise,i.original_paise),
      last_import_id=excluded.last_import_id,status=case when i.dispute_open then 'disputed' else 'open' end,updated_at=now();
    update public.organisations set last_import_report_date=report,
      baseline_overdue_paise=coalesce(baseline_overdue_paise,nova_private.baseline(o)),
      baseline_at=coalesce(baseline_at,now()),updated_at=now() where id=o;
    result:=result||jsonb_build_object('id',batch_id);
  end if;
  insert into public.audit_log(organisation_id,actor_profile_id,action_code,target_type,target_id)
    values(o,auth.uid(),case when contacts then 'contact_changed' else 'report_imported' end,'organisation',o);
  drop table pg_temp.nova_rows;
  return result;
end $$;

create function public.nova_import(p jsonb) returns jsonb
language sql security definer set search_path='' as $$
  select nova_private.batch(p,false)
$$;

create function public.nova_contact(p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  o uuid:=nova_private.current_org();
  op text:=p->>'action'; k uuid:=(p->>'id')::uuid;
  c public.customers; other_c public.customers;
  mobile_new text:=nova_private.mobile(p->>'mobile');
  consent_day date:=nova_private.bill_date(p->>'date');
  n text:=btrim(p->>'name'); d jsonb; bill_customer uuid;
  collisions jsonb; event_code text:='contact_changed';
begin
  if o is null or o is distinct from (p->>'org')::uuid then raise insufficient_privilege; end if;
  if op='bulk' then return nova_private.batch(p,true); end if;
  perform 1 from public.organisations where id=o for update;
  if op='create' then
    if n is null or length(n) not between 1 and 200 or
       exists(select from public.customer_aliases where organisation_id=o and normalised_alias=lower(n)) or
       exists(select from public.customers where organisation_id=o and normalised_name=lower(n)) then
      return jsonb_build_object('error','Choose a unique customer name.');
    end if;
    if nullif(btrim(p->>'mobile'),'') is not null and mobile_new is null then
      return jsonb_build_object('error','Enter a valid mobile number.');
    end if;
    insert into public.customers(organisation_id,name,mobile,language)
      values(o,n,mobile_new,coalesce(p->>'language','en')) returning id into k;
  elsif op='resetBaseline' then
    if not nova_private.is_admin() then raise insufficient_privilege; end if;
    update public.organisations set baseline_at=now(),baseline_overdue_paise=nova_private.baseline(o),updated_at=now()
      where id=o;
    event_code:='baseline_reset';
  elsif op='verify' then
    if coalesce(jsonb_array_length(p->'decisions'),0) not between 1 and 25000 then
      return jsonb_build_object('error','Select the bills you reviewed.');
    end if;
    for d in select value from jsonb_array_elements(p->'decisions') loop
      if jsonb_typeof(d->'paid') is distinct from 'boolean' then raise exception 'Choose paid or keep open'; end if;
      update public.invoices set status=case when d->'paid'='true'::jsonb then 'paid_confirmed'
        when dispute_open then 'disputed' else 'open' end,updated_at=now()
        where id=(d->>'id')::uuid and organisation_id=o and status='to_verify' returning customer_id into bill_customer;
      if not found then raise exception 'Refresh and review the selected bills again'; end if;
      insert into public.activities(organisation_id,customer_id,invoice_id,user_id,type)
        values(o,bill_customer,(d->>'id')::uuid,auth.uid(),
          case when d->'paid'='true'::jsonb then 'paid_confirmed' else 'kept_open' end);
    end loop;
    event_code:='bill_verified';
  else
    select * into c from public.customers where id=k and organisation_id=o;
    if not found then raise insufficient_privilege; end if;
    if op in ('consent','stop','revoke') and (mobile_new is null or c.mobile is distinct from mobile_new) then
      return jsonb_build_object('error','Check the current mobile number and try again.');
    end if;
    case op
      when 'mobile' then
        if mobile_new is null then return jsonb_build_object('error','Enter a valid mobile number.'); end if;
        if c.mobile is distinct from mobile_new then
          delete from public.mobile_consents where organisation_id=o and customer_id=k;
        end if;
        update public.customers set mobile=mobile_new,pending_mobile=null,updated_at=now() where id=k;
      when 'rejectMobile' then
        update public.customers set pending_mobile=null,updated_at=now() where id=k;
      when 'language' then
        update public.customers set language=p->>'language',updated_at=now() where id=k;
      when 'consent' then
        if consent_day is null or consent_day > (now() at time zone 'Asia/Kolkata')::date or
          coalesce(length(btrim(p->>'source')),0) not between 1 and 160 then
          return jsonb_build_object('error','Enter a consent date and source.');
        end if;
        if exists(select from public.stopped_numbers where organisation_id=o and mobile=mobile_new) then
          return jsonb_build_object('error','This number is permanently stopped.');
        end if;
        insert into public.mobile_consents(organisation_id,customer_id,mobile,consent_date,consent_source,recorded_by)
          values(o,k,mobile_new,consent_day,btrim(p->>'source'),auth.uid())
          on conflict(organisation_id,mobile) do update set customer_id=k,consent_date=consent_day,
            consent_source=excluded.consent_source, recorded_by=auth.uid(),created_at=now();
      when 'revoke' then
        delete from public.mobile_consents where organisation_id=o and customer_id=k and mobile=mobile_new;
      when 'stop' then
        insert into public.stopped_numbers(organisation_id,mobile,recorded_by,source)
          values(o,mobile_new,auth.uid(),'manual') on conflict do nothing;
        if found then
          insert into public.activities(organisation_id,customer_id,user_id,type) values(o,k,auth.uid(),'stop_messaging');
        end if;
      when 'merge' then
        if p->'approved' is distinct from 'true'::jsonb then return jsonb_build_object('error','Approve the merge first.'); end if;
        select * into other_c from public.customers where organisation_id=o and id=(p->>'other')::uuid and id<>k;
        if not found then raise insufficient_privilege; end if;
        select jsonb_agg(a.number||' ('||a.invoice_date||')') into collisions
          from public.invoices a join public.invoices b using(organisation_id,normalized_invoice_number,invoice_date)
          where a.organisation_id=o and a.customer_id=k and b.customer_id=other_c.id;
        if collisions is not null then
          return jsonb_build_object('error','Resolve the matching invoices before merging.','collisions',collisions);
        end if;
        update public.customers set mobile=coalesce(c.mobile,other_c.mobile),updated_at=now() where id=k;
        update public.invoices set customer_id=k where organisation_id=o and customer_id=other_c.id;
        update public.activities set customer_id=k where organisation_id=o and customer_id=other_c.id;
        delete from public.mobile_consents where organisation_id=o and customer_id in (k,other_c.id)
          and mobile is distinct from coalesce(c.mobile,other_c.mobile);
        update public.mobile_consents set customer_id=k where organisation_id=o and customer_id=other_c.id;
        update public.customer_aliases set customer_id=k where organisation_id=o and customer_id=other_c.id;
        insert into public.customer_aliases(organisation_id,customer_id,alias_name,approved_by)
          values(o,k,other_c.name,auth.uid());
        delete from public.customers where organisation_id=o and id=other_c.id;
        event_code:='contacts_merged';
      else raise exception 'Unknown contact action';
    end case;
  end if;
  insert into public.audit_log(organisation_id,actor_profile_id,action_code,target_type,target_id)
    values(o,auth.uid(),event_code,'organisation',o);
  return jsonb_build_object('ok',true,'id',k);
end $$;
revoke all on function nova_private.batch(jsonb,boolean),nova_private.baseline(uuid),nova_private.mobile(text),
  nova_private.bill_date(text),nova_private.paise(text),public.nova_contact(jsonb),public.nova_import(jsonb)
  from public,anon,authenticated;
grant execute on function public.nova_contact(jsonb),public.nova_import(jsonb) to authenticated;
