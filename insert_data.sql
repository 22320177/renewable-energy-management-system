-- FILE        : Database/DML/insert_data.sql
-- PROJECT     : CMPE344 Database Management Systems
--               Renewable Energy Management System
-- PART        : DML - INSERT (sample data)
-- DBMS        : PostgreSQL 12+ (also works in the Supabase SQL Editor)
-- RUN AFTER   : create_tables.sql
--
-- WHAT THIS SCRIPT DOES
--   Populates all 8 tables with realistic sample data in PARENT-FIRST
--   order to ensure that all foreign keys point to a valid entry:
--     user_group -> users -> energy_site -> generation_unit
--     -> energy_reading -> maintenance_log -> system_alert -> energy_bill
--
-- REMARKS
--   * The IDs are assigned explicitly for clear readability of the foreign keys.
--   * The password hashes are PLACEHOLDER values only. They are not hashes of
--     any real password.
--   * At the end, the ID counters are incremented so that future inserts without
--     explicit IDs don't clash with the sample IDs.


BEGIN;

-- TABLE 1: user_group (4 groups)

INSERT INTO user_group (group_id, group_name, access_level, description) VALUES
    (1, 'Administrator', 5, 'Full system access: manages users, sites and configuration.'),
    (2, 'Site Owner',    2, 'Owns energy sites and can view their production and alerts.'),
    (3, 'Technician',    3, 'Field staff who maintain and repair generation units.'),
    (4, 'Customer',      1, 'Energy consumers who receive monthly bills.');

-- TABLE 2: users (11 users spread over the 4 groups)
-- group_id values 1-4 exist in user_group (inserted above).

INSERT INTO users
    (user_id, group_id, username, password_hash, email, first_name, last_name, phone_no, created_at)
VALUES
    (1,  1, 'admin_laura', '$2b$12$PLACEHOLDER_HASH_admin_laura_NOT_A_REAL_HASH', 'laura.bennett@renewgrid.example', 'Laura', 'Bennett', '+1-555-0101',    '2024-01-10 09:00:00'),
    (2,  2, 'owner_marco', '$2b$12$PLACEHOLDER_HASH_owner_marco_NOT_A_REAL_HASH', 'marco.rossi@renewgrid.example',   'Marco', 'Rossi',   '+39-06-555-0102', '2024-01-15 10:30:00'),
    (3,  2, 'owner_elena', '$2b$12$PLACEHOLDER_HASH_owner_elena_NOT_A_REAL_HASH', 'elena.garcia@renewgrid.example',  'Elena', 'Garcia',  '+34-91-555-0103', '2024-01-18 11:15:00'),
    (4,  2, 'owner_kemal', '$2b$12$PLACEHOLDER_HASH_owner_kemal_NOT_A_REAL_HASH', 'kemal.aydin@renewgrid.example',   'Kemal', 'Aydin',   '+90-232-555-0104','2024-02-02 08:45:00'),
    (5,  3, 'tech_james',  '$2b$12$PLACEHOLDER_HASH_tech_james_NOT_A_REAL_HASH',  'james.carter@techmail.example',   'James', 'Carter',  '+1-555-0105',     '2024-02-10 07:50:00'),
    (6,  3, 'tech_sofia',  '$2b$12$PLACEHOLDER_HASH_tech_sofia_NOT_A_REAL_HASH',  'sofia.petrova@renewgrid.example', 'Sofia', 'Petrova', '+359-2-555-0106', '2024-02-12 09:20:00'),
    (7,  3, 'tech_omar',   '$2b$12$PLACEHOLDER_HASH_tech_omar_NOT_A_REAL_HASH',   'omar.haddad@renewgrid.example',   'Omar',  'Haddad',  '+971-4-555-0107', '2024-03-01 08:10:00'),
    (8,  4, 'cust_nina',   '$2b$12$PLACEHOLDER_HASH_cust_nina_NOT_A_REAL_HASH',   'nina.schmidt@mailbox.example',    'Nina',  'Schmidt', '+49-40-555-0108', '2024-03-05 14:00:00'),
    (9,  4, 'cust_david',  '$2b$12$PLACEHOLDER_HASH_cust_david_NOT_A_REAL_HASH',  'david.okafor@mailbox.example',    'David', 'Okafor',  '+234-1-555-0109', '2024-03-07 16:35:00'),
    (10, 4, 'cust_mei',    '$2b$12$PLACEHOLDER_HASH_cust_mei_NOT_A_REAL_HASH',    'mei.tanaka@mailbox.example',      'Mei',   'Tanaka',  NULL,              '2024-03-20 12:05:00');  -- phone_no is optional (NULL)

