alter table public.demo_accounts add column if not exists documents_manager boolean not null default false;
do $$ begin if not exists (select 1 from pg_constraint where conname='documents_manager_scope' and conrelid='public.demo_accounts'::regclass) then alter table public.demo_accounts add constraint documents_manager_scope check (not documents_manager or (role='member' and assigned_vessel is null and inventory_profile is null)); end if; end $$;
notify pgrst, 'reload schema';
