-- FILE              : Database/Testing/test_database.sql 
-- PROJECT           : CMPE344 Database Management Systems  
--                   : Renewable Energy Management System
-- PART              : Testing
-- DBMS              : PostgreSQL 12+ (compatible with Supabase SQL Editor)
--
-- ORDER OF EXECUTION: create_tables.sql > insert_data.sql > update_data.sql > 
--                   : delete_data.sql > test_database.sql 
-- (Sections 5 and 6 expect all four scripts above executed.)
--
-- SCRIPT CONTAINS: 
--   1. Do all 8 tables exist?
--   2. Sample records from every table and their row counts
--   3. Check of foreign keys (definition, orphan check, JOIN queries)
--   4. Check of constraints (definition, defaults, data-rule checks) 
--   5. Check of successful INSERT,UPDATE and DELETE operations (PASS/FAIL) 
--   6. INVALID DATA (examples that should not work, commented-out) 
--   7. OPTIONAL: runner for invalid data
--
-- TIP: Sections 1-5 and 7 of this SQL file can be executed safely; 
--      Section 6 contains statements which SHOULDN'T execute;
--      they are commented-out. Some SQL editors (Supabase among others)
--      show output of only the very last query of the script. You might need
--      to run each query separately. 
--


--
-- SECTION 1: CHECK THAT ALL 8 TABLES EXIST


-- 1a. List all the tables: EXPECTED # of rows = 8
SELECT table_name
FROM   information_schema.tables
WHERE  table_schema = current_schema()
  AND  table_name IN ('user_group', 'users', 'energy_site', 'generation_unit',
                      'energy_reading', 'maintenance_log', 'system_alert', 'energy_bill')
ORDER  BY table_name;

-- 1b. Count them. Expected: tables_found = 8, result = PASS.
SELECT COUNT(*) AS tables_found,
       CASE WHEN COUNT(*) = 8 THEN 'PASS' ELSE 'FAIL' END AS result
FROM   information_schema.tables
WHERE  table_schema = current_schema()
  AND  table_name IN ('user_group', 'users', 'energy_site', 'generation_unit',
                      'energy_reading', 'maintenance_log', 'system_alert', 'energy_bill');



-- SECTION 2: DISPLAY SAMPLE RECORDS FROM EACH TABLE


SELECT * FROM user_group      ORDER BY group_id;
SELECT * FROM users           ORDER BY user_id;
SELECT * FROM energy_site     ORDER BY site_id;
SELECT * FROM generation_unit ORDER BY unit_id;
SELECT * FROM energy_reading  ORDER BY unit_id, reading_time;
SELECT * FROM maintenance_log ORDER BY log_id;
SELECT * FROM system_alert    ORDER BY alert_id;
SELECT * FROM energy_bill     ORDER BY bill_id;

-- Row count of every table.
-- Expected AFTER insert_data.sql only:  4, 11, 6, 9, 20, 9, 8, 9
-- Expected AFTER all DML scripts:       4, 10, 5, 8, 17, 7, 6, 7
SELECT 'user_group'      AS table_name, COUNT(*) AS row_count FROM user_group
UNION ALL SELECT 'users',           COUNT(*) FROM users
UNION ALL SELECT 'energy_site',     COUNT(*) FROM energy_site
UNION ALL SELECT 'generation_unit', COUNT(*) FROM generation_unit
UNION ALL SELECT 'energy_reading',  COUNT(*) FROM energy_reading
UNION ALL SELECT 'maintenance_log', COUNT(*) FROM maintenance_log
UNION ALL SELECT 'system_alert',    COUNT(*) FROM system_alert
UNION ALL SELECT 'energy_bill',     COUNT(*) FROM energy_bill;



-- SECTION 3: VERIFY FOREIGN KEY RELATIONSHIPS


-- 3a. List every foreign key constraint. Expected: 8 rows.
SELECT conrelid::regclass            AS child_table,
       conname                       AS constraint_name,
       pg_get_constraintdef(oid)     AS definition
FROM   pg_constraint
WHERE  contype = 'f'
  AND  connamespace = (SELECT oid FROM pg_namespace WHERE nspname = current_schema())
ORDER  BY conrelid::regclass::text, conname;

