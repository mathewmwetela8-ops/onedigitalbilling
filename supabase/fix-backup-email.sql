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
