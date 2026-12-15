-- Explicit account profile; inventory data integration remains separate.
alter table public.demo_accounts
  add column if not exists inventory_profile text
  check (inventory_profile is null or
    (inventory_profile = 'inventory-manager' and assigned_vessel is null and role = 'member'));
notify pgrst, 'reload schema';