-- 3b. Orphan check: child rows whose parent does not exist.
--     Expected: orphan_rows = 0 on every line.
SELECT 'users.group_id -> user_group.group_id' AS relationship, COUNT(*) AS orphan_rows
FROM   users c LEFT JOIN user_group p ON p.group_id = c.group_id
WHERE  p.group_id IS NULL
UNION ALL
SELECT 'energy_site.owner_id -> users.user_id', COUNT(*)
FROM   energy_site c LEFT JOIN users p ON p.user_id = c.owner_id
WHERE  p.user_id IS NULL
UNION ALL
SELECT 'generation_unit.site_id -> energy_site.site_id', COUNT(*)
FROM   generation_unit c LEFT JOIN energy_site p ON p.site_id = c.site_id
WHERE  p.site_id IS NULL
UNION ALL
SELECT 'energy_reading.unit_id -> generation_unit.unit_id', COUNT(*)
FROM   energy_reading c LEFT JOIN generation_unit p ON p.unit_id = c.unit_id
WHERE  p.unit_id IS NULL
UNION ALL
SELECT 'maintenance_log.technician_id -> users.user_id', COUNT(*)
FROM   maintenance_log c LEFT JOIN users p ON p.user_id = c.technician_id
WHERE  p.user_id IS NULL
UNION ALL
SELECT 'maintenance_log.unit_id -> generation_unit.unit_id', COUNT(*)
FROM   maintenance_log c LEFT JOIN generation_unit p ON p.unit_id = c.unit_id
WHERE  p.unit_id IS NULL
UNION ALL
SELECT 'system_alert.unit_id -> generation_unit.unit_id', COUNT(*)
FROM   system_alert c LEFT JOIN generation_unit p ON p.unit_id = c.unit_id
WHERE  p.unit_id IS NULL
UNION ALL
SELECT 'energy_bill.customer_id -> users.user_id', COUNT(*)
FROM   energy_bill c LEFT JOIN users p ON p.user_id = c.customer_id
WHERE  p.user_id IS NULL;

-- 3c. Join queries that follow each relationship (one-to-many).

-- Users per group (user_group 1 : N users)
SELECT g.group_name, COUNT(u.user_id) AS users_in_group
FROM   user_group g
LEFT   JOIN users u ON u.group_id = g.group_id
GROUP  BY g.group_id, g.group_name
ORDER  BY g.group_id;

-- Sites per owner (users 1 : N energy_site)
SELECT u.username AS owner, COUNT(s.site_id) AS sites_owned, STRING_AGG(s.site_name, ', ' ORDER BY s.site_id) AS sites
FROM   users u
JOIN   energy_site s ON s.owner_id = u.user_id
GROUP  BY u.user_id, u.username
ORDER  BY u.user_id;

-- Units per site (energy_site 1 : N generation_unit)
SELECT s.site_name, COUNT(gu.unit_id) AS units, SUM(gu.rated_power_kw) AS total_rated_kw
FROM   energy_site s
LEFT   JOIN generation_unit gu ON gu.site_id = s.site_id
GROUP  BY s.site_id, s.site_name
ORDER  BY s.site_id;

-- Readings per unit (generation_unit 1 : N energy_reading, weak entity)
SELECT gu.serial_number, COUNT(r.reading_time) AS readings, SUM(r.generated_kwh) AS total_generated_kwh
FROM   generation_unit gu
LEFT   JOIN energy_reading r ON r.unit_id = gu.unit_id
GROUP  BY gu.unit_id, gu.serial_number
ORDER  BY gu.unit_id;

-- Maintenance logs with technician and unit (two foreign keys in one table)
SELECT m.log_id, u.username AS technician, gu.serial_number, m.service_date, m.cost_usd, m.work_status
FROM   maintenance_log m
JOIN   users u            ON u.user_id  = m.technician_id
JOIN   generation_unit gu ON gu.unit_id = m.unit_id
ORDER  BY m.log_id;

-- Alerts per unit (generation_unit 1 : N system_alert)
SELECT gu.serial_number, COUNT(a.alert_id) AS alerts,
       COUNT(a.alert_id) FILTER (WHERE a.is_resolved = FALSE) AS unresolved
FROM   generation_unit gu
LEFT   JOIN system_alert a ON a.unit_id = gu.unit_id
GROUP  BY gu.unit_id, gu.serial_number
ORDER  BY gu.unit_id;

-- Bills per customer (users 1 : N energy_bill). net_payable_usd is DERIVED, so it is calculated here, not stored.
SELECT u.username AS customer, COUNT(b.bill_id) AS bills,
       ROUND(SUM(b.rate_per_kwh * b.consumed_kwh), 2) AS total_payable_usd
FROM   users u
JOIN   energy_bill b ON b.customer_id = u.user_id
GROUP  BY u.user_id, u.username
ORDER  BY u.user_id;



