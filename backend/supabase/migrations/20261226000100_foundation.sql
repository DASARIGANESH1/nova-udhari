-- Apply as database owner. Auth identity comes exclusively from verified request claims.
create schema nova_private;
revoke all on schema nova_private from public, anon, authenticated;

create table public.organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null check(length(btrim(name)) between 1 and 100),
  business_name text not null check(length(btrim(business_name)) between 1 and 100),
  default_credit_days int not null default 30 check(default_credit_days >= 0),
  call_overdue_days int not null default 60 check(call_overdue_days >= 0),
  call_open_count int not null default 3 check(call_open_count > 0),
  baseline_overdue_paise bigint,
  baseline_at timestamptz,
  last_import_report_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check((baseline_at is null) = (baseline_overdue_paise is null))
);
create table public.profiles (
  id uuid primary key references auth.users(id),
  auth_user_id uuid generated always as (id) stored unique,
  organisation_id uuid references public.organisations,
  name text not null check(length(btrim(name)) between 1 and 100),
  role text not null check(role in ('admin','owner','staff')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check((role='admin') = (organisation_id is null))
);
create index profiles_org on public.profiles(organisation_id,role);

-- Never persist an Admin's target globally: distinct browser sessions have independent scopes.
create table nova_private.scopes (
  actor uuid not null references public.profiles,
  session_id uuid not null,
  organisation_id uuid not null references public.organisations on delete cascade,
  primary key(actor,session_id)
);
alter table nova_private.scopes enable row level security;

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations,
  name text not null check(length(btrim(name)) between 1 and 200),
  normalised_name text generated always as (lower(btrim(name))) stored,
  mobile text check(mobile ~ '^91[0-9]{10}$'),
  language text not null default 'en' check(language in ('en','hi','mr')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(organisation_id,normalised_name), unique(organisation_id,id)
);
create table public.customer_aliases (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null,
  customer_id uuid not null,
  alias_name text not null check(length(btrim(alias_name)) between 1 and 200),
  normalised_alias text generated always as (lower(btrim(alias_name))) stored,
  approved_by uuid not null references public.profiles,
  approved_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique(organisation_id,normalised_alias),
  foreign key(organisation_id,customer_id) references public.customers(organisation_id,id)
);
create table public.mobile_consents (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null,
  customer_id uuid not null,
  mobile text not null check(mobile ~ '^91[0-9]{10}$'),
  consent_date date not null,
  consent_source text not null check(btrim(consent_source)<>''),
  recorded_by uuid not null references public.profiles,
  created_at timestamptz not null default now(),
  unique(organisation_id,mobile),
  foreign key(organisation_id,customer_id) references public.customers(organisation_id,id)
);
create table public.stopped_numbers (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations,
  mobile text not null check(mobile ~ '^91[0-9]{10}$'),
  stopped_at timestamptz not null default now(),
  recorded_by uuid not null references public.profiles,
  source text not null check(btrim(source)<>''),
  created_at timestamptz not null default now(),
  unique(organisation_id,mobile)
);
create table public.imports (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations,
  file_name text not null,
  user_id uuid not null references public.profiles,
  report_date date not null,
  is_full_report boolean not null default false,
  column_map jsonb not null default '{}' check(jsonb_typeof(column_map)='object'),
  rows_total int not null check(rows_total>=0),
  rows_ok int not null check(rows_ok>=0),
  rows_rejected int not null check(rows_rejected>=0),
  errors jsonb not null default '[]' check(jsonb_typeof(errors)='array'),
  status text not null check(status in ('processing','completed','failed')),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  check(rows_total=rows_ok+rows_rejected),
  unique(organisation_id,id)
);
create index imports_report_date on public.imports(organisation_id,report_date);
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null,
  customer_id uuid not null,
  number text not null check(length(btrim(number)) between 1 and 128),
  invoice_number text generated always as (number) stored,
  normalized_invoice_number text generated always as (lower(btrim(number))) stored,
  invoice_date date not null,
  due_date date not null,
  original_paise bigint,
  pending_paise bigint not null,
  status text not null default 'open' check(status in ('open','to_verify','disputed','paid_reported','paid_confirmed')),
  dispute_note text,
  dispute_open boolean not null default false,
  last_import_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check(status<>'disputed' or dispute_open),
  check(not dispute_open or coalesce(btrim(dispute_note),'')<>''),
  foreign key(organisation_id,customer_id) references public.customers(organisation_id,id),
  foreign key(organisation_id,last_import_id) references public.imports(organisation_id,id),
  unique(organisation_id,customer_id,normalized_invoice_number,invoice_date),
  unique(organisation_id,customer_id,id)
);
create index invoices_due on public.invoices(organisation_id,status,due_date);
create table public.templates (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations,
  language text not null check(language in ('en','hi','mr')),
  body text not null check(btrim(body)<>''),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(organisation_id,language)
);
create table public.activities (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null,
  customer_id uuid not null,
  invoice_id uuid,
  user_id uuid not null references public.profiles,
  type text not null check(type in ('opened','opened_undo','promised','paid_as_reported','disputed','no_reply','called','stop_messaging','paid_confirmed','kept_open')),
  note text,
  promised_date date,
  promised_paise bigint check(promised_paise>0),
  related_activity_id uuid,
  created_at timestamptz not null default now(),
  check(type<>'promised' or (promised_date is not null and promised_paise is not null)),
  check(type not in ('disputed','called') or coalesce(btrim(note),'')<>''),
  check(type<>'opened_undo' or related_activity_id is not null),
  unique(organisation_id,customer_id,id),
  foreign key(organisation_id,customer_id) references public.customers(organisation_id,id),
  foreign key(organisation_id,customer_id,invoice_id) references public.invoices(organisation_id,customer_id,id),
  foreign key(organisation_id,customer_id,related_activity_id) references public.activities(organisation_id,customer_id,id)
);
create index activities_history on public.activities(organisation_id,customer_id,created_at);
create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations,
  actor_profile_id uuid not null references public.profiles,
  action_code text not null check(action_code in ('organisation_created','organisation_switched','profile_created','staff_activated','staff_deactivated')),
  target_type text not null check(target_type in ('organisation','profile')),
  target_id uuid not null,
  metadata jsonb not null default '{}' check(metadata='{}'::jsonb),
  created_at timestamptz not null default now()
);
create index audit_history on public.audit_log(organisation_id,created_at);

