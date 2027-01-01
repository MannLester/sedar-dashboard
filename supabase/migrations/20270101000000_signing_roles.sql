-- Signing roles: a printed name for each account, and who may sign each box on a document.
-- Safe to run more than once. It only adds new things and does not change existing accounts, requests or records.
alter table public.demo_accounts add column if not exists full_name text
 check (full_name is null or char_length(btrim(full_name)) between 1 and 120);
create table if not exists public.signing_setup (
 dataset text primary key default 'demo',
 data jsonb not null,
 revision integer not null default 1,
 updated_at timestamptz not null default now()
);
-- Every change to the roles, in order, so it is always clear who was allowed to sign and who allowed it.
create table if not exists public.signing_log (
 id bigint generated always as identity primary key,
 dataset text not null,
 revision integer not null,
 actor text not null,
 operation jsonb not null,
 created_at timestamptz not null default now()
);
alter table public.signing_setup enable row level security;
alter table public.signing_log enable row level security;
revoke all on public.signing_setup, public.signing_log from public, anon, authenticated, service_role;
grant select, insert, update on public.signing_setup to service_role;
grant select, insert on public.signing_log to service_role;

-- Returns the new revision, or 0 when someone else saved first and the caller must reload.
create or replace function public.save_signing_setup(p_dataset text, p_revision integer, p_data jsonb, p_actor text, p_operation jsonb)
returns integer language plpgsql security invoker set search_path = '' as $$
declare saved integer;
begin
 if p_revision = 0 then
  insert into public.signing_setup(dataset, data) values (p_dataset, p_data)
   on conflict (dataset) do nothing returning revision into saved;
 else
  update public.signing_setup set data = p_data, revision = revision + 1, updated_at = now()
   where dataset = p_dataset and revision = p_revision returning revision into saved;
 end if;
 if saved is null then return 0; end if;
 insert into public.signing_log(dataset, revision, actor, operation) values (p_dataset, saved, p_actor, p_operation);
 return saved;
end $$;
revoke all on function public.save_signing_setup(text, integer, jsonb, text, jsonb) from public, anon, authenticated;
grant execute on function public.save_signing_setup(text, integer, jsonb, text, jsonb) to service_role;
notify pgrst, 'reload schema';
