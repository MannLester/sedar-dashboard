-- A signing PIN for each account. Only a scrambled copy is stored, the same way as passwords.
-- Safe to run more than once. It only adds new columns and does not change existing accounts or records.
alter table public.demo_accounts add column if not exists pin_hash text;
alter table public.demo_accounts add column if not exists pin_failures integer not null default 0;
alter table public.demo_accounts add column if not exists pin_locked_until timestamptz;
notify pgrst, 'reload schema';
