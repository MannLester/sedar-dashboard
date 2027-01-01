-- Boat list: any number of boats, each with its own status, details and account.
-- Safe to run more than once. It does not change or remove existing records, requests, accounts or engine logs.
create table if not exists public.boats (
 dataset text not null default 'demo',
 number integer not null check (number between 1 and 999),
 status text not null default 'Available' check (status in ('Available', 'On a job', 'In dry dock')),
 details jsonb not null default '{}'::jsonb,
 active boolean not null default true,
 updated_by text,
 updated_at timestamptz not null default now(),
 primary key (dataset, number)
);
alter table public.boats enable row level security;
revoke all on public.boats from public, anon, authenticated, service_role;
grant select, insert, update on public.boats to service_role;

-- The nine boats the dashboard already shows, with the status it already shows for them.
insert into public.boats (dataset, number, status)
select 'demo', n, case when n = 6 then 'In dry dock' when n % 2 = 0 then 'On a job' else 'Available' end from generate_series(1, 9) n
on conflict (dataset, number) do nothing;

-- Engine logs and requests were limited to boats 1 to 9, and accounts to Sedar 1. Only those limits are replaced.
do $$
declare rule record;
begin
 for rule in
  select c.conrelid::regclass as place, c.conname from pg_constraint c
   join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
  where c.contype = 'c' and array_length(c.conkey, 1) = 1
   and (c.conrelid in ('public.engineer_state'::regclass, 'public.vessel_requisitions'::regclass) and a.attname = 'boat'
     or c.conrelid = 'public.demo_accounts'::regclass and a.attname = 'assigned_vessel')
 loop
  execute format('alter table %s drop constraint %I', rule.place, rule.conname);
 end loop;
end $$;
alter table public.engineer_state add constraint engineer_state_boat_check check (boat between 1 and 999);
alter table public.vessel_requisitions add constraint vessel_requisitions_boat_check check (boat between 1 and 999);
alter table public.demo_accounts add constraint demo_accounts_assigned_vessel_check check (assigned_vessel is null or assigned_vessel ~ '^sedar-[1-9][0-9]{0,2}$');
notify pgrst, 'reload schema';
