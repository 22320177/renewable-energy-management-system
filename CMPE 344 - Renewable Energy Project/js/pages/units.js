/* Generation units — filters, detail, create/edit. */
(function () {
  'use strict';

  window.Pages = window.Pages || {};

  var state = { site: 'all', source: 'all', q: '' };
  var SOURCES = [
    { value: 'solar', label: 'Solar' },
    { value: 'wind', label: 'Wind' },
    { value: 'hydro', label: 'Hydro' }
  ];

  function siteOptions(selected) {
    return window.Auth.visibleSites().sort(function (a, b) { return a.site_name.localeCompare(b.site_name); })
      .map(function (site) { return { value: site.site_id, label: site.site_name }; });
  }

  function openForm(opts) {
    var UI = window.UI, DB = window.DB, Auth = window.Auth;
    opts = opts || {};
    if (!Auth.canWrite('units')) return;
    var editing = !!opts.unit;
    var unit = opts.unit || null;
    var defaultSite = opts.siteId || (unit ? unit.site_id : '');

    var modal = UI.modal({
      eyebrow: editing ? 'Edit generation unit' : 'New generation unit',
      title: editing ? unit.serial_number : 'Add a unit to a site',
      description: 'Every unit must belong to exactly one site. Serial numbers are unique in this demo.',
      body: '<form id="unit-form" novalidate><div class="form-grid">' +
        UI.field({ formId: 'uf', label: 'Site', name: 'site_id', type: 'select', required: true, wide: true,
          options: siteOptions(), value: defaultSite, placeholder: 'Choose the parent site…',
          hint: 'FK: generation_unit.site_id → energy_site' }) +
        UI.field({ formId: 'uf', label: 'Source type', name: 'source_type', type: 'select', required: true,
          options: SOURCES, value: unit ? unit.source_type : 'solar' }) +
        UI.field({ formId: 'uf', label: 'Rated power (kW)', name: 'rated_power_kw', type: 'number', required: true,
          min: '0.1', step: '0.1', value: unit ? unit.rated_power_kw : '', placeholder: '92.5' }) +
        UI.field({ formId: 'uf', label: 'Serial number', name: 'serial_number', type: 'text', required: true,
          mono: true, value: unit ? unit.serial_number : '', placeholder: 'SF-PV-2601-0001' }) +
        UI.field({ formId: 'uf', label: 'Install year', name: 'install_year', type: 'number', required: true,
          min: '1990', max: String(new Date().getFullYear() + 1), step: '1',
          value: unit ? unit.install_year : new Date().getFullYear() }) +
      '</div></form>',
      footer: '<button type="button" class="btn" data-cancel>Cancel</button>' +
        '<button type="submit" class="btn btn--primary" form="unit-form">' + (editing ? 'Save changes' : 'Add unit') + '</button>'
    });

    var form = modal.el.querySelector('#unit-form');
    modal.footer.querySelector('[data-cancel]').addEventListener('click', modal.close);

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      UI.clearErrors(form);
      var values = Object.fromEntries(new FormData(form).entries());
      var ok = true;
      if (!values.site_id) { UI.setError(form, 'site_id', 'Choose the site this unit belongs to.'); ok = false; }
      if (!values.source_type) { UI.setError(form, 'source_type', 'Choose a source type.'); ok = false; }
      var power = Number(values.rated_power_kw);
      if (!power || power <= 0) { UI.setError(form, 'rated_power_kw', 'Rated power must be above zero.'); ok = false; }
      var serial = values.serial_number.trim();
      if (!serial) {
        UI.setError(form, 'serial_number', 'Serial number is required.'); ok = false;
      } else {
        var duplicate = DB.getAll('generation_unit').some(function (other) {
          return other.serial_number.toLowerCase() === serial.toLowerCase() &&
            (!editing || other.unit_id !== unit.unit_id);
        });
        if (duplicate) { UI.setError(form, 'serial_number', 'That serial number is already registered.'); ok = false; }
      }
      var year = Number(values.install_year);
      if (!year || year < 1990 || year > new Date().getFullYear() + 1) {
        UI.setError(form, 'install_year', 'Enter a plausible install year.'); ok = false;
      }
      if (editing && Number(values.site_id) !== unit.site_id) {
        var oldSiblings = DB.getAll('generation_unit').filter(function (other) {
          return other.unit_id !== unit.unit_id && other.site_id === unit.site_id;
        });
        if (!oldSiblings.length) {
          UI.setError(form, 'site_id', 'This is the only unit at its current site. Add another unit there before moving it.');
          ok = false;
        }
      }
      if (!ok) { UI.focusFirstError(form); return; }

      var payload = {
        site_id: Number(values.site_id), // FK: generation_unit.site_id → energy_site
        source_type: values.source_type,
        rated_power_kw: power,
        serial_number: serial,
        install_year: year
      };
      if (editing) {
        DB.update('generation_unit', unit.unit_id, payload);
        UI.toast('Unit updated.');
      } else {
        DB.insert('generation_unit', payload);
        UI.toast('Generation unit added.');
      }
      modal.close();
      if (opts.onSaved) opts.onSaved();
      else window.Router.refresh();
    });
  }

  function deleteUnit(unit) {
    var UI = window.UI;
    var children = window.DB.childSummary('generation_unit', unit.unit_id);
    if (children.length) {
      UI.blocked({
        title: 'This unit still has records pointing to it',
        message: '“' + unit.serial_number + '” cannot be deleted while these child records exist.',
        children: children
      });
      return;
    }
    var siblings = window.DB.getAll('generation_unit').filter(function (other) {
      return other.unit_id !== unit.unit_id && other.site_id === unit.site_id;
    });
    if (!siblings.length) {
      UI.blocked({
        title: 'This is the site’s only generation unit',
        message: 'Every site must keep at least one unit. Add another unit to this site before deleting this one.',
        children: []
      });
      return;
    }
    UI.confirm({
      eyebrow: 'Delete unit',
      title: 'Delete ' + unit.serial_number + '?',
      message: 'No readings, maintenance logs or alerts point to this unit.',
      confirmLabel: 'Delete unit', danger: true
    }).then(function (yes) {
      if (!yes) return;
      window.DB.remove('generation_unit', unit.unit_id);
      UI.toast('Generation unit deleted.', 'warn');
      window.Router.navigate('#/units');
    });
  }

  function renderList(root) {
    var DB = window.DB, UI = window.UI, Auth = window.Auth;
    var sites = Auth.visibleSites();
    var units = Auth.visibleUnits().sort(function (a, b) {
      if (a.site_id !== b.site_id) return a.site_id - b.site_id;
      return a.serial_number.localeCompare(b.serial_number);
    });
    var alerts = Auth.visibleAlerts();
    var allReadings = DB.getAll('energy_reading');
    var siteById = {};
    sites.forEach(function (s) { siteById[s.site_id] = s; });
    var latestByUnit = {};
    allReadings.forEach(function (r) {
      if (!latestByUnit[r.unit_id] || r.reading_time > latestByUnit[r.unit_id]) latestByUnit[r.unit_id] = r.reading_time;
    });

    var filtered = units.filter(function (unit) {
      var site = siteById[unit.site_id];
      var haystack = (unit.serial_number + ' ' + (site ? site.site_name + ' ' + site.city : '')).toLowerCase();
      return (!state.q || haystack.indexOf(state.q.toLowerCase()) >= 0) &&
        (state.site === 'all' || String(unit.site_id) === String(state.site)) &&
        (state.source === 'all' || unit.source_type === state.source);
    });

    var rows = filtered.map(function (unit) {
      var site = siteById[unit.site_id];
      var open = alerts.filter(function (a) { return !a.is_resolved && String(a.unit_id) === String(unit.unit_id); }).length;
      return '<tr data-unit-row data-name="' + UI.esc((unit.serial_number + ' ' + (site ? site.site_name + ' ' + site.city : '')).toLowerCase()) +
        '" data-site="' + unit.site_id + '" data-source="' + UI.esc(unit.source_type) + '">' +
        '<td><a class="row-link mono" href="#/units/' + unit.unit_id + '">' + UI.esc(unit.serial_number) + '</a></td>' +
        '<td><span class="source-tag source-tag--' + UI.esc(unit.source_type) + '">' + UI.sourceLabel(unit.source_type) + '</span></td>' +
        '<td class="num">' + UI.num(unit.rated_power_kw, 1) + '</td>' +
        '<td><a class="text-link" href="#/sites/' + unit.site_id + '">' + UI.esc(site ? site.site_name : 'Unknown site') + '</a>' +
          '<div class="cell-note">' + UI.esc(site ? site.city : '') + '</div></td>' +
        '<td class="num">' + unit.install_year + '</td>' +
        '<td class="mono">' + (latestByUnit[unit.unit_id] ? UI.fmtDate(latestByUnit[unit.unit_id]) : '<span class="muted">—</span>') + '</td>' +
        '<td>' + (open ? '<a class="text-link figure-inline figure-inline--warn" href="#/alerts?status=open">' + open + '</a>' : '<span class="muted">0</span>') + '</td>' +
        '<td class="cell-actions"><a class="btn btn--sm" href="#/units/' + unit.unit_id + '">Open</a></td>' +
      '</tr>';
    }).join('');

    var html = UI.pageHead({
      num: '03',
      section: 'Generation units',
      title: 'Generation units',
      description: UI.plural(units.length, 'unit') + ' across ' + UI.plural(sites.length, 'site') +
        ' · ' + UI.num(units.reduce(function (s, u) { return s + Number(u.rated_power_kw); }, 0), 1) + ' kW nameplate',
      actions: Auth.canWrite('units') ? '<button type="button" class="btn btn--primary" id="new-unit">New unit</button>' : ''
    });

    html += '<div class="filterbar">' +
      '<label class="filter"><span>Site</span><select id="unit-site-filter"><option value="all">All sites</option>' +
        sites.map(function (s) { return '<option value="' + s.site_id + '"' + (String(state.site) === String(s.site_id) ? ' selected' : '') + '>' + UI.esc(s.site_name) + '</option>'; }).join('') +
      '</select></label>' +
      '<label class="filter"><span>Source</span><select id="unit-source-filter"><option value="all">All sources</option>' +
        SOURCES.map(function (s) { return '<option value="' + s.value + '"' + (state.source === s.value ? ' selected' : '') + '>' + s.label + '</option>'; }).join('') +
      '</select></label>' +
      '<label class="filter filter--grow"><span>Find a unit</span><input type="search" id="unit-search" value="' + UI.esc(state.q) + '" placeholder="Serial, site or city"></label>' +
      '<span class="filterbar__count" id="unit-count">' + UI.plural(filtered.length, 'unit') + '</span>' +
    '</div>';

    html += '<div class="panel"><div class="table-wrap"><table class="table--ledger">' +
      '<caption class="sr-only">Generation units, their parent site and latest reading</caption>' +
      '<thead><tr><th scope="col">Serial</th><th scope="col">Source</th><th scope="col" class="num">Rated kW</th>' +
      '<th scope="col">Site</th><th scope="col" class="num">Installed</th><th scope="col">Latest reading</th>' +
      '<th scope="col" class="num">Open alerts</th><th scope="col"></th></tr></thead>' +
      '<tbody id="unit-rows">' + (rows || '<tr data-empty><td colspan="8" class="table-empty">No units match this filter.</td></tr>') + '</tbody>' +
    '</table></div></div>' +
    '<p class="page-footnote">A unit links upward to one site and downward to readings, maintenance logs and alerts. ' +
      'Readings use (unit_id, reading_time) as a composite key, so a unit can only have one reading at a given time.</p>';

    root.innerHTML = html;

    var siteFilter = root.querySelector('#unit-site-filter');
    var sourceFilter = root.querySelector('#unit-source-filter');
    var search = root.querySelector('#unit-search');
    var count = root.querySelector('#unit-count');
    var empty = root.querySelector('[data-empty]');

    function apply() {
      state.site = siteFilter.value;
      state.source = sourceFilter.value;
      state.q = search.value;
      var visible = 0;
      Array.prototype.forEach.call(root.querySelectorAll('[data-unit-row]'), function (row) {
        var show = (state.site === 'all' || row.getAttribute('data-site') === String(state.site)) &&
          (state.source === 'all' || row.getAttribute('data-source') === state.source) &&
          (!state.q || row.getAttribute('data-name').indexOf(state.q.toLowerCase()) >= 0);
        row.hidden = !show;
        if (show) visible++;
      });
      count.textContent = UI.plural(visible, 'unit');
      if (empty) {
        empty.hidden = visible > 0;
        empty.querySelector('td').textContent = units.length ? 'No units match this filter.' : 'No generation units are visible to this account.';
      }
    }
    siteFilter.addEventListener('change', apply);
    sourceFilter.addEventListener('change', apply);
    search.addEventListener('input', apply);
    if (state.site !== 'all' || state.source !== 'all' || state.q) apply();

    var newBtn = root.querySelector('#new-unit');
    if (newBtn) newBtn.addEventListener('click', function () { openForm({}); });
  }

  function renderDetail(root, id) {
    var DB = window.DB, UI = window.UI, Auth = window.Auth;
    var unit = DB.getById('generation_unit', Number(id));
    var allowed = Auth.visibleUnitIds().indexOf(String(id)) >= 0;
    if (!unit || !allowed) {
      root.innerHTML = UI.pageHead({ num: '03', section: 'Generation unit', title: 'Unit not available', description: 'This unit does not exist or belongs to a site outside your account.' }) +
        '<div class="panel panel--pad">' + UI.empty('Nothing to show here', 'Pick a unit from the list instead.', '<a class="btn" href="#/units">Back to units</a>') + '</div>';
      return;
    }

    var context = DB.unitContext(unit.unit_id);
    var site = context.site;
    var owner = context.owner;
    var readings = DB.readingsByUnit(unit.unit_id);
    var logs = DB.logsByUnit(unit.unit_id).sort(function (a, b) { return String(b.service_date).localeCompare(String(a.service_date)); });
    var alerts = DB.alertsByUnit(unit.unit_id).sort(UI.severitySort);
    var openAlerts = alerts.filter(function (a) { return !a.is_resolved; });
    var generated = readings.reduce(function (sum, r) { return sum + Number(r.generated_kwh); }, 0);
    var exported = readings.reduce(function (sum, r) { return sum + Number(r.exported_kwh); }, 0);
    var co2 = generated * DB.CO2_FACTOR;
    var siteCapacity = site ? DB.siteCapacity(site.site_id) : 0;
    var share = siteCapacity ? (unit.rated_power_kw / siteCapacity) * 100 : 0;
    var latest = readings.length ? readings[readings.length - 1].reading_time : null;
    var recent = readings.slice(-10).reverse();

    var html = UI.pageHead({
      num: '03',
      section: 'Generation unit',
      title: unit.serial_number,
      description: UI.sourceLabel(unit.source_type) + ' unit · ' + UI.num(unit.rated_power_kw, 1) + ' kW · ' +
        (site ? site.site_name : 'no site') + (latest ? ' · last reading ' + UI.fmtDateTime(latest) : ' · no readings'),
      actions: (Auth.canWrite('readings') ? '<a class="btn btn--primary" href="#/readings?unit=' + unit.unit_id + '&add=1">Add reading</a>' : '') +
        (Auth.canWrite('units') ? '<button type="button" class="btn" id="edit-unit">Edit unit</button>' +
          '<button type="button" class="btn btn--danger" id="delete-unit">Delete</button>' : '')
    });
    html = UI.crumb('All units', '#/units') + html;

    html += '<div class="stat-band">' +
      '<div class="stat-band__item"><span class="stat-band__label">Rated power</span><span class="stat-band__value">' + UI.num(unit.rated_power_kw, 1) + '<small> kW</small></span></div>' +
      '<div class="stat-band__item"><span class="stat-band__label">Generated, 30 days</span><span class="stat-band__value">' + UI.num(generated / 1000, 1) + '<small> MWh</small></span></div>' +
      '<div class="stat-band__item"><span class="stat-band__label">Exported, 30 days</span><span class="stat-band__value">' + UI.num(exported / 1000, 1) + '<small> MWh</small></span></div>' +
      '<div class="stat-band__item"><span class="stat-band__label">CO₂ saved' + UI.calc('generated_kwh × 0.42') + '</span><span class="stat-band__value">' + UI.num(co2 / 1000, 1) + '<small> t</small></span></div>' +
      '<div class="stat-band__item"><span class="stat-band__label">Open alerts</span><span class="stat-band__value ' + (openAlerts.length ? 'is-warn' : '') + '">' + openAlerts.length + '</span></div>' +
    '</div>';

    var readingRows = recent.map(function (r) {
      return '<tr><td class="mono">' + UI.fmtDateTime(r.reading_time) + '</td>' +
        '<td class="num">' + UI.num(r.generated_kwh, 1) + '</td>' +
        '<td class="num">' + UI.num(r.exported_kwh, 1) + '</td>' +
        '<td class="num">' + UI.num(r.temperature_c, 1) + '</td>' +
        '<td class="num">' + UI.num(DB.readingCo2(r), 1) + UI.calc() + '</td></tr>';
    }).join('');

    var logRows = logs.map(function (log) {
      return '<tr><td class="mono">' + UI.fmtDate(log.service_date) + '</td>' +
        '<td>' + UI.esc(log.issue_notes) + '</td>' +
        '<td>' + UI.esc(DB.userName(log.performed_by)) + '</td>' +
        '<td class="num">' + UI.money(log.cost_usd) + '</td>' +
        '<td>' + UI.workStatusMark(log.work_status) + '</td></tr>';
    }).join('');

    html += '<div class="detail-grid"><div class="detail-main">' +
      '<section class="panel">' +
        '<div class="panel__head"><div><p class="eyebrow">Energy</p><h2>Recent readings</h2></div>' +
          '<a class="text-link" href="#/readings?unit=' + unit.unit_id + '">Open in readings</a></div>' +
        '<div class="table-wrap"><table class="table--ledger">' +
          '<caption class="sr-only">Ten most recent readings for ' + UI.esc(unit.serial_number) + '</caption>' +
          '<thead><tr><th scope="col">Reading time</th><th scope="col" class="num">Generated kWh</th>' +
          '<th scope="col" class="num">Exported kWh</th><th scope="col" class="num">Temp °C</th>' +
          '<th scope="col" class="num">CO₂ kg</th></tr></thead>' +
          '<tbody>' + (readingRows || '<tr><td colspan="5" class="table-empty">No readings recorded for this unit yet.</td></tr>') + '</tbody>' +
        '</table></div>' +
      '</section>' +
      '<section class="panel">' +
        '<div class="panel__head"><div><p class="eyebrow">Maintenance</p><h2>Service history</h2></div>' +
          '<span class="panel__meta">' + UI.plural(logs.length, 'log') + '</span></div>' +
        '<div class="table-wrap"><table class="table--ledger">' +
          '<caption class="sr-only">Maintenance history for ' + UI.esc(unit.serial_number) + '</caption>' +
          '<thead><tr><th scope="col">Service date</th><th scope="col">Issue</th><th scope="col">Performed by</th>' +
          '<th scope="col" class="num">Cost</th><th scope="col">Status</th></tr></thead>' +
          '<tbody>' + (logRows || '<tr><td colspan="5" class="table-empty">No maintenance recorded for this unit yet.</td></tr>') + '</tbody>' +
        '</table></div>' +
      '</section>' +
      '<section class="panel">' +
        '<div class="panel__head"><div><p class="eyebrow">Signals</p><h2>Alerts</h2></div><a class="text-link" href="#/alerts">All alerts</a></div>' +
        (alerts.length ? '<ul class="attention-list attention-list--flat">' + alerts.map(function (alert) {
          return '<li><span class="attention-list__top">' + UI.severityMark(alert.severity) +
            '<span class="attention-list__time mono">' + UI.fmtDateTime(alert.triggered_at) + '</span></span>' +
            '<span class="attention-list__msg">' + UI.esc(alert.alert_message) + '</span>' +
            '<span class="attention-list__meta">' + (alert.is_resolved ? 'Resolved' : 'Open') + '</span></li>';
        }).join('') + '</ul>' : UI.empty('No alerts on this unit', 'Nothing has been triggered here in the demo dataset.')) +
      '</section>' +
    '</div><aside class="detail-aside">' +
      '<section class="panel panel--pad">' +
        '<p class="eyebrow">Parent site</p>' +
        '<p class="aside-title"><a href="#/sites/' + (site ? site.site_id : '') + '">' + UI.esc(site ? site.site_name : '—') + '</a></p>' +
        '<dl class="meta-list">' +
          '<div><dt>Owner</dt><dd>' + UI.esc(owner ? owner.first_name + ' ' + owner.last_name : '—') + '</dd></div>' +
          '<div><dt>City</dt><dd>' + UI.esc(site ? site.city : '—') + '</dd></div>' +
          '<div><dt>Coordinates</dt><dd class="mono">' + UI.esc(site ? site.gps_coords : '—') + '</dd></div>' +
          '<div><dt>Site status</dt><dd>' + (site ? UI.siteStatusMark(site.status) : '—') + '</dd></div>' +
          '<div><dt>Unit share of site</dt><dd>' + UI.num(share, 1) + '%</dd></div>' +
        '</dl>' +
      '</section>' +
      '<section class="panel panel--pad">' +
        '<p class="eyebrow">Nameplate</p>' +
        '<dl class="meta-list">' +
          '<div><dt>Unit ID</dt><dd class="mono">' + unit.unit_id + '</dd></div>' +
          '<div><dt>Source</dt><dd>' + UI.sourceLabel(unit.source_type) + '</dd></div>' +
          '<div><dt>Install year</dt><dd class="mono">' + unit.install_year + '</dd></div>' +
          '<div><dt>Serial</dt><dd class="mono">' + UI.esc(unit.serial_number) + '</dd></div>' +
          '<div><dt>Readings</dt><dd class="mono">' + readings.length + '</dd></div>' +
          '<div><dt>Maintenance logs</dt><dd class="mono">' + logs.length + '</dd></div>' +
        '</dl>' +
      '</section>' +
    '</aside></div>';

    root.innerHTML = html;

    var edit = root.querySelector('#edit-unit');
    if (edit) edit.addEventListener('click', function () {
      openForm({ unit: unit, siteId: unit.site_id, onSaved: function () { window.Router.refresh(); } });
    });
    var del = root.querySelector('#delete-unit');
    if (del) del.addEventListener('click', function () { deleteUnit(unit); });
  }

  window.Pages.units = {
    title: 'Generation units',
    openForm: openForm,
    render: function (root, ctx) {
      if (ctx && ctx.id) renderDetail(root, ctx.id);
      else renderList(root);
    }
  };
})();
