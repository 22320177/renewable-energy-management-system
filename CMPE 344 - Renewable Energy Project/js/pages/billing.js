/* Billing — bills per user and month, derived net payable, print invoice. */
(function () {
  'use strict';

  window.Pages = window.Pages || {};

  var state = { month: 'all', status: 'all' };
  var STATUS_OPTIONS = [
    { value: 'Paid', label: 'Paid' },
    { value: 'Unpaid', label: 'Unpaid'  },
    { value: 'Overdue', label: 'Overdue' },
    { value: 'Partially Paid', label: 'Partially Paid' }
  ];

  function userOptions(selected) {
    return window.DB.getAll('users').map(function (user) {
      var group = window.DB.getById('user_group', user.group_id);
      return {
        value: user.user_id,
        label: user.first_name + ' ' + user.last_name + ' · ' + (group ? window.UI.accessLevelLabel(group.access_level) : ''),
        sort: user.last_name + user.first_name
      };
    }).sort(function (a, b) { return a.sort.localeCompare(b.sort); });
  }

  function previewHtml(bill) {
    var DB = window.DB, UI = window.UI;
    var exportKwh = DB.billExportKwh(bill);
    var usage = DB.billUsageCharge(bill);
    var credit = DB.billExportCredit(bill);
    var net = DB.billNet(bill);
    return '<div class="bill-preview__row"><span>Consumption charge</span><span class="mono">' + UI.money(usage) + '</span></div>' +
      '<div class="bill-preview__row"><span>Export credit <span class="cell-note mono">' + UI.num(exportKwh, 1) + ' kWh × $' + DB.EXPORT_TARIFF.toFixed(2) + '</span></span>' +
        '<span class="mono">−' + UI.money(credit) + '</span></div>' +
      '<div class="bill-preview__row bill-preview__row--net"><span>Net payable ' + UI.calc('consumed_kwh × rate − export credit') + '</span>' +
        '<span class="mono">' + UI.money(net) + '</span></div>';
  }

  function openForm(bill) {
    var UI = window.UI, DB = window.DB, Auth = window.Auth;
    if (!Auth.canWrite('billing')) return;
    var editing = !!bill;
    bill = bill || null;
    var defaultMonth = UI.monthKey(new Date());
    var initial = bill || {
      customer_id: Auth.isAdmin() ? '' : Auth.current().user_id,
      billing_month: defaultMonth, rate_per_kwh: 0.29, consumed_kwh: 0, payment_status: 'Unpaid'
    };
    var monthInput = initial.billing_month ? String(initial.billing_month).slice(0, 7) : defaultMonth;

    var modal = UI.modal({
      eyebrow: editing ? 'Edit bill' : 'New bill',
      title: editing ? 'Bill #' + bill.bill_id : 'Create a bill',
      description: 'A bill is issued to one user. Net payable is derived from consumption, rate and that user’s exported energy in the billing month.',
      wide: true,
      body: '<form id="bill-form" novalidate><div class="form-grid">' +
        UI.field({ formId: 'bf', label: 'Billed to', name: 'customer_id', type: 'select', required: true, wide: true,
          options: userOptions(), value: initial.customer_id, placeholder: 'Choose the account…',
          hint: 'FK: energy_bill.customer_id → users' }) +
        UI.field({ formId: 'bf', label: 'Billing month', name: 'billing_month', type: 'month', required: true,
          value: monthInput }) +
        UI.field({ formId: 'bf', label: 'Payment status', name: 'payment_status', type: 'select', required: true,
          options: STATUS_OPTIONS, value: initial.payment_status }) +
        UI.field({ formId: 'bf', label: 'Rate (USD / kWh)', name: 'rate_per_kwh', type: 'number', required: true,
          min: '0.01', step: '0.001', value: initial.rate_per_kwh }) +
        UI.field({ formId: 'bf', label: 'Consumed (kWh)', name: 'consumed_kwh', type: 'number', required: true,
          min: '0', step: '1', value: initial.consumed_kwh }) +
      '</div>' +
      '<div class="bill-preview"><p class="eyebrow">Live calculation</p><div id="bill-preview-rows">' + previewHtml(initial) + '</div>' +
      '<p class="bill-preview__note">The bill table stores only the four columns above. Export credit uses ' +
        DB.EXPORT_TARIFF.toFixed(2) + ' USD per exported kWh from the owner’s sites in that month.</p></div>' +
      '</form>',
      footer: '<button type="button" class="btn" data-cancel>Cancel</button>' +
        '<button type="submit" class="btn btn--primary" form="bill-form">' + (editing ? 'Save changes' : 'Create bill') + '</button>'
    });

    var form = modal.el.querySelector('#bill-form');
    var preview = form.querySelector('#bill-preview-rows');
    function refreshPreview() {
      var values = Object.fromEntries(new FormData(form).entries());
      preview.innerHTML = previewHtml({
        customer_id: Number(values.customer_id) || 0,
        billing_month: (values.billing_month || '') + '-01',
        rate_per_kwh: Number(values.rate_per_kwh) || 0,
        consumed_kwh: Number(values.consumed_kwh) || 0
      });
    }
    Array.prototype.forEach.call(form.querySelectorAll('input, select'), function (input) {
      input.addEventListener('input', refreshPreview);
      input.addEventListener('change', refreshPreview);
    });
    modal.footer.querySelector('[data-cancel]').addEventListener('click', modal.close);

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      UI.clearErrors(form);
      var values = Object.fromEntries(new FormData(form).entries());
      var ok = true;
      if (!values.customer_id) { UI.setError(form, 'customer_id', 'Choose the customer this bill is for.'); ok = false; }
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(values.billing_month || '')) {
        UI.setError(form, 'billing_month', 'Choose a billing month.'); ok = false;
      } else if (values.customer_id) {
        var duplicateMonth = DB.getAll('energy_bill').some(function (other) {
          return String(other.customer_id) === String(values.customer_id) &&
            String(other.billing_month).slice(0, 7) === values.billing_month &&
            (!editing || other.bill_id !== bill.bill_id);
        });
        if (duplicateMonth) {
          UI.setError(form, 'billing_month', 'This customer already has a bill for that month.');
          ok = false;
        }
      }
      var rate = Number(values.rate_per_kwh);
      if (values.rate_per_kwh === '' || isNaN(rate) || rate <= 0) {
        UI.setError(form, 'rate_per_kwh', 'Rate must be above zero.'); ok = false;
      }
      var consumed = Number(values.consumed_kwh);
      if (values.consumed_kwh === '' || isNaN(consumed) || consumed < 0) {
        UI.setError(form, 'consumed_kwh', 'Consumed kWh must be zero or more.'); ok = false;
      }
      if (!values.payment_status) { UI.setError(form, 'payment_status', 'Choose a payment status.'); ok = false; }
      if (!ok) { UI.focusFirstError(form); return; }

      var payload = {
        customer_id: Number(values.customer_id),
        billing_month: values.billing_month + '-01',
        rate_per_kwh: rate,
        consumed_kwh: consumed,
        payment_status: values.payment_status
      };
      if (editing) {
        DB.update('energy_bill', bill.bill_id, payload);
        UI.toast('Bill updated.');
        modal.close();
        window.Router.refresh();
      } else {
        var saved = DB.insert('energy_bill', payload);
        UI.toast('Bill created for ' + DB.userName(saved.customer_id) + '.');
        modal.close();
        window.Router.navigate('#/billing/' + saved.bill_id);
      }
    });
  }

  function removeBill(bill) {
    var UI = window.UI;
    UI.confirm({
      eyebrow: 'Delete bill',
      title: 'Delete bill #' + bill.bill_id + '?',
      message: UI.fmtMonth(bill.billing_month) + ' · ' + window.DB.userName(bill.customer_id) + ' · ' + UI.money(window.DB.billNet(bill)) + ' net payable.',
      detail: 'energy_bill has no child tables. Deleting the bill does not touch any reading.',
      confirmLabel: 'Delete bill', danger: true
    }).then(function (yes) {
      if (!yes) return;
      window.DB.remove('energy_bill', bill.bill_id);
      UI.toast('Bill deleted.', 'warn');
      window.Router.navigate('#/billing');
    });
  }

  function renderList(root, ctx) {
    var DB = window.DB, UI = window.UI, Auth = window.Auth;
    if (ctx.query.month) state.month = ctx.query.month;
    if (ctx.query.status) state.status = ctx.query.status;

    var bills = Auth.visibleBills().sort(function (a, b) {
      var monthDiff = String(b.billing_month).localeCompare(String(a.billing_month));
      if (monthDiff !== 0) return monthDiff;
      return DB.userName(a.customer_id).localeCompare(DB.userName(b.customer_id));
    });
    var months = Array.from(new Set(bills.map(function (b) { return String(b.billing_month).slice(0, 7); }))).sort().reverse();
    if (state.month !== 'all' && months.indexOf(state.month) < 0) state.month = 'all';

    var unpaid = bills.filter(function (b) { return b.payment_status !== 'Paid'; });
    var overdue = bills.filter(function (b) { return b.payment_status === 'Overdue'; });
    var outstanding = unpaid.reduce(function (sum, b) { return sum + DB.billNet(b); }, 0);

    var filtered = bills.filter(function (bill) {
      return (state.month === 'all' || String(bill.billing_month).slice(0, 7) === state.month) &&
        (state.status === 'all' || bill.payment_status === state.status);
    });

    var rows = filtered.map(function (bill) {
      var exportKwh = DB.billExportKwh(bill);
      return '<tr data-bill-row data-month="' + UI.esc(String(bill.billing_month).slice(0, 7)) + '" data-status="' + UI.esc(bill.payment_status) + '">' +
        '<td class="mono">#' + String(bill.bill_id).padStart(4, '0') + '</td>' +
        (Auth.isCustomer() ? '' : '<td><a class="row-link" href="#/billing/' + bill.bill_id + '">' + UI.esc(DB.userName(bill.customer_id)) + '</a></td>') +
        '<td>' + UI.fmtMonth(bill.billing_month) + '</td>' +
        '<td class="num">' + UI.num(bill.consumed_kwh, 1) + '</td>' +
        '<td class="num">$' + Number(bill.rate_per_kwh).toFixed(3) + '</td>' +
        '<td class="num">' + UI.num(exportKwh, 1) + UI.calc('exported readings in billing month') + '</td>' +
        '<td class="num amount">' + UI.money(DB.billNet(bill)) + UI.calc('consumed × rate − export credit') + '</td>' +
        '<td>' + UI.paymentMark(bill.payment_status) + '</td>' +
        '<td class="cell-actions"><a class="btn btn--sm" href="#/billing/' + bill.bill_id + '">Invoice</a>' +
          (Auth.canWrite('billing') ? '<button type="button" class="btn btn--ghost btn--sm" data-edit-bill="' + bill.bill_id + '">Edit</button>' +
            '<button type="button" class="btn btn--ghost btn--sm btn--quiet-danger" data-delete-bill="' + bill.bill_id + '">Delete</button>' : '') +
        '</td>' +
      '</tr>';
    }).join('');

    var html = UI.pageHead({
      num: '07',
      section: 'Billing',
      title: 'Billing',
      description: UI.plural(bills.length, 'bill') + ' on file · ' + UI.money(outstanding) + ' outstanding · ' +
        overdue.length + ' overdue',
      actions: Auth.canWrite('billing') ? '<button type="button" class="btn btn--primary" id="new-bill">New bill</button>' : ''
    });

    html += '<div class="stat-band stat-band--billing">' +
      '<div class="stat-band__item"><span class="stat-band__label">Outstanding</span><span class="stat-band__value">' + UI.money(outstanding) + '</span></div>' +
      '<div class="stat-band__item"><span class="stat-band__label">Unpaid bills</span><span class="stat-band__value ' + (unpaid.length ? 'is-warn' : '') + '">' + unpaid.length + '</span></div>' +
      '<div class="stat-band__item"><span class="stat-band__label">Overdue</span><span class="stat-band__value ' + (overdue.length ? 'is-fault' : '') + '">' + overdue.length + '</span></div>' +
      '<div class="stat-band__item"><span class="stat-band__label">Paid</span><span class="stat-band__value">' + bills.filter(function (b) { return b.payment_status === 'Paid'; }).length + '</span></div>' +
    '</div>';

    html += '<div class="filterbar">' +
      '<label class="filter"><span>Billing month</span><select id="bill-month-filter"><option value="all">All months</option>' +
        months.map(function (month) {
          return '<option value="' + month + '"' + (state.month === month ? ' selected' : '') + '>' + UI.fmtMonth(month) + '</option>';
        }).join('') + '</select></label>' +
      '<label class="filter"><span>Payment status</span><select id="bill-status-filter"><option value="all">All statuses</option>' +
        STATUS_OPTIONS.map(function (s) {
          return '<option value="' + s.value + '"' + (state.status === s.value ? ' selected' : '') + '>' + s.label + '</option>';
        }).join('') + '</select></label>' +
      '<span class="filterbar__count" id="bill-count">' + UI.plural(filtered.length, 'bill') + '</span>' +
    '</div>';

    html += '<div class="panel"><div class="table-wrap"><table class="table--ledger">' +
      '<caption class="sr-only">Bills per user and month with derived net payable</caption>' +
      '<thead><tr><th scope="col">Bill</th>' + (Auth.isCustomer() ? '' : '<th scope="col">Customer</th>') +
      '<th scope="col">Month</th><th scope="col" class="num">Consumed kWh</th><th scope="col" class="num">Rate</th>' +
      '<th scope="col" class="num">Exported kWh <span class="calc-mark">calc</span></th>' +
      '<th scope="col" class="num">Net payable <span class="calc-mark">calc</span></th>' +
      '<th scope="col">Payment</th><th scope="col"></th></tr></thead>' +
      '<tbody id="bill-rows">' + (rows || '<tr data-empty><td colspan="9" class="table-empty">No bills match this filter.</td></tr>') + '</tbody>' +
    '</table></div></div>' +
    '<p class="page-footnote">Net payable = consumed_kwh × rate_per_kwh − (exported kWh × $' + DB.EXPORT_TARIFF.toFixed(2) +
      '). Only consumed_kwh, rate_per_kwh, billing_month and payment_status are stored in energy_bill. Open an invoice to print it.</p>';

    root.innerHTML = html;

    var monthFilter = root.querySelector('#bill-month-filter');
    var statusFilter = root.querySelector('#bill-status-filter');
    var count = root.querySelector('#bill-count');
    var empty = root.querySelector('[data-empty]');

    function apply() {
      state.month = monthFilter.value;
      state.status = statusFilter.value;
      var visible = 0;
      Array.prototype.forEach.call(root.querySelectorAll('[data-bill-row]'), function (row) {
        var show = (state.month === 'all' || row.getAttribute('data-month') === state.month) &&
          (state.status === 'all' || row.getAttribute('data-status') === state.status);
        row.hidden = !show;
        if (show) visible++;
      });
      count.textContent = UI.plural(visible, 'bill');
      if (empty) {
        empty.hidden = visible > 0;
        empty.querySelector('td').textContent = bills.length ? 'No bills match this filter.' : 'No bills have been issued to this account yet.';
      }
    }
    monthFilter.addEventListener('change', apply);
    statusFilter.addEventListener('change', apply);
    if (state.month !== 'all' || state.status !== 'all') apply();

    var newBtn = root.querySelector('#new-bill');
    if (newBtn) newBtn.addEventListener('click', function () { openForm(null); });
    Array.prototype.forEach.call(root.querySelectorAll('[data-edit-bill]'), function (button) {
      button.addEventListener('click', function () {
        openForm(DB.getById('energy_bill', Number(button.getAttribute('data-edit-bill'))));
      });
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-delete-bill]'), function (button) {
      button.addEventListener('click', function () {
        removeBill(DB.getById('energy_bill', Number(button.getAttribute('data-delete-bill'))));
      });
    });
  }

  function renderInvoice(root, id) {
    var DB = window.DB, UI = window.UI, Auth = window.Auth;
    var bill = DB.getById('energy_bill', Number(id));
    var allowed = Auth.visibleBills().some(function (b) { return String(b.bill_id) === String(id); });
    if (!bill || !allowed) {
      root.innerHTML = UI.pageHead({ num: '07', section: 'Invoice', title: 'Invoice not available', description: 'This bill does not exist or belongs to another account.' }) +
        '<div class="panel panel--pad">' + UI.empty('Nothing to print', 'Return to the billing list to choose a bill.', '<a class="btn" href="#/billing">Back to billing</a>') + '</div>';
      return;
    }

    var user = DB.getById('users', bill.customer_id);
    var usage = DB.billUsageCharge(bill);
    var exportKwh = DB.billExportKwh(bill);
    var credit = DB.billExportCredit(bill);
    var net = DB.billNet(bill);
    var carry = DB.billCreditBalance(bill);

    var html = UI.pageHead({
      num: '07',
      section: 'Invoice',
      title: 'Bill #' + String(bill.bill_id).padStart(4, '0'),
      description: UI.fmtMonth(bill.billing_month) + ' · ' + DB.userName(bill.customer_id) + ' · ' + UI.money(net) + ' net payable',
      actions: '<button type="button" class="btn btn--primary" id="print-invoice">Print invoice</button>' +
        (Auth.canWrite('billing') ? '<button type="button" class="btn" id="edit-invoice">Edit bill</button>' : '') +
        '<a class="btn" href="#/billing">Back to billing</a>'
    });
    html = UI.crumb('Billing', '#/billing') + html;

    html += '<article class="invoice" id="invoice">' +
      '<header class="invoice__mast">' +
        '<div class="invoice__brand">' +
          '<svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">' +
            '<circle cx="17" cy="17" r="6.5" fill="none" stroke="currentColor" stroke-width="1.3"/>' +
            '<circle cx="17" cy="17" r="2" fill="currentColor"/>' +
            '<path d="M17 2v5M17 27v5M2 17h5M27 17h5M6.4 6.4l3.5 3.5M24.1 24.1l3.5 3.5M27.6 6.4l-3.5 3.5M9.9 24.1l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.1"/>' +
          '</svg>' +
          '<div><p class="invoice__company">Sunfield Energy Co-op</p>' +
            '<p class="invoice__tiny">28 Griva Digeni Avenue, Nicosia 1066, Cyprus<br>Operations console · demo dataset</p></div>' +
        '</div>' +
        '<div class="invoice__identity"><p class="eyebrow">Invoice</p><h2>#' + String(bill.bill_id).padStart(4, '0') + '</h2>' +
          '<p class="invoice__tiny">Issued ' + UI.fmtDate(UI.todayISO()) + '</p></div>' +
      '</header>' +
      '<div class="invoice__parties">' +
        '<div><h3>Billed to</h3><p class="invoice__party">' + UI.esc(user ? user.first_name + ' ' + user.last_name : 'Unknown user') + '</p>' +
          '<p class="invoice__tiny">' + UI.esc(user ? user.email : '') + '<br>' + UI.esc(user ? user.phone_no : '') + '</p></div>' +
        '<div><h3>Billing period</h3><p class="invoice__party">' + UI.fmtMonth(bill.billing_month) + '</p>' +
          '<p class="invoice__tiny">Account customer_id ' + bill.customer_id + '<br>Status ' + UI.paymentMark(bill.payment_status) + '</p></div>' +
      '</div>' +
      '<table class="invoice__lines">' +
        '<caption class="sr-only">Invoice line items</caption>' +
        '<thead><tr><th scope="col">Description</th><th scope="col" class="num">Quantity</th><th scope="col" class="num">Rate</th><th scope="col" class="num">Amount</th></tr></thead>' +
        '<tbody>' +
          '<tr><td>Electricity consumption <span class="cell-note">energy_bill.consumed_kwh</span></td>' +
            '<td class="num">' + UI.num(bill.consumed_kwh, 1) + ' kWh</td>' +
            '<td class="num">$' + Number(bill.rate_per_kwh).toFixed(3) + ' / kWh</td>' +
            '<td class="num">' + UI.money(usage) + '</td></tr>' +
          '<tr><td>Feed-in export credit <span class="cell-note">exported readings, billing month</span></td>' +
            '<td class="num">' + UI.num(exportKwh, 1) + ' kWh</td>' +
            '<td class="num">$' + DB.EXPORT_TARIFF.toFixed(2) + ' / kWh</td>' +
            '<td class="num">−' + UI.money(credit) + '</td></tr>' +
        '</tbody>' +
        '<tfoot>' +
          '<tr><td colspan="3">Consumption charge</td><td class="num">' + UI.money(usage) + '</td></tr>' +
          '<tr><td colspan="3">Export credit</td><td class="num">−' + UI.money(credit) + '</td></tr>' +
          '<tr class="invoice__net"><td colspan="3">Net payable ' + UI.calc('consumed_kwh × rate − export credit') + '</td>' +
            '<td class="num">' + UI.money(net) + '</td></tr>' +
          (carry > 0 ? '<tr><td colspan="3">Credit carried forward</td><td class="num">' + UI.money(carry) + '</td></tr>' : '') +
        '</tfoot>' +
      '</table>' +
      '<footer class="invoice__foot">' +
        '<p>Net payable is calculated at read time and is never stored. Payment status is the only bill state kept in the database.</p>' +
        '<p class="invoice__tiny">Demo invoice · generated from local browser data · not a tax document.</p>' +
      '</footer>' +
    '</article>';

    root.innerHTML = html;

    var printBtn = root.querySelector('#print-invoice');
    if (printBtn) printBtn.addEventListener('click', function () { window.print(); });
    var editBtn = root.querySelector('#edit-invoice');
    if (editBtn) editBtn.addEventListener('click', function () { openForm(bill); });
  }

  window.Pages.billing = {
    title: 'Billing',
    render: function (root, ctx) {
      if (ctx && ctx.id) renderInvoice(root, ctx.id);
      else renderList(root, ctx);
    }
  };
})();
