create or replace view public.v_site_overview
with (security_invoker = true) as
select s.site_id, s.site_name, s.city, s.status,
       u.username as owner,
       count(gu.unit_id) as units,
       coalesce(sum(gu.rated_power_kw), 0) as total_rated_kw
from energy_site s
join users u on u.user_id = s.owner_id
left join generation_unit gu on gu.site_id = s.site_id
group by s.site_id, s.site_name, s.city, s.status, u.username;
