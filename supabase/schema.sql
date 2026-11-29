-- One Digital Billing: run this once in Supabase > SQL Editor.

create table if not exists public.records (
  id uuid primary key,
  collection text not null check (collection in ('settings','clients','items','docs','payments')),
  data jsonb not null,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  server_updated_at timestamptz not null default clock_timestamp()
);

create index if not exists records_server_updated_at on public.records (server_updated_at);
create index if not exists records_public_token on public.records ((data->>'publicToken')) where collection = 'docs';

-- The server stamps every write, so devices with wrong clocks still sync correctly.
create or replace function public.touch_record() returns trigger language plpgsql as $$
begin
  new.server_updated_at := clock_timestamp();
  return new;
end $$;

drop trigger if exists records_touch on public.records;
create trigger records_touch before insert or update on public.records
for each row execute function public.touch_record();

alter table public.records enable row level security;

-- Only signed-in team members can read or write. Turn OFF public sign-ups in
-- Authentication > Providers > Email and add team members with "Invite user".
drop policy if exists "team read" on public.records;
drop policy if exists "team write" on public.records;
drop policy if exists "team update" on public.records;
create policy "team read" on public.records for select to authenticated using (true);
create policy "team write" on public.records for insert to authenticated with check (true);
create policy "team update" on public.records for update to authenticated using (true) with check (true);

-- Client view page: anyone with the secret link can see that one document.
create or replace function public.get_public_doc(p_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  with d as (
    select data from records
    where collection = 'docs' and not deleted and data->>'publicToken' = p_token
    limit 1
  )
  select case when (select data from d) is null then null else jsonb_build_object(
    'doc', (select data from d),
    'client', (select data from records where collection = 'clients' and id = ((select data from d)->>'clientId')::uuid),
    'settings', (select data from records where collection = 'settings' and not deleted limit 1),
    'paid', coalesce((select sum((data->>'amount')::numeric) from records
                      where collection = 'payments' and not deleted and data->>'docId' = (select data from d)->>'id'), 0)
  ) end;
$$;

grant execute on function public.get_public_doc(text) to anon, authenticated;
