BEGIN;

UPDATE users SET password_hash = '$2a$10$M4QQdgAgdFbehnHeiXIv1uO7NnTJRdtbQIQxoBnNwweZDyosZytT2'
WHERE  group_id = (SELECT group_id FROM user_group WHERE group_name = 'Administrator');

UPDATE users SET password_hash = '$2a$10$TEvw4gnV/cdoTGnLZx9rZOlhJf2iqcX7/4GuSPkOAz0THvccvu1mS'
WHERE  group_id = (SELECT group_id FROM user_group WHERE group_name = 'Site Owner');

UPDATE users SET password_hash = '$2a$10$JYjcryGP2EgloEE4.YMdvep4/MnE2yoV0Head0I2tFOlstyMigo4C'
WHERE  group_id = (SELECT group_id FROM user_group WHERE group_name = 'Technician');

UPDATE users SET password_hash = '$2a$10$k1i76YYtbI1TRy6CH242HeRlHr1uUAIPz45lfr9YXUYROZxiRaCzO'
WHERE  group_id = (SELECT group_id FROM user_group WHERE group_name = 'Customer');

GRANT USAGE ON SCHEMA public TO anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON
    user_group, users, energy_site, generation_unit,
    energy_reading, maintenance_log, system_alert, energy_bill
TO anon;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon;

GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon;

ALTER TABLE user_group      ENABLE ROW LEVEL SECURITY;
ALTER TABLE users           ENABLE ROW LEVEL SECURITY;
ALTER TABLE energy_site     ENABLE ROW LEVEL SECURITY;
ALTER TABLE generation_unit ENABLE ROW LEVEL SECURITY;
ALTER TABLE energy_reading  ENABLE ROW LEVEL SECURITY;
ALTER TABLE maintenance_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_alert    ENABLE ROW LEVEL SECURITY;
ALTER TABLE energy_bill     ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS interface_access ON user_group;
DROP POLICY IF EXISTS interface_access ON users;
DROP POLICY IF EXISTS interface_access ON energy_site;
DROP POLICY IF EXISTS interface_access ON generation_unit;
DROP POLICY IF EXISTS interface_access ON energy_reading;
DROP POLICY IF EXISTS interface_access ON maintenance_log;
DROP POLICY IF EXISTS interface_access ON system_alert;
DROP POLICY IF EXISTS interface_access ON energy_bill;

CREATE POLICY interface_access ON user_group      FOR ALL TO anon USING (true) WITH CHECK (true);
CREATE POLICY interface_access ON users           FOR ALL TO anon USING (true) WITH CHECK (true);
CREATE POLICY interface_access ON energy_site     FOR ALL TO anon USING (true) WITH CHECK (true);
CREATE POLICY interface_access ON generation_unit FOR ALL TO anon USING (true) WITH CHECK (true);
CREATE POLICY interface_access ON energy_reading  FOR ALL TO anon USING (true) WITH CHECK (true);
CREATE POLICY interface_access ON maintenance_log FOR ALL TO anon USING (true) WITH CHECK (true);
CREATE POLICY interface_access ON system_alert    FOR ALL TO anon USING (true) WITH CHECK (true);
CREATE POLICY interface_access ON energy_bill     FOR ALL TO anon USING (true) WITH CHECK (true);

COMMIT;

SELECT u.username, g.group_name, LEFT(u.password_hash, 7) AS hash_start, LENGTH(u.password_hash) AS hash_length
FROM   users u JOIN user_group g ON g.group_id = u.group_id
ORDER  BY u.user_id;
