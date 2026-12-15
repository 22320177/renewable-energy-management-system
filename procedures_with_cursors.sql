create or replace procedure public.sp_flag_overdue_bills(p_before date)
language sql
as $$
  update energy_bill
  set    payment_status = 'Overdue'
  where  payment_status = 'Unpaid'
    and  billing_month < p_before;
$$;
--call public.sp_flag_overdue_bills('2026-06-01'); to test
