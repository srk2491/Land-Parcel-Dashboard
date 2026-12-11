-- One-time repair for dashboards where the old identity sequence assigned
-- 080+ to migrated PDF rows. Keeps internal site_number values (and media
-- folder IDs) unchanged while adding a separate human-facing number.
begin;

create sequence if not exists public.land_parcel_display_site_number_seq start with 80;
alter table public.land_parcel_sites
  add column if not exists display_site_number bigint;

-- PDF-register survey records keep their register numbers 001–079.
update public.land_parcel_sites
set display_site_number = source_parcel_id
where source_parcel_id is not null;

-- Number additional sites 080 onward by their original creation order. Existing
-- assigned display numbers are retained if this repair is run again.
with ranked as (
  select id, row_number() over (order by created_at, site_number) as rn
  from public.land_parcel_sites
  where source_parcel_id is null and display_site_number is null
)
update public.land_parcel_sites as sites
set display_site_number = 79 + ranked.rn
from ranked
where sites.id = ranked.id;

create unique index if not exists land_parcel_sites_display_number_key
  on public.land_parcel_sites(display_site_number);
alter table public.land_parcel_sites alter column display_site_number set not null;

-- Next added site takes the next available public number, independently of the
-- internal identity values used by existing records and their media.
select setval(
  'public.land_parcel_display_site_number_seq',
  greatest(79, coalesce((select max(display_site_number) from public.land_parcel_sites where source_parcel_id is null), 79)),
  true
);

create or replace function public.set_land_parcel_display_site_number()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if new.source_parcel_id is not null then
    new.display_site_number := new.source_parcel_id;
  elsif new.display_site_number is null then
    new.display_site_number := nextval('public.land_parcel_display_site_number_seq');
  end if;
  return new;
end;
$$;

drop trigger if exists land_parcel_sites_display_number on public.land_parcel_sites;
create trigger land_parcel_sites_display_number
  before insert or update of source_parcel_id on public.land_parcel_sites
  for each row execute function public.set_land_parcel_display_site_number();

commit;
