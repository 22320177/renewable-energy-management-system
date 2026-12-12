BEGIN;

UPDATE users
SET    email    = 'james.carter@renewgrid.example',
       phone_no = '+1-555-0155'
WHERE  user_id = 5;


UPDATE users
SET    phone_no = '+81-3-5550-0110'
WHERE  user_id = 10
  AND  phone_no IS NULL;

UPDATE energy_site
SET    status = 'Under Maintenance'
WHERE  site_id = 4
  AND  status = 'Active';

UPDATE generation_unit
SET    rated_power_kw = 525.00
WHERE  unit_id = 2
  AND  source_type = 'Solar';

UPDATE maintenance_log
SET    work_status = 'Completed',
       cost_usd    = 110.00
WHERE  log_id = 6
  AND  work_status = 'Pending';

UPDATE maintenance_log
SET    work_status = 'Completed'
WHERE  log_id = 3
  AND  work_status = 'In Progress';

UPDATE system_alert
SET    is_resolved = TRUE
WHERE  alert_id = 5
  AND  is_resolved = FALSE;

UPDATE energy_bill
SET    payment_status = 'Paid'
WHERE  bill_id = 3
  AND  payment_status = 'Unpaid';

UPDATE energy_bill
SET    rate_per_kwh = 0.1250
WHERE  customer_id   = 10
  AND  billing_month = '2026-06-01'
  AND  payment_status = 'Unpaid';

COMMIT;
SELECT user_id, email, phone_no FROM users WHERE user_id IN (5, 10) ORDER BY user_id;
