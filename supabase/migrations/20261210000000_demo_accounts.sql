-- Simple demo accounts, managed by the app server. Supabase Auth is not used.
create table public.demo_accounts (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(trim(email))),
  password_hash text not null,
  created_at timestamptz not null default now()
);

alter table public.demo_accounts enable row level security;
revoke all on public.demo_accounts from anon, authenticated;
grant select, insert on public.demo_accounts to service_role;