-- SECTION 4: CHECK THAT THE CONSTRAINTS EXIST AND WORK


-- 4a. List PRIMARY KEY (p), UNIQUE (u) and CHECK (c) constraints.
SELECT conrelid::regclass        AS table_name,
       CASE contype WHEN 'p' THEN 'PRIMARY KEY' WHEN 'u' THEN 'UNIQUE' WHEN 'c' THEN 'CHECK' END AS type,
       conname                   AS constraint_name,
       pg_get_constraintdef(oid) AS definition
FROM   pg_constraint
WHERE  contype IN ('p', 'u', 'c')
  AND  connamespace = (SELECT oid FROM pg_namespace WHERE nspname = current_schema())
ORDER  BY conrelid::regclass::text, contype, conname;

-- 4b. Composite primary key of energy_reading.
--     Expected: two rows -> unit_id, reading_time.
SELECT a.attname AS pk_column
FROM   pg_index i
JOIN   pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY (i.indkey)
WHERE  i.indrelid = 'energy_reading'::regclass
  AND  i.indisprimary
ORDER  BY a.attnum;

-- 4c. DEFAULT values defined in the schema.
SELECT table_name, column_name, column_default
FROM   information_schema.columns
WHERE  table_schema = current_schema()
  AND  table_name IN ('user_group', 'users', 'energy_site', 'generation_unit',
                      'energy_reading', 'maintenance_log', 'system_alert', 'energy_bill')
  AND  column_default IS NOT NULL
ORDER  BY table_name, ordinal_position;

-- 4d. Prove the DEFAULTs work. The transaction is rolled back, so no data is kept.
--     Expected: created_at filled automatically, status 'Active', is_resolved FALSE, work_status 'Pending'.
BEGIN;
INSERT INTO users (group_id, username, password_hash, email, first_name, last_name)
VALUES (4, 'tmp_default_test', '$2b$12$PLACEHOLDER_HASH_tmp_NOT_A_REAL_HASH', 'tmp.default@mailbox.example', 'Tmp', 'User')
RETURNING user_id, username, created_at;
INSERT INTO energy_site (owner_id, site_name, install_date, city)
VALUES (2, 'Temporary Test Site', '2026-01-01', 'Testville')
RETURNING site_id, status;
INSERT INTO system_alert (unit_id, severity, alert_message)
VALUES (1, 'Low', 'Temporary test alert')
RETURNING alert_id, triggered_at, is_resolved;
INSERT INTO maintenance_log (technician_id, unit_id, service_date)
VALUES (5, 1, '2026-07-01')
RETURNING log_id, cost_usd, work_status;
ROLLBACK;

-- 4e. Data-rule checks on the stored data. Expected: PASS on every line.
SELECT 'No negative or inconsistent energy readings' AS check_name,
       CASE WHEN COUNT(*) = 0 THEN 'PASS' ELSE 'FAIL' END AS result
FROM   energy_reading
WHERE  generated_kwh < 0 OR exported_kwh < 0 OR exported_kwh > generated_kwh
UNION ALL
SELECT 'All rated power values are positive',
       CASE WHEN COUNT(*) = 0 THEN 'PASS' ELSE 'FAIL' END
FROM   generation_unit WHERE rated_power_kw <= 0
UNION ALL
SELECT 'No negative maintenance costs',
       CASE WHEN COUNT(*) = 0 THEN 'PASS' ELSE 'FAIL' END
FROM   maintenance_log WHERE cost_usd < 0
UNION ALL
SELECT 'No negative bill rates or consumption',
       CASE WHEN COUNT(*) = 0 THEN 'PASS' ELSE 'FAIL' END
FROM   energy_bill WHERE rate_per_kwh < 0 OR consumed_kwh < 0
UNION ALL
SELECT 'All billing months are the 1st of a month',
       CASE WHEN COUNT(*) = 0 THEN 'PASS' ELSE 'FAIL' END
FROM   energy_bill WHERE EXTRACT(DAY FROM billing_month) <> 1
UNION ALL
SELECT 'Usernames are unique',
       CASE WHEN COUNT(*) = COUNT(DISTINCT username) THEN 'PASS' ELSE 'FAIL' END
FROM   users
UNION ALL
SELECT 'Emails are unique',
       CASE WHEN COUNT(*) = COUNT(DISTINCT email) THEN 'PASS' ELSE 'FAIL' END
FROM   users
UNION ALL
SELECT 'Serial numbers are unique',
       CASE WHEN COUNT(*) = COUNT(DISTINCT serial_number) THEN 'PASS' ELSE 'FAIL' END
