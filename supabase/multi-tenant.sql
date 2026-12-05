-- Billing platform: many businesses, one app.
-- Run this ONCE in Supabase > SQL Editor, AFTER schema.sql. It is safe to run again.
--
-- What it does
--   * Adds businesses (tenants). Every record belongs to exactly one business.
--   * Row Level Security: a signed-in person only ever sees rows of the business they belong to.
--     Nothing in the database lets one business list, count or detect another.
--   * Data needs two-step sign-in (aal2). A password alone is not enough to read anything.
--   * Existing One Digital data and users become the first business.
--   * Audit log, demo links and console functions for One Digital (platform admins only).

-- ---------------------------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------------------------
create table if not exists public.tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  status text not null default 'demo' check (status in ('demo', 'active', 'suspended')),
  domain text unique,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null
);

create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.tenant_members (
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'staff' check (role in ('owner', 'staff')),
  created_at timestamptz not null default now(),
  primary key (tenant_id, user_id)
);
create index if not exists tenant_members_user on public.tenant_members (user_id);

create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  backup_email text,
  must_change_password boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.demo_links (
  token text primary key,
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked boolean not null default false,
  opened_count int not null default 0,
  last_opened_at timestamptz
);

create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  tenant_id uuid references public.tenants (id) on delete cascade,
  user_id uuid,
  at timestamptz not null default now(),
  action text not null,
  detail jsonb not null default '{}'::jsonb
);
create index if not exists audit_log_tenant_at on public.audit_log (tenant_id, at desc);

-- ---------------------------------------------------------------------------------------------
-- One Digital becomes the first business
-- ---------------------------------------------------------------------------------------------
insert into public.tenants (id, name, status)
values ('0d000000-0000-4000-8000-000000000001', 'One Digital', 'active')
on conflict (id) do nothing;

-- Everyone who could sign in before this update was One Digital staff. Only runs the first time.
insert into public.tenant_members (tenant_id, user_id, role)
select '0d000000-0000-4000-8000-000000000001', u.id, 'owner'
from auth.users u
where not exists (select 1 from public.tenant_members)
on conflict do nothing;

alter table public.records add column if not exists tenant_id uuid references public.tenants (id) on delete cascade;
update public.records set tenant_id = '0d000000-0000-4000-8000-000000000001' where tenant_id is null;
alter table public.records alter column tenant_id set not null;

