-- Restrict vessel accounts to their assigned vessel. Existing members remain fleet-wide.
alter table public.demo_accounts
  add column assigned_vessel text check (assigned_vessel is null or assigned_vessel = 'sedar-1');
create index demo_accounts_assigned_vessel_idx on public.demo_accounts (assigned_vessel) where assigned_vessel is not null;

-- Initial credential requested for the vessel account. Change this default password after first sign-in.
-- Hash format matches the application's salted scrypt password_hash (not a plaintext password).
insert into public.demo_accounts (email, password_hash, role, assigned_vessel, permissions)
values (
  'sedar1@sedar.com',
  '9ced406235e329ae3277c39a2ee309d5:dbb44a4708d7e2a62dd0efe046daa0d620a22e8afbbb20098919fcb5a09195b87dd06b5a7c64ff911dd87b7b27ad2f1d60ea3461a048f2ca3c802718b82fa8c0',
  'member',
  'sedar-1',
  '{
    "vessel-overview": {"allowAccess": true, "allowEdits": false},
    "vessel-maintenance": {"allowAccess": true, "allowEdits": true},
    "vessel-inventory": {"allowAccess": true, "allowEdits": true},
    "vessel-requisitions": {"allowAccess": true, "allowEdits": true},
    "vessel-documents": {"allowAccess": true, "allowEdits": true},
    "vessel-crew": {"allowAccess": true, "allowEdits": false}
  }'::jsonb
)
on conflict (email) do update set assigned_vessel = excluded.assigned_vessel, permissions = excluded.permissions
where public.demo_accounts.role = 'member';