-- User 11 is inserted WITHOUT created_at to show the DEFAULT (CURRENT_TIMESTAMP).
INSERT INTO users
    (user_id, group_id, username, password_hash, email, first_name, last_name, phone_no)
VALUES
    (11, 4, 'cust_lucas', '$2b$12$PLACEHOLDER_HASH_cust_lucas_NOT_A_REAL_HASH', 'lucas.moreau@mailbox.example', 'Lucas', 'Moreau', '+33-1-555-0111');

-- TABLE 3: energy_site (6 sites)
-- owner_id values 2, 3, 4 are site owners in users.
-- One owner owns several sites (1:N): owner 2 -> sites 1,2 ; owner 3 -> sites 3,5 ; owner 4 -> sites 4,6

INSERT INTO energy_site (site_id, owner_id, site_name, install_date, city, gps_coords, status) VALUES
    (1, 2, 'Sunridge Solar Farm',       '2021-04-12', 'Almeria',  '36.8381,-2.4597',    'Active'),
    (2, 2, 'Coastal Wind Park',         '2019-09-03', 'Izmir',    '38.4237,27.1428',    'Active'),
    (3, 3, 'Greenfield Rooftop Solar',  '2022-06-20', 'Lisbon',   '38.7223,-9.1393',    'Active'),
    (4, 4, 'Northwind Wind Farm',       '2018-11-15', 'Hamburg',  '53.5511,9.9937',     'Active'),
    (5, 3, 'Hilltop Hybrid Plant',      '2023-03-08', 'Austin',   '30.2672,-97.7431',   'Active'),
    (6, 4, 'Old Valley Pilot Plant',    '2012-05-20', 'Denver',   '39.7392,-104.9903',  'Decommissioned');

-- TABLE 4: generation_unit (9 units: solar and wind)
-- site_id values 1-5 exist in energy_site. Site 6 has no units (decommissioned).

INSERT INTO generation_unit (unit_id, site_id, source_type, rated_power_kw, serial_number, install_year) VALUES
    (1, 1, 'Solar',  500.00, 'SOL-ALM-0001', 2021),
    (2, 1, 'Solar',  500.00, 'SOL-ALM-0002', 2021),
    (3, 2, 'Wind',  2000.00, 'WND-IZM-0001', 2019),
    (4, 2, 'Wind',  2000.00, 'WND-IZM-0002', 2020),
    (5, 3, 'Solar',   75.50, 'SOL-LIS-0001', 2022),
    (6, 4, 'Wind',  3000.00, 'WND-HAM-0001', 2018),
    (7, 4, 'Wind',  3000.00, 'WND-HAM-0002', 2018),
    (8, 5, 'Solar',  250.00, 'SOL-AUS-0001', 2023),
    (9, 5, 'Wind',  1500.00, 'WND-AUS-0001', 2023);

-- TABLE 5: energy_reading (20 readings)
-- Composite primary key (unit_id, reading_time): the same unit can appear
-- many times, but never twice with the same timestamp.
-- exported_kwh <= generated_kwh in every row (enforced by a CHECK).

