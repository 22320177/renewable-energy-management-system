(function () {
  'use strict';

  window.Pages = window.Pages || {};

  var state = { unitId: null, from: null, to: null };

  function unitLabel(unit) {
    var site = window.DB.getById('energy_site', unit.site_id);
    return unit.serial_number + ' · ' + (site ? site.site_name : 'unknown site');
  }

  function unitOptions(selected) {
    return window.Auth.visibleUnits().map(function (unit) {
      return { value: unit.unit_id, label: unitLabel(unit) };
    }).sort(function (a, b) { return a.label.localeCompare(b.label); });
  }

  function openForm(opts) {
    var UI = window.UI, DB = window.DB, Auth = window.Auth;
    if (!Auth.canWrite('readings')) return;
    opts = opts || {};
    var editing = !!opts.reading;
    var reading = opts.reading || null;
    var defaultUnit = opts.unitId || (reading ? reading.unit_id : state.unitId);
    var defaultTime = reading ? reading.reading_time : (UI.todayISO() + 'T12:00:00');

    var modal = UI.modal({
      eyebrow: editing ? 'Edit reading' : 'New reading',
      title: editing ? 'Reading at ' + UI.fmtDateTime(reading.reading_time) : 'Record a unit reading',
      description: 'A reading is identified by its unit and reading_time together. Duplicates are rejected.',
      body: '<form id="reading-form" novalidate><div class="form-grid">' +
        UI.field({ formId: 'rf', label: 'Unit', name: 'unit_id', type: 'select', required: true, wide: true,
          options: unitOptions(), value: defaultUnit, placeholder: 'Choose a unit…',
          hint: 'FK: energy_reading.unit_id → generation_unit. unit_id is also part of the primary key.' }) +
        UI.field({ formId: 'rf', label: 'Reading time', name: 'reading_time', type: 'datetime-local', required: true, step: '1',
          value: defaultTime, wide: true, hint: 'Forms the other half of the composite primary key.' }) +
        UI.field({ formId: 'rf', label: 'Generated (kWh)', name: 'generated_kwh', type: 'number', required: true,
          min: '0', step: '0.001', value: reading ? reading.generated_kwh : '' }) +
        UI.field({ formId: 'rf', label: 'Exported (kWh)', name: 'exported_kwh', type: 'number', required: true,
          min: '0', step: '0.001', value: reading ? reading.exported_kwh : '',
          hint: 'Cannot be more than generated (ck_energy_reading_export_le_gen).' }) +
        UI.field({ formId: 'rf', label: 'Temperature (°C)', name: 'temperature_c', type: 'number',
          min: '-60', max: '150', step: '0.01', value: reading && reading.temperature_c != null ? reading.temperature_c : '',
          hint: 'Optional.' }) +
      '</div></form>',
      footer: '<button type="button" class="btn" data-cancel>Cancel</button>' +
        '<button type="submit" class="btn btn--primary" form="reading-form">' + (editing ? 'Save changes' : 'Add reading') + '</button>'
    });

    var form = modal.el.querySelector('#reading-form');
    modal.footer.querySelector('[data-cancel]').addEventListener('click', modal.close);

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      UI.clearErrors(form);
      var values = Object.fromEntries(new FormData(form).entries());
      var ok = true;
      if (!values.unit_id) { UI.setError(form, 'unit_id', 'Choose the unit this reading belongs to.'); ok = false; }
      if (!values.reading_time) { UI.setError(form, 'reading_time', 'Choose a date and time.'); ok = false; }
      var generated = Number(values.generated_kwh);
      var exported = Number(values.exported_kwh);
      var temperature = values.temperature_c === '' ? null : Number(values.temperature_c);
      if (values.generated_kwh === '' || isNaN(generated) || generated < 0) {
        UI.setError(form, 'generated_kwh', 'Enter generated energy as zero or more.'); ok = false;
      }
      if (values.exported_kwh === '' || isNaN(exported) || exported < 0) {
        UI.setError(form, 'exported_kwh', 'Enter exported energy as zero or more.'); ok = false;
      } else if (exported > generated) {
        UI.setError(form, 'exported_kwh', 'Exported energy cannot exceed generated energy.'); ok = false;
      }
      if (temperature !== null && (isNaN(temperature) || temperature < -60 || temperature > 150)) {
        UI.setError(form, 'temperature_c', 'Enter a temperature between -60 and 150 °C, or leave it empty.'); ok = false;
      }
      var newTime = DB.normTime(values.reading_time);
      if (values.unit_id && values.reading_time) {
        var duplicate = DB.getAll('energy_reading').some(function (other) {
          var sameKey = String(other.unit_id) === String(values.unit_id) && other.reading_time === newTime;
          var isSelf = editing && String(other.unit_id) === String(reading.unit_id) && other.reading_time === reading.reading_time;
          return sameKey && !isSelf;
        });
        if (duplicate) {
          UI.setError(form, 'reading_time', 'This unit already has a reading at that time. Composite keys cannot repeat.');
          ok = false;
        }
      }
      if (!ok) { UI.focusFirstError(form); return; }

      var payload = {
        unit_id: Number(values.unit_id),
        reading_time: newTime,
        generated_kwh: generated,
        exported_kwh: exported,
        temperature_c: temperature
      };
      var alertsBefore = DB.getAll('system_alert').length;
      var newAlerts = 0;
      UI.save(modal, form, function () {
        if (editing) return DB.update('energy_reading', DB.keyOf('energy_reading', reading), payload);
        return DB.insert('energy_reading', payload).then(function (saved) {
          return DB.reloadTable('system_alert').then(function () {
            newAlerts = DB.getAll('system_alert').length - alertsBefore;
            return saved;
          });
        });
      }, function () {
        UI.toast(editing ? 'Reading updated.' : 'Reading added.');
        if (newAlerts > 0) {
          UI.toast('The database created ' + UI.plural(newAlerts, 'alert') + ' for this reading (trigger).', 'warn');
        }
        state.unitId = payload.unit_id;
        state.from = payload.reading_time.slice(0, 10);
        state.to = payload.reading_time.slice(0, 10);
        if (opts.onSaved) opts.onSaved();
        else window.Router.navigate('#/readings?unit=' + payload.unit_id + '&from=' + state.from + '&to=' + state.to);
      });
    });
  }

  function deleteReading(reading) {
    var UI = window.UI;
    UI.confirm({
      eyebrow: 'Delete reading',
      title: 'Delete this reading?',
      message: UI.fmtDateTime(reading.reading_time) + ' · ' + UI.num(reading.generated_kwh, 1) + ' kWh generated.',
      detail: 'The composite key ' + reading.unit_id + ' / ' + reading.reading_time + ' will be removed. This cannot be undone.',
      confirmLabel: 'Delete reading', danger: true
    }).then(function (yes) {
      if (!yes) return;
      UI.run(window.DB.remove('energy_reading', window.DB.keyOf('energy_reading', reading)), 'Reading deleted.', 'warn', function () {
        window.Router.refresh();
      });
    });
  }

  function render(root, ctx) {
    var DB = window.DB, UI = window.UI, Auth = window.Auth;
    var units = Auth.visibleUnits();
    if (!units.length) {
      root.innerHTML = UI.pageHead({ num: '04', section: 'Readings', title: 'Readings', description: 'No units are visible to this account.' }) +
        '<div class="panel panel--pad">' + UI.empty('No generation units yet', 'Readings hang off a unit, so a unit must exist first.', '<a class="btn" href="#/sites">Open sites</a>') + '</div>';
      return;
    }

    if (ctx.query.unit) {
      var requested = units.filter(function (u) { return String(u.unit_id) === String(ctx.query.unit); })[0];
      if (requested) state.unitId = requested.unit_id;
    }
    if (!units.some(function (u) { return String(u.unit_id) === String(state.unitId); })) {
      state.unitId = units[0].unit_id;
    }
    var unit = units.filter(function (u) { return String(u.unit_id) === String(state.unitId); })[0];

    var all = DB.readingsByUnit(unit.unit_id);
    var latestDate = all.length ? all[all.length - 1].reading_time.slice(0, 10) : UI.todayISO();

    if (ctx.query.from && /^\d{4}-\d{2}-\d{2}$/.test(ctx.query.from)) state.from = ctx.query.from;
    if (ctx.query.to && /^\d{4}-\d{2}-\d{2}$/.test(ctx.query.to)) state.to = ctx.query.to;
    if (!state.from || !state.to || state.from > state.to) {
      state.to = latestDate;
      state.from = UI.addDays(latestDate, -6);
    }

    var rows = all.filter(function (r) {
      var day = String(r.reading_time).slice(0, 10);
      return day >= state.from && day <= state.to;
    });
    var generated = rows.reduce(function (sum, r) { return sum + Number(r.generated_kwh); }, 0);
    var exported = rows.reduce(function (sum, r) { return sum + Number(r.exported_kwh); }, 0);
    var co2 = generated * DB.CO2_FACTOR;
    var share = generated ? (exported / generated) * 100 : 0;

    var html = UI.pageHead({
      num: '04',
      section: 'Readings',
      title: 'Readings',
      description: 'Output for one unit at a time · composite key (unit_id, reading_time) · ' + all.length + ' readings on file',
      actions: Auth.canWrite('readings')
        ? '<button type="button" class="btn btn--primary" id="new-reading">Add reading</button>' : ''
    });

    html += '<form class="filterbar" id="reading-filter" novalidate>' +
      '<label class="filter filter--wide"><span>Unit</span><select id="reading-unit">' +
        unitOptions(unit.unit_id).map(function (option) {
          return '<option value="' + option.value + '"' + (String(option.value) === String(unit.unit_id) ? ' selected' : '') + '>' + UI.esc(option.label) + '</option>';
        }).join('') + '</select></label>' +
      '<label class="filter"><span>From</span><input type="date" id="reading-from" value="' + UI.esc(state.from) + '" required></label>' +
      '<label class="filter"><span>To</span><input type="date" id="reading-to" value="' + UI.esc(state.to) + '" required></label>' +
      '<button type="submit" class="btn">Apply</button>' +
      '<div class="quick-ranges"><span>Quick range</span>' +
        '<a href="#/readings?unit=' + unit.unit_id + '&from=' + UI.addDays(latestDate, -6) + '&to=' + latestDate + '">7 days</a>' +
        '<a href="#/readings?unit=' + unit.unit_id + '&from=' + UI.addDays(latestDate, -29) + '&to=' + latestDate + '">30 days</a>' +
      '</div>' +
      '<p class="filterbar__error" data-filter-error role="alert"></p>' +
    '</form>';

    html += '<div class="range-summary">' +
      '<div><span>Generated</span><strong>' + UI.num(generated, 1) + '</strong><small>kWh</small></div>' +
      '<div><span>Exported</span><strong>' + UI.num(exported, 1) + '</strong><small>kWh</small></div>' +
      '<div><span>Export share</span><strong>' + UI.num(share, 1) + '</strong><small>%</small></div>' +
      '<div><span>CO₂ saved' + UI.calc('generated × 0.42') + '</span><strong>' + UI.num(co2, 1) + '</strong><small>kg</small></div>' +
      '<div><span>Days in range</span><strong>' + UI.num(rows.length ? Object.keys(window.Charts.aggregate(rows)).length : 0) + '</strong><small>days</small></div>' +
    '</div>';

    html += '<section class="panel chart-panel">' +
      '<div class="panel__head"><div><p class="eyebrow">' + UI.fmtDate(state.from) + ' — ' + UI.fmtDate(state.to) + '</p>' +
        '<h2>Generated vs exported</h2></div>' +
        '<div class="chart-legend"><span class="legend__key"><span class="legend__swatch legend__swatch--bar"></span>Generated</span>' +
        '<span class="legend__key"><span class="legend__swatch legend__swatch--line"></span>Exported</span></div></div>' +
      '<div id="reading-chart" class="chart-host"></div>' +
      '<p class="chart-note">Bars show generated kWh per day (all readings on that day added up); the amber line tracks exported kWh. ' +
        'Hover a bar or point for its value.</p>' +
    '</section>';

    var tableRows = rows.slice().reverse().map(function (reading) {
      return '<tr>' +
        '<td class="mono">' + UI.fmtDateTime(reading.reading_time) + '</td>' +
        '<td class="num">' + UI.num(reading.generated_kwh, 1) + '</td>' +
        '<td class="num">' + UI.num(reading.exported_kwh, 1) + '</td>' +
        '<td class="num">' + UI.num(reading.temperature_c, 1) + '</td>' +
        '<td class="num">' + UI.num(DB.readingCo2(reading), 1) + UI.calc() + '</td>' +
        (Auth.canWrite('readings') ? '<td class="cell-actions">' +
          '<button type="button" class="btn btn--ghost btn--sm" data-edit-reading="' + reading.unit_id + '|' + UI.esc(reading.reading_time) + '">Edit</button>' +
          '<button type="button" class="btn btn--ghost btn--sm btn--quiet-danger" data-delete-reading="' + reading.unit_id + '|' + UI.esc(reading.reading_time) + '">Delete</button></td>' : '') +
      '</tr>';
    }).join('');

    html += '<section class="panel">' +
      '<div class="panel__head"><div><p class="eyebrow">Raw records</p><h2>Reading ledger</h2></div>' +
        '<span class="panel__meta">' + UI.plural(rows.length, 'row') + ' · newest first</span></div>' +
      '<div class="table-wrap"><table class="table--ledger">' +
        '<caption class="sr-only">Readings for ' + UI.esc(unit.serial_number) + ' between ' + state.from + ' and ' + state.to + '</caption>' +
        '<thead><tr><th scope="col">Reading time</th><th scope="col" class="num">Generated kWh</th>' +
        '<th scope="col" class="num">Exported kWh</th><th scope="col" class="num">Temp °C</th>' +
        '<th scope="col" class="num">CO₂ kg</th>' + (Auth.canWrite('readings') ? '<th scope="col"></th>' : '') + '</tr></thead>' +
        '<tbody>' + (tableRows || '<tr><td colspan="6" class="table-empty">No readings between these dates. Widen the range or add a reading.</td></tr>') + '</tbody>' +
      '</table></div></section>';

    root.innerHTML = html;

    window.Charts.readings(root.querySelector('#reading-chart'), rows, {
      label: 'Generated and exported kWh for ' + unit.serial_number
    });

    var form = root.querySelector('#reading-filter');
    var fromInput = root.querySelector('#reading-from');
    var toInput = root.querySelector('#reading-to');
    var errorEl = root.querySelector('[data-filter-error]');
    var unitSelect = root.querySelector('#reading-unit');

    function applyFilters() {
      errorEl.textContent = '';
      if (!fromInput.value || !toInput.value) {
        errorEl.textContent = 'Choose both dates.';
        return;
      }
      if (fromInput.value > toInput.value) {
        errorEl.textContent = 'The “from” date must not be after the “to” date.';
        return;
      }
      window.Router.navigate('#/readings?unit=' + unitSelect.value + '&from=' + fromInput.value + '&to=' + toInput.value);
    }
    form.addEventListener('submit', function (event) { event.preventDefault(); applyFilters(); });
    unitSelect.addEventListener('change', function () { form.requestSubmit(); });

    var addBtn = root.querySelector('#new-reading');
    if (addBtn) addBtn.addEventListener('click', function () {
      openForm({ unitId: unit.unit_id, onSaved: function () {
        window.Router.navigate('#/readings?unit=' + state.unitId + '&from=' + state.from + '&to=' + state.to);
      } });
    });

    Array.prototype.forEach.call(root.querySelectorAll('[data-edit-reading]'), function (button) {
      button.addEventListener('click', function () {
        var key = button.getAttribute('data-edit-reading');
        var reading = DB.getById('energy_reading', key);
        if (reading) openForm({ reading: reading, onSaved: function () { window.Router.refresh(); } });
      });
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-delete-reading]'), function (button) {
      button.addEventListener('click', function () {
        var reading = DB.getById('energy_reading', button.getAttribute('data-delete-reading'));
        if (reading) deleteReading(reading);
      });
    });

    if (ctx.query.add === '1' && Auth.canWrite('readings')) {
      openForm({ unitId: unit.unit_id, onSaved: function () {
        window.Router.navigate('#/readings?unit=' + state.unitId + '&from=' + state.from + '&to=' + state.to);
      } });
      var clean = '#/readings?unit=' + unit.unit_id + '&from=' + state.from + '&to=' + state.to;
      window.history.replaceState(null, '', window.location.pathname + clean);
    }
  }

  window.Pages.readings = {
    title: 'Readings',
    render: render
  };
})();
