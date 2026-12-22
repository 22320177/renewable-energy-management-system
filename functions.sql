-- 1. Create (or update) the function and set its permissions
create or replace function public.fn_site_production(
  p_site_id int, p_from timestamp, p_to timestamp)
returns table (unit_id int, serial_number varchar,
               generated_kwh numeric, exported_kwh numeric)
language sql stable
set search_path = public
as $$
  select gu.unit_id, gu.serial_number,
         sum(r.generated_kwh), sum(r.exported_kwh)
  from generation_unit gu
  join energy_reading r on r.unit_id = gu.unit_id
  where gu.site_id = p_site_id
    and r.reading_time >= p_from and r.reading_time < p_to
  group by gu.unit_id, gu.serial_number
$$;

revoke execute on function public.fn_site_production(int, timestamp, timestamp) from public, anon;
grant  execute on function public.fn_site_production(int, timestamp, timestamp) to authenticated, service_role;

-- 2. Show what is stored inside the function
select pg_get_functiondef('public.fn_site_production(int, timestamp, timestamp)'::regprocedure) as function_definition;

-- 3. Show the function's details: arguments, return type, settings
select p.proname                         as function_name,
       pg_get_function_arguments(p.oid)  as arguments,
       pg_get_function_result(p.oid)     as returns,
       p.provolatile                     as volatility,   -- s = stable
       p.proconfig                       as settings      -- search_path
from   pg_proc p
join   pg_namespace n on n.oid = p.pronamespace
where  n.nspname = 'public'
  and  p.proname = 'fn_site_production';

-- 4. Show who may run it
select r.role_name,
       has_function_privilege(r.role_name,
         'public.fn_site_production(int, timestamp, timestamp)', 'execute') as can_execute
from   (values ('anon'), ('authenticated'), ('service_role')) as r(role_name);

-- 5. RUN: production for site 1 on 2026-06-15 (read-only)
select * from public.fn_site_production(1, '2026-06-15 00:00', '2026-06-16 00:00');

-- 6. CHECK: the raw readings the function adds up
select gu.unit_id, gu.serial_number, r.reading_time, r.generated_kwh, r.exported_kwh
from   generation_unit gu
join   energy_reading r on r.unit_id = gu.unit_id
where  gu.site_id = 1
  and  r.reading_time >= '2026-06-15 00:00'
  and  r.reading_time <  '2026-06-16 00:00'
order  by gu.unit_id, r.reading_time;
