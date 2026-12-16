-- Bootstrap missing requisition storage without inserting sample requests.
-- Receipt signatures/actor/timestamp are stored in the existing data JSON.
create table if not exists public.vessel_requisitions (
  id bigint generated always as identity primary key,
  dataset text not null,
  boat integer not null check (boat between 1 and 9),
  kind text not null check (kind in ('SJR', 'SR')),
  status text not null default 'Pending Approval' check (status in ('Pending Approval', 'Approved', 'Completed')),
  data jsonb not null,
  requested_by text not null,
  approved_by text,
  completed_by text,
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  completed_at timestamptz
);
create index if not exists vessel_requisitions_vessel_idx on public.vessel_requisitions(dataset, boat, kind, id desc);
alter table public.vessel_requisitions enable row level security;
revoke all on public.vessel_requisitions from anon, authenticated;
grant all on public.vessel_requisitions to service_role;

create or replace function public.advance_vessel_requisition(p_dataset text, p_id bigint, p_status text, p_actor text)
returns void language plpgsql security invoker as $$
declare r public.vessel_requisitions%rowtype; item jsonb; stock public.fleet_records%rowtype; qty numeric;
begin
  perform pg_advisory_xact_lock(hashtext(p_dataset));
  select * into r from public.vessel_requisitions where dataset=p_dataset and id=p_id for update;
  if not found then raise exception 'Requisition not found'; end if;
  if (p_status='Approved' and r.status='Pending Approval') then
    update public.vessel_requisitions set status='Approved', approved_by=p_actor, approved_at=now() where id=p_id;
  elsif (p_status='Completed' and r.status='Approved') then
    if r.kind='SR' then
      for item in select * from jsonb_array_elements(r.data->'items') loop
        qty := (item->>'quantity')::numeric;
        if qty <= 0 or qty > 100000 then raise exception 'Invalid received quantity'; end if;
        if nullif(item->>'stockRecordId','') is not null then
          select * into stock from public.fleet_records where dataset=p_dataset and id=item->>'stockRecordId' for update;
          if not found or (stock.data->>'boat')::integer <> r.boat or stock.data->>'section' <> 'consumables'
            then raise exception 'Inventory record unavailable'; end if;
          update public.fleet_records set data=jsonb_set(data, '{quantity}', to_jsonb(coalesce((data->>'quantity')::numeric,0)+qty), true)
            || jsonb_build_object('history', to_jsonb(array_prepend('Received from SR-' || extract(year from r.created_at)::text || '-' || lpad(r.id::text,3,'0') || ' Â· ' || qty::text || ' ' || (item->>'unit'), array(select jsonb_array_elements_text(coalesce(data->'history','[]'::jsonb)))))),
            revision=revision+1 where dataset=p_dataset and id=stock.id;
        else
          insert into public.fleet_records(dataset,id,data) values(p_dataset, 'sr-stock-' || r.id || '-' || item->>'sku',
            jsonb_build_object('id','sr-stock-' || r.id || '-' || item->>'sku','boat',r.boat,'section','consumables',
              'name',item->>'name','detail',item->>'unit','quantity',qty,
              'threshold',coalesce((item->>'minimum')::numeric,0),
              'history',jsonb_build_array('Received from SR-' || extract(year from r.created_at)::text || '-' || lpad(r.id::text,3,'0'))));
        end if;
      end loop;
    end if;
    update public.vessel_requisitions set status='Completed', completed_by=p_actor, completed_at=now() where id=p_id;
  else
    raise exception 'Invalid requisition transition';
  end if;
end $$;
revoke all on function public.advance_vessel_requisition(text,bigint,text,text) from public, anon, authenticated;
grant execute on function public.advance_vessel_requisition(text,bigint,text,text) to service_role;


alter table public.vessel_requisitions drop constraint if exists vessel_requisitions_status_check;
alter table public.vessel_requisitions add constraint vessel_requisitions_status_check
  check (status in ('Draft','Pending Approval','Approved','Completed'));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('requisition-support','requisition-support',false,5000000,
  array['image/png','image/jpeg','image/webp','application/pdf'])
on conflict(id) do nothing;

create or replace function public.advance_vessel_requisition(p_dataset text, p_id bigint, p_status text, p_actor text)
returns void language plpgsql security invoker as $$
declare r public.vessel_requisitions%rowtype; item jsonb; stock public.fleet_records%rowtype; qty numeric;
begin
  perform pg_advisory_xact_lock(hashtext(p_dataset));
  select * into r from public.vessel_requisitions where dataset=p_dataset and id=p_id for update;
  if not found then raise exception 'Requisition not found'; end if;
  if p_status='Pending Approval' and r.status='Draft' then
    update public.vessel_requisitions set status='Pending Approval' where id=p_id;
  elsif p_status='Approved' and r.status='Pending Approval' then
    update public.vessel_requisitions set status='Approved', approved_by=p_actor, approved_at=now() where id=p_id;
  elsif p_status='Completed' and r.status='Approved' then
    if r.kind='SR' then
      for item in select * from jsonb_array_elements(r.data->'items') loop
        qty := (item->>'quantity')::numeric;
        if qty <= 0 or qty > 100000 then raise exception 'Invalid received quantity'; end if;
        if nullif(item->>'stockRecordId','') is not null then
          select * into stock from public.fleet_records where dataset=p_dataset and id=item->>'stockRecordId' for update;
          if not found or (stock.data->>'boat')::integer <> r.boat or stock.data->>'section' <> 'consumables'
            then raise exception 'Inventory record unavailable'; end if;
          update public.fleet_records set data=jsonb_set(data, '{quantity}', to_jsonb(coalesce((data->>'quantity')::numeric,0)+qty), true)
            || jsonb_build_object('history', to_jsonb(array_prepend('Received from SR-' || extract(year from r.created_at)::text || '-' || lpad(r.id::text,3,'0') || ' Â· ' || qty::text || ' ' || (item->>'unit'), array(select jsonb_array_elements_text(coalesce(data->'history','[]'::jsonb)))))),
            revision=revision+1 where dataset=p_dataset and id=stock.id;
        else
          insert into public.fleet_records(dataset,id,data) values(p_dataset, 'sr-stock-' || r.id || '-' || item->>'sku',
            jsonb_build_object('id','sr-stock-' || r.id || '-' || item->>'sku','boat',r.boat,'section','consumables',
              'name',item->>'name','detail',item->>'unit','quantity',qty,
              'threshold',coalesce((item->>'minimum')::numeric,0),
              'history',jsonb_build_array('Received from SR-' || extract(year from r.created_at)::text || '-' || lpad(r.id::text,3,'0'))));
        end if;
      end loop;
    end if;
    update public.vessel_requisitions set status='Completed', completed_by=p_actor, completed_at=now() where id=p_id;
  else
    raise exception 'Invalid requisition transition';
  end if;
end $$;

notify pgrst, 'reload schema';
