(function () {
  'use strict';

  window.Pages = window.Pages || {};

  function userName(id) { return window.DB.userName(id); }

  window.Pages.overview = {
    title: 'Overview',
    render: function (root) {
      var DB = window.DB, UI = window.UI, Auth = window.Auth;
      var user = Auth.current();
      var today = new Date();
      var sites = Auth.visibleSites();
      var siteIds = Auth.visibleSiteIds();
      var units = Auth.visibleUnits();
      var unitIds = units.map(function (u) { return String(u.unit_id); });
      var unitById = {};
      units.forEach(function (u) { unitById[u.unit_id] = u; });

      var readings = DB.getAll('energy_reading').filter(function (r) {
        return unitIds.indexOf(String(r.unit_id)) >= 0;
      });
      var latestTime = readings.map(function (r) { return r.reading_time; }).sort().pop();
      var month = latestTime ? String(latestTime).slice(0, 7) : UI.monthKey(today);
      var monthReadings = readings.filter(function (r) {
        return String(r.reading_time).slice(0, 7) === month;
      });
      var monthGenerated = monthReadings.reduce(function (sum, r) { return sum + Number(r.generated_kwh); }, 0);
      var monthExported = monthReadings.reduce(function (sum, r) { return sum + Number(r.exported_kwh); }, 0);
      var co2 = monthGenerated * DB.CO2_FACTOR;

      var capacity = sites.reduce(function (sum, site) { return sum + DB.siteCapacity(site.site_id); }, 0);
      var openAlerts = Auth.visibleAlerts().filter(function (a) { return !a.is_resolved; }).sort(UI.severitySort);
      var allBills = Auth.visibleBills();
      var unpaid = allBills.filter(function (b) { return b.payment_status !== 'Paid'; })
        .sort(function (a, b) {
          var rank = { Overdue: 0, Unpaid: 1, 'Partially Paid': 2, Paid: 3 };
          var diff = (rank[a.payment_status] == null ? 9 : rank[a.payment_status]) - (rank[b.payment_status] == null ? 9 : rank[b.payment_status]);
          return diff !== 0 ? diff : String(b.billing_month).localeCompare(String(a.billing_month));
        });
      var outstanding = unpaid.reduce(function (sum, b) { return sum + DB.billTotal(b); }, 0);
      var showBilling = Auth.canAccess('billing');

      if (Auth.isCustomer()) {
        renderCustomer(root, user, allBills, unpaid, outstanding);
        return;
      }

      var byDay = {};
      readings.forEach(function (r) {
        var day = String(r.reading_time).slice(0, 10);
        byDay[day] = (byDay[day] || 0) + Number(r.generated_kwh);
      });
      var sparkValues = Object.keys(byDay).sort().slice(-30).map(function (day) { return byDay[day]; });
      var sparkTotal = sparkValues.reduce(function (a, b) { return a + b; }, 0);

      var unitAlertMap = {};
      openAlerts.forEach(function (alert) {
        unitAlertMap[alert.unit_id] = (unitAlertMap[alert.unit_id] || 0) + 1;
      });
      var siteAlertMap = {};
      units.forEach(function (u) {
        siteAlertMap[u.site_id] = (siteAlertMap[u.site_id] || 0) + (unitAlertMap[u.unit_id] || 0);
      });

      var unitSiteMap = {};
      units.forEach(function (u) { unitSiteMap[u.unit_id] = u.site_id; });

      var html = UI.pageHead({
        num: '01',
        section: 'Overview',
        title: Auth.isOwner() ? 'Your sites, in short' : 'Operations at a glance',
        description: UI.fmtDate(UI.todayISO()) + ' · ' + UI.plural(sites.length, 'site') +
          ' · ' + UI.plural(units.length, 'generation unit'),
        actions: (Auth.canWrite('readings') ? '<a class="btn btn--primary" href="#/readings?add=1">Add a reading</a>' : '') +
          '<a class="btn" href="#/sites">' + (Auth.isOwner() ? 'Your sites' : 'All sites') + '</a>'
      });

      var critical = openAlerts.filter(function (a) { return a.severity === 'Critical'; })[0];
      if (critical) {
        var criticalUnit = unitById[critical.unit_id];
        var criticalSite = criticalUnit ? DB.getById('energy_site', criticalUnit.site_id) : null;
        html += '<div class="notice notice--fault">' +
          '<div><span class="notice__kicker">Open critical alert</span>' +
          '<p>' + UI.esc(critical.alert_message) + '</p>' +
          '<span class="notice__meta">' + UI.esc(criticalUnit ? criticalUnit.serial_number : 'Unit') +
          (criticalSite ? ' · ' + UI.esc(criticalSite.site_name) : '') + ' · ' + UI.fmtDateTime(critical.triggered_at) + '</span></div>' +
          '<a class="btn btn--sm" href="#/alerts?status=open">Review alerts</a></div>';
      }

      var maxCapacity = Math.max.apply(null, sites.map(function (s) { return DB.siteCapacity(s.site_id); }).concat([1]));
      var capacityBars = sites.map(function (site) {
        var cap = DB.siteCapacity(site.site_id);
        var width = Math.max(2, (cap / maxCapacity) * 100);
        var siteUnits = units.filter(function (u) { return String(u.site_id) === String(site.site_id); }).length;
        return '<a class="cap-row" href="#/sites/' + site.site_id + '">' +
          '<span class="cap-row__name">' + UI.esc(site.site_name) + '</span>' +
          '<span class="cap-row__bar"><span style="width:' + width.toFixed(1) + '%"></span></span>' +
          '<span class="cap-row__val">' + UI.num(cap, 1) + '</span>' +
          '<span class="cap-row__unit">kW</span>' +
          '<span class="cap-row__count">' + siteUnits + '</span>' +
          '</a>';
      }).join('');

      var siteGen = {};
      monthReadings.forEach(function (r) {
        var siteId = unitSiteMap[r.unit_id];
        siteGen[siteId] = (siteGen[siteId] || 0) + Number(r.generated_kwh);
      });

      html += '<div class="overview-top">' +
        '<section class="panel capacity-panel">' +
          '<div class="panel__head"><div><p class="eyebrow">Fleet</p><h2>Installed capacity</h2></div>' +
            '<span class="panel__meta">' + UI.plural(units.length, 'unit') + '</span></div>' +
          '<div class="capacity-figure">' + UI.num(capacity, 1) + '<span class="capacity-figure__unit">kW</span>' + UI.calc('sum of generation_unit.rated_power_kw') + '</div>' +
          '<p class="capacity-note">Sum of rated power for every generation unit on the sites in scope. ' +
            'Readings are recorded per unit, so the totals below are added up across all units.</p>' +
          '<div class="cap-head"><span>Site</span><span>Capacity</span><span>Units</span></div>' +
          '<div class="cap-list">' + (capacityBars || '<p class="muted">No sites in scope.</p>') + '</div>' +
          '<div class="spark-block">' +
            '<div class="spark-block__head"><span>Generation per day, latest 30 days with readings</span><span class="mono">' + UI.num(sparkTotal / 1000, 1) + ' MWh</span></div>' +
            (sparkValues.length >= 3 ? window.Charts.sparkline(sparkValues, { width: 720, height: 62 })
              : '<p class="muted spark-empty">Not enough days of readings to draw a trend yet.</p>') +
          '</div>' +
        '</section>' +
        '<div class="overview-side">' +
          '<section class="panel panel--pad stat-panel">' +
            '<div class="panel__head"><div><p class="eyebrow">' + UI.fmtMonth(month) + '</p><h2>Latest month</h2></div></div>' +
            '<dl class="stat-list">' +
              '<div><dt>Generated</dt><dd><span class="stat-figure">' + UI.num(monthGenerated / 1000, 1) + '</span> <span class="stat-unit">MWh</span></dd></div>' +
              '<div><dt>Exported to grid</dt><dd><span class="stat-figure">' + UI.num(monthExported / 1000, 1) + '</span> <span class="stat-unit">MWh</span></dd></div>' +
              '<div><dt>CO₂ saved</dt><dd><span class="stat-figure">' + UI.num(co2 / 1000, 1) + '</span> <span class="stat-unit">t</span>' + UI.calc('generated_kwh × 0.42') + '</dd></div>' +
              '<div><dt>Open alerts</dt><dd class="stat-figure stat-figure--warn">' + openAlerts.length + '</dd></div>' +
              (showBilling ? '<div><dt>Unpaid bills</dt><dd class="stat-figure ' + (unpaid.length ? 'stat-figure--fault' : '') + '">' + unpaid.length +
                (unpaid.length ? ' <span class="stat-unit">' + UI.money(outstanding) + '</span>' : '') + '</dd></div>' : '') +
            '</dl>' +
          '</section>' +
          '<section class="panel attention-panel">' +
            '<div class="panel__head"><div><h2>Needs attention</h2></div><a class="text-link" href="#/alerts">All alerts</a></div>' +
            (openAlerts.length ? '<ul class="attention-list">' + openAlerts.slice(0, 4).map(function (alert) {
              var unit = unitById[alert.unit_id];
              var site = unit ? DB.getById('energy_site', unit.site_id) : null;
              return '<li><a href="#/alerts?status=open"><span class="attention-list__top">' +
                UI.severityMark(alert.severity) + '<span class="attention-list__time mono">' + UI.fmtDay(alert.triggered_at) + '</span></span>' +
                '<span class="attention-list__msg">' + UI.esc(alert.alert_message) + '</span>' +
                '<span class="attention-list__meta">' + UI.esc(unit ? unit.serial_number : '—') +
                (site ? ' · ' + UI.esc(site.site_name) : '') + '</span></a></li>';
            }).join('') + '</ul>' : UI.empty('Nothing open', 'No unresolved alerts on these sites.')) +
          '</section>' +
        '</div>' +
      '</div>';

      var siteRows = sites.map(function (site) {
        var cap = DB.siteCapacity(site.site_id);
        var count = units.filter(function (u) { return String(u.site_id) === String(site.site_id); }).length;
        return '<tr>' +
          '<td><a class="row-link" href="#/sites/' + site.site_id + '">' + UI.esc(site.site_name) + '</a>' +
            '<div class="cell-note mono">' + UI.esc(site.gps_coords || '') + '</div></td>' +
          '<td>' + UI.esc(site.city) + '</td>' +
          '<td class="num">' + count + '</td>' +
          '<td class="num">' + UI.num(cap, 1) + '</td>' +
          '<td class="num">' + UI.num(siteGen[site.site_id] || 0, 1) + '</td>' +
          '<td>' + (siteAlertMap[site.site_id] ? '<span class="figure-inline figure-inline--warn">' + siteAlertMap[site.site_id] + '</span>' : '<span class="muted">0</span>') + '</td>' +
          '<td>' + UI.siteStatusMark(site.status) + '</td>' +
          (Auth.isOwner() ? '' : '<td>' + UI.esc(userName(site.owner_id)) + '</td>') +
          '</tr>';
      }).join('');

      html += '<div class="overview-split' + (showBilling ? '' : ' overview-split--single') + '">' +
        '<section class="panel">' +
          '<div class="panel__head"><div><p class="eyebrow">Sites</p><h2>' + (Auth.isOwner() ? 'Your sites' : 'Sites in scope') + '</h2></div>' +
            '<a class="text-link" href="#/sites">Open sites</a></div>' +
          '<div class="table-wrap"><table class="table--ledger">' +
            '<caption class="sr-only">Sites and their current operational totals</caption>' +
            '<thead><tr><th scope="col">Site</th><th scope="col">City</th><th scope="col" class="num">Units</th>' +
            '<th scope="col" class="num">Capacity kW</th><th scope="col" class="num">' + UI.esc(UI.fmtMonth(month)) + ' kWh</th>' +
            '<th scope="col" class="num">Alerts</th><th scope="col">Status</th>' +
            (Auth.isOwner() ? '' : '<th scope="col">Owner</th>') + '</tr></thead><tbody>' +
            (siteRows || '<tr><td colspan="8" class="table-empty">No sites are assigned to this account yet.</td></tr>') +
          '</tbody></table></div>' +
        '</section>' +
        (showBilling ? '<section class="panel bills-panel">' +
          '<div class="panel__head"><div><p class="eyebrow">Account</p><h2>Bills waiting</h2></div>' +
            '<a class="text-link" href="#/billing">Billing</a></div>' +
          (unpaid.length ? '<ul class="bill-list">' + unpaid.slice(0, 4).map(function (bill) {
            var body = '<div class="bill-list__top"><span class="mono">' + UI.fmtMonth(bill.billing_month) + '</span>' +
              UI.paymentMark(bill.payment_status) + '</div>' +
              '<div class="bill-list__bottom"><span class="bill-list__amount">' + UI.money(DB.billTotal(bill)) + '</span>' +
              '<span class="cell-note">' + userName(bill.customer_id) + '</span></div>';
            return '<li><a href="#/billing/' + bill.bill_id + '">' + body + '</a></li>';
          }).join('') + '</ul>' : UI.empty('All settled', 'No unpaid bills for this account.')) +
        '</section>' : '') +
      '</div>';

      html += '<p class="page-footnote">Calculated figures are worked out on screen and are not stored: site capacity from rated power, ' +
        'CO₂ at ' + DB.CO2_FACTOR + ' kg per kWh, and bill amounts from consumed_kwh × rate_per_kwh.</p>';

      root.innerHTML = html;
    }
  };

  function renderCustomer(root, user, bills, unpaid, outstanding) {
    var DB = window.DB, UI = window.UI;
    var sorted = bills.slice().sort(function (a, b) { return String(b.billing_month).localeCompare(String(a.billing_month)); });
    var consumed = bills.reduce(function (sum, b) { return sum + Number(b.consumed_kwh); }, 0);
    var html = UI.pageHead({
      num: '01',
      section: 'Overview',
      title: 'Your account',
      description: UI.fmtDate(UI.todayISO()) + ' · ' + UI.plural(bills.length, 'bill') + ' on file',
      actions: '<a class="btn btn--primary" href="#/billing">All bills</a>'
    });
    html += '<div class="stat-band stat-band--billing">' +
      '<div class="stat-band__item"><span class="stat-band__label">Outstanding</span><span class="stat-band__value">' + UI.money(outstanding) + '</span></div>' +
      '<div class="stat-band__item"><span class="stat-band__label">Unpaid bills</span><span class="stat-band__value ' + (unpaid.length ? 'is-warn' : '') + '">' + unpaid.length + '</span></div>' +
      '<div class="stat-band__item"><span class="stat-band__label">Energy billed</span><span class="stat-band__value">' + UI.num(consumed, 1) + '<small> kWh</small></span></div>' +
      '<div class="stat-band__item"><span class="stat-band__label">Customer ID</span><span class="stat-band__value">' + user.user_id + '</span></div>' +
    '</div>';
    html += '<section class="panel">' +
      '<div class="panel__head"><div><p class="eyebrow">energy_bill</p><h2>Your bills</h2></div><a class="text-link" href="#/billing">Billing</a></div>' +
      '<div class="table-wrap"><table class="table--ledger">' +
        '<caption class="sr-only">Your bills, newest month first</caption>' +
        '<thead><tr><th scope="col">Month</th><th scope="col" class="num">Consumed kWh</th><th scope="col" class="num">Rate</th>' +
        '<th scope="col" class="num">Amount due <span class="calc-mark">calc</span></th><th scope="col">Payment</th><th scope="col"></th></tr></thead><tbody>' +
        (sorted.map(function (bill) {
          return '<tr><td>' + UI.fmtMonth(bill.billing_month) + '</td>' +
            '<td class="num">' + UI.num(bill.consumed_kwh, 2) + '</td>' +
            '<td class="num">$' + Number(bill.rate_per_kwh).toFixed(4) + '</td>' +
            '<td class="num amount">' + UI.money(DB.billTotal(bill)) + '</td>' +
            '<td>' + UI.paymentMark(bill.payment_status) + '</td>' +
            '<td class="cell-actions"><a class="btn btn--sm" href="#/billing/' + bill.bill_id + '">Invoice</a></td></tr>';
        }).join('') || '<tr><td colspan="6" class="table-empty">No bills have been issued to this account yet.</td></tr>') +
      '</tbody></table></div></section>';
    html += '<p class="page-footnote">Amount due = consumed_kwh × rate_per_kwh, calculated on screen. ' +
      'Contact an administrator if a bill looks wrong.</p>';
    root.innerHTML = html;
  }
})();
