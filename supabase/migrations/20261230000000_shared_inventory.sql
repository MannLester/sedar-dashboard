-- Shared inventory: one stock ledger and one supplier list per dataset, replacing browser storage.
-- Safe to run more than once. It only adds new objects and does not change existing tables or records.
create table if not exists public.inventory_state (
 dataset text not null default 'demo',
 kind text not null check (kind in ('stock','suppliers')),
 data jsonb not null,
 revision integer not null default 1,
 updated_at timestamptz not null default now(),
 primary key (dataset, kind)
);
-- Every accepted change, in order, so stock can be traced or rebuilt if a record is ever questioned.
create table if not exists public.inventory_log (
 id bigint generated always as identity primary key,
 dataset text not null,
 kind text not null,
 revision integer not null,
 actor text not null,
 operation jsonb not null,
 created_at timestamptz not null default now()
);
create index if not exists inventory_log_dataset_kind on public.inventory_log (dataset, kind, revision);
alter table public.inventory_state enable row level security;
alter table public.inventory_log enable row level security;
revoke all on public.inventory_state, public.inventory_log from public, anon, authenticated, service_role;
grant select, insert, update on public.inventory_state to service_role;
grant select, insert on public.inventory_log to service_role;

-- Returns the new revision, or 0 when someone else saved first and the caller must reload.
create or replace function public.save_inventory_state(p_dataset text, p_kind text, p_revision integer, p_data jsonb, p_actor text, p_operation jsonb)
returns integer language plpgsql security invoker set search_path = '' as $$
declare saved integer;
begin
 if p_revision = 0 then
  insert into public.inventory_state(dataset, kind, data) values (p_dataset, p_kind, p_data)
   on conflict (dataset, kind) do nothing returning revision into saved;
 else
  update public.inventory_state set data = p_data, revision = revision + 1, updated_at = now()
   where dataset = p_dataset and kind = p_kind and revision = p_revision returning revision into saved;
 end if;
 if saved is null then return 0; end if;
 insert into public.inventory_log(dataset, kind, revision, actor, operation) values (p_dataset, p_kind, saved, p_actor, p_operation);
 return saved;
end $$;
revoke all on function public.save_inventory_state(text, text, integer, jsonb, text, jsonb) from public, anon, authenticated;
grant execute on function public.save_inventory_state(text, text, integer, jsonb, text, jsonb) to service_role;
