alter table public.demo_accounts
  add column role text not null default 'member' check (role in ('member','developer')),
  add column permissions jsonb not null default '{}'::jsonb check (jsonb_typeof(permissions) = 'object');
update public.demo_accounts set role = 'developer' where email = 'devgods@admin.com';
grant update on public.demo_accounts to service_role;
