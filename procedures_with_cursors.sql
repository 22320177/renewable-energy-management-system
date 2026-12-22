-- 004_procedures.sql

-- 1. Create (or update) the procedure
create or replace procedure public.sp_flag_overdue_bills(p_before date)
language sql
as $$
  update energy_bill
  set    payment_status = 'Overdue'
  where  payment_status = 'Unpaid'
    and  billing_month < p_before;
$$;

-- 2. Show what is stored inside the procedure
select pg_get_functiondef('public.sp_flag_overdue_bills(date)'::regprocedure) as procedure_definition;

-- 3. PREVIEW (no changes): the bills the procedure would flag
select bill_id, customer_id, billing_month, payment_status
from   energy_bill
where  payment_status = 'Unpaid'
  and  billing_month < date '2026-07-01'
order  by bill_id;

-- 4. RUN (this permanently updates data)
call public.sp_flag_overdue_bills('2026-07-01');

-- 5. AFTER: every bill and its status
select bill_id, customer_id, billing_month, payment_status
from   energy_bill
order  by bill_id;

-- 6. Summary: bills per status
select payment_status, count(*) as bills
from   energy_bill
group  by payment_status
order  by payment_status;