FROM   generation_unit;



-- SECTION 5: VERIFY INSERT, UPDATE AND DELETE OPERATIONS
-- (requires insert_data.sql, update_data.sql and delete_data.sql to have run)


-- 5a. INSERT check: key sample rows that no later script modifies still exist.
--     Expected: PASS on every line.
SELECT 'INSERT: group Administrator exists' AS check_name,
       CASE WHEN EXISTS (SELECT 1 FROM user_group WHERE group_id = 1 AND group_name = 'Administrator') THEN 'PASS' ELSE 'FAIL' END AS result
UNION ALL SELECT 'INSERT: user admin_laura exists',
       CASE WHEN EXISTS (SELECT 1 FROM users WHERE user_id = 1 AND username = 'admin_laura') THEN 'PASS' ELSE 'FAIL' END
UNION ALL SELECT 'INSERT: site Sunridge Solar Farm exists',
       CASE WHEN EXISTS (SELECT 1 FROM energy_site WHERE site_id = 1 AND owner_id = 2) THEN 'PASS' ELSE 'FAIL' END
UNION ALL SELECT 'INSERT: unit SOL-ALM-0001 exists',
       CASE WHEN EXISTS (SELECT 1 FROM generation_unit WHERE unit_id = 1 AND serial_number = 'SOL-ALM-0001') THEN 'PASS' ELSE 'FAIL' END
UNION ALL SELECT 'INSERT: reading (unit 1, 2026-06-15 12:00) exists',
       CASE WHEN EXISTS (SELECT 1 FROM energy_reading WHERE unit_id = 1 AND reading_time = '2026-06-15 12:00:00') THEN 'PASS' ELSE 'FAIL' END
UNION ALL SELECT 'INSERT: maintenance log 1 exists',
       CASE WHEN EXISTS (SELECT 1 FROM maintenance_log WHERE log_id = 1 AND technician_id = 5 AND unit_id = 1) THEN 'PASS' ELSE 'FAIL' END
UNION ALL SELECT 'INSERT: alert 1 exists',
       CASE WHEN EXISTS (SELECT 1 FROM system_alert WHERE alert_id = 1 AND unit_id = 3) THEN 'PASS' ELSE 'FAIL' END
UNION ALL SELECT 'INSERT: alert 7 got default is_resolved = FALSE',
       CASE WHEN EXISTS (SELECT 1 FROM system_alert WHERE alert_id = 7 AND is_resolved = FALSE) THEN 'PASS' ELSE 'FAIL' END
UNION ALL SELECT 'INSERT: bill 1 exists',
       CASE WHEN EXISTS (SELECT 1 FROM energy_bill WHERE bill_id = 1 AND customer_id = 8) THEN 'PASS' ELSE 'FAIL' END;

-- 5b. UPDATE check. Expected: PASS on every line.
SELECT 'UPDATE: user 5 email and phone changed' AS check_name,
       CASE WHEN EXISTS (SELECT 1 FROM users WHERE user_id = 5
                         AND email = 'james.carter@renewgrid.example' AND phone_no = '+1-555-0155') THEN 'PASS' ELSE 'FAIL' END AS result
UNION ALL SELECT 'UPDATE: user 10 phone added',
       CASE WHEN EXISTS (SELECT 1 FROM users WHERE user_id = 10 AND phone_no = '+81-3-5550-0110') THEN 'PASS' ELSE 'FAIL' END
UNION ALL SELECT 'UPDATE: site 4 is Under Maintenance',
       CASE WHEN EXISTS (SELECT 1 FROM energy_site WHERE site_id = 4 AND status = 'Under Maintenance') THEN 'PASS' ELSE 'FAIL' END
UNION ALL SELECT 'UPDATE: unit 2 rated power is 525 kW',
       CASE WHEN EXISTS (SELECT 1 FROM generation_unit WHERE unit_id = 2 AND rated_power_kw = 525.00) THEN 'PASS' ELSE 'FAIL' END
UNION ALL SELECT 'UPDATE: maintenance log 6 Completed, cost 110',
       CASE WHEN EXISTS (SELECT 1 FROM maintenance_log WHERE log_id = 6 AND work_status = 'Completed' AND cost_usd = 110.00) THEN 'PASS' ELSE 'FAIL' END
UNION ALL SELECT 'UPDATE: maintenance log 3 Completed',
       CASE WHEN EXISTS (SELECT 1 FROM maintenance_log WHERE log_id = 3 AND work_status = 'Completed') THEN 'PASS' ELSE 'FAIL' END
