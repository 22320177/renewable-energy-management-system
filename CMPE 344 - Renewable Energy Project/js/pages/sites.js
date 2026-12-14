(function () {
  'use strict';

  window.Pages = window.Pages || {};

  var state = { q: '', status: 'all' };

  var STATUS_OPTIONS = window.UI.SITE_STATUS_OPTIONS;
  var GPS_PATTERN = /^-?[0-9]{1,2}(\.[0-9]+)?, ?-?[0-9]{1,3}(\.[0-9]+)?$/;

  function cleanGps(value) {
    return String(value || '').trim().replace(/\s*,\s*/, ', ');
  }

  function ownerOptions() {
    return window.DB.getAll('users').map(function (user) {
      var group = window.DB.getById('user_group', user.group_id);
      return {
        value: user.user_id,
        label: user.first_name + ' ' + user.last_name + ' · ' + (group ? group.group_name : 'no group'),
        sort: (group && window.Auth.roleFor(group.access_level) === 'owner' ? '0' : '1') + user.last_name + user.first_name
      };
    }).sort(function (a, b) { return a.sort.localeCompare(b.sort); });
  }

  function siteFilter(site, text, status) {
    var haystack = [site.site_name, site.city, site.gps_coords, window.DB.userName(site.owner_id)].join(' ').toLowerCase();
    return (!text || haystack.indexOf(text.toLowerCase()) >= 0) &&
      (status === 'all' || site.status === status);
  }

  function unitRow(index) {
    return '<div class="unit-draft" data-unit-row>' +
      '<div class="unit-draft__head"><span class="unit-draft__num">Unit ' + (index + 1) + '</span>' +
        '<button type="button" class="btn btn--ghost btn--sm" data-remove-unit>Remove</button></div>' +
      '<div class="form-grid form-grid--tight">' +
        window.UI.field({ formId: 'sc' + index, label: 'Source', name: 'source_type', type: 'select',
          options: window.UI.SOURCE_OPTIONS, value: 'Solar', required: true }) +
        window.UI.field({ formId: 'sc' + index, label: 'Rated power (kW)', name: 'rated_power_kw', type: 'number',
          value: '', min: '0.01', step: '0.01', required: true, placeholder: '500' }) +
        window.UI.field({ formId: 'sc' + index, label: 'Serial number', name: 'serial_number', type: 'text',
          value: '', required: true, mono: true, placeholder: 'SOL-ALM-0003' }) +
        window.UI.field({ formId: 'sc' + index, label: 'Install year', name: 'install_year', type: 'number',
          value: new Date().getFullYear(), min: '1990', max: '2100', step: '1', required: true }) +
      '</div>' +
      '<p class="field__error unit-draft__error" role="alert"></p>' +
    '</div>';
  }

  function renumberUnits(container) {
    Array.prototype.forEach.call(container.querySelectorAll('[data-unit-row]'), function (row, index) {
      row.querySelector('.unit-draft__num').textContent = 'Unit ' + (index + 1);
      row.querySelector('[data-remove-unit]').disabled = false;
    });
  }

  function openCreate() {
    var UI = window.UI;
    var modal = UI.modal({
      eyebrow: 'New site',
      title: 'Add a site with its first units',
      description: 'A site needs an owner. You can add its first generation units here too; capacity is calculated from them.',
      wide: true,
      body: '<form id="site-create-form" novalidate>' +
        '<div class="form-grid">' +
          UI.field({ formId: 'sc', label: 'Site name', name: 'site_name', required: true, wide: true, placeholder: 'Sunridge Solar Farm' }) +
          UI.field({ formId: 'sc', label: 'City', name: 'city', required: true, placeholder: 'Almeria' }) +
          UI.field({ formId: 'sc', label: 'GPS coordinates', name: 'gps_coords', mono: true, placeholder: '36.8381, -2.4597',
            hint: 'Optional. Latitude, longitude in decimal degrees.' }) +
          UI.field({ formId: 'sc', label: 'Install date', name: 'install_date', type: 'date', required: true, value: UI.todayISO() }) +
          UI.field({ formId: 'sc', label: 'Status', name: 'status', type: 'select', options: STATUS_OPTIONS, value: 'Active', required: true }) +
          UI.field({ formId: 'sc', label: 'Owner', name: 'owner_id', type: 'select', options: ownerOptions(),
            placeholder: 'Choose the owning account…', required: true, wide: true,
            hint: 'FK: energy_site.owner_id → users. Site owners are listed first.' }) +
        '</div>' +
        '<fieldset class="form-section">' +
          '<legend>Generation units</legend>' +
          '<p class="form-section__note">Optional. Each unit is saved to generation_unit with this site’s site_id.</p>' +
          '<div class="unit-drafts"></div>' +
          '<button type="button" class="btn btn--sm" id="add-unit-row">Add another unit</button>' +
          '<p class="field__error" data-error-for="units" role="alert"></p>' +
        '</fieldset>' +
      '</form>',
      footer: '<button type="button" class="btn" data-cancel>Cancel</button>' +
        '<button type="submit" class="btn btn--primary" form="site-create-form">Save site</button>'
    });

    var form = modal.el.querySelector('#site-create-form');
    var drafts = form.querySelector('.unit-drafts');
    form.querySelector('#add-unit-row').addEventListener('click', function () {
      drafts.insertAdjacentHTML('beforeend', unitRow(drafts.children.length));
      renumberUnits(drafts);
    });
    drafts.addEventListener('click', function (event) {
      var remove = event.target.closest('[data-remove-unit]');
      if (!remove) return;
      remove.closest('[data-unit-row]').remove();
      renumberUnits(drafts);
    });
    modal.footer.querySelector('[data-cancel]').addEventListener('click', modal.close);

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      UI.clearErrors(form);
      Array.prototype.forEach.call(form.querySelectorAll('.unit-draft__error'), function (el) { el.textContent = ''; });
      var values = Object.fromEntries(new FormData(form).entries());
      var ok = true;

      if (!values.site_name.trim()) { UI.setError(form, 'site_name', 'Give the site a name.'); ok = false; }
      if (!values.city.trim()) { UI.setError(form, 'city', 'City is required.'); ok = false; }
      if (values.gps_coords.trim() && !GPS_PATTERN.test(cleanGps(values.gps_coords))) {
        UI.setError(form, 'gps_coords', 'Use decimal degrees like 36.8381, -2.4597.'); ok = false;
      }
      if (!values.install_date) { UI.setError(form, 'install_date', 'Choose an install date.'); ok = false; }
      if (!values.owner_id) { UI.setError(form, 'owner_id', 'Choose the account that owns this site.'); ok = false; }
      if (!values.status) { UI.setError(form, 'status', 'Choose a status.'); ok = false; }

      var rows = Array.prototype.slice.call(form.querySelectorAll('[data-unit-row]'));
      var serials = window.DB.getAll('generation_unit').map(function (u) { return u.serial_number.toUpperCase(); });
      var draftsData = [];
      rows.forEach(function (row, index) {
        var errorEl = row.querySelector('.unit-draft__error');
        var source = row.querySelector('[name="source_type"]').value;
        var power = Number(row.querySelector('[name="rated_power_kw"]').value);
        var serial = row.querySelector('[name="serial_number"]').value.trim();
        var year = Number(row.querySelector('[name="install_year"]').value);
        var problems = [];
        if (!source) problems.push('choose a source');
        if (!power || power <= 0) problems.push('rated power must be above zero');
        if (!serial) problems.push('serial number is required');
        else if (serials.indexOf(serial.toUpperCase()) >= 0) problems.push('serial number is already used');
        if (!year || year < 1990 || year > 2100) problems.push('install year must be between 1990 and 2100');
        if (problems.length) {
          errorEl.textContent = 'Unit ' + (index + 1) + ': ' + problems.join(', ') + '.';
          ok = false;
        } else {
          serials.push(serial.toUpperCase());
          draftsData.push({ source_type: source, rated_power_kw: power, serial_number: serial, install_year: year });
        }
      });

      if (!ok) { UI.focusFirstError(form); return; }

      var savedSite = null;
      UI.save(modal, form, function () {
        return window.DB.insert('energy_site', {
          site_name: values.site_name.trim(), install_date: values.install_date,
          city: values.city.trim(), gps_coords: values.gps_coords.trim() ? cleanGps(values.gps_coords) : null,
          status: values.status, owner_id: Number(values.owner_id)
        }).then(function (site) {
          savedSite = site;
          return draftsData.reduce(function (chain, unit) {
            return chain.then(function () {
              unit.site_id = site.site_id;
              return window.DB.insert('generation_unit', unit);
            });
          }, Promise.resolve());
        }).then(function () {
          UI.toast('Site saved with ' + UI.plural(draftsData.length, 'generation unit') + '.');
        }, function (err) {
          if (!savedSite) throw err;
          UI.toast('Site saved, but a generation unit was not. ' + err.message, 'fault');
        });
      }, function () {
        window.Router.navigate('#/sites/' + savedSite.site_id);
      });
    });
  }

  function openEdit(site) {
    var UI = window.UI;
    var modal = UI.modal({
      eyebrow: 'Edit site',
      title: site.site_name,
      description: 'Owner, location and status. Units and capacity are managed below the site record.',
      body: '<form id="site-edit-form" novalidate><div class="form-grid">' +
        UI.field({ formId: 'se', label: 'Site name', name: 'site_name', required: true, wide: true, value: site.site_name }) +
        UI.field({ formId: 'se', label: 'City', name: 'city', required: true, value: site.city }) +
        UI.field({ formId: 'se', label: 'GPS coordinates', name: 'gps_coords', mono: true, value: site.gps_coords,
          hint: 'Optional. Latitude, longitude in decimal degrees.' }) +
        UI.field({ formId: 'se', label: 'Install date', name: 'install_date', type: 'date', required: true, value: site.install_date }) +
        UI.field({ formId: 'se', label: 'Status', name: 'status', type: 'select', options: STATUS_OPTIONS, value: site.status, required: true }) +
        UI.field({ formId: 'se', label: 'Owner', name: 'owner_id', type: 'select', options: ownerOptions(),
          value: site.owner_id, required: true, wide: true,
          hint: 'Changing the owner changes which site owner can see the site and its readings.' }) +
      '</div></form>',
      footer: '<button type="button" class="btn" data-cancel>Cancel</button>' +
        '<button type="submit" class="btn btn--primary" form="site-edit-form">Save changes</button>'
    });
    var form = modal.el.querySelector('#site-edit-form');
    modal.footer.querySelector('[data-cancel]').addEventListener('click', modal.close);
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      UI.clearErrors(form);
      var values = Object.fromEntries(new FormData(form).entries());
      var ok = true;
      if (!values.site_name.trim()) { UI.setError(form, 'site_name', 'Give the site a name.'); ok = false; }
      if (!values.city.trim()) { UI.setError(form, 'city', 'City is required.'); ok = false; }
      if (values.gps_coords.trim() && !GPS_PATTERN.test(cleanGps(values.gps_coords))) {
        UI.setError(form, 'gps_coords', 'Use decimal degrees like 36.8381, -2.4597.'); ok = false;
      }
      if (!values.install_date) { UI.setError(form, 'install_date', 'Choose an install date.'); ok = false; }
      if (!values.owner_id) { UI.setError(form, 'owner_id', 'Choose an owner.'); ok = false; }
      if (!ok) { UI.focusFirstError(form); return; }
      UI.save(modal, form, function () {
        return window.DB.update('energy_site', site.site_id, {
          site_name: values.site_name.trim(), city: values.city.trim(),
          gps_coords: values.gps_coords.trim() ? cleanGps(values.gps_coords) : null,
          install_date: values.install_date, status: values.status,
          owner_id: Number(values.owner_id)
        });
      }, function () {
        UI.toast('Site updated.');
        window.Router.refresh();
      });
    });
  }

  function deleteSite(site) {
    var UI = window.UI;
    var children = window.DB.childSummary('energy_site', site.site_id);
    if (children.length) {
      UI.blocked({
        title: 'This site still has generation units',
        message: '“' + site.site_name + '” cannot be deleted while units point to it.',
        children: children
      });
      return;
    }
    UI.confirm({
      eyebrow: 'Delete site',
      title: 'Delete “' + site.site_name + '”?',
      message: 'The site has no generation units attached. This deletes the energy_site row.',
      confirmLabel: 'Delete site', danger: true
    }).then(function (yes) {
      if (!yes) return;
      UI.run(window.DB.remove('energy_site', site.site_id), 'Site deleted.', 'warn', function () {
        window.Router.navigate('#/sites');
      });
    });
  }

  function renderList(root) {
    var DB = window.DB, UI = window.UI, Auth = window.Auth;
    var sites = Auth.visibleSites().sort(function (a, b) { return a.site_name.localeCompare(b.site_name); });
    var units = Auth.visibleUnits();
    var capacity = sites.reduce(function (sum, site) { return sum + DB.siteCapacity(site.site_id); }, 0);
    var filtered = sites.filter(function (site) { return siteFilter(site, state.q, state.status); });

    var rows = filtered.map(function (site) {
      var siteUnits = units.filter(function (u) { return String(u.site_id) === String(site.site_id); });
      var open = Auth.visibleAlerts().filter(function (a) {
        return !a.is_resolved && siteUnits.some(function (u) { return String(u.unit_id) === String(a.unit_id); });
      }).length;
      return '<tr data-site-row data-name="' + UI.esc([site.site_name, site.city, site.gps_coords, DB.userName(site.owner_id)].join(' ').toLowerCase()) +
        '" data-status="' + UI.esc(site.status) + '">' +
        '<td><a class="row-link" href="#/sites/' + site.site_id + '">' + UI.esc(site.site_name) + '</a>' +
          '<div class="cell-note mono">' + UI.esc(site.gps_coords || '') + '</div></td>' +
        '<td>' + UI.esc(site.city) + '</td>' +
        (Auth.isOwner() ? '' : '<td>' + UI.esc(DB.userName(site.owner_id)) + '</td>') +
        '<td class="num">' + siteUnits.length + '</td>' +
        '<td class="num">' + UI.num(DB.siteCapacity(site.site_id), 1) + '</td>' +
        '<td><a class="text-link" href="#/alerts?status=open">' +
          (open ? '<span class="figure-inline figure-inline--warn">' + open + '</span>' : '<span class="muted">0</span>') + '</a></td>' +
        '<td>' + UI.siteStatusMark(site.status) + '</td>' +
        '<td class="mono">' + UI.fmtDate(site.install_date) + '</td>' +
        '<td class="cell-actions"><a class="btn btn--sm" href="#/sites/' + site.site_id + '">Open</a></td>' +
        '</tr>';
    }).join('');

    var html = UI.pageHead({
      num: '02',
      section: 'Sites',
      title: Auth.isOwner() ? 'Your sites' : 'Sites',
      description: UI.plural(sites.length, 'site') + ' · ' + UI.plural(units.length, 'generation unit') +
        ' · ' + UI.num(capacity, 1) + ' kW installed across the fleet',
      actions: Auth.canWrite('sites') ? '<button type="button" class="btn btn--primary" id="new-site">New site</button>' : ''
    });

    html += '<div class="filterbar">' +
      '<label class="filter"><span>Find a site</span><input type="search" id="site-search" value="' + UI.esc(state.q) + '" placeholder="Name, city or owner"></label>' +
      '<label class="filter"><span>Status</span><select id="site-status-filter">' +
        '<option value="all">All statuses</option>' + STATUS_OPTIONS.map(function (s) {
          return '<option value="' + s.value + '"' + (state.status === s.value ? ' selected' : '') + '>' + s.label + '</option>';
        }).join('') + '</select></label>' +
      '<span class="filterbar__count" id="site-count">' + UI.plural(filtered.length, 'site') + '</span>' +
    '</div>';

    html += '<div class="panel"><div class="table-wrap"><table class="table--ledger">' +
      '<caption class="sr-only">All sites with owner, capacity and status</caption>' +
      '<thead><tr><th scope="col">Site</th><th scope="col">City</th>' +
        (Auth.isOwner() ? '' : '<th scope="col">Owner</th>') +
        '<th scope="col" class="num">Units</th>' +
        '<th scope="col" class="num">Capacity kW <span class="calc-mark" title="Calculated from generation_unit.rated_power_kw">calc</span></th>' +
        '<th scope="col" class="num">Open alerts</th><th scope="col">Status</th><th scope="col">Installed</th><th scope="col"></th></tr></thead>' +
      '<tbody id="site-rows">' + (rows || '<tr data-empty><td colspan="9" class="table-empty">No sites match this filter.</td></tr>') + '</tbody>' +
    '</table></div></div>' +
    '<p class="page-footnote">Every site has exactly one owner (energy_site.owner_id → users). ' +
      'Deleting a site that still has generation units is blocked, because the foreign key is ON DELETE RESTRICT.</p>';

    root.innerHTML = html;

    var search = root.querySelector('#site-search');
    var status = root.querySelector('#site-status-filter');
    var count = root.querySelector('#site-count');
    var emptyRow = root.querySelector('[data-empty]');

    function apply() {
      state.q = search.value;
      state.status = status.value;
      var visible = 0;
      Array.prototype.forEach.call(root.querySelectorAll('[data-site-row]'), function (row) {
        var show = siteFilter({ site_name: row.getAttribute('data-name'), city: '', gps_coords: '', owner_id: 0 }, state.q, 'all') &&
          (state.status === 'all' || row.getAttribute('data-status') === state.status);
        if (state.q) {
          show = row.getAttribute('data-name').indexOf(state.q.toLowerCase()) >= 0 &&
            (state.status === 'all' || row.getAttribute('data-status') === state.status);
        }
        row.hidden = !show;
        if (show) visible++;
      });
      count.textContent = UI.plural(visible, 'site');
      if (emptyRow) {
        emptyRow.hidden = visible > 0;
        emptyRow.querySelector('td').textContent = sites.length ? 'No sites match this filter.' : 'No sites are assigned to this account yet.';
      }
    }

    if (search) search.addEventListener('input', apply);
    if (status) status.addEventListener('change', apply);
    if (state.q || state.status !== 'all') apply();

    var newBtn = root.querySelector('#new-site');
    if (newBtn) newBtn.addEventListener('click', openCreate);
  }

  function renderDetail(root, id) {
    var DB = window.DB, UI = window.UI, Auth = window.Auth;
    var site = DB.getById('energy_site', Number(id));
    var allowed = Auth.visibleSiteIds().indexOf(String(id)) >= 0;
    if (!site || !allowed) {
      root.innerHTML = UI.pageHead({ num: '02', section: 'Site record', title: 'Site not available', description: 'This record does not exist or is outside your account.' }) +
        '<div class="panel panel--pad">' + UI.empty('Nothing to show here', 'Go back to the site list to pick a site.', '<a class="btn" href="#/sites">Back to sites</a>') + '</div>';
      return;
    }

    var units = DB.unitsBySite(site.site_id);
    var unitIds = units.map(function (u) { return String(u.unit_id); });
    var alerts = DB.getAll('system_alert').filter(function (a) {
      return unitIds.indexOf(String(a.unit_id)) >= 0;
    }).sort(UI.severitySort);
    var openAlerts = alerts.filter(function (a) { return !a.is_resolved; });
    var owner = DB.getById('users', site.owner_id);
    var capacity = DB.siteCapacity(site.site_id);
    var allReadings = DB.getAll('energy_reading').filter(function (r) { return unitIds.indexOf(String(r.unit_id)) >= 0; });
    var latest = allReadings.map(function (r) { return r.reading_time; }).sort().pop();

    var sourceCounts = {};
    units.forEach(function (u) { sourceCounts[u.source_type] = (sourceCounts[u.source_type] || 0) + Number(u.rated_power_kw); });
    var composition = Object.keys(sourceCounts).map(function (source) {
      return '<div class="source-line"><span>' + UI.sourceLabel(source) + '</span>' +
        '<span class="source-line__bar"><span style="width:' + ((sourceCounts[source] / Math.max(capacity, 1)) * 100).toFixed(1) + '%"></span></span>' +
        '<span class="mono">' + UI.num(sourceCounts[source], 1) + ' kW</span></div>';
    }).join('');

    var html = UI.pageHead({
      num: '02',
      section: 'Site record',
      title: site.site_name,
      description: site.city + (site.gps_coords ? ' · ' + site.gps_coords : '') + ' · installed ' + UI.fmtDate(site.install_date),
      actions: (Auth.canWrite('units') ? '<button type="button" class="btn btn--primary" id="add-unit">Add unit</button>' : '') +
        (Auth.canWrite('sites') ? '<button type="button" class="btn" id="edit-site">Edit site</button>' +
          '<button type="button" class="btn btn--danger" id="delete-site">Delete</button>' : '')
    });
    html = UI.crumb('All sites', '#/sites') + html;

    var unitRows = units.map(function (unit) {
      var open = alerts.filter(function (a) { return !a.is_resolved && String(a.unit_id) === String(unit.unit_id); }).length;
      var unitReadings = allReadings.filter(function (r) { return String(r.unit_id) === String(unit.unit_id); });
      var last = unitReadings.map(function (r) { return r.reading_time; }).sort().pop();
      return '<tr>' +
        '<td><a class="row-link mono" href="#/units/' + unit.unit_id + '">' + UI.esc(unit.serial_number) + '</a></td>' +
        '<td>' + UI.sourceLabel(unit.source_type) + '</td>' +
        '<td class="num">' + UI.num(unit.rated_power_kw, 1) + '</td>' +
        '<td class="num">' + unit.install_year + '</td>' +
        '<td class="mono">' + (last ? UI.fmtDate(last) : '<span class="muted">No readings</span>') + '</td>' +
        '<td>' + (open ? '<a class="text-link figure-inline figure-inline--warn" href="#/alerts?status=open">' + open + '</a>' : '<span class="muted">0</span>') + '</td>' +
        '<td class="cell-actions"><a class="btn btn--sm" href="#/units/' + unit.unit_id + '">Open</a></td>' +
      '</tr>';
    }).join('');

    html += '<div class="detail-grid"><div class="detail-main">' +
      '<section class="panel"><div class="panel__head"><div><p class="eyebrow">Record</p><h2>Site details</h2></div>' +
        '<span class="panel__meta mono">site_id ' + site.site_id + '</span></div>' +
        '<dl class="meta-grid meta-grid--pad">' +
          '<div><dt>Owner</dt><dd>' + UI.esc(DB.userName(site.owner_id)) +
            (owner ? '<div class="cell-note">' + UI.esc(owner.email) + '<br>' + UI.esc(owner.phone_no || '') + '</div>' : '') + '</dd></div>' +
          '<div><dt>Location</dt><dd>' + UI.esc(site.city) + '<div class="cell-note mono">' + UI.esc(site.gps_coords || '—') + '</div></dd></div>' +
          '<div><dt>Status</dt><dd>' + UI.siteStatusMark(site.status) + '</dd></div>' +
          '<div><dt>Installed</dt><dd class="mono">' + UI.fmtDate(site.install_date) + '</dd></div>' +
          '<div><dt>Units</dt><dd class="mono">' + units.length + '</dd></div>' +
          '<div><dt>Latest reading</dt><dd class="mono">' + (latest ? UI.fmtDateTime(latest) : '—') + '</dd></div>' +
        '</dl>' +
      '</section>' +
      '<section class="panel">' +
        '<div class="panel__head"><div><p class="eyebrow">Generation</p><h2>Units at this site</h2></div>' +
          '<span class="panel__meta">' + UI.plural(units.length, 'unit') + '</span></div>' +
        '<div class="table-wrap"><table class="table--ledger">' +
          '<caption class="sr-only">Generation units at ' + UI.esc(site.site_name) + '</caption>' +
          '<thead><tr><th scope="col">Serial</th><th scope="col">Source</th><th scope="col" class="num">Rated kW</th>' +
          '<th scope="col" class="num">Year</th><th scope="col">Latest reading</th><th scope="col" class="num">Open alerts</th><th scope="col"></th></tr></thead>' +
          '<tbody>' + (unitRows || '<tr><td colspan="7" class="table-empty">No generation units recorded for this site.</td></tr>') + '</tbody>' +
        '</table></div>' +
      '</section>' +
      '<section class="panel">' +
        '<div class="panel__head"><div><p class="eyebrow">Operations</p><h2>Alerts at this site</h2></div>' +
          '<a class="text-link" href="#/alerts">All alerts</a></div>' +
        (alerts.length ? '<ul class="attention-list attention-list--flat">' + alerts.slice(0, 5).map(function (alert) {
          return '<li><div><span class="attention-list__top">' + UI.severityMark(alert.severity) +
            '<span class="attention-list__time mono">' + UI.fmtDateTime(alert.triggered_at) + '</span></span>' +
            '<span class="attention-list__msg">' + UI.esc(alert.alert_message) + '</span>' +
            '<span class="attention-list__meta">' + UI.esc(DB.unitSerial(alert.unit_id)) +
            (alert.is_resolved ? ' · resolved' : ' · open') + '</span></div></li>';
        }).join('') + '</ul>' : UI.empty('No alerts recorded', 'No system_alert rows point to this site’s units.')) +
      '</section>' +
    '</div><aside class="detail-aside">' +
      '<section class="panel panel--pad capacity-aside">' +
        '<p class="eyebrow">Derived capacity</p>' +
        '<div class="capacity-aside__figure">' + UI.num(capacity, 1) + '<span> kW</span>' + UI.calc('Σ generation_unit.rated_power_kw') + '</div>' +
        '<p class="capacity-aside__note">The site row has no capacity column. This figure is summed from its ' + UI.plural(units.length, 'unit') + '.</p>' +
        '<div class="source-lines">' + (composition || '<p class="muted">No unit capacity yet.</p>') + '</div>' +
      '</section>' +
      '<section class="panel panel--pad">' +
        '<p class="eyebrow">At a glance</p>' +
        '<dl class="stat-list stat-list--compact">' +
          '<div><dt>Generation units</dt><dd class="mono">' + units.length + '</dd></div>' +
          '<div><dt>Open alerts</dt><dd class="mono ' + (openAlerts.length ? 'is-warn' : '') + '">' + openAlerts.length + '</dd></div>' +
          '<div><dt>Readings on file</dt><dd class="mono">' + allReadings.length + '</dd></div>' +
          '<div><dt>Maintenance logs</dt><dd class="mono">' + units.reduce(function (sum, u) { return sum + DB.logsByUnit(u.unit_id).length; }, 0) + '</dd></div>' +
        '</dl>' +
      '</section>' +
      '<p class="aside-note">Deleting the site is blocked while any generation unit still points to it. ' +
        'That is the energy_site → generation_unit relationship doing its job.</p>' +
    '</aside></div>';

    root.innerHTML = html;

    var edit = root.querySelector('#edit-site');
    if (edit) edit.addEventListener('click', function () { openEdit(site); });
    var del = root.querySelector('#delete-site');
    if (del) del.addEventListener('click', function () { deleteSite(site); });
    var addUnit = root.querySelector('#add-unit');
    if (addUnit) addUnit.addEventListener('click', function () {
      if (window.Pages.units && window.Pages.units.openForm) {
        window.Pages.units.openForm({ siteId: site.site_id, onSaved: function () { window.Router.refresh(); } });
      }
    });
  }

  window.Pages.sites = {
    title: 'Sites',
    render: function (root, ctx) {
      if (ctx && ctx.id) renderDetail(root, ctx.id);
      else renderList(root);
    }
  };
})();
