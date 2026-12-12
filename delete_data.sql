
BEGIN;
DELETE FROM energy_bill WHERE customer_id = 8;     
SELECT COUNT(*) AS bills_left_inside_transaction   
FROM   energy_bill WHERE customer_id = 8;
ROLLBACK;                                          
BEGIN;

DELETE FROM energy_bill
WHERE  customer_id = 11;                
DELETE FROM users
WHERE  user_id = 11;                 
COMMIT;

BEGIN;

DELETE FROM energy_reading
WHERE  unit_id = 7;                     -- Expected result: DELETE 2

DELETE FROM maintenance_log
WHERE  unit_id = 7;                     -- Expected result: DELETE 2

DELETE FROM system_alert
WHERE  unit_id = 7;                     -- Expected result: DELETE 1

DELETE FROM generation_unit
WHERE  unit_id = 7;                     -- Expected result: DELETE 1

COMMIT;


BEGIN;

DELETE FROM system_alert
WHERE  alert_id = 4
  AND  is_resolved = TRUE;              

DELETE FROM energy_reading
WHERE  unit_id = 2
  AND  reading_time = '2026-06-15 08:00:00';   

COMMIT;


DELETE FROM energy_site
WHERE  site_id = 6
  AND  status = 'Decommissioned'; 