-- The same record id may exist in two businesses (for example each business's settings row), so the
-- key is (business, id). This also means a write can never collide with another business's row.
do $$
begin
  if (select array_length(conkey, 1) from pg_constraint
      where conname = 'records_pkey' and conrelid = 'public.records'::regclass) = 1 then
    alter table public.records drop constraint records_pkey;
    alter table public.records add constraint records_pkey primary key (tenant_id, id);
  end if;
end $$;
create index if not exists records_tenant_sync on public.records (tenant_id, server_updated_at);

-- ---------------------------------------------------------------------------------------------
-- Access helpers
-- ---------------------------------------------------------------------------------------------
create or replace function public.is_aal2() returns boolean
language sql stable as $$ select coalesce(auth.jwt() ->> 'aal', '') = 'aal2' $$;

create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_aal2() and exists (select 1 from platform_admins where user_id = auth.uid())
$$;

create or replace function public.can_access(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_aal2() and (
    exists (select 1 from tenant_members m join tenants x on x.id = m.tenant_id
            where m.tenant_id = t and m.user_id = auth.uid() and x.status <> 'suspended')
    or exists (select 1 from platform_admins where user_id = auth.uid())
  )
$$;

create or replace function public.is_owner(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_aal2() and (
    exists (select 1 from tenant_members m join tenants x on x.id = m.tenant_id
            where m.tenant_id = t and m.user_id = auth.uid() and m.role = 'owner' and x.status <> 'suspended')
    or exists (select 1 from platform_admins where user_id = auth.uid())
  )
$$;

-- ---------------------------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------------------------
alter table public.records enable row level security;
drop policy if exists "team read" on public.records;
drop policy if exists "team write" on public.records;
drop policy if exists "team update" on public.records;
drop policy if exists "tenant read" on public.records;
drop policy if exists "tenant insert" on public.records;
drop policy if exists "tenant update" on public.records;
create policy "tenant read" on public.records for select to authenticated
  using (public.can_access(tenant_id));
-- Staff can do the daily work; only owners change the business settings (logo, bank details, ...).
create policy "tenant insert" on public.records for insert to authenticated
  with check (public.can_access(tenant_id) and (collection <> 'settings' or public.is_owner(tenant_id)));
create policy "tenant update" on public.records for update to authenticated
  using (public.can_access(tenant_id))
  with check (public.can_access(tenant_id) and (collection <> 'settings' or public.is_owner(tenant_id)));

alter table public.tenants enable row level security;
drop policy if exists "tenant self" on public.tenants;
drop policy if exists "tenant admin" on public.tenants;
create policy "tenant self" on public.tenants for select to authenticated using (public.can_access(id));
create policy "tenant admin" on public.tenants for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

alter table public.tenant_members enable row level security;
drop policy if exists "members read" on public.tenant_members;
drop policy if exists "members admin" on public.tenant_members;
create policy "members read" on public.tenant_members for select to authenticated
  using (user_id = auth.uid() or public.is_owner(tenant_id));
create policy "members admin" on public.tenant_members for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

alter table public.platform_admins enable row level security;
drop policy if exists "admins self" on public.platform_admins;
create policy "admins self" on public.platform_admins for select to authenticated using (user_id = auth.uid());

alter table public.profiles enable row level security;
drop policy if exists "profile self read" on public.profiles;
drop policy if exists "profile self insert" on public.profiles;
drop policy if exists "profile self update" on public.profiles;
create policy "profile self read" on public.profiles for select to authenticated
  using (user_id = auth.uid() or public.is_platform_admin());
create policy "profile self insert" on public.profiles for insert to authenticated with check (user_id = auth.uid());
create policy "profile self update" on public.profiles for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

alter table public.demo_links enable row level security;
drop policy if exists "demo admin" on public.demo_links;
create policy "demo admin" on public.demo_links for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

alter table public.audit_log enable row level security;
drop policy if exists "audit read" on public.audit_log;
create policy "audit read" on public.audit_log for select to authenticated
  using ((tenant_id is not null and public.is_owner(tenant_id)) or public.is_platform_admin());

-- ---------------------------------------------------------------------------------------------
-- Audit trail: every change to quotes, invoices, payments, clients, items and settings
-- ---------------------------------------------------------------------------------------------
create or replace function public.audit_records() returns trigger
language plpgsql security definer set search_path = public as $$
declare act text;
begin
  if tg_op = 'UPDATE' and new.data = old.data and new.deleted = old.deleted then return new; end if;
  if tg_op = 'INSERT' then act := case when new.deleted then 'deleted' else 'created' end;
  elsif new.deleted and not old.deleted then act := 'deleted';
  elsif old.deleted and not new.deleted then act := 'restored';
  else act := 'updated';
  end if;
  insert into audit_log (tenant_id, user_id, action, detail)
  values (new.tenant_id, auth.uid(), new.collection || '.' || act,
          jsonb_strip_nulls(jsonb_build_object(
            'id', new.id,
            'label', coalesce(new.data ->> 'number', new.data ->> 'name', new.data ->> 'companyName'),
            'amount', new.data ->> 'amount')));
  if new.collection = 'settings' and coalesce(new.data ->> 'companyName', '') <> '' then
    update tenants set name = new.data ->> 'companyName' where id = new.tenant_id and name <> new.data ->> 'companyName';
  end if;
  return new;
end $$;
drop trigger if exists records_audit on public.records;
create trigger records_audit after insert or update on public.records
for each row execute function public.audit_records();

create or replace function public.log_event(p_tenant uuid, p_action text, p_detail jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  if p_tenant is not null and not public.can_access(p_tenant) then return; end if;
  insert into audit_log (tenant_id, user_id, action, detail)
  values (p_tenant, auth.uid(), 'app.' || left(p_action, 60), coalesce(p_detail, '{}'::jsonb));
end $$;

-- ---------------------------------------------------------------------------------------------
-- Functions the app calls
-- ---------------------------------------------------------------------------------------------

-- The businesses this person belongs to. Never lists any other business.
create or replace function public.my_context() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'admin', public.is_platform_admin(),
    'tenants', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'role', m.role, 'status', t.status) order by t.name)
      from tenant_members m join tenants t on t.id = m.tenant_id
      where m.user_id = auth.uid() and t.status <> 'suspended'), '[]'::jsonb),
    'profile', (select jsonb_build_object('backup_email', backup_email, 'must_change_password', must_change_password)
                from profiles where user_id = auth.uid())
  )
$$;

create or replace function public.password_changed() returns void
language sql security definer set search_path = public as $$
  insert into profiles (user_id, must_change_password) values (auth.uid(), false)
  on conflict (user_id) do update set must_change_password = false, updated_at = now();
$$;

-- Team list for a business owner (or One Digital). Only members of that one business.
create or replace function public.tenant_team(t uuid)
returns table (user_id uuid, email text, role text, mfa boolean, backup_email text, last_sign_in timestamptz, is_you boolean)
language sql stable security definer set search_path = public as $$
  select m.user_id, u.email::text, m.role,
         exists (select 1 from auth.mfa_factors f where f.user_id = m.user_id and f.status = 'verified'),
         p.backup_email, u.last_sign_in_at, m.user_id = auth.uid()
  from tenant_members m
  join auth.users u on u.id = m.user_id
  left join profiles p on p.user_id = m.user_id
  where m.tenant_id = t and public.is_owner(t)
  order by m.role, u.email
