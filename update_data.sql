-- FILE        : Database/DML/update_data.sql
-- PROJECT     : CMPE344 Database Management Systems
--               Renewable Energy Management System
-- PART        : DML - UPDATE examples
-- DBMS        : PostgreSQL 12+ (also works on the Supabase SQL Editor)
-- RUN AFTER   : create_tables.sql, insert_data.sql
--
-- WHAT THIS SCRIPT DOES
--   Shows UPDATE for users' info, sites' status, generators' info,
--   maintenance status, alerts and billing status.
--
-- SAFETY RULES APPLIED TO EVERY QUERY
--   * A certain WHERE condition (generally the PK) ensures that the
--     modification affects precisely the desired row(s). An UPDATE without WHERE
--     will affect ALL rows in the table.
--   * Other conditions ("WHERE ... AND work_status = 'Pending'", etc.) ensure
--     that the query is safe to execute repeatedly, as it updates a row only if
--     its current value equals the previous value.
--   * All new values comply with the CHECK constraint defined in
--     create_tables.sql.
--
-- Every statement contains an expected outcome: "UPDATE 1" = one row modified.
BEGIN;


-- 1. UPDATE USER INFORMATION (users)
--    Technician James Carter moves to the company mailbox and gets a new
--    phone number. Several columns can be changed in one statement.
-- Expected result: UPDATE 1

UPDATE users
SET    email    = 'james.carter@renewgrid.example',
       phone_no = '+1-555-0155'
WHERE  user_id = 5;

-- 1b. Customer Mei Tanaka had no phone number on file; add it.
--     "phone_no IS NULL" makes sure an existing number is never overwritten.
-- Expected result: UPDATE 1
UPDATE users
SET    phone_no = '+81-3-5550-0110'
WHERE  user_id = 10
  AND  phone_no IS NULL;


-- 2. UPDATE ENERGY SITE STATUS (energy_site)
--    Northwind Wind Farm has a critical generator fault, so the whole
--    site is flagged as under maintenance.
-- Expected result: UPDATE 1

UPDATE energy_site
SET    status = 'Under Maintenance'
WHERE  site_id = 4
  AND  status = 'Active';


-- 3. UPDATE GENERATION UNIT INFORMATION (generation_unit)
--    Unit 2 received a panel upgrade, so its rated power increases from
--    500 kW to 525 kW. The value must stay > 0 (CHECK constraint).
-- Expected result: UPDATE 1

UPDATE generation_unit
SET    rated_power_kw = 525.00
WHERE  unit_id = 2
  AND  source_type = 'Solar';
  
-- 4. UPDATE MAINTENANCE STATUS (maintenance_log)
--    4a. The micro-inverter repair on unit 5 is finished; record the final cost.
-- Expected result: UPDATE 1

UPDATE maintenance_log
SET    work_status = 'Completed',
       cost_usd    = 110.00
WHERE  log_id = 6
  AND  work_status = 'Pending';

--    4b. The blade pitch sensor recalibration on unit 4 is also finished.
-- Expected result: UPDATE 1
UPDATE maintenance_log
SET    work_status = 'Completed'
WHERE  log_id = 3
  AND  work_status = 'In Progress';


-- 5. UPDATE ALERT RESOLUTION (system_alert)
--    After the recalibration (4b), the related alert on unit 4 is resolved.
-- Expected result: UPDATE 1

UPDATE system_alert
SET    is_resolved = TRUE
WHERE  alert_id = 5
  AND  is_resolved = FALSE;


-- 6. UPDATE BILL PAYMENT STATUS (energy_bill)
--    6a. Customer Nina Schmidt paid her June 2026 bill.
-- Expected result: UPDATE 1

UPDATE energy_bill
SET    payment_status = 'Paid'
WHERE  bill_id = 3
  AND  payment_status = 'Unpaid';

--    6b. Correct the tariff of Mei Tanaka's unpaid June 2026 bill
--        (the new rate must stay >= 0).
-- Expected result: UPDATE 1
UPDATE energy_bill
SET    rate_per_kwh = 0.1250
WHERE  customer_id   = 10
  AND  billing_month = '2026-06-01'
  AND  payment_status = 'Unpaid';

COMMIT;

-- Quick look at the changed rows (full checks are in test_database.sql).
SELECT user_id, email, phone_no FROM users WHERE user_id IN (5, 10) ORDER BY user_id;
