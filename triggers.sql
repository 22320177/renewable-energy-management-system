-- 1. Create the private schema, trigger function and trigger
create schema if not exists private;
revoke all on schema private from anon, authenticated;

create or replace function private.fn_alert_high_temperature()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.temperature_c is not null and new.temperature_c > 85 then
    insert into public.system_alert (unit_id, severity, alert_message)
    values (
      new.unit_id,
      'High',
      format('Temperature %s C exceeds the 85 C threshold.', new.temperature_c)
    );
  end if;
  return new;
end;
$$;

revoke execute on function private.fn_alert_high_temperature() from public, anon, authenticated;

drop trigger if exists trg_alert_high_temperature on public.energy_reading;

create trigger trg_alert_high_temperature
after insert on public.energy_reading
for each row
execute function private.fn_alert_high_temperature();

-- 2. Show the trigger: when it fires and what it calls
select pg_get_triggerdef(t.oid) as trigger_definition
from   pg_trigger t
where  t.tgname = 'trg_alert_high_temperature'
  and  not t.tgisinternal;

-- 3. Show the code stored inside the trigger function
select pg_get_functiondef('private.fn_alert_high_temperature()'::regprocedure) as function_definition;

-- 4. Trigger details in columns
select c.relname as on_table,
       t.tgname  as trigger_name,
       case when t.tgenabled = 'D' then 'disabled' else 'enabled' end as state,
       n.nspname || '.' || p.proname as calls_function,
       p.prosecdef as security_definer
from   pg_trigger t
join   pg_class c     on c.oid = t.tgrelid
join   pg_proc p      on p.oid = t.tgfoid
join   pg_namespace n on n.oid = p.pronamespace
where  t.tgname = 'trg_alert_high_temperature';

-- 5. Show who can reach the function and the schema
select r.role_name,
       has_schema_privilege(r.role_name, 'private', 'usage') as can_use_schema,
       has_function_privilege(r.role_name,
         'private.fn_alert_high_temperature()', 'execute')   as can_execute
from   (values ('anon'), ('authenticated')) as r(role_name);

-- 6. BEFORE: current alerts
select alert_id, unit_id, severity, alert_message, is_resolved
from   system_alert
order  by alert_id;