UNION ALL SELECT 'UPDATE: alert 5 resolved',
       CASE WHEN EXISTS (SELECT 1 FROM system_alert WHERE alert_id = 5 AND is_resolved = TRUE) THEN 'PASS' ELSE 'FAIL' END
UNION ALL SELECT 'UPDATE: bill 3 Paid',
       CASE WHEN EXISTS (SELECT 1 FROM energy_bill WHERE bill_id = 3 AND payment_status = 'Paid') THEN 'PASS' ELSE 'FAIL' END
UNION ALL SELECT 'UPDATE: bill 7 rate corrected to 0.1250',
       CASE WHEN EXISTS (SELECT 1 FROM energy_bill WHERE bill_id = 7 AND rate_per_kwh = 0.1250) THEN 'PASS' ELSE 'FAIL' END;

-- 5c. DELETE check. Expected: PASS on every line.
SELECT 'DELETE: user 11 removed' AS check_name,
       CASE WHEN NOT EXISTS (SELECT 1 FROM users WHERE user_id = 11) THEN 'PASS' ELSE 'FAIL' END AS result
UNION ALL SELECT 'DELETE: bills of customer 11 removed',
       CASE WHEN NOT EXISTS (SELECT 1 FROM energy_bill WHERE customer_id = 11) THEN 'PASS' ELSE 'FAIL' END
UNION ALL SELECT 'DELETE: unit 7 removed',
       CASE WHEN NOT EXISTS (SELECT 1 FROM generation_unit WHERE unit_id = 7) THEN 'PASS' ELSE 'FAIL' END
UNION ALL SELECT 'DELETE: readings, logs and alerts of unit 7 removed',
       CASE WHEN NOT EXISTS (SELECT 1 FROM energy_reading WHERE unit_id = 7)
             AND NOT EXISTS (SELECT 1 FROM maintenance_log WHERE unit_id = 7)
             AND NOT EXISTS (SELECT 1 FROM system_alert WHERE unit_id = 7) THEN 'PASS' ELSE 'FAIL' END
UNION ALL SELECT 'DELETE: alert 4 removed',
       CASE WHEN NOT EXISTS (SELECT 1 FROM system_alert WHERE alert_id = 4) THEN 'PASS' ELSE 'FAIL' END
UNION ALL SELECT 'DELETE: reading (unit 2, 2026-06-15 08:00) removed',
       CASE WHEN NOT EXISTS (SELECT 1 FROM energy_reading WHERE unit_id = 2 AND reading_time = '2026-06-15 08:00:00') THEN 'PASS' ELSE 'FAIL' END
UNION ALL SELECT 'DELETE: site 6 removed',
       CASE WHEN NOT EXISTS (SELECT 1 FROM energy_site WHERE site_id = 6) THEN 'PASS' ELSE 'FAIL' END
UNION ALL SELECT 'DELETE: other rows untouched (unit 6 still exists)',
       CASE WHEN EXISTS (SELECT 1 FROM generation_unit WHERE unit_id = 6) THEN 'PASS' ELSE 'FAIL' END;

-- 5d. Final row counts after ALL scripts. Expected: PASS on every line.
SELECT t.table_name, t.actual_rows, t.expected_rows,
       CASE WHEN t.actual_rows = t.expected_rows THEN 'PASS' ELSE 'FAIL' END AS result
FROM (
    SELECT 'user_group' AS table_name, (SELECT COUNT(*) FROM user_group) AS actual_rows, 4 AS expected_rows
    UNION ALL SELECT 'users',           (SELECT COUNT(*) FROM users),           10
    UNION ALL SELECT 'energy_site',     (SELECT COUNT(*) FROM energy_site),      5
    UNION ALL SELECT 'generation_unit', (SELECT COUNT(*) FROM generation_unit),  8
    UNION ALL SELECT 'energy_reading',  (SELECT COUNT(*) FROM energy_reading),  17
    UNION ALL SELECT 'maintenance_log', (SELECT COUNT(*) FROM maintenance_log),  7
    UNION ALL SELECT 'system_alert',    (SELECT COUNT(*) FROM system_alert),     6
    UNION ALL SELECT 'energy_bill',     (SELECT COUNT(*) FROM energy_bill),      7
) AS t
ORDER BY t.table_name;



-- SECTION 6: INVALID DATA EXAMPLES - EVERY ONE OF THESE MUST BE REJECTED