INSERT INTO energy_reading (unit_id, reading_time, generated_kwh, exported_kwh, temperature_c) VALUES
    -- Unit 1 (500 kW solar): four readings on 15 June 2026
    (1, '2026-06-15 08:00:00',  118.500,   98.000, 24.50),
    (1, '2026-06-15 10:00:00',  305.250,  280.000, 29.80),
    (1, '2026-06-15 12:00:00',  452.800,  420.500, 34.10),
    (1, '2026-06-15 14:00:00',  431.100,  395.000, 35.20),
    -- Unit 2 (500 kW solar)
    (2, '2026-06-15 08:00:00',  112.300,   95.000, 24.20),
    (2, '2026-06-15 12:00:00',  447.600,  415.000, 33.90),
    -- Unit 3 (2 MW wind)
    (3, '2026-06-15 08:00:00', 1210.750, 1180.000, 19.40),
    (3, '2026-06-15 12:00:00', 1560.400, 1520.000, 22.60),
    (3, '2026-06-15 16:00:00',  980.300,  950.000, 23.10),
    -- Unit 4 (2 MW wind)
    (4, '2026-06-15 08:00:00', 1190.200, 1150.000, 19.10),
    (4, '2026-06-15 12:00:00', 1535.900, 1500.000, 22.30),
    -- Unit 5 (75.5 kW rooftop solar)
    (5, '2026-06-15 10:00:00',   60.200,   45.000, 28.00),
    (5, '2026-06-15 12:00:00',   71.800,   55.500, 32.50),
    -- Unit 6 (3 MW wind): normal output on 14 June, then zero output (fault) on 15 June
    (6, '2026-06-14 08:00:00', 1850.000, 1800.000, 14.20),
    (6, '2026-06-15 08:00:00',    0.000,    0.000, 13.90),
    -- Unit 7 (3 MW wind)
    (7, '2026-06-14 08:00:00', 1790.500, 1750.000, 14.00),
    (7, '2026-06-14 12:00:00', 2010.000, 1970.000, 15.30),
    -- Unit 8 (250 kW solar)
    (8, '2026-06-15 12:00:00',  218.400,  200.000, 36.80),
    -- Unit 9 (1.5 MW wind): temperature sensor missing in the second reading (NULL)
    (9, '2026-06-15 12:00:00',  790.600,  760.000, 31.90),
    (9, '2026-06-15 14:00:00',  820.150,  790.000, NULL);


-- TABLE 6: maintenance_log (9 logs)
-- technician_id values 5, 6, 7 are Technicians in users.
-- unit_id values 1-8 exist in generation_unit.
-- One technician has several logs and one unit has several logs.

INSERT INTO maintenance_log (log_id, technician_id, unit_id, service_date, cost_usd, issue_notes, work_status) VALUES
    (1, 5, 1, '2026-03-10',  350.00, 'Quarterly panel cleaning and inverter inspection.',            'Completed'),
    (2, 6, 3, '2026-04-02', 1250.00, 'Replaced worn gearbox bearing after vibration alert.',         'Completed'),
    (3, 5, 4, '2026-05-18',  780.50, 'Blade pitch sensor recalibration.',                            'In Progress'),
    (4, 7, 6, '2026-06-12', 4200.00, 'Generator overheating; winding replacement required.',         'In Progress'),
    (5, 6, 7, '2026-06-13',  150.00, 'Emergency inspection after vibration alarm on main shaft.',    'Completed'),
    (6, 7, 5, '2026-06-20',   95.00, 'Replace faulty micro-inverter (communication lost).',          'Pending'),
    (7, 5, 8, '2026-06-25',  120.00, 'Routine string-level IV curve test.',                          'Pending'),
    (8, 6, 2, '2026-02-14',  210.00, 'Replaced damaged DC connector.',                               'Completed'),
    (9, 7, 7, '2026-06-14',    0.00, 'Decommissioning assessment: turbine beyond economic repair.',  'Cancelled');


