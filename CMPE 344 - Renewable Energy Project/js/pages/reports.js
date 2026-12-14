(function () {
  'use strict';

  window.Pages = window.Pages || {};

  var REPORTS = [
    {
      view: 'v_report_site_capacity',
      title: 'Installed capacity per site',
      note: 'Each site with its owner, number of units, total rated power and share of the whole fleet.',
      bar: 'total_rated_kw'
    },
    {
      view: 'v_report_unit_output',
      title: 'Energy generated per unit',
      note: 'Each unit with its number of readings, total and average output, and total exported.',
      bar: 'total_generated_kwh'
    },
    {
      view: 'v_report_units_above_average',
      title: 'Units above the average output',
      note: 'Units whose total generation is higher than the average of all units.',
      bar: 'total_generated_kwh'
    },
    {
      view: 'v_report_technician_workload',
      title: 'Technician workload and cost',
      note: 'Maintenance jobs per technician, how many are still open, and their total and average cost.',
      bar: 'total_cost_usd'
    },
    {
      view: 'v_report_open_alerts',
      title: 'Open alerts by severity',
      note: 'Every unresolved alert with its site and unit, most severe first.'
    },
    {
      view: 'v_report_customer_billing',
      title: 'Billing per customer',
      note: 'Bills, energy billed, total and average bill, and the amount still unpaid per customer.',
      bar: 'total_billed_usd'
    },
    {
      view: 'v_report_users_per_group',
      title: 'Users per group',
      note: 'How many users each group has, by access level.'
    }
  ];

  function label(column) {
    return column.replace(/_pct$/, ' %').replace(/_usd$/, ' (USD)').replace(/_kwh$/, ' kWh').replace(/_kw$/, ' kW')
      .replace(/_/g, ' ').replace(/^./, function (c) { return c.toUpperCase(); });
  }

  function cell(column, value) {
    var UI = window.UI;
    if (value == null) return '<span class="muted">—</span>';
    if (column === 'severity') return UI.severityMark(value);
    if (column === 'status') return UI.siteStatusMark(value);
    if (/_at$/.test(column)) return UI.fmtDateTime(value);
    if (typeof value === 'number') {
      if (/_usd$/.test(column)) return UI.money(value);
      if (/_pct$/.test(column)) return UI.num(value, 1);
      if (/_kwh$|_kw$|^avg_/.test(column)) return UI.num(value, 1);
      return UI.num(value);
    }
    return UI.esc(value);
  }

  function isNumeric(rows, column) {
    return rows.some(function (row) { return typeof row[column] === 'number'; });
  }

  function tableHtml(report, rows) {
    var UI = window.UI;
    if (!rows.length) return UI.empty('No rows', 'The view returned no rows for the current data.');
    var columns = Object.keys(rows[0]);
    report = Object.assign({}, report, { bar: report.bar && columns.indexOf(report.bar) >= 0 ? report.bar : null });
    var max = report.bar ? Math.max.apply(null, rows.map(function (r) { return Number(r[report.bar]) || 0; }).concat([1])) : 0;
    return '<div class="table-wrap"><table class="table--ledger report-table">' +
      '<caption class="sr-only">' + UI.esc(report.title) + '</caption>' +
      '<thead><tr>' + columns.map(function (c) {
        return '<th scope="col"' + (isNumeric(rows, c) ? ' class="num"' : '') + '>' + UI.esc(label(c)) + '</th>';
      }).join('') + (report.bar ? '<th scope="col" class="report-bar-head"></th>' : '') + '</tr></thead>' +
      '<tbody>' + rows.map(function (row) {
        return '<tr>' + columns.map(function (c) {
          return '<td' + (isNumeric(rows, c) ? ' class="num"' : '') + '>' + cell(c, row[c]) + '</td>';
        }).join('') + (report.bar ? '<td class="report-bar-cell"><span class="report-bar"><span style="width:' +
          ((Number(row[report.bar]) || 0) / max * 100).toFixed(1) + '%"></span></span></td>' : '') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }

  function render(root) {
    var UI = window.UI, DB = window.DB;
    var html = UI.pageHead({
      num: '08',
      section: 'Reports',
      title: 'Management reports',
      description: REPORTS.length + ' statistics read live from SQL views in the database'
    });

    html += '<nav class="report-index" aria-label="Reports on this page">' + REPORTS.map(function (r, i) {
      return '<a href="#report-' + i + '" data-jump="report-' + i + '">' + UI.esc(r.title) + '</a>';
    }).join('') + '</nav>';

    html += REPORTS.map(function (report, i) {
      return '<section class="panel report-panel" id="report-' + i + '">' +
        '<div class="panel__head"><div><p class="eyebrow mono">' + UI.esc(report.view) + '</p><h2>' + UI.esc(report.title) + '</h2></div>' +
          '<span class="panel__meta" data-report-count="' + i + '">Loading…</span></div>' +
        '<div class="report-meta"><p>' + UI.esc(report.note) + '</p></div>' +
        '<div data-report-body="' + i + '"><p class="report-loading">Loading from the database…</p></div>' +
      '</section>';
    }).join('');

    html += '<p class="page-footnote">Each report is a SELECT on a view in the database. ' +
      'The views are calculated by PostgreSQL every time this page opens, so they always match the current data.</p>';

    root.innerHTML = html;

    Array.prototype.forEach.call(root.querySelectorAll('[data-jump]'), function (link) {
      link.addEventListener('click', function (event) {
        event.preventDefault();
        var target = root.querySelector('#' + link.getAttribute('data-jump'));
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    REPORTS.forEach(function (report, i) {
      var body = root.querySelector('[data-report-body="' + i + '"]');
      var count = root.querySelector('[data-report-count="' + i + '"]');
      DB.fetchView(report.view).then(function (rows) {
        body.innerHTML = tableHtml(report, rows);
        count.textContent = UI.plural(rows.length, 'row');
      }).catch(function (err) {
        var missing = err && (err.code === 'PGRST205' || err.code === '42P01' || /not been created/.test(err.message || ''));
        body.innerHTML = missing
          ? '<p class="report-waiting">Waiting for the backend: this report appears once the view <span class="mono">' +
            UI.esc(report.view) + '</span> is created in the database.</p>'
          : '<p class="form-alert report-error">' + UI.esc(err.message || String(err)) + '</p>';
        count.textContent = missing ? 'Not created yet' : 'Not available';
      });
    });
  }

  window.Pages.reports = {
    title: 'Reports',
    render: render
  };
})();