-- These statements are intentionally COMMENTED OUT so the normal test
-- script above runs without errors. To demonstrate a rule, remove the
-- leading "-- " from ONE statement and run it. Each one must fail with
-- the error shown. (A failed statement changes nothing; ID counters may
-- still skip a number, which is normal in PostgreSQL.)


-- 6.01 UNIQUE violation: username already exists.
--      Expected: ERROR duplicate key value violates unique constraint "uq_users_username"   (23505)
-- INSERT INTO users (group_id, username, password_hash, email, first_name, last_name)
-- VALUES (4, 'admin_laura', 'x', 'other.mail@mailbox.example', 'Test', 'User');

-- 6.02 UNIQUE violation: email already exists.
--      Expected: ERROR ... "uq_users_email"   (23505)
-- INSERT INTO users (group_id, username, password_hash, email, first_name, last_name)
-- VALUES (4, 'new_user_1', 'x', 'laura.bennett@renewgrid.example', 'Test', 'User');

-- 6.03 FOREIGN KEY violation: group 999 does not exist.
--      Expected: ERROR ... violates foreign key constraint "fk_users_group"   (23503)
-- INSERT INTO users (group_id, username, password_hash, email, first_name, last_name)
-- VALUES (999, 'new_user_2', 'x', 'new2@mailbox.example', 'Test', 'User');

-- 6.04 NOT NULL violation: email is missing.
--      Expected: ERROR null value in column "email" violates not-null constraint   (23502)
-- INSERT INTO users (group_id, username, password_hash, email, first_name, last_name)
-- VALUES (4, 'new_user_3', 'x', NULL, 'Test', 'User');

-- 6.05 CHECK violation: email has no '@'.
--      Expected: ERROR ... violates check constraint "ck_users_email_format"   (23514)
-- INSERT INTO users (group_id, username, password_hash, email, first_name, last_name)
-- VALUES (4, 'new_user_4', 'x', 'not-an-email', 'Test', 'User');

-- 6.06 CHECK violation: invalid site status.
--      Expected: ERROR ... "ck_energy_site_status"   (23514)
-- INSERT INTO energy_site (owner_id, site_name, install_date, city, status)
-- VALUES (2, 'Bad Status Site', '2026-01-01', 'Testville', 'Broken');

-- 6.07 FOREIGN KEY violation: owner 999 does not exist.
--      Expected: ERROR ... "fk_energy_site_owner"   (23503)
-- INSERT INTO energy_site (owner_id, site_name, install_date, city)
-- VALUES (999, 'Ownerless Site', '2026-01-01', 'Testville');

-- 6.08 CHECK violation: rated power must be greater than 0.
--      Expected: ERROR ... "ck_generation_unit_power"   (23514)
-- INSERT INTO generation_unit (site_id, source_type, rated_power_kw, serial_number, install_year)
-- VALUES (1, 'Solar', -100, 'SOL-BAD-0001', 2024);

-- 6.09 UNIQUE violation: serial number already used by another unit.
--      Expected: ERROR ... "uq_generation_unit_serial"   (23505)
-- INSERT INTO generation_unit (site_id, source_type, rated_power_kw, serial_number, install_year)
-- VALUES (1, 'Solar', 100, 'SOL-ALM-0001', 2024);

-- 6.10 CHECK violation: unknown energy source.
--      Expected: ERROR ... "ck_generation_unit_source"   (23514)
-- INSERT INTO generation_unit (site_id, source_type, rated_power_kw, serial_number, install_year)
-- VALUES (1, 'Nuclear', 100, 'NUC-BAD-0001', 2024);

-- 6.11 COMPOSITE PRIMARY KEY violation: reading (unit 1, 12:00) already exists.
--      Expected: ERROR ... violates unique constraint "pk_energy_reading"   (23505)
-- INSERT INTO energy_reading (unit_id, reading_time, generated_kwh, exported_kwh)
-- VALUES (1, '2026-06-15 12:00:00', 10, 5);

-- 6.12 CHECK violation: negative generated energy.
--      Expected: ERROR ... violates check constraint   (23514)
--      (Two rules are broken at once - generated_kwh >= 0 and exported_kwh <= generated_kwh -
--       and PostgreSQL reports the first one it evaluates: "ck_energy_reading_export_le_gen".)
-- INSERT INTO energy_reading (unit_id, reading_time, generated_kwh, exported_kwh)
-- VALUES (1, '2026-06-16 12:00:00', -5, 0);

-- 6.13 CHECK violation: exported energy is greater than generated energy.
--      Expected: ERROR ... "ck_energy_reading_export_le_gen"   (23514)
-- INSERT INTO energy_reading (unit_id, reading_time, generated_kwh, exported_kwh)
-- VALUES (1, '2026-06-16 13:00:00', 10, 50);

