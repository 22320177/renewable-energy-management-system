/* Schema reference — read-only ERD summary for the course demo. */
(function () {
  'use strict';

  window.Pages = window.Pages || {};

  var TABLES = [
    {
      num: '01', name: 'user_group', tag: 'strong entity',
      columns: [
        ['group_id', 'PK', 'INT', 'Identity surrogate key'],
        ['group_name', '—', 'VARCHAR(50)', 'Unique name: Administrator, Site Owner, Technician, Customer'],
        ['access_level', '—', 'INT', '1–5 check: 5 administrator, 3 technician, 1 customer'],
        ['description', '—', 'TEXT', 'Plain-language purpose of the group']
      ],
      pk: 'PRIMARY KEY (group_id)'
    },
    {
      num: '02', name: 'users', tag: 'strong entity',
      columns: [
        ['user_id', 'PK', 'INT', 'Identity surrogate key'],
        ['group_id', 'FK', 'INT', '→ user_group.group_id, exactly one group'],
        ['username', '—', 'VARCHAR(50)', 'Unique login name, at least 3 characters'],
        ['password_hash', '—', 'VARCHAR(255)', 'sha256$salt$hash — salted SHA-256, never plain text'],
        ['email', '—', 'VARCHAR(100)', 'Unique contact address (format checked)'],
        ['first_name', '—', 'VARCHAR(50)', 'Given name'],
        ['last_name', '—', 'VARCHAR(50)', 'Family name'],
        ['phone_no', '—', 'VARCHAR(20)', 'Contact number, 7–20 digits, spaces, +, ( ) or -'],
        ['created_at', '—', 'TIMESTAMP', 'Account creation timestamp, defaults to now']
      ],
      pk: 'PRIMARY KEY (user_id)'
    },
    {
      num: '03', name: 'energy_site', tag: 'strong entity',
      columns: [
        ['site_id', 'PK', 'INT', 'Identity surrogate key'],
        ['owner_id', 'FK', 'INT', '→ users.user_id, exactly one owner'],
        ['site_name', '—', 'VARCHAR(100)', 'Display name'],
        ['install_date', '—', 'DATE', 'Commissioning date'],
        ['city', '—', 'VARCHAR(80)', 'City or locality'],
        ['gps_coords', '—', 'VARCHAR(40)', 'Latitude, longitude (regex checked)'],
        ['status', '—', 'VARCHAR(20)', 'Active / Inactive / Under Maintenance / Decommissioned'],
        ['total_capacity_kw', 'derived', 'DECIMAL', 'SUM of its units’ rated_power_kw — never stored']
      ],
      pk: 'PRIMARY KEY (site_id)'
    },
    {
      num: '04', name: 'generation_unit', tag: 'strong entity',
      columns: [
        ['unit_id', 'PK', 'INT', 'Identity surrogate key'],
        ['site_id', 'FK', 'INT', '→ energy_site.site_id, exactly one site'],
        ['source_type', '—', 'VARCHAR(30)', 'Solar / Wind / Hydro / Geothermal / Biomass'],
        ['rated_power_kw', '—', 'DECIMAL(10,2)', 'Nameplate rating, greater than zero'],
        ['serial_number', '—', 'VARCHAR(50)', 'Unique equipment serial'],
        ['install_year', '—', 'INT', 'Year installed, 1990–2100']
      ],
      pk: 'PRIMARY KEY (unit_id)'
    },
    {
      num: '05', name: 'energy_reading', tag: 'weak entity', weak: true,
      columns: [
        ['unit_id', 'PK, FK', 'INT', '→ generation_unit.unit_id; part of PK'],
        ['reading_time', 'PK', 'TIMESTAMP', 'Discriminator, part of composite PK'],
        ['generated_kwh', '—', 'DECIMAL(10,3)', 'Energy generated in the interval'],
        ['exported_kwh', '—', 'DECIMAL(10,3)', 'Energy sent to the grid; ≤ generated_kwh'],
        ['temperature_c', '—', 'DECIMAL(5,2)', 'Ambient temperature, −60 to 150 °C'],
        ['co2_saved_kg', 'derived', 'DECIMAL', 'generated_kwh × 0.42 — never stored']
      ],
      pk: 'PRIMARY KEY (unit_id, reading_time)',
      note: 'Identified by its owner unit through unit_reading. No reading_id exists.'
    },
    {
      num: '06', name: 'maintenance_log', tag: 'strong entity',
      columns: [
        ['log_id', 'PK', 'INT', 'Identity surrogate key'],
        ['technician_id', 'FK', 'INT', '→ users.user_id'],
        ['unit_id', 'FK', 'INT', '→ generation_unit.unit_id'],
        ['service_date', '—', 'DATE', 'Date work was carried out'],
        ['cost_usd', '—', 'DECIMAL(10,2)', 'Labour and parts, in USD; zero or more'],
        ['issue_notes', '—', 'TEXT', 'What was wrong and what was done'],
        ['work_status', '—', 'VARCHAR(20)', 'Pending / In Progress / Completed / Cancelled']
      ],
      pk: 'PRIMARY KEY (log_id)'
    },
    {
      num: '07', name: 'system_alert', tag: 'strong entity',
      columns: [
        ['alert_id', 'PK', 'INT', 'Identity surrogate key'],
        ['unit_id', 'FK', 'INT', '→ generation_unit.unit_id'],
        ['severity', '—', 'VARCHAR(10)', 'Low / Medium / High / Critical'],
        ['alert_message', '—', 'TEXT', 'Human-readable event description'],
        ['triggered_at', '—', 'TIMESTAMP', 'When the signal fired; defaults to now'],
        ['is_resolved', '—', 'BOOLEAN', 'Toggled by Resolve / Reopen; defaults to false']
      ],
      pk: 'PRIMARY KEY (alert_id)'
    },
    {
      num: '08', name: 'energy_bill', tag: 'strong entity',
      columns: [
        ['bill_id', 'PK', 'INT', 'Identity surrogate key'],
        ['customer_id', 'FK', 'INT', '→ users.user_id'],
        ['billing_month', '—', 'DATE', 'First day of the billing month; unique per customer'],
        ['rate_per_kwh', '—', 'DECIMAL(8,4)', 'USD per kWh; zero or more'],
        ['consumed_kwh', '—', 'DECIMAL(10,2)', 'Grid consumption for the month; zero or more'],
        ['payment_status', '—', 'VARCHAR(20)', 'Unpaid / Paid / Overdue / Partially Paid'],
        ['net_payable_usd', 'derived', 'DECIMAL', 'consumed × rate − export credit — never stored']
      ],
      pk: 'PRIMARY KEY (bill_id)'
    }
  ];

  var RELATIONSHIPS = [
    ['user_group', 'users', '1 — 0..*', 'users.group_id', 'Every user belongs to exactly one group; a group may be empty.'],
    ['users', 'energy_site', '1 — 0..*', 'energy_site.owner_id', 'Every site has exactly one owner; a user may own no sites.'],
    ['energy_site', 'generation_unit', '1 — 1..*', 'generation_unit.site_id', 'Every site has at least one unit; every unit has exactly one site.'],
    ['generation_unit', 'energy_reading', '1 — 0..*', 'energy_reading.unit_id', 'Identifying relationship unit_reading. Readings are existence-dependent.'],
    ['generation_unit', 'maintenance_log', '1 — 0..*', 'maintenance_log.unit_id', 'A unit may have no logs; every log names one unit.'],
    ['generation_unit', 'system_alert', '1 — 0..*', 'system_alert.unit_id', 'A unit may trigger no alerts, or many.'],
    ['users', 'maintenance_log', '1 — 0..*', 'maintenance_log.technician_id', 'Every log names the technician assigned to the work.'],
    ['users', 'energy_bill', '1 — 0..*', 'energy_bill.customer_id', 'Every bill is issued to exactly one customer.']
  ];

  function tableCard(table) {
    var rows = table.columns.map(function (column) {
      var key = column[1];
      var keyHtml = key === '—' ? '' :
        key.split(', ').map(function (part) {
          var cls = part === 'PK' ? 'key key--pk' : part === 'FK' ? 'key key--fk' : 'key key--derived';
          return '<span class="' + cls + '">' + part + '</span>';
        }).join(' ');
      return '<tr class="' + (key === 'derived' ? 'is-derived' : '') + '">' +
        '<td class="mono">' + column[0] + '</td>' +
        '<td>' + keyHtml + '</td>' +
        '<td class="mono cell-note">' + column[2] + '</td>' +
        '<td class="schema-note">' + column[3] + '</td></tr>';
    }).join('');
    return '<article class="schema-table' + (table.weak ? ' schema-table--weak' : '') + '">' +
      '<header class="schema-table__head"><span class="schema-table__num">' + table.num + '</span>' +
        '<h2 class="mono">' + table.name + '</h2>' +
        '<span class="tag tag--' + (table.weak ? 'warn' : 'neutral') + '">' + table.tag + '</span></header>' +
      '<table><caption class="sr-only">Columns of ' + table.name + '</caption>' +
        '<thead><tr><th scope="col">Column</th><th scope="col">Key</th><th scope="col">Type</th><th scope="col">Notes</th></tr></thead>' +
        '<tbody>' + rows + '</tbody></table>' +
      '<footer class="schema-table__foot"><span>' + table.pk + '</span>' +
        (table.note ? '<span>' + table.note + '</span>' : '') + '</footer>' +
    '</article>';
  }

  function render(root) {
    var UI = window.UI;
    var html = UI.pageHead({
      num: '09',
      section: 'Schema',
      title: 'Schema reference',
      description: 'Eight tables, one weak entity, three derived attributes · the shape the console is built on',
      actions: '<a class="btn" href="#/overview">Back to overview</a>'
    });

    html += '<div class="schema-legend">' +
      '<span><span class="key key--pk">PK</span> primary key</span>' +
      '<span><span class="key key--fk">FK</span> foreign key</span>' +
      '<span><span class="key key--derived">derived</span> calculated, never stored</span>' +
      '<span><span class="dot dot--warn"></span> weak entity / identifying relationship</span>' +
    '</div>';

    html += '<div class="schema-grid">' + TABLES.map(tableCard).join('') + '</div>';

    html += '<section class="panel relationships-panel">' +
      '<div class="panel__head"><div><p class="eyebrow">Relationships</p><h2>Cardinalities</h2></div>' +
        '<span class="panel__meta">parent — child</span></div>' +
      '<div class="table-wrap"><table class="table--ledger">' +
        '<caption class="sr-only">Relationships between the eight tables with cardinalities</caption>' +
        '<thead><tr><th scope="col">Parent</th><th scope="col">Child</th><th scope="col">Cardinality</th>' +
        '<th scope="col">Foreign key</th><th scope="col">Participation</th></tr></thead>' +
        '<tbody>' + RELATIONSHIPS.map(function (rel) {
          return '<tr><td class="mono">' + rel[0] + '</td><td class="mono">' + rel[1] + '</td>' +
            '<td><span class="cardinality">' + rel[2] + '</span></td>' +
            '<td class="mono cell-note">' + rel[3] + '</td><td>' + rel[4] + '</td></tr>';
        }).join('') + '</tbody></table></div></section>';

    html += '<div class="schema-notes">' +
      '<section class="panel panel--pad">' +
        '<p class="eyebrow">Special cases</p><h2 class="schema-note-title">Weak entity: energy_reading</h2>' +
        '<p>An energy reading has no independent identity. Its partial key is <span class="mono">reading_time</span>, ' +
        'and it borrows <span class="mono">unit_id</span> from generation_unit to form the composite primary key ' +
        '<span class="mono">(unit_id, reading_time)</span>. The identifying relationship is ' +
        '<span class="mono">unit_reading</span>: deleting the owning unit would orphan the reading, so unit deletion is blocked in the UI. ' +
        'Two readings for the same unit at the same time are rejected by the add form, and exported_kwh cannot exceed generated_kwh.</p>' +
        '<p class="schema-note-callout">In the UI: Readings → pick a unit → the ledger is keyed by unit and timestamp. ' +
        'The form refuses a duplicate composite key.</p>' +
      '</section>' +
      '<section class="panel panel--pad">' +
        '<p class="eyebrow">Computed at read time</p><h2 class="schema-note-title">Derived attributes</h2>' +
        '<dl class="derived-list">' +
          '<div><dt class="mono">energy_site.total_capacity_kw</dt><dd>SUM(generation_unit.rated_power_kw) for the site. ' +
            'Shown with a <span class="calc-mark">calc</span> marker on site tables and detail pages.</dd></div>' +
          '<div><dt class="mono">energy_reading.co2_saved_kg</dt><dd>generated_kwh × 0.42 kg/kWh. ' +
            'The emission factor lives in <span class="mono">db.js</span>, not in a column.</dd></div>' +
          '<div><dt class="mono">energy_bill.net_payable_usd</dt><dd>consumed_kwh × rate_per_kwh − exported kWh × $0.07, floored at zero. ' +
            'The invoice shows the breakdown; no net amount is stored.</dd></div>' +
        '</dl>' +
        '<p class="schema-note-callout">Derived fields are never inputs. The forms do not offer them for editing.</p>' +
      '</section>' +
    '</div>';

    html += '<div class="schema-notes">' +
      '<section class="panel panel--pad">' +
        '<p class="eyebrow">Constraints</p><h2 class="schema-note-title">Checks and unique keys</h2>' +
        '<ul class="derived-list">' +
          '<li><span class="mono">user_group.access_level</span> between 1 and 5.</li>' +
          '<li><span class="mono">energy_site.status</span> Active / Inactive / Under Maintenance / Decommissioned; GPS matches a latitude, longitude pattern.</li>' +
          '<li><span class="mono">generation_unit.source_type</span> Solar / Wind / Hydro / Geothermal / Biomass; <span class="mono">serial_number</span> is unique.</li>' +
          '<li><span class="mono">energy_reading</span> exported ≤ generated, temperature −60 to 150 °C.</li>' +
          '<li><span class="mono">maintenance_log.work_status</span> Pending / In Progress / Completed / Cancelled.</li>' +
          '<li><span class="mono">system_alert.severity</span> Low / Medium / High / Critical.</li>' +
          '<li><span class="mono">energy_bill</span> billing_month is the first day of a month and is unique per customer; payment_status Unpaid / Paid / Overdue / Partially Paid.</li>' +
        '</ul>' +
      '</section>' +
    '</div>';

    html += '<p class="page-footnote">The UI mirrors this dictionary directly: each page’s table is one of these eight tables, ' +
      'with foreign keys resolved by join helpers in db.js rather than copied into the page.</p>';

    root.innerHTML = html;
  }

  window.Pages.schema = {
    title: 'Schema reference',
    render: render
  };
})();