-- TABLE 7: system_alert (8 alerts)
-- One unit can trigger several alerts (unit 6 has two).

INSERT INTO system_alert (alert_id, unit_id, severity, alert_message, triggered_at, is_resolved) VALUES
    (1, 3, 'High',     'Gearbox vibration exceeds 7 mm/s threshold.',        '2026-03-28 14:22:10', TRUE),
    (2, 6, 'Critical', 'Generator winding temperature above 120 C.',         '2026-06-12 03:45:00', FALSE),
    (3, 7, 'High',     'Abnormal vibration detected on main shaft.',         '2026-06-13 07:10:30', FALSE),
    (4, 1, 'Low',      'Inverter efficiency dropped below 96 percent.',      '2026-03-09 11:05:00', TRUE),
    (5, 4, 'Medium',   'Blade pitch sensor reading out of range.',           '2026-05-17 16:40:15', FALSE),
    (6, 5, 'Medium',   'Micro-inverter communication lost.',                 '2026-06-19 09:30:00', FALSE),
    (8, 6, 'High',     'Grid connection fault; unit disconnected.',          '2026-06-12 03:50:20', FALSE);

-- Alert 7 is inserted WITHOUT is_resolved to show the DEFAULT (FALSE).
INSERT INTO system_alert (alert_id, unit_id, severity, alert_message, triggered_at) VALUES
    (7, 8, 'Low', 'Panel soiling level above 5 percent.', '2026-06-22 13:15:00');


-- TABLE 8: energy_bill (9 bills)
-- customer_id values 8, 9, 10, 11 are Customers in users.
-- billing_month is always the 1st day of a month; each customer has at
-- most one bill per month.

INSERT INTO energy_bill (bill_id, customer_id, billing_month, rate_per_kwh, consumed_kwh, payment_status) VALUES
    (1, 8,  '2026-04-01', 0.1450, 412.50, 'Paid'),
    (2, 8,  '2026-05-01', 0.1450, 389.00, 'Paid'),
    (3, 8,  '2026-06-01', 0.1500, 455.75, 'Unpaid'),
    (4, 9,  '2026-05-01', 0.1320, 620.00, 'Overdue'),
    (5, 9,  '2026-06-01', 0.1320, 598.40, 'Unpaid'),
    (6, 10, '2026-05-01', 0.1180, 275.25, 'Paid'),
    (7, 10, '2026-06-01', 0.1180, 301.90, 'Unpaid'),
    (8, 11, '2026-04-01', 0.1600, 150.00, 'Paid'),
    (9, 11, '2026-05-01', 0.1600, 142.80, 'Paid');


-- Move every ID counter past the highest sample ID.
-- Without this, the next insert that omits the ID would start at 1 and
-- fail with a duplicate-key error. (energy_reading has no counter: its
-- key is the composite (unit_id, reading_time).)

SELECT setval(pg_get_serial_sequence('user_group',      'group_id'), (SELECT MAX(group_id) FROM user_group));
SELECT setval(pg_get_serial_sequence('users',           'user_id'),  (SELECT MAX(user_id)  FROM users));
SELECT setval(pg_get_serial_sequence('energy_site',     'site_id'),  (SELECT MAX(site_id)  FROM energy_site));
SELECT setval(pg_get_serial_sequence('generation_unit', 'unit_id'),  (SELECT MAX(unit_id)  FROM generation_unit));
SELECT setval(pg_get_serial_sequence('maintenance_log', 'log_id'),   (SELECT MAX(log_id)   FROM maintenance_log));
SELECT setval(pg_get_serial_sequence('system_alert',    'alert_id'), (SELECT MAX(alert_id) FROM system_alert));
SELECT setval(pg_get_serial_sequence('energy_bill',     'bill_id'),  (SELECT MAX(bill_id)  FROM energy_bill));

COMMIT;
