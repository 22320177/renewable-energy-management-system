-- FILE:         Database/DML/delete_data.sql
-- PROJECT:      CMPE344 Database Management Systems
--               Renewable Energy Management System
-- PART:         DML - Delete examples
-- DBMS:         PostgreSQL 12+ (can also run on the Supabase SQL Editor)
-- RUN AFTER:    create_tables.sql, insert_data.sql, update_data.sql
--
-- GOLDEN RULE:  DELETE CHILD ROWS PRIOR TO DELETING THEIR PARENT
--   As every foreign key has ON DELETE RESTRICT constraint applied, PostgreSQL
--   won’t allow deleting parent rows while there are references to them. Deletion
--   order for this database (child rows first):
--
--   1. energy_reading, maintenance_log, system_alert             (child of generation_unit)
--   2. generation_unit                                           (child of energy_site)
--   3. energy_site                                               (child of users)
--   4. energy_bill                                               (child of users)
--   5. users                                                     (child of user_group)
--   6. user_group
--
--   Everything that follows takes place within a TRANSACTION
--   (BEGIN … COMMIT) and either will be fully executed or undone altogether.
--
-- ALL DELETES IN THIS DATABASE WILL BE ACCOMPANIED WITH A WHERE CLAUSE. Without
-- a WHERE clause, a DELETE command deletes all rows of that table.


  


-- EXAMPLE 0: "Dry run" with rollback (no actual deletions)
-- With transactions one can check whether deletion works properly or not: a
-- transaction can be rolled back using ROLLBACK.

BEGIN;
DELETE FROM energy_bill WHERE customer_id = 8;      -- Expected result: DELETE 3
SELECT COUNT(*) AS bills_left_inside_transaction     -- Expected result: 0
FROM   energy_bill WHERE customer_id = 8;
ROLLBACK;                                            -- the 3 bills are back


-- EXAMPLE 1: REMOVE A CUSTOMER ACCOUNT (energy_bill -> users)
-- Customer 11 (Lucas Moreau) closes his account. His bills reference the
-- user row, so the bills must be deleted first.
BEGIN;

-- 1a. Delete the dependent child rows first.
DELETE FROM energy_bill
WHERE  customer_id = 11;                -- Expected result: DELETE 2

-- 1b. Now no bill points to user 11, so the user can be deleted.
DELETE FROM users
WHERE  user_id = 11;                    -- Expected result: DELETE 1

COMMIT;


-- EXAMPLE 2: DECOMMISSION A GENERATION UNIT (4 tables)
-- Unit 7 (WND-HAM-0002) is beyond repair and is removed from the system.
-- Its readings, maintenance logs and alerts must go first.
BEGIN;

-- 2a. Readings (weak entity; identified by unit_id + reading_time).
DELETE FROM energy_reading
WHERE  unit_id = 7;                     -- Expected result: DELETE 2

-- 2b. Maintenance history of the unit.
DELETE FROM maintenance_log
WHERE  unit_id = 7;                     -- Expected result: DELETE 2

-- 2c. Alerts of the unit.
DELETE FROM system_alert
WHERE  unit_id = 7;                     -- Expected result: DELETE 1

-- 2d. The unit itself (nothing references it anymore).
DELETE FROM generation_unit
WHERE  unit_id = 7;                     -- Expected result: DELETE 1

COMMIT;



-- EXAMPLE 3: DELETE SINGLE ROWS FROM "LEAF" TABLES
-- Rows that no other table references can be deleted directly.

BEGIN;

-- 3a. Remove an old alert, but only if it has already been resolved.
DELETE FROM system_alert
WHERE  alert_id = 4
  AND  is_resolved = TRUE;              -- Expected result: DELETE 1

-- 3b. Remove one reading using BOTH parts of the composite primary key.
DELETE FROM energy_reading
WHERE  unit_id = 2
  AND  reading_time = '2026-06-15 08:00:00';   -- Expected result: DELETE 1

COMMIT;



-- EXAMPLE 4: DELETE AN EMPTY SITE (energy_site)
-- Site 6 (Old Valley Pilot Plant) is decommissioned and has no generation
-- units, so no child rows block the delete. The extra status condition
-- prevents deleting a site that is still in operation by mistake.

DELETE FROM energy_site
WHERE  site_id = 6
  AND  status = 'Decommissioned';       -- Expected result: DELETE 1



-- EXAMPLES OF DELETES THAT POSTGRESQL CORRECTLY REJECTS
-- (left commented out; remove the leading "--" to try one)
-- Expected error for each: ERROR: update or delete on table "..." violates
-- foreign key constraint "..." on table "..."  (SQLSTATE 23503)

-- DELETE FROM user_group     WHERE group_id = 4;   -- still has customers
-- DELETE FROM users          WHERE user_id  = 2;   -- still owns energy sites
-- DELETE FROM energy_site    WHERE site_id  = 4;   -- still has generation units
-- DELETE FROM generation_unit WHERE unit_id = 6;   -- still has readings, logs and alerts
