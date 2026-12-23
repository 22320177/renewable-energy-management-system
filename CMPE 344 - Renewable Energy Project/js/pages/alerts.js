/* Alerts — severity ordering, resolve toggle, add/edit. */
(function () {
  'use strict';

  window.Pages = window.Pages || {};

  var state = { status: 'all', severity: 'all' };
  var SEVERITIES = [
    { value: 'Critical', label: 'Critical' },
    { value: 'High', label: 'High' },
    { value: 'Medium', label: 'Medium' },
    { value: 'Low', label: 'Low' }
  ];

  function unitOptions(selected) {
    return window.Auth.visibleUnits().map(function (unit) {
      var site = window.DB.getById('energy_site', unit.site_id);
      return { value: unit.unit_id, label: unit.serial_number + ' · ' + (site ? site.site_name : '') };
    }).sort(function (a, b) { return a.label.localeCompare(b.label); });
  }

  function openForm(alert) {
    var UI = window.UI, DB = window.DB, Auth = window.Auth;
    if (!Auth.canWrite('alerts')) return;
    var editing = !!alert;
    alert = alert || null;

    var modal = UI.modal({
      eyebrow: editing ? 'Edit alert' : 'New alert',
      title: editing ? 'Alert ' + alert.alert_id : 'Record an alert',
      description: 'Every alert is triggered by one unit. Unit and site are shown together in the log.',
      body: '<form id="alert-form" novalidate><div class="form-grid">' +
        UI.field({ formId: 'af', label: 'Unit', name: 'unit_id', type: 'select', required: true, wide: true,
          options: unitOptions(), value: alert ? alert.unit_id : '',
          placeholder: 'Choose the unit that triggered this…',
          hint: 'FK: system_alert.unit_id → generation_unit' }) +
        UI.field({ formId: 'af', label: 'Severity', name: 'severity', type: 'select', required: true,
          options: SEVERITIES, value: alert ? alert.severity : 'Medium' }) +
        UI.field({ formId: 'af', label: 'Triggered at', name: 'triggered_at', type: 'datetime-local', required: true,
          value: alert ? String(alert.triggered_at).slice(0, 16) : UI.nowLocal() }) +
        UI.field({ formId: 'af', label: 'Message', name: 'alert_message', type: 'textarea', required: true, wide: true,
          rows: 3, value: alert ? alert.alert_message : '', placeholder: 'What happened, in plain language?' }) +
      '</div>' + UI.checkbox({ formId: 'af', name: 'is_resolved', label: 'Already resolved', checked: alert ? alert.is_resolved : false }) +
      '</form>',
      footer: '<button type="button" class="btn" data-cancel>Cancel</button>' +
        '<button type="submit" class="btn btn--primary" form="alert-form">' + (editing ? 'Save changes' : 'Add alert') + '</button>'
    });

    var form = modal.el.querySelector('#alert-form');
    modal.footer.querySelector('[data-cancel]').addEventListener('click', modal.close);

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      UI.clearErrors(form);
      var values = Object.fromEntries(new FormData(form).entries());
      var ok = true;
      if (!values.unit_id) { UI.setError(form, 'unit_id', 'Choose the unit that triggered the alert.'); ok = false; }
      if (!values.severity) { UI.setError(form, 'severity', 'Choose a severity.'); ok = false; }
      if (!values.triggered_at) { UI.setError(form, 'triggered_at', 'Choose when the alert was triggered.'); ok = false; }
      if (!values.alert_message.trim()) { UI.setError(form, 'alert_message', 'Write a short message.'); ok = false; }
      if (!ok) { UI.focusFirstError(form); return; }

      var payload = {
        unit_id: Number(values.unit_id),
        severity: values.severity,
        alert_message: values.alert_message.trim(),
        triggered_at: values.triggered_at,
        is_resolved: form.querySelector('[name="is_resolved"]').checked
      };
      if (editing) {
        DB.update('system_alert', alert.alert_id, payload);
        UI.toast('Alert updated.');
      } else {
        DB.insert('system_alert', payload);
        UI.toast('Alert added.');
      }
      modal.close();
      window.Router.refresh();
    });
  }

  function toggleResolved(alert) {
    window.DB.update('system_alert', alert.alert_id, { is_resolved: !alert.is_resolved });
    window.UI.toast(alert.is_resolved ? 'Alert reopened.' : 'Alert marked resolved.', alert.is_resolved ? 'warn' : 'ok');
    window.Router.refresh();
  }

  function removeAlert(alert) {
    var UI = window.UI;
    UI.confirm({
      eyebrow: 'Delete alert',
      title: 'Delete this alert?',
      message: alert.alert_message,
      detail: 'system_alert has no child tables, so it can be deleted directly.',
      confirmLabel: 'Delete alert', danger: true
    }).then(function (yes) {
      if (!yes) return;
      window.DB.remove('system_alert', alert.alert_id);
      UI.toast('Alert deleted.', 'warn');
      window.Router.refresh();
    });
  }

  function render(root, ctx) {
    var DB = window.DB, UI = window.UI, Auth = window.Auth;
    if (ctx.query.status === 'open' || ctx.query.status === 'resolved') state.status = ctx.query.status;
    if (ctx.query.severity && SEVERITIES.some(function (s) { return s.value === ctx.query.severity; })) {
      state.severity = ctx.query.severity;
    }

    var alerts = Auth.visibleAlerts().sort(UI.severitySort);
    var units = Auth.visibleUnits();
    var unitById = {};
    units.forEach(function (u) { unitById[u.unit_id] = u; });
    var siteById = {};
    Auth.visibleSites().forEach(function (s) { siteById[s.site_id] = s; });
    var open = alerts.filter(function (a) { return !a.is_resolved; });
    var critical = open.filter(function (a) { return a.severity === 'Critical'; });

    var filtered = alerts.filter(function (alert) {
      return (state.status === 'all' ||
        (state.status === 'open' ? !alert.is_resolved : alert.is_resolved)) &&
        (state.severity === 'all' || alert.severity === state.severity);
    });

    var rows = filtered.map(function (alert) {
      var unit = unitById[alert.unit_id];
      var site = unit ? siteById[unit.site_id] : null;
      return '<tr data-alert-row data-status="' + (alert.is_resolved ? 'resolved' : 'open') + '" data-severity="' + UI.esc(alert.severity) + '"' +
        (alert.is_resolved ? ' class="row--resolved"' : '') + '>' +
        '<td>' + UI.severityMark(alert.severity) + '</td>' +
        '<td class="issue-cell">' + UI.esc(alert.alert_message) + '</td>' +
        '<td><a class="row-link mono" href="#/units/' + alert.unit_id + '">' + UI.esc(unit ? unit.serial_number : 'Unknown unit') + '</a>' +
          '<div class="cell-note">' + UI.esc(site ? site.site_name : '—') + '</div></td>' +
        '<td class="mono">' + UI.fmtDateTime(alert.triggered_at) + '</td>' +
        '<td>' + (alert.is_resolved ? UI.dot('idle', 'Resolved') : UI.dot('warn', 'Open')) + '</td>' +
        (Auth.canWrite('alerts') ? '<td class="cell-actions">' +
          '<button type="button" class="btn btn--sm" data-toggle-alert="' + alert.alert_id + '">' + (alert.is_resolved ? 'Reopen' : 'Resolve') + '</button>' +
          '<button type="button" class="btn btn--ghost btn--sm" data-edit-alert="' + alert.alert_id + '">Edit</button>' +
          '<button type="button" class="btn btn--ghost btn--sm btn--quiet-danger" data-delete-alert="' + alert.alert_id + '">Delete</button></td>' : '') +
      '</tr>';
    }).join('');

    var html = UI.pageHead({
      num: '06',
      section: 'Alerts',
      title: 'Alerts',
      description: UI.plural(alerts.length, 'alert') + ' · ' + open.length + ' open' +
        (critical.length ? ' · ' + critical.length + ' critical' : '') + ' · sorted by severity, then newest',
      actions: Auth.canWrite('alerts') ? '<button type="button" class="btn btn--primary" id="new-alert">New alert</button>' : ''
    });

    html += '<div class="filterbar">' +
      '<label class="filter"><span>State</span><select id="alert-status-filter">' +
        '<option value="all"' + (state.status === 'all' ? ' selected' : '') + '>All alerts</option>' +
        '<option value="open"' + (state.status === 'open' ? ' selected' : '') + '>Open only</option>' +
        '<option value="resolved"' + (state.status === 'resolved' ? ' selected' : '') + '>Resolved only</option>' +
      '</select></label>' +
      '<label class="filter"><span>Severity</span><select id="alert-severity-filter"><option value="all">All severities</option>' +
        SEVERITIES.map(function (s) {
          return '<option value="' + s.value + '"' + (state.severity === s.value ? ' selected' : '') + '>' + s.label + '</option>';
        }).join('') + '</select></label>' +
      '<span class="filterbar__count" id="alert-count">' + UI.plural(filtered.length, 'alert') + '</span>' +
    '</div>';

    html += '<div class="panel"><div class="table-wrap"><table class="table--ledger">' +
      '<caption class="sr-only">Alerts ordered by severity and triggered time, with unit and site</caption>' +
      '<thead><tr><th scope="col">Severity</th><th scope="col">Alert</th><th scope="col">Unit / site</th>' +
      '<th scope="col">Triggered</th><th scope="col">State</th>' +
      (Auth.canWrite('alerts') ? '<th scope="col"></th>' : '') + '</tr></thead>' +
      '<tbody id="alert-rows">' + (rows || '<tr data-empty><td colspan="6" class="table-empty">No alerts match this filter.</td></tr>') + '</tbody>' +
    '</table></div></div>' +
    '<p class="page-footnote">Severity order is critical → high → medium → low, then triggered_at descending. ' +
      'Resolve flips is_resolved on the alert row; it does not create or delete anything.</p>';

    root.innerHTML = html;

    var statusFilter = root.querySelector('#alert-status-filter');
    var severityFilter = root.querySelector('#alert-severity-filter');
    var count = root.querySelector('#alert-count');
    var empty = root.querySelector('[data-empty]');

    function apply() {
      state.status = statusFilter.value;
      state.severity = severityFilter.value;
      var visible = 0;
      Array.prototype.forEach.call(root.querySelectorAll('[data-alert-row]'), function (row) {
        var show = (state.status === 'all' || row.getAttribute('data-status') === state.status) &&
          (state.severity === 'all' || row.getAttribute('data-severity') === state.severity);
        row.hidden = !show;
        if (show) visible++;
      });
      count.textContent = UI.plural(visible, 'alert');
      if (empty) {
        empty.hidden = visible > 0;
        empty.querySelector('td').textContent = alerts.length ? 'No alerts match this filter.' : 'No alerts are visible to this account.';
      }
    }
    statusFilter.addEventListener('change', apply);
    severityFilter.addEventListener('change', apply);
    if (state.status !== 'all' || state.severity !== 'all') apply();

    var newBtn = root.querySelector('#new-alert');
    if (newBtn) newBtn.addEventListener('click', function () { openForm(null); });

    Array.prototype.forEach.call(root.querySelectorAll('[data-toggle-alert]'), function (button) {
      button.addEventListener('click', function () {
        toggleResolved(DB.getById('system_alert', Number(button.getAttribute('data-toggle-alert'))));
      });
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-edit-alert]'), function (button) {
      button.addEventListener('click', function () {
        openForm(DB.getById('system_alert', Number(button.getAttribute('data-edit-alert'))));
      });
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-delete-alert]'), function (button) {
      button.addEventListener('click', function () {
        removeAlert(DB.getById('system_alert', Number(button.getAttribute('data-delete-alert'))));
      });
    });
  }

  window.Pages.alerts = {
    title: 'Alerts',
    render: render
  };
})();