-- 6.14 FOREIGN KEY violation: reading for a unit that does not exist.
--      Expected: ERROR ... "fk_energy_reading_unit"   (23503)
-- INSERT INTO energy_reading (unit_id, reading_time, generated_kwh, exported_kwh)
-- VALUES (999, '2026-06-16 12:00:00', 10, 5);

-- 6.15 CHECK violation: negative maintenance cost.
--      Expected: ERROR ... "ck_maintenance_log_cost"   (23514)
-- INSERT INTO maintenance_log (technician_id, unit_id, service_date, cost_usd)
-- VALUES (5, 1, '2026-07-01', -50);

-- 6.16 CHECK violation: invalid alert severity.
--      Expected: ERROR ... "ck_system_alert_severity"   (23514)
-- INSERT INTO system_alert (unit_id, severity, alert_message)
-- VALUES (1, 'Extreme', 'Invalid severity test');

-- 6.17 UNIQUE violation: customer 8 already has a bill for 2026-06.
--      Expected: ERROR ... "uq_energy_bill_customer_month"   (23505)
-- INSERT INTO energy_bill (customer_id, billing_month, rate_per_kwh, consumed_kwh)
-- VALUES (8, '2026-06-01', 0.15, 100);

-- 6.18 CHECK violation: billing month must be the 1st day of a month.
--      Expected: ERROR ... "ck_energy_bill_month_first_day"   (23514)
-- INSERT INTO energy_bill (customer_id, billing_month, rate_per_kwh, consumed_kwh)
-- VALUES (8, '2026-07-15', 0.15, 100);

-- 6.19 CHECK violation: invalid payment status.
--      Expected: ERROR ... "ck_energy_bill_status"   (23514)
-- INSERT INTO energy_bill (customer_id, billing_month, rate_per_kwh, consumed_kwh, payment_status)
-- VALUES (8, '2026-07-01', 0.15, 100, 'Maybe');

-- 6.20 RESTRICT violation on DELETE: group 4 still has customers.
--      Expected: ERROR update or delete on table "user_group" violates foreign key constraint   (23503)
-- DELETE FROM user_group WHERE group_id = 4;

-- 6.21 RESTRICT violation on DELETE: unit 6 still has readings, logs and alerts.
--      Expected: ERROR update or delete on table "generation_unit" violates foreign key constraint   (23503)
-- DELETE FROM generation_unit WHERE unit_id = 6;



-- SECTION 7 (OPTIONAL): AUTOMATED RUNNER FOR THE INVALID EXAMPLES

-- Tries invalid statements one by one. Each runs inside its own protected
-- block, so a rejection is caught instead of stopping the script. If the
-- database ever ACCEPTS an invalid statement, that statement is rolled
-- back and reported as FAIL. No data is changed.
-- Expected: outcome = 'PASS - rejected as expected' on every line.


DROP TABLE IF EXISTS pg_temp.test_results;
CREATE TEMP TABLE test_results (
    test_no           INTEGER,
    description       TEXT,
    expected_sqlstate TEXT,
    actual_sqlstate   TEXT,
    outcome           TEXT
);

DO $runner$
DECLARE
    t    RECORD;
    n    INTEGER := 0;
    got  TEXT;
