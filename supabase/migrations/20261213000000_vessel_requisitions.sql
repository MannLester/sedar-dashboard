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
            || jsonb_build_object('history', to_jsonb(array_prepend('Received from SR-' || extract(year from r.created_at)::text || '-' || lpad(r.id::text,3,'0') || ' · ' || qty::text || ' ' || (item->>'unit'), array(select jsonb_array_elements_text(coalesce(data->'history','[]'::jsonb)))))),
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

-- Sample records only for the shared demo vessel; test and production datasets start empty.
insert into public.vessel_requisitions(dataset,boat,kind,status,requested_by,data,approved_by,approved_at,completed_by,completed_at)
select 'demo',1,seed.kind,seed.status,'SEDAR Fleet Operations',seed.data::jsonb,
  case when seed.status <> 'Pending Approval' then 'Fleet Superintendent' end,
  case when seed.status <> 'Pending Approval' then now() end,
  case when seed.status = 'Completed' then 'Chief Engineer' end,
  case when seed.status = 'Completed' then now() end
from (values
 ('SJR','Pending Approval','{"title":"Port Z-Drive Seal Replacement & Alignment","system":"Twin Z-Drive","serviceType":"External Repair","priority":"Urgent","targetDate":"2026-12-22","vendor":"Marine Propulsion Services","justification":"Seal seepage observed on port thruster","scope":[{"description":"Replace shaft seal and verify alignment","hours":16,"cost":85000}]}'),
 ('SJR','Approved','{"title":"Fire Extinguisher & CO2 System Annual Recertification","system":"Safety & Pumps","serviceType":"Calibration","priority":"Routine","targetDate":"2026-12-28","vendor":"Harbor Safety Services","justification":"Annual compliance inspection","scope":[{"description":"Inspect and recertify fire suppression system","hours":8,"cost":32000}]}'),
 ('SJR','Completed','{"title":"Hull Ultrasonic Thickness Gauging","system":"Hull & Drydock","serviceType":"Drydock Service","priority":"Drydock","targetDate":"2026-12-10","vendor":"Batangas Marine Survey","justification":"Scheduled hull survey","scope":[{"description":"Complete thickness survey at marked hull points","hours":12,"cost":46000}]}'),
 ('SR','Pending Approval','{"title":"Main Engine 15W-40 Marine Lube Oil Replenishment","category":"Lube Oil & Fluids","priority":"Urgent","deliveryPort":"Batangas Port","targetDate":"2026-12-20","items":[{"sku":"1-s0","name":"Lube oil SAE 40","current":120,"minimum":200,"quantity":80,"unit":"L","unitCost":380,"stockRecordId":"1-s0"}]}'),
 ('SR','Approved','{"title":"Fuel & Oil Filter Elements Kit","category":"Engine Spares","priority":"Routine","deliveryPort":"Batangas Port","targetDate":"2026-12-24","items":[{"sku":"1-s1","name":"Fuel filter, main engine","current":2,"minimum":4,"quantity":6,"unit":"pcs","unitCost":2100,"stockRecordId":"1-s1"}]}'),
 ('SR','Completed','{"title":"64mm Polypropylene Mooring Hawser","category":"Deck & Mooring Gear","priority":"Routine","deliveryPort":"Batangas Port","targetDate":"2026-12-08","items":[{"sku":"DECK-064","name":"64mm Polypropylene Mooring Hawser","current":0,"minimum":2,"quantity":2,"unit":"pcs","unitCost":12500}]}')
) as seed(kind,status,data)
where not exists (select 1 from public.vessel_requisitions where dataset='demo' and boat=1)
  and seed.kind in ('SJR','SR');
