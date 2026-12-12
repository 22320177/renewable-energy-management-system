/* Seed data for the Sunfield Renewable Energy Management System.
 * Every table is a plain array of objects using the exact ERD column names.
 * No derived values are stored: site capacity, reading CO2 and bill net
 * payable are always calculated in db.js at read time.
 */
(function () {
  'use strict';

  // Demo-only password hash. Deliberately not cryptography: the login compares
  // against a stored hash instead of a plain password.
  function demoHash(password) {
    var h = 0x811c9dc5;
    var text = 'sunfield:' + String(password);
    for (var i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return 'rms1$' + (h >>> 0).toString(16).padStart(8, '0');
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function pad(n) { return String(n).padStart(2, '0'); }
  function isoDate(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function isoDateTime(d, hh, mm) {
    return isoDate(d) + 'T' + pad(hh) + ':' + pad(mm);
  }
  function monthKey(offset, base) {
    var d = new Date(base.getFullYear(), base.getMonth() + offset, 1);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1);
  }
  function round(value, digits) {
    var f = Math.pow(10, digits == null ? 1 : digits);
    return Math.round(value * f) / f;
  }

  function build() {
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var rnd = mulberry32(20261211);

    function daysAgo(n) {
      var d = new Date(today);
      d.setDate(d.getDate() - n);
      return d;
    }

    // 01 — user_group
    var user_group = [
      { group_id: 1, group_name: 'admin', access_level: 'admin',
        description: 'Full access to every table, including users and groups.' },
      { group_id: 2, group_name: 'technician', access_level: 'technician',
        description: 'Field operations: units, readings, maintenance and alerts.' },
      { group_id: 3, group_name: 'customer', access_level: 'customer',
        description: 'Read-only access to their own sites, readings, bills and alerts.' }
    ];

    // 02 — users. password_hash is generated from the demo password below.
    var passwordFor = { admin: 'sun-admin', technician: 'sun-tech', customer: 'sun-cust' };
    var userRows = [
      [1, 'apetrou', 'Andreas', 'Petrou', 'andreas.petrou@sunfield.cy', '+357 22 445 118', 1, '2023-02-14T09:00'],
      [2, 'shadjicosta', 'Sofia', 'Hadjicosta', 'sofia.hadjicosta@sunfield.cy', '+357 99 672 041', 1, '2023-03-02T10:20'],
      [3, 'mkyriakou', 'Marinos', 'Kyriakou', 'marinos.kyriakou@sunfield.cy', '+357 97 318 552', 2, '2023-06-19T08:40'],
      [4, 'dozturk', 'Derya', 'Öztürk', 'derya.ozturk@sunfield.cy', '+357 96 204 873', 2, '2024-01-08T11:10'],
      [5, 'csavva', 'Christos', 'Savva', 'christos.savva@sunfield.cy', '+357 99 551 620', 2, '2024-04-22T09:35'],
      [6, 'marslan', 'Melis', 'Arslan', 'melis.arslan@levantebayhotels.com', '+357 533 840 221', 3, '2023-05-11T14:05'],
      [7, 'pdemetriou', 'Paul', 'Demetriou', 'paul.demetriou@kourionestates.com', '+357 99 402 776', 3, '2023-09-27T16:15'],
      [8, 'akilic', 'Ayşe', 'Kılıç', 'ayse.kilic@eumedu.edu.tr', '+357 542 118 903', 3, '2024-02-19T12:30']
    ];
    var users = userRows.map(function (r) {
      var level = user_group.find(function (g) { return g.group_id === r[6]; }).access_level;
      return {
        user_id: r[0], username: r[1], password_hash: demoHash(passwordFor[level]),
        email: r[4], first_name: r[2], last_name: r[3], phone_no: r[5],
        created_at: r[7], group_id: r[6] // FK: users.group_id → user_group
      };
    });

    // 03 — energy_site. total_capacity_kw is intentionally absent (derived).
    var energy_site = [
      { site_id: 1, site_name: 'Kyrenia Ridge Solar', install_date: '2023-05-18',
        city: 'Kyrenia', gps_coords: '35.3364, 33.3192', status: 'active',
        owner_user_id: 6 }, // FK: energy_site.owner_user_id → users
      { site_id: 2, site_name: 'Nicosia South Rooftop', install_date: '2022-09-02',
        city: 'Nicosia', gps_coords: '35.1199, 33.3417', status: 'active',
        owner_user_id: 8 },
      { site_id: 3, site_name: 'Famagusta Wind Cluster', install_date: '2024-02-11',
        city: 'Famagusta', gps_coords: '35.1254, 33.9415', status: 'degraded',
        owner_user_id: 1 },
      { site_id: 4, site_name: 'Limassol Coastal Array', install_date: '2021-11-27',
        city: 'Limassol', gps_coords: '34.6752, 33.0431', status: 'active',
        owner_user_id: 7 },
      { site_id: 5, site_name: 'Troodos Hydro Intake', install_date: '2020-06-09',
        city: 'Pedoulas', gps_coords: '34.9686, 32.8430', status: 'maintenance',
        owner_user_id: 2 },
      { site_id: 6, site_name: 'Larnaca Salt Lake Solar', install_date: '2023-08-22',
        city: 'Larnaca', gps_coords: '34.9037, 33.6228', status: 'active',
        owner_user_id: 8 }
    ];

    // 04 — generation_unit. Every site above owns at least one unit.
    var generation_unit = [
      { unit_id: 1, source_type: 'solar', rated_power_kw: 92.5, serial_number: 'SF-PV-2305-1184', install_year: 2023, site_id: 1 },
      { unit_id: 2, source_type: 'solar', rated_power_kw: 88.0, serial_number: 'SF-PV-2305-1185', install_year: 2023, site_id: 1 },
      { unit_id: 3, source_type: 'solar', rated_power_kw: 64.0, serial_number: 'SF-PV-2209-0741', install_year: 2022, site_id: 2 },
      { unit_id: 4, source_type: 'solar', rated_power_kw: 58.5, serial_number: 'SF-PV-2209-0742', install_year: 2022, site_id: 2 },
      { unit_id: 5, source_type: 'wind', rated_power_kw: 250.0, serial_number: 'SF-WT-2401-0302', install_year: 2024, site_id: 3 },
      { unit_id: 6, source_type: 'wind', rated_power_kw: 250.0, serial_number: 'SF-WT-2401-0303', install_year: 2024, site_id: 3 },
      { unit_id: 7, source_type: 'wind', rated_power_kw: 180.0, serial_number: 'SF-WT-2401-0304', install_year: 2024, site_id: 3 },
      { unit_id: 8, source_type: 'solar', rated_power_kw: 110.0, serial_number: 'SF-PV-2111-0520', install_year: 2021, site_id: 4 },
      { unit_id: 9, source_type: 'solar', rated_power_kw: 96.0, serial_number: 'SF-PV-2111-0521', install_year: 2021, site_id: 4 },
      { unit_id: 10, source_type: 'wind', rated_power_kw: 75.0, serial_number: 'SF-WT-2111-0309', install_year: 2021, site_id: 4 },
      { unit_id: 11, source_type: 'hydro', rated_power_kw: 145.0, serial_number: 'SF-HY-2005-0107', install_year: 2020, site_id: 5 },
      { unit_id: 12, source_type: 'hydro', rated_power_kw: 60.0, serial_number: 'SF-HY-2005-0108', install_year: 2020, site_id: 5 },
      { unit_id: 13, source_type: 'solar', rated_power_kw: 105.0, serial_number: 'SF-PV-2308-0955', install_year: 2023, site_id: 6 },
      { unit_id: 14, source_type: 'solar', rated_power_kw: 128.0, serial_number: 'SF-PV-2308-0956', install_year: 2023, site_id: 6 }
    ];

    // Five weeks of daily weather, shared by all units so a cloudy day is
    // visible across the whole solar fleet rather than one panel at a time.
    var weather = [];
    for (var off = 29; off >= 0; off--) {
      var wd = daysAgo(off);
      var roll = rnd();
      weather.push({
        date: wd,
        key: isoDate(wd),
        cloud: roll < 0.14 ? 0.36 : roll < 0.29 ? 0.62 : 1,
        wind: 0.38 + rnd() * 1.28,
        temp: 15.2 + 3.8 * Math.sin(off / 3.6) + rnd() * 2.4
      });
    }
    var weatherByDate = {};
    weather.forEach(function (w) { weatherByDate[w.key] = w; });
    var sitesById = {};
    energy_site.forEach(function (s) { sitesById[s.site_id] = s; });

    // 05 — energy_reading (weak entity). Composite PK: unit_id + reading_time.
    var energy_reading = [];
    var faultDays = { 5: true, 6: true }; // turbine SF-WT-2401-0304 went quiet
    weather.forEach(function (w) {
      var season = 0.78 + 0.26 * Math.cos(((w.date.getMonth() - 5) * Math.PI) / 6);
      generation_unit.forEach(function (u) {
        var site = sitesById[u.site_id];
        var generated;
        var exportFraction;
        if (u.source_type === 'solar') {
          generated = u.rated_power_kw * 6.0 * season * w.cloud * (0.92 + rnd() * 0.16);
          exportFraction = 0.58 + rnd() * 0.2;
        } else if (u.source_type === 'wind') {
          generated = u.rated_power_kw * 24 * 0.31 * w.wind * (0.85 + rnd() * 0.3);
          exportFraction = 0.81 + rnd() * 0.1;
        } else {
          generated = u.rated_power_kw * 24 * 0.42 * (0.95 + rnd() * 0.1);
          exportFraction = 0.7 + rnd() * 0.12;
        }
        var dateOffset = Math.round((today - w.date) / 86400000);
        if (u.unit_id === 7 && faultDays[dateOffset]) { generated = 0; }
        var exported = generated * exportFraction;
        var coastal = site.city === 'Kyrenia' || site.city === 'Limassol' || site.city === 'Larnaca';
        energy_reading.push({
          unit_id: u.unit_id, // PK part + FK: energy_reading.unit_id → generation_unit
          reading_time: isoDateTime(w.date, 12, 0), // PK discriminator
          generated_kwh: round(generated, 1),
          exported_kwh: round(Math.min(exported, generated), 1),
          temperature_c: round(w.temp + (coastal ? -0.6 : 1.2) + rnd() * 0.9, 1)
        });
      });
    });

    // 06 — maintenance_log
    var maintenance_log = [
      { log_id: 1, service_date: isoDate(daysAgo(23)), cost_usd: 480.0,
        issue_notes: 'Replaced inverter fuse, panel string 3 was reading low.', work_status: 'completed',
        unit_id: 1, performed_by: 3 }, // FKs: unit_id → generation_unit, performed_by → users
      { log_id: 2, service_date: isoDate(daysAgo(15)), cost_usd: 1250.0,
        issue_notes: 'Gearbox oil change and blade bolt torque check.', work_status: 'completed',
        unit_id: 5, performed_by: 4 },
      { log_id: 3, service_date: isoDate(daysAgo(3)), cost_usd: 0,
        issue_notes: 'Turbine offline. Waiting on a replacement yaw motor; parts due Friday.', work_status: 'in_progress',
        unit_id: 7, performed_by: 4 },
      { log_id: 4, service_date: isoDate(daysAgo(42)), cost_usd: 210.0,
        issue_notes: 'Cleaned soiling from row 4; replaced one connector clip.', work_status: 'completed',
        unit_id: 3, performed_by: 5 },
      { log_id: 5, service_date: isoDate(daysAgo(88)), cost_usd: 860.0,
        issue_notes: 'Repacked the penstock valve; slight seepage at the lower flange.', work_status: 'completed',
        unit_id: 11, performed_by: 3 },
      { log_id: 6, service_date: isoDate(daysAgo(9)), cost_usd: 150.0,
        issue_notes: 'Quarterly string inspection. No faults found.', work_status: 'completed',
        unit_id: 13, performed_by: 5 },
      { log_id: 7, service_date: isoDate(daysAgo(36)), cost_usd: 340.0,
        issue_notes: 'Anemometer calibration had drifted 6%; recalibrated on site.', work_status: 'completed',
        unit_id: 6, performed_by: 4 },
      { log_id: 8, service_date: isoDate(daysAgo(1)), cost_usd: 0,
        issue_notes: 'Panel wash scheduled; scaffolding access was blocked at 08:00.', work_status: 'scheduled',
        unit_id: 9, performed_by: 3 },
      { log_id: 9, service_date: isoDate(daysAgo(51)), cost_usd: 95.0,
        issue_notes: 'Replaced a damaged MC4 connector on string 2.', work_status: 'completed',
        unit_id: 2, performed_by: 5 },
      { log_id: 10, service_date: isoDate(daysAgo(11)), cost_usd: 620.0,
        issue_notes: 'Inverter 2 cooling fan noisy; fan assembly replaced under warranty.', work_status: 'completed',
        unit_id: 14, performed_by: 3 }
    ];

    // 07 — system_alert
    var system_alert = [
      { alert_id: 1, severity: 'critical',
        alert_message: 'Turbine went quiet at 14:20 — no output for 31 hours.',
        triggered_at: isoDateTime(daysAgo(5), 14, 20), is_resolved: false, unit_id: 7 },
      { alert_id: 2, severity: 'high',
        alert_message: 'Yaw motor current above limit during north-westerly shift.',
        triggered_at: isoDateTime(daysAgo(3), 9, 5), is_resolved: false, unit_id: 7 },
      { alert_id: 3, severity: 'medium',
        alert_message: 'String 2 voltage 11% below expected at midday.',
        triggered_at: isoDateTime(daysAgo(2), 11, 40), is_resolved: false, unit_id: 9 },
      { alert_id: 4, severity: 'low',
        alert_message: 'Inverter derating in afternoon heat; output capped at 92%.',
        triggered_at: isoDateTime(daysAgo(20), 15, 10), is_resolved: true, unit_id: 3 },
      { alert_id: 5, severity: 'high',
        alert_message: 'Grid frequency excursion tripped the inverter at 08:18.',
        triggered_at: isoDateTime(daysAgo(8), 8, 18), is_resolved: true, unit_id: 5 },
      { alert_id: 6, severity: 'critical',
        alert_message: 'Penstock pressure drop — flow below minimum for 12 minutes.',
        triggered_at: isoDateTime(daysAgo(58), 6, 42), is_resolved: true, unit_id: 11 },
      { alert_id: 7, severity: 'medium',
        alert_message: 'Cooling fan vibration 18% above baseline.',
        triggered_at: isoDateTime(daysAgo(13), 13, 12), is_resolved: false, unit_id: 14 },
      { alert_id: 8, severity: 'low',
        alert_message: 'Comms gateway missed two polling windows overnight.',
        triggered_at: isoDateTime(daysAgo(1), 22, 5), is_resolved: false, unit_id: 1 }
    ];

    // 08 — energy_bill. net_payable_usd is derived in db.js from the bill and
    // the exported readings on the customer's sites for that billing month.
    var energy_bill = [
      { bill_id: 1, billing_month: monthKey(-2, today), rate_per_kwh: 0.284, consumed_kwh: 18420, payment_status: 'paid', user_id: 6 },
      { bill_id: 2, billing_month: monthKey(-1, today), rate_per_kwh: 0.286, consumed_kwh: 17860, payment_status: 'pending', user_id: 6 },
      { bill_id: 3, billing_month: monthKey(0, today), rate_per_kwh: 0.286, consumed_kwh: 8940, payment_status: 'pending', user_id: 6 },
      { bill_id: 4, billing_month: monthKey(-2, today), rate_per_kwh: 0.301, consumed_kwh: 9620, payment_status: 'paid', user_id: 7 },
      { bill_id: 5, billing_month: monthKey(-1, today), rate_per_kwh: 0.301, consumed_kwh: 9880, payment_status: 'overdue', user_id: 7 },
      { bill_id: 6, billing_month: monthKey(-2, today), rate_per_kwh: 0.278, consumed_kwh: 20750, payment_status: 'paid', user_id: 8 },
      { bill_id: 7, billing_month: monthKey(-1, today), rate_per_kwh: 0.278, consumed_kwh: 21340, payment_status: 'pending', user_id: 8 },
      { bill_id: 8, billing_month: monthKey(0, today), rate_per_kwh: 0.278, consumed_kwh: 10120, payment_status: 'pending', user_id: 8 },
      { bill_id: 9, billing_month: monthKey(-1, today), rate_per_kwh: 0.292, consumed_kwh: 540, payment_status: 'pending', user_id: 3 },
      { bill_id: 10, billing_month: monthKey(-1, today), rate_per_kwh: 0.292, consumed_kwh: 490, payment_status: 'paid', user_id: 5 }
    ];

    return {
      tables: {
        user_group: user_group,
        users: users,
        energy_site: energy_site,
        generation_unit: generation_unit,
        energy_reading: energy_reading,
        maintenance_log: maintenance_log,
        system_alert: system_alert,
        energy_bill: energy_bill
      },
      meta: {
        seededAt: now.toISOString(),
        updatedAt: now.toISOString(),
        schemaVersion: 1
      }
    };
  }

  window.SEED = { build: build, demoHash: demoHash };
})();
