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
