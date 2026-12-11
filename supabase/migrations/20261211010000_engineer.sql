create table if not exists public.engineer_state(dataset text not null,boat integer not null check(boat between 1 and 9), data jsonb not null, revision integer not null default 1, primary key(dataset,boat));
alter table public.engineer_state enable row level security;
revoke all on public.engineer_state from anon,authenticated;
grant all on public.engineer_state to service_role;

create or replace function public.save_engineer_state(p_dataset text,p_boat integer,p_revision integer,p_data jsonb,p_meters jsonb) returns void language plpgsql security invoker as $$
declare affected integer; item jsonb;
begin
 perform pg_advisory_xact_lock(hashtext(p_dataset||p_boat::text));
 if p_revision=0 then insert into public.engineer_state(dataset,boat,data) values(p_dataset,p_boat,p_data);
 else update public.engineer_state set data=p_data,revision=revision+1 where dataset=p_dataset and boat=p_boat and revision=p_revision;
 get diagnostics affected=row_count; if affected<>1 then raise exception 'Stale engineering record'; end if; end if;
 for item in select * from jsonb_array_elements(p_meters) loop
 update public.fleet_records set data=data || (item-'id'),revision=revision+1 where dataset=p_dataset and id=item->>'id';
 end loop;
end $$;
revoke all on function public.save_engineer_state(text,integer,integer,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.save_engineer_state(text,integer,integer,jsonb,jsonb) to service_role;
