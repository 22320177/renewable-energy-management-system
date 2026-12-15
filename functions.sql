-- 002_functions.sql
create or replace function public.fn_site_production(
  p_site_id int,
  p_from    timestamp,
  p_to      timestamp
)
returns table (
  unit_id        int,
  serial_number  varchar,
  generated_kwh  numeric,
  exported_kwh   numeric
)
language sql
stable
set search_path = public
as $$
  select gu.unit_id,
         gu.serial_number,
         sum(r.generated_kwh),
         sum(r.exported_kwh)
  from   generation_unit gu
  join   energy_reading r on r.unit_id = gu.unit_id
  where  gu.site_id = p_site_id
    and  r.reading_time >= p_from
    and  r.reading_time <  p_to
  group  by gu.unit_id, gu.serial_number
$$;

revoke execute on function public.fn_site_production(int, timestamp, timestamp) from public, anon;
grant  execute on function public.fn_site_production(int, timestamp, timestamp) to authenticated, service_role;
select * from public.fn_site_production(1, '2026-06-15 00:00', '2026-06-16 00:00');
