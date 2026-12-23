/* Maintenance log — status filter, add and edit. */
(function () {
  'use strict';

  window.Pages = window.Pages || {};

  var state = { status: 'all', unit: 'all' };
  var STATUS_OPTIONS = [
    { value: 'Pending', label: 'Pending' },
    { value: 'In Progress', label: 'In Progress' },
    { value: 'Completed', label: 'Completed' },
    { value: 'Cancelled', label: 'Cancelled' }
  ];

  function userOptions(selected) {
    return window.DB.getAll('users').map(function (user) {
      var group = window.DB.getById('user_group', user.group_id);
      return {
        value: user.user_id,
        label: user.first_name + ' ' + user.last_name + ' · ' + (group ? window.UI.accessLevelLabel(group.access_level) : ''),
        sort: user.first_name + user.last_name
      };
    }).sort(function (a, b) { return a.sort.localeCompare(b.sort); });
  }

  function openForm(log) {
    var UI = window.UI, DB = window.DB, Auth = window.Auth;
    if (!Auth.canWrite('maintenance')) return;
    var editing = !!log;
    log = log || null;
    var me = Auth.current();
    var defaultUser = log ? log.technician_id : (me ? me.user_id : '');

    var modal = UI.modal({
      eyebrow: editing ? 'Edit maintenance log' : 'New maintenance log',
      title: editing ? 'Service on ' + DB.unitSerial(log.unit_id) : 'Record maintenance work',
      description: 'A log belongs to one generation unit and is assigned to one technician.',
      body: '<form id="log-form" novalidate><div class="form-grid">' +
        UI.field({ formId: 'lf', label: 'Unit', name: 'unit_id', type: 'select', required: true, wide: true,
          options: unitOptions(), value: log ? log.unit_id : '', placeholder: 'Choose the unit worked on…',
          hint: 'FK: maintenance_log.unit_id → generation_unit' }) +
        UI.field({ formId: 'lf', label: 'Service date', name: 'service_date', type: 'date', required: true,
          value: log ? log.service_date : UI.todayISO() }) +
        UI.field({ formId: 'lf', label: 'Technician', name: 'technician_id', type: 'select', required: true,
          options: userOptions(), value: defaultUser, placeholder: 'Choose the technician…',
          hint: 'FK: maintenance_log.technician_id → users. Your account is selected by default.' }) +
        UI.field({ formId: 'lf', label: 'Cost (USD)', name: 'cost_usd', type: 'number', required: true,
          min: '0', step: '0.01', value: log ? log.cost_usd : '0' }) +
        UI.field({ formId: 'lf', label: 'Work status', name: 'work_status', type: 'select', required: true,
          options: STATUS_OPTIONS, value: log ? log.work_status : 'Pending' }) +
        UI.field({ formId: 'lf', label: 'Issue notes', name: 'issue_notes', type: 'textarea', required: true, wide: true,
          rows: 4, value: log ? log.issue_notes : '', placeholder: 'What was wrong, what was done, what is still outstanding?' }) +
      '</div></form>',
      footer: '<button type="button" class="btn" data-cancel>Cancel</button>' +
        '<button type="submit" class="btn btn--primary" form="log-form">' + (editing ? 'Save changes' : 'Add log') + '</button>'
    });

    var form = modal.el.querySelector('#log-form');
    modal.footer.querySelector('[data-cancel]').addEventListener('click', modal.close);

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      UI.clearErrors(form);
      var values = Object.fromEntries(new FormData(form).entries());
      var ok = true;
      if (!values.unit_id) { UI.setError(form, 'unit_id', 'Pick the unit this work was done on.'); ok = false; }
      if (!values.service_date) { UI.setError(form, 'service_date', 'Choose the service date.'); ok = false; }
      if (!values.technician_id) { UI.setError(form, 'technician_id', 'Choose the technician assigned to the work.'); ok = false; }
      var cost = Number(values.cost_usd);
      if (values.cost_usd === '' || isNaN(cost) || cost < 0) {
        UI.setError(form, 'cost_usd', 'Enter a cost of zero or more.'); ok = false;
      }
      if (!values.work_status) { UI.setError(form, 'work_status', 'Choose a work status.'); ok = false; }
      if (!values.issue_notes.trim()) { UI.setError(form, 'issue_notes', 'Add a short note describing the work.'); ok = false; }
      if (!ok) { UI.focusFirstError(form); return; }

      var payload = {
        unit_id: Number(values.unit_id), // FK: maintenance_log.unit_id → generation_unit
        service_date: values.service_date,
        technician_id: Number(values.technician_id), // FK: maintenance_log.technician_id → users
        cost_usd: cost,
        work_status: values.work_status,
        issue_notes: values.issue_notes.trim()
      };
      if (editing) {
        DB.update('maintenance_log', log.log_id, payload);
        UI.toast('Maintenance log updated.');
      } else {
        DB.insert('maintenance_log', payload);
        UI.toast('Maintenance log added.');
      }
      modal.close();
      window.Router.refresh();
    });
  }

  function removeLog(log) {
    var UI = window.UI;
    UI.confirm({
      eyebrow: 'Delete maintenance log',
      title: 'Delete this maintenance record?',
      message: UI.fmtDate(log.service_date) + ' · ' + DBUnit(log.unit_id).serial_number + ' · ' + log.issue_notes,
      detail: 'No other table points to maintenance_log, so this record can be removed on its own.',
      confirmLabel: 'Delete log', danger: true
    }).then(function (yes) {
      if (!yes) return;
      window.DB.remove('maintenance_log', log.log_id);
      UI.toast('Maintenance log deleted.', 'warn');
      window.Router.refresh();
    });
  }

  function DBUnit(unitId) {
    return window.DB.getById('generation_unit', unitId) || { serial_number: 'Unknown unit' };
  }

  function unitOptions() {
    return window.Auth.visibleUnits().map(function (unit) {
      return { value: unit.unit_id, label: unit.serial_number + ' · ' + window.DB.getById('energy_site', unit.site_id).site_name };
    }).sort(function (a, b) { return a.label.localeCompare(b.label); });
  }

  function render(root, ctx) {
    var DB = window.DB, UI = window.UI, Auth = window.Auth;
    if (ctx.query.status && STATUS_OPTIONS.some(function (s) { return s.value === ctx.query.status; })) {
      state.status = ctx.query.status;
    }
    if (ctx.query.unit) state.unit = ctx.query.unit;

    var logs = Auth.visibleLogs().sort(function (a, b) {
      return String(b.service_date).localeCompare(String(a.service_date)) || b.log_id - a.log_id;
    });
    var units = Auth.visibleUnits();
    var unitById = {};
    units.forEach(function (u) { unitById[u.unit_id] = u; });
    var siteById = {};
    Auth.visibleSites().forEach(function (s) { siteById[s.site_id] = s; });
    var totalCost = logs.reduce(function (sum, log) { return sum + Number(log.cost_usd); }, 0);
    var openWork = logs.filter(function (log) { return log.work_status !== 'Completed' && log.work_status !== 'Cancelled'; }).length;

    if (state.unit !== 'all' && !units.some(function (u) { return String(u.unit_id) === String(state.unit); })) {
      state.unit = 'all';
    }

    var filtered = logs.filter(function (log) {
      return (state.status === 'all' || log.work_status === state.status) &&
        (state.unit === 'all' || String(log.unit_id) === String(state.unit));
    });

    var rows = filtered.map(function (log) {
      var unit = unitById[log.unit_id];
      var site = unit ? siteById[unit.site_id] : null;
      return '<tr data-log-row data-status="' + UI.esc(log.work_status) + '" data-unit="' + log.unit_id + '">' +
        '<td class="mono">' + UI.fmtDate(log.service_date) + '</td>' +
        '<td><a class="row-link mono" href="#/units/' + log.unit_id + '">' + UI.esc(unit ? unit.serial_number : 'Unknown unit') + '</a>' +
          '<div class="cell-note">' + UI.esc(site ? site.site_name : '—') + '</div></td>' +
        '<td class="issue-cell">' + UI.esc(log.issue_notes) + '</td>' +
        '<td>' + UI.esc(DB.userName(log.technician_id)) + '</td>' +
        '<td class="num">' + UI.money(log.cost_usd) + '</td>' +
        '<td>' + UI.workStatusMark(log.work_status) + '</td>' +
        (Auth.canWrite('maintenance') ? '<td class="cell-actions">' +
          '<button type="button" class="btn btn--ghost btn--sm" data-edit-log="' + log.log_id + '">Edit</button>' +
          '<button type="button" class="btn btn--ghost btn--sm btn--quiet-danger" data-delete-log="' + log.log_id + '">Delete</button></td>' : '') +
      '</tr>';
    }).join('');

    var html = UI.pageHead({
      num: '05',
      section: 'Maintenance log',
      title: 'Maintenance log',
      description: UI.plural(logs.length, 'service record') + ' · ' + UI.money(totalCost) + ' recorded · ' +
        openWork + ' still open or scheduled',
      actions: Auth.canWrite('maintenance') ? '<button type="button" class="btn btn--primary" id="new-log">Add log</button>' : ''
    });

    html += '<div class="filterbar">' +
      '<label class="filter"><span>Work status</span><select id="log-status-filter"><option value="all">All statuses</option>' +
        STATUS_OPTIONS.map(function (s) {
          return '<option value="' + s.value + '"' + (state.status === s.value ? ' selected' : '') + '>' + s.label + '</option>';
        }).join('') + '</select></label>' +
      '<label class="filter filter--wide"><span>Unit</span><select id="log-unit-filter"><option value="all">All units</option>' +
        units.map(function (u) {
          var site = siteById[u.site_id];
          return '<option value="' + u.unit_id + '"' + (String(state.unit) === String(u.unit_id) ? ' selected' : '') + '>' +
            UI.esc(u.serial_number) + (site ? ' · ' + UI.esc(site.site_name) : '') + '</option>';
        }).join('') + '</select></label>' +
      '<span class="filterbar__count" id="log-count">' + UI.plural(filtered.length, 'log') + '</span>' +
    '</div>';

    html += '<div class="panel"><div class="table-wrap"><table class="table--ledger">' +
      '<caption class="sr-only">Maintenance logs with unit, performed-by user and status</caption>' +
      '<thead><tr><th scope="col">Service date</th><th scope="col">Unit / site</th><th scope="col">Issue</th>' +
      '<th scope="col">Technician</th><th scope="col" class="num">Cost</th><th scope="col">Status</th>' +
      (Auth.canWrite('maintenance') ? '<th scope="col"></th>' : '') + '</tr></thead>' +
      '<tbody id="log-rows">' + (rows || '<tr data-empty><td colspan="7" class="table-empty">No maintenance recorded for this unit yet.</td></tr>') + '</tbody>' +
    '</table></div></div>' +
    '<p class="page-footnote">technician_id points at users, unit_id points at generation_unit. Both parents must exist, ' +
      'and the add form picks them from their source tables rather than accepting free text.</p>';

    root.innerHTML = html;

    var statusFilter = root.querySelector('#log-status-filter');
    var unitFilter = root.querySelector('#log-unit-filter');
    var count = root.querySelector('#log-count');
    var empty = root.querySelector('[data-empty]');

    function apply() {
      state.status = statusFilter.value;
      state.unit = unitFilter.value;
      var visible = 0;
      Array.prototype.forEach.call(root.querySelectorAll('[data-log-row]'), function (row) {
        var show = (state.status === 'all' || row.getAttribute('data-status') === state.status) &&
          (state.unit === 'all' || row.getAttribute('data-unit') === String(state.unit));
        row.hidden = !show;
        if (show) visible++;
      });
      count.textContent = UI.plural(visible, 'log');
      if (empty) {
        empty.hidden = visible > 0;
        empty.querySelector('td').textContent = state.unit !== 'all'
          ? 'No maintenance recorded for this unit yet.'
          : 'No maintenance logs match this filter.';
      }
    }
    statusFilter.addEventListener('change', apply);
    unitFilter.addEventListener('change', apply);
    if (state.status !== 'all' || state.unit !== 'all') apply();

    var newBtn = root.querySelector('#new-log');
    if (newBtn) newBtn.addEventListener('click', function () { openForm(null); });

    Array.prototype.forEach.call(root.querySelectorAll('[data-edit-log]'), function (button) {
      button.addEventListener('click', function () {
        openForm(DB.getById('maintenance_log', Number(button.getAttribute('data-edit-log'))));
      });
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-delete-log]'), function (button) {
      button.addEventListener('click', function () {
        removeLog(DB.getById('maintenance_log', Number(button.getAttribute('data-delete-log'))));
      });
    });
  }

  window.Pages.maintenance = {
    title: 'Maintenance log',
    render: render
  };
})();
