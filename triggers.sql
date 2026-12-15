-- 1. Private schema (not exposed through the API)
create schema if not exists private;
revoke all on schema private from anon, authenticated;

-- 2. Trigger function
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

-- 3. Trigger (drop first so the file can be rerun)
drop trigger if exists trg_alert_high_temperature on public.energy_reading;

create trigger trg_alert_high_temperature
after insert on public.energy_reading
for each row
execute function private.fn_alert_high_temperature();