$$;

create or replace function public.remove_member(t uuid, u uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_owner(t) or u = auth.uid() then return false; end if;
  delete from tenant_members where tenant_id = t and user_id = u;
  insert into audit_log (tenant_id, user_id, action, detail) values (t, auth.uid(), 'team.removed', jsonb_build_object('user', u));
  return true;
end $$;

-- Lost phone: an owner (or One Digital) clears someone's authenticator so they can set it up again.
create or replace function public.reset_mfa(t uuid, u uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_owner(t) then return false; end if;
  if not exists (select 1 from tenant_members where tenant_id = t and user_id = u) then return false; end if;
  if exists (select 1 from platform_admins where user_id = u) and not public.is_platform_admin() then return false; end if;
  delete from auth.mfa_factors where user_id = u;
  insert into audit_log (tenant_id, user_id, action, detail) values (t, auth.uid(), 'team.2fa_reset', jsonb_build_object('user', u));
  return true;
end $$;

-- Client view link (/d/<token>): one document, its client and its own business's details only.
create or replace function public.get_public_doc(p_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  with d as (
    select r.tenant_id, r.data from records r join tenants t on t.id = r.tenant_id
    where r.collection = 'docs' and not r.deleted and t.status <> 'suspended'
      and length(p_token) >= 12 and r.data ->> 'publicToken' = p_token
    limit 1
  )
  select case when (select data from d) is null then null else jsonb_build_object(
    'tenant', (select tenant_id from d),
    'doc', (select data from d),
    'client', (select data from records where tenant_id = (select tenant_id from d) and collection = 'clients'
               and id::text = (select data from d) ->> 'clientId'),
    'settings', (select data from records where tenant_id = (select tenant_id from d) and collection = 'settings' and not deleted limit 1),
    'paid', coalesce((select sum((data ->> 'amount')::numeric) from records
                      where tenant_id = (select tenant_id from d) and collection = 'payments' and not deleted
                        and data ->> 'docId' = (select data from d) ->> 'id'), 0)
  ) end;
$$;
grant execute on function public.get_public_doc(text) to anon, authenticated;

-- Branded sign-in page on a business's own web address (optional). Exact match only.
create or replace function public.brand_for_host(p_host text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'companyName', r.data ->> 'companyName', 'logo', r.data ->> 'logo', 'logoOnDark', r.data -> 'logoOnDark',
    'brandDark', r.data ->> 'brandDark', 'brandAccent', r.data ->> 'brandAccent')
  from tenants t join records r on r.tenant_id = t.id and r.collection = 'settings' and not r.deleted
  where t.domain is not null and t.domain = lower(p_host) and t.status <> 'suspended'
  limit 1
$$;
grant execute on function public.brand_for_host(text) to anon, authenticated;

-- Demo / preview link: shows a business that is still in "demo" status, read-only from the server.
create or replace function public.get_demo(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l demo_links; res jsonb;
begin
  select * into l from demo_links
  where token = p_token and not revoked and expires_at > now();
  if not found then return null; end if;
  if not exists (select 1 from tenants where id = l.tenant_id and status = 'demo') then return null; end if;
  update demo_links set opened_count = opened_count + 1, last_opened_at = now() where token = p_token;
  select jsonb_build_object(
    'expires_at', l.expires_at,
    'rows', coalesce(jsonb_agg(jsonb_build_object('collection', collection, 'data', data)), '[]'::jsonb))
  into res
  from (select collection, data from records where tenant_id = l.tenant_id and not deleted
        order by server_updated_at desc limit 2000) x;
  return res;
end $$;
grant execute on function public.get_demo(text) to anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- One Digital console (platform admins only, checked inside every function)
-- ---------------------------------------------------------------------------------------------
create or replace function public.admin_create_tenant(p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare t uuid;
begin
  if not public.is_platform_admin() then raise exception 'not allowed'; end if;
  insert into tenants (name, status, created_by) values (trim(p_name), 'demo', auth.uid()) returning id into t;
  insert into audit_log (tenant_id, user_id, action, detail) values (t, auth.uid(), 'console.business_created', jsonb_build_object('name', p_name));
  return t;
end $$;

create or replace function public.admin_set_status(t uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'not allowed'; end if;
  update tenants set status = p_status where id = t;
  insert into audit_log (tenant_id, user_id, action, detail) values (t, auth.uid(), 'console.status', jsonb_build_object('status', p_status));
end $$;

create or replace function public.admin_set_domain(t uuid, p_domain text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'not allowed'; end if;
  update tenants set domain = nullif(lower(trim(p_domain)), '') where id = t;
end $$;

-- Hand over: the business goes live. Optionally clears the sample quotes, invoices, payments and
-- clients used in the demo, keeping the logo, details and inventory.
create or replace function public.admin_go_live(t uuid, clear_samples boolean) returns void
language plpgsql security definer set search_path = public as $$
declare ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
begin
  if not public.is_platform_admin() then raise exception 'not allowed'; end if;
  if clear_samples then
    update records set deleted = true,
      data = data || jsonb_build_object('deleted', true, 'updatedAt', ms)
    where tenant_id = t and collection in ('docs', 'payments', 'clients') and not deleted;
  end if;
  update tenants set status = 'active' where id = t;
  update demo_links set revoked = true where tenant_id = t;
  insert into audit_log (tenant_id, user_id, action, detail) values (t, auth.uid(), 'console.went_live', jsonb_build_object('cleared_samples', clear_samples));
end $$;

create or replace function public.admin_create_demo_link(t uuid, p_days int) returns text
language plpgsql security definer set search_path = public as $$
declare tok text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
begin
  if not public.is_platform_admin() then raise exception 'not allowed'; end if;
  insert into demo_links (token, tenant_id, created_by, expires_at)
  values (tok, t, auth.uid(), now() + make_interval(days => greatest(1, least(coalesce(p_days, 14), 90))));
  insert into audit_log (tenant_id, user_id, action, detail) values (t, auth.uid(), 'console.demo_link', jsonb_build_object('days', p_days));
  return tok;
end $$;

-- Run by hand in the SQL editor: select public.make_platform_admin('you@example.com');
create or replace function public.make_platform_admin(p_email text) returns text
language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  select id into u from auth.users where lower(email) = lower(trim(p_email));
  if u is null then return 'No user with that email. Invite them first in Authentication > Users.'; end if;
  insert into platform_admins (user_id) values (u) on conflict do nothing;
  return 'Done: ' || p_email || ' can open the console.';
end $$;
revoke execute on function public.make_platform_admin(text) from public, anon, authenticated;

-- Used only by the server function api/admin.ts (service role).
create or replace function public.svc_user_id_by_email(p_email text) returns uuid
language sql stable security definer set search_path = public as $$
  select id from auth.users where lower(email) = lower(trim(p_email)) limit 1
$$;
revoke execute on function public.svc_user_id_by_email(text) from public, anon, authenticated;
grant execute on function public.svc_user_id_by_email(text) to service_role;
-- Fix (2026-12-05): saving the backup email failed in the app.
-- Run once in Supabase > SQL Editor. Safe to run again.

-- 1. Make sure signed-in users may use the new tables. Row Level Security still decides which rows
--    each person can see, so this does not open anything up between businesses.
grant select, insert, update on public.profiles to authenticated;
grant select on public.tenants, public.tenant_members, public.platform_admins, public.audit_log to authenticated;
grant insert, update, delete on public.tenants, public.tenant_members to authenticated;
grant select, insert, update, delete on public.demo_links to authenticated;
grant select, insert, update on public.records to authenticated;

-- 2. Save the backup email through a function, so it works whatever the table settings are.
create or replace function public.set_backup_email(p_email text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_email is null or p_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then raise exception 'invalid email'; end if;
  insert into profiles (user_id, backup_email, updated_at) values (auth.uid(), lower(trim(p_email)), now())
  on conflict (user_id) do update set backup_email = excluded.backup_email, updated_at = now();
end $$;
revoke execute on function public.set_backup_email(text) from public, anon;
grant execute on function public.set_backup_email(text) to authenticated;

-- 3. Ask the API to reload its view of the database.
notify pgrst, 'reload schema';
-- Fix (2026-12-05): "Add a person" said "Not allowed".
-- The server function (api/admin.ts) uses the service_role key, and this database does not give
-- new tables to service_role automatically. Run once in Supabase > SQL Editor. Safe to run again.
grant usage on schema public to service_role;
grant select, insert, update, delete on
  public.tenants, public.tenant_members, public.platform_admins, public.profiles,
  public.demo_links, public.audit_log, public.records
to service_role;
grant execute on function public.svc_user_id_by_email(text) to service_role;

-- Same tables for signed-in users (Row Level Security still limits every row to its own business).
grant select, insert, update on public.profiles to authenticated;
grant select on public.tenants, public.tenant_members, public.platform_admins, public.audit_log to authenticated;
grant insert, update, delete on public.tenants, public.tenant_members to authenticated;
grant select, insert, update, delete on public.demo_links to authenticated;
grant select, insert, update on public.records to authenticated;

notify pgrst, 'reload schema';