-- Read the live profile on every request. Never accept user-supplied role or tenant claims.
create function nova_private.actor_role() returns text
language sql stable security definer set search_path='' as $$
  select role from public.profiles where id=auth.uid() and active
$$;
create function nova_private.is_admin() returns boolean
language sql stable security definer set search_path='' as $$
  select coalesce(nova_private.actor_role()='admin' and auth.jwt()->>'aal'='aal2'
      and nullif(auth.jwt()->>'session_id','') is not null,false)
$$;
create function nova_private.current_org() returns uuid
language sql stable security definer set search_path='' as $$
  select case when role <> 'admin' then organisation_id
    when nova_private.is_admin() then (
      select s.organisation_id from nova_private.scopes s
      where s.actor=auth.uid() and s.session_id=(auth.jwt()->>'session_id')::uuid
    ) end
  from public.profiles where id=auth.uid() and active
$$;

do $$
declare t text;
begin
  foreach t in array array['organisations','profiles','customers','customer_aliases','mobile_consents',
    'stopped_numbers','invoices','imports','templates','activities','audit_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    if t not in ('organisations','profiles','audit_log') then
      execute format('create policy tenant_read on public.%I for select to authenticated
        using (organisation_id=(select nova_private.current_org()))',t);
    end if;
  end loop;
end $$;
create policy tenant_read on public.organisations for select to authenticated
  using (id=(select nova_private.current_org()));
create policy profile_read on public.profiles for select to authenticated using (
  (id=(select auth.uid()) and active)
  or (organisation_id=(select nova_private.current_org()) and
    ((select nova_private.is_admin()) or ((select nova_private.actor_role())='owner' and role='staff')))
);
create policy audit_read on public.audit_log for select to authenticated using (
  (select nova_private.is_admin()) and organisation_id=(select nova_private.current_org())
);

create function public.list_organisations() returns table(id uuid,name text)
language plpgsql stable security definer set search_path='' as $$
begin
  if not nova_private.is_admin() then raise insufficient_privilege; end if;
  return query select o.id,o.name from public.organisations o order by o.name;
end $$;

create function public.create_organisation(p_name text) returns uuid
language plpgsql security definer set search_path='' as $$
declare org uuid;
begin
  if not nova_private.is_admin() then raise insufficient_privilege; end if;
  insert into public.organisations(name,business_name) values(btrim(p_name),btrim(p_name)) returning id into org;
  insert into public.audit_log(organisation_id,actor_profile_id,action_code,target_type,target_id)
    values(org,auth.uid(),'organisation_created','organisation',org);
  return org;
end $$;

create function public.switch_organisation(p_org uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not nova_private.is_admin() then raise insufficient_privilege; end if;
  insert into nova_private.scopes(actor,session_id,organisation_id)
    values (auth.uid(),(auth.jwt()->>'session_id')::uuid,p_org)
    on conflict(actor,session_id) do update set organisation_id=excluded.organisation_id;
  insert into public.audit_log(organisation_id,actor_profile_id,action_code,target_type,target_id)
    values(p_org,auth.uid(),'organisation_switched','organisation',p_org);
end $$;

create function public.set_staff_active(p_id uuid,p_active boolean) returns void
language plpgsql security definer set search_path='' as $$
declare org uuid:=nova_private.current_org();
begin
  if org is null or (not nova_private.is_admin() and nova_private.actor_role()<>'owner') then
    raise insufficient_privilege;
  end if;
  update public.profiles set active=p_active,updated_at=now() where id=p_id and role='staff' and organisation_id=org;
  if not found then raise insufficient_privilege; end if;
  insert into public.audit_log(organisation_id,actor_profile_id,action_code,target_type,target_id)
    values(org,auth.uid(),case when p_active then 'staff_activated' else 'staff_deactivated' end,'profile',p_id);
end $$;

create function public.provision_profile(p_id uuid,p_org uuid,p_name text,p_role text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if p_org is null or p_org is distinct from nova_private.current_org()
    or p_role is null or p_role not in ('staff','owner')
    or (not nova_private.is_admin() and (nova_private.actor_role()<>'owner' or p_role<>'staff'))
    then raise insufficient_privilege;
  end if;
  -- Only the Auth service can set app metadata. A caller cannot claim an arbitrary identity.
  if not exists (select from auth.users u where u.id=p_id
    and u.raw_app_meta_data->>'nova_inviter'=auth.uid()::text
    and u.raw_app_meta_data->>'nova_org'=p_org::text
    and u.raw_app_meta_data->>'nova_role'=p_role)
    then raise insufficient_privilege;
  end if;
  insert into public.profiles(id,organisation_id,name,role) values(p_id,p_org,btrim(p_name),p_role);
  insert into public.audit_log(organisation_id,actor_profile_id,action_code,target_type,target_id)
    values(p_org,auth.uid(),'profile_created','profile',p_id);
end $$;

revoke all on all functions in schema nova_private from public,anon,authenticated;
grant execute on all functions in schema nova_private to authenticated;
revoke all on function public.list_organisations(),public.create_organisation(text),public.switch_organisation(uuid),
  public.set_staff_active(uuid,boolean),public.provision_profile(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.list_organisations(),public.create_organisation(text),public.switch_organisation(uuid),
  public.set_staff_active(uuid,boolean),public.provision_profile(uuid,uuid,text,text) to authenticated;
