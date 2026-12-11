create table if not exists public.fleet_records (
 dataset text not null default 'demo', id text not null, data jsonb not null,
 revision integer not null default 1, primary key(dataset,id)
);
alter table public.fleet_records enable row level security;
revoke all on public.fleet_records from anon, authenticated;
grant all on public.fleet_records to service_role;
create or replace function public.save_fleet_batch(p_dataset text, changes jsonb) returns void
language plpgsql security invoker as $$
declare item jsonb; affected integer;
begin
 perform pg_advisory_xact_lock(hashtext(p_dataset));
 for item in select * from jsonb_array_elements(changes) loop
  if (item->>'revision')::integer = 0 then
   insert into public.fleet_records(dataset,id,data) values(p_dataset,item->>'id',item->'data');
  else
   update public.fleet_records set data=item->'data', revision=revision+1
    where dataset=p_dataset and id=item->>'id' and revision=(item->>'revision')::integer;
   get diagnostics affected = row_count;
   if affected <> 1 then raise exception 'Record changed. Reload and try again.'; end if;
  end if;
 end loop;
end $$;
revoke all on function public.save_fleet_batch(text,jsonb) from public, anon, authenticated;
grant execute on function public.save_fleet_batch(text,jsonb) to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('fleet-certificates','fleet-certificates',false,3000000,array['image/png','image/jpeg','image/webp','image/gif'])
 on conflict(id) do nothing;