BEGIN
    FOR t IN
        SELECT * FROM (VALUES
            ('Duplicate username',                 '23505', $s$INSERT INTO users (group_id, username, password_hash, email, first_name, last_name) VALUES (4, 'admin_laura', 'x', 'other.mail@mailbox.example', 'T', 'U')$s$),
            ('Duplicate email',                    '23505', $s$INSERT INTO users (group_id, username, password_hash, email, first_name, last_name) VALUES (4, 'new_user_1', 'x', 'laura.bennett@renewgrid.example', 'T', 'U')$s$),
            ('User with missing group (FK)',       '23503', $s$INSERT INTO users (group_id, username, password_hash, email, first_name, last_name) VALUES (999, 'new_user_2', 'x', 'new2@mailbox.example', 'T', 'U')$s$),
            ('User with NULL email (NOT NULL)',    '23502', $s$INSERT INTO users (group_id, username, password_hash, email, first_name, last_name) VALUES (4, 'new_user_3', 'x', NULL, 'T', 'U')$s$),
            ('Malformed email (CHECK)',            '23514', $s$INSERT INTO users (group_id, username, password_hash, email, first_name, last_name) VALUES (4, 'new_user_4', 'x', 'not-an-email', 'T', 'U')$s$),
            ('Invalid site status (CHECK)',        '23514', $s$INSERT INTO energy_site (owner_id, site_name, install_date, city, status) VALUES (2, 'Bad Status Site', '2026-01-01', 'Testville', 'Broken')$s$),
            ('Site with missing owner (FK)',       '23503', $s$INSERT INTO energy_site (owner_id, site_name, install_date, city) VALUES (999, 'Ownerless Site', '2026-01-01', 'Testville')$s$),
            ('Negative rated power (CHECK)',       '23514', $s$INSERT INTO generation_unit (site_id, source_type, rated_power_kw, serial_number, install_year) VALUES (1, 'Solar', -100, 'SOL-BAD-0001', 2024)$s$),
            ('Duplicate serial number',            '23505', $s$INSERT INTO generation_unit (site_id, source_type, rated_power_kw, serial_number, install_year) VALUES (1, 'Solar', 100, 'SOL-ALM-0001', 2024)$s$),
            ('Unknown source type (CHECK)',        '23514', $s$INSERT INTO generation_unit (site_id, source_type, rated_power_kw, serial_number, install_year) VALUES (1, 'Nuclear', 100, 'NUC-BAD-0001', 2024)$s$),
            ('Duplicate composite PK reading',     '23505', $s$INSERT INTO energy_reading (unit_id, reading_time, generated_kwh, exported_kwh) VALUES (1, '2026-06-15 12:00:00', 10, 5)$s$),
            ('Negative generated_kwh (CHECK)',     '23514', $s$INSERT INTO energy_reading (unit_id, reading_time, generated_kwh, exported_kwh) VALUES (1, '2026-06-16 12:00:00', -5, 0)$s$),
            ('Exported > generated (CHECK)',       '23514', $s$INSERT INTO energy_reading (unit_id, reading_time, generated_kwh, exported_kwh) VALUES (1, '2026-06-16 13:00:00', 10, 50)$s$),
            ('Reading for missing unit (FK)',      '23503', $s$INSERT INTO energy_reading (unit_id, reading_time, generated_kwh, exported_kwh) VALUES (999, '2026-06-16 12:00:00', 10, 5)$s$),
            ('Negative maintenance cost (CHECK)',  '23514', $s$INSERT INTO maintenance_log (technician_id, unit_id, service_date, cost_usd) VALUES (5, 1, '2026-07-01', -50)$s$),
            ('Invalid alert severity (CHECK)',     '23514', $s$INSERT INTO system_alert (unit_id, severity, alert_message) VALUES (1, 'Extreme', 'Invalid severity test')$s$),
            ('Second bill for same month',         '23505', $s$INSERT INTO energy_bill (customer_id, billing_month, rate_per_kwh, consumed_kwh) VALUES (8, '2026-06-01', 0.15, 100)$s$),
            ('Billing month not the 1st (CHECK)',  '23514', $s$INSERT INTO energy_bill (customer_id, billing_month, rate_per_kwh, consumed_kwh) VALUES (8, '2026-07-15', 0.15, 100)$s$),
            ('Invalid payment status (CHECK)',     '23514', $s$INSERT INTO energy_bill (customer_id, billing_month, rate_per_kwh, consumed_kwh, payment_status) VALUES (8, '2026-07-01', 0.15, 100, 'Maybe')$s$),
            ('Delete group that has users',        '23503', $s$DELETE FROM user_group WHERE group_id = 4$s$),
            ('Delete unit that has child rows',    '23503', $s$DELETE FROM generation_unit WHERE unit_id = 6$s$)
        ) AS v(descr, expected, stmt)
    LOOP
        n   := n + 1;
        got := 'NONE';
        BEGIN
            EXECUTE t.stmt;
            -- Reaching this line means the database ACCEPTED the invalid statement.
            -- Raise a custom error so this inner block is rolled back.
            RAISE EXCEPTION 'statement was accepted' USING ERRCODE = 'ZZ001';
        EXCEPTION WHEN OTHERS THEN
            got := SQLSTATE;
        END;

        INSERT INTO test_results VALUES (
            n, t.descr, t.expected, got,
            CASE WHEN got = t.expected THEN 'PASS - rejected as expected'
                 WHEN got = 'ZZ001'    THEN 'FAIL - invalid data was accepted (rolled back)'
                 ELSE                       'FAIL - rejected with a different error' END
        );
    END LOOP;
END
$runner$;

SELECT * FROM test_results ORDER BY test_no;
