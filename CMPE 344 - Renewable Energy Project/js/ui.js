/* ui.js — formatting, shared markup and small interaction helpers. */
(function () {
  'use strict';

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
    'August', 'September', 'October', 'November', 'December'];

  function pad(n) { return String(n).padStart(2, '0'); }

  function parseDate(value) {
    var match = String(value || '').slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
  }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  var numberFmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  var oneFmt = new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  var twoFmt = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  var SEVERITY = {
    Critical: { label: 'Critical', order: 0, tone: 'fault' },
    High: { label: 'High', order: 1, tone: 'warn' },
    Medium: { label: 'Medium', order: 2, tone: 'neutral' },
    Low: { label: 'Low', order: 3, tone: 'ok' }
  };

  var SITE_STATUS = {
    'Active': { label: 'Active', tone: 'ok' },
    'Inactive': { label: 'Inactive', tone: 'idle' },
    'Under Maintenance': { label: 'Under maintenance', tone: 'warn' },
    'Decommissioned': { label: 'Decommissioned', tone: 'fault' }
  };

  var WORK_STATUS = {
    'Pending': { label: 'Pending', tone: 'neutral' },
    'In Progress': { label: 'In progress', tone: 'warn' },
    'Completed': { label: 'Completed', tone: 'ok' },
    'Cancelled': { label: 'Cancelled', tone: 'idle' }
  };

  var PAYMENT_STATUS = {
    'Unpaid': { label: 'Unpaid', tone: 'warn' },
    'Partially Paid': { label: 'Partially paid', tone: 'warn' },
    'Overdue': { label: 'Overdue', tone: 'fault' },
    'Paid': { label: 'Paid', tone: 'ok' }
  };

  var SOURCES = ['Solar', 'Wind', 'Hydro', 'Geothermal', 'Biomass'];

  var ACCESS_LEVELS = {
    5: { label: 'Administrator', desc: 'Administrator — full access', tone: 'warn' },
    4: { label: 'Operations lead', desc: 'Technician — operations', tone: 'neutral' },
    3: { label: 'Technician', desc: 'Technician — operations', tone: 'neutral' },
    2: { label: 'Site owner', desc: 'Site owner — own sites, read only', tone: 'neutral' },
    1: { label: 'Customer', desc: 'Customer — own bills, read only', tone: 'neutral' }
  };

  function optionsOf(map) {
    return Object.keys(map).map(function (key) { return { value: key, label: map[key].label }; });
  }

  var UI = {
    esc: esc,
    severity: SEVERITY,
    siteStatus: SITE_STATUS,
    workStatus: WORK_STATUS,
    paymentStatus: PAYMENT_STATUS,
    accessLevels: ACCESS_LEVELS,
    SITE_STATUS_OPTIONS: optionsOf(SITE_STATUS),
    WORK_STATUS_OPTIONS: optionsOf(WORK_STATUS),
    PAYMENT_STATUS_OPTIONS: optionsOf(PAYMENT_STATUS),
    SEVERITY_OPTIONS: optionsOf(SEVERITY),
    SOURCE_OPTIONS: SOURCES.map(function (s) { return { value: s, label: s }; }),
    sourceOptions: SOURCES.map(function (s) { return { value: s, label: s }; }),
    ACCESS_OPTIONS: [5, 4, 3, 2, 1].map(function (n) { return { value: n, label: n + ' · ' + ACCESS_LEVELS[n].desc }; }),

    num: function (value, digits) {
      if (value == null || isNaN(Number(value))) return '—';
      if (digits === 1) return oneFmt.format(Number(value));
      if (digits === 2) return twoFmt.format(Number(value));
      return numberFmt.format(Number(value));
    },
    kwh: function (value) { return UI.num(value, 1); },
    kw: function (value) { return UI.num(value, 1); },
    money: function (value) { return '$' + twoFmt.format(Number(value) || 0); },
    pct: function (value) { return UI.num(value, 1) + '%'; },

    fmtDate: function (value, short) {
      var d = parseDate(value);
      if (!d) return '—';
      return d.getDate() + ' ' + (short ? MONTHS[d.getMonth()] : MONTHS[d.getMonth()]) + ' ' + d.getFullYear();
    },
    fmtDay: function (value) {
      var d = parseDate(value);
      if (!d) return '—';
      return d.getDate() + ' ' + MONTHS[d.getMonth()];
    },
    fmtDateTime: function (value) {
      var text = String(value || '');
      var d = parseDate(text);
      if (!d) return '—';
      var time = text.slice(11, 16);
      return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear() + (time ? ', ' + time : '');
    },
    fmtTime: function (value) {
      return String(value || '').slice(11, 16) || '—';
    },
    fmtMonth: function (key) {
      var match = String(key || '').match(/^(\d{4})-(\d{2})(?:-\d{2})?$/);
      if (!match) return String(key || '—');
      return MONTHS_LONG[Number(match[2]) - 1] + ' ' + match[1];
    },
    monthKey: function (date) {
      var d = date || new Date();
      return d.getFullYear() + '-' + pad(d.getMonth() + 1);
    },
    addDays: function (dateStr, amount) {
      var d = parseDate(dateStr) || new Date();
      d.setDate(d.getDate() + amount);
      return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    },
    todayISO: function () {
      var d = new Date();
      return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    },
    nowLocal: function () {
      var d = new Date();
      return UI.todayISO() + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
    },
    plural: function (count, one, many) {
      return count + ' ' + (count === 1 ? one : (many || one + 's'));
    },
    sourceLabel: function (value) {
      return String(value || '').charAt(0).toUpperCase() + String(value || '').slice(1);
    },
    sourceKey: function (value) {
      return String(value || '').toLowerCase();
    },
    sourceClass: function (value) {
      return 'source-tag source-tag--' + String(value || '').toLowerCase().replace(/[^a-z]/g, '');
    },
    accessLevelLabel: function (level) {
      var meta = ACCESS_LEVELS[Number(level)];
      return meta ? meta.label : (level == null || level === '' ? 'No group' : 'Level ' + level);
    },
    accessLevelTag: function (level) {
      var meta = ACCESS_LEVELS[Number(level)];
      var label = 'L' + Number(level) + ' · ' + (meta ? meta.label : 'Unknown');
      return UI.tag(label, meta ? meta.tone : 'neutral');
    },

    dot: function (tone, label) {
      return '<span class="status"><span class="dot dot--' + esc(tone || 'idle') + '" aria-hidden="true"></span>' + esc(label) + '</span>';
    },

    siteStatusMark: function (status) {
      var meta = SITE_STATUS[status] || { label: status, tone: 'idle' };
      return UI.dot(meta.tone, meta.label);
    },
    workStatusMark: function (status) {
      var meta = WORK_STATUS[status] || { label: status, tone: 'idle' };
      return UI.dot(meta.tone, meta.label);
    },
    paymentMark: function (status) {
      var meta = PAYMENT_STATUS[status] || { label: status, tone: 'idle' };
      return '<span class="tag tag--' + meta.tone + '">' + esc(meta.label) + '</span>';
    },
    severityMark: function (severity) {
      var meta = SEVERITY[severity] || { label: severity, order: 9, tone: 'idle' };
      return '<span class="status status--severity"><span class="dot dot--' + meta.tone + '" aria-hidden="true"></span>' + esc(meta.label) + '</span>';
    },

    calc: function (what) {
      return '<span class="calc-mark" title="Calculated' + (what ? ': ' + esc(what) : '') + '. Not stored in the database.">calc</span>';
    },

    tag: function (text, tone) {
      return '<span class="tag tag--' + esc(tone || 'neutral') + '">' + esc(text) + '</span>';
    },

    pageHead: function (opts) {
      return '' +
        '<header class="page-head">' +
          '<div class="page-head__text">' +
            '<p class="eyebrow"><span class="eyebrow__num">' + esc(opts.num) + '</span>' + esc(opts.section) + '</p>' +
            '<h1>' + esc(opts.title) + '</h1>' +
            (opts.description ? '<p class="lede">' + esc(opts.description) + '</p>' : '') +
          '</div>' +
          (opts.actions ? '<div class="page-actions">' + opts.actions + '</div>' : '') +
        '</header>' +
        '<div class="rule-double" aria-hidden="true"></div>';
    },

    crumb: function (label, href) {
      return '<nav class="crumb" aria-label="Breadcrumb"><a href="' + esc(href) + '">' + esc(label) +
        '</a><span aria-hidden="true">/</span></nav>';
    },

    empty: function (title, note, action) {
      return '<div class="empty"><p class="empty__title">' + esc(title) + '</p>' +
        (note ? '<p class="empty__note">' + esc(note) + '</p>' : '') +
        (action || '') + '</div>';
    },

    field: function (opts) {
      var type = opts.type || 'text';
      var id = 'f-' + (opts.formId ? opts.formId + '-' : '') + opts.name;
      var required = opts.required ? ' required' : '';
      var disabled = opts.disabled ? ' disabled' : '';
      var attrs = [];
      if (opts.min !== undefined) attrs.push('min="' + esc(opts.min) + '"');
      if (opts.max !== undefined) attrs.push('max="' + esc(opts.max) + '"');
      if (opts.step !== undefined) attrs.push('step="' + esc(opts.step) + '"');
      if (opts.placeholder) attrs.push('placeholder="' + esc(opts.placeholder) + '"');
      if (opts.autocomplete) attrs.push('autocomplete="' + esc(opts.autocomplete) + '"');
      var extra = attrs.length ? ' ' + attrs.join(' ') : '';
      var control;

      if (type === 'select') {
        var options = opts.options || [];
        control = '<select id="' + id + '" name="' + esc(opts.name) + '"' + required + disabled + '>' +
          (opts.placeholder ? '<option value="">' + esc(opts.placeholder) + '</option>' : '') +
          options.map(function (option) {
            var value = typeof option === 'object' ? option.value : option;
            var label = typeof option === 'object' ? option.label : option;
            return '<option value="' + esc(value) + '"' +
              (String(value) === String(opts.value == null ? '' : opts.value) ? ' selected' : '') + '>' +
              esc(label) + '</option>';
          }).join('') + '</select>';
      } else if (type === 'textarea') {
        control = '<textarea id="' + id + '" name="' + esc(opts.name) + '" rows="' + (opts.rows || 3) + '"' +
          required + disabled + (opts.placeholder ? ' placeholder="' + esc(opts.placeholder) + '"' : '') + '>' +
          esc(opts.value == null ? '' : opts.value) + '</textarea>';
      } else {
        control = '<input id="' + id + '" name="' + esc(opts.name) + '" type="' + esc(type) + '" value="' +
          esc(opts.value == null ? '' : opts.value) + '"' + required + disabled + extra +
          (opts.mono ? ' data-mono="true"' : '') + '>';
      }

      return '<div class="field' + (opts.wide ? ' field--wide' : '') + '">' +
        '<label for="' + id + '">' + esc(opts.label) + (opts.required ? ' <span class="req" aria-hidden="true">*</span>' : '') + '</label>' +
        (opts.hint ? '<p class="field__hint">' + esc(opts.hint) + '</p>' : '') +
        control +
        '<p class="field__error" id="' + id + '-error" data-error-for="' + esc(opts.name) + '" role="alert"></p>' +
        '</div>';
    },

    checkbox: function (opts) {
      var id = 'f-' + (opts.formId ? opts.formId + '-' : '') + opts.name;
      return '<label class="check" for="' + id + '"><input id="' + id + '" type="checkbox" name="' +
        esc(opts.name) + '"' + (opts.checked ? ' checked' : '') + '> <span>' + esc(opts.label) + '</span></label>' +
        '<p class="field__error" data-error-for="' + esc(opts.name) + '" role="alert"></p>';
    },

    modal: function (opts) {
      var seq = UI._modalSeq = (UI._modalSeq || 0) + 1;
      var overlay = document.createElement('div');
      overlay.className = 'modal-backdrop';
      overlay.innerHTML = '' +
        '<div class="modal' + (opts.wide ? ' modal--wide' : '') + '" role="dialog" aria-modal="true" aria-labelledby="modal-title-' + seq + '">' +
          '<header class="modal__head">' +
            '<div>' +
              (opts.eyebrow ? '<p class="eyebrow">' + esc(opts.eyebrow) + '</p>' : '') +
              '<h2 id="modal-title-' + seq + '">' + esc(opts.title) + '</h2>' +
              (opts.description ? '<p class="modal__desc">' + esc(opts.description) + '</p>' : '') +
            '</div>' +
            '<button type="button" class="icon-btn modal__close" aria-label="Close dialog">' +
              '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>' +
            '</button>' +
          '</header>' +
          '<div class="modal__body">' + (opts.body || '') + '</div>' +
          (opts.footer ? '<footer class="modal__footer">' + opts.footer + '</footer>' : '') +
        '</div>';

      var previousFocus = document.activeElement;
      document.body.appendChild(overlay);
      document.body.classList.add('has-modal');
      var dialog = overlay.querySelector('.modal');
      var close = function () {
        overlay.classList.add('is-closing');
        window.setTimeout(function () {
          overlay.remove();
          if (!document.querySelector('.modal-backdrop')) {
            document.body.classList.remove('has-modal');
          }
          if (previousFocus && typeof previousFocus.focus === 'function') previousFocus.focus();
        }, 120);
        document.removeEventListener('keydown', onKey);
      };
      var onKey = function (event) {
        if (event.key === 'Escape') { event.preventDefault(); close(); return; }
        if (event.key !== 'Tab') return;
        var focusables = Array.prototype.slice.call(dialog.querySelectorAll(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )).filter(function (el) { return el.offsetParent !== null; });
        if (!focusables.length) return;
        var first = focusables[0];
        var last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault(); last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault(); first.focus();
        }
      };
      overlay.addEventListener('mousedown', function (event) {
        if (event.target === overlay) close();
      });
      overlay.querySelector('.modal__close').addEventListener('click', close);
      document.addEventListener('keydown', onKey);
      window.setTimeout(function () {
        var target = dialog.querySelector('[autofocus]') || dialog.querySelector('input, select, textarea, button');
        if (target) target.focus();
      }, 30);
      return {
        el: overlay,
        dialog: dialog,
        body: overlay.querySelector('.modal__body'),
        footer: overlay.querySelector('.modal__footer'),
        close: close
      };
    },

    confirm: function (opts) {
      return new Promise(function (resolve) {
        var modal = UI.modal({
          eyebrow: opts.eyebrow || 'Please confirm',
          title: opts.title,
          description: opts.message,
          body: opts.detail ? '<p class="modal__note">' + esc(opts.detail) + '</p>' : '',
          footer: '<button type="button" class="btn" data-cancel>Cancel</button>' +
            '<button type="button" class="btn ' + (opts.danger ? 'btn--danger' : 'btn--primary') + '" data-confirm>' +
            esc(opts.confirmLabel || 'Confirm') + '</button>'
        });
        var done = false;
        modal.footer.querySelector('[data-cancel]').addEventListener('click', function () {
          done = true; modal.close(); resolve(false);
        });
        modal.footer.querySelector('[data-confirm]').addEventListener('click', function () {
          done = true; modal.close(); resolve(true);
        });
        modal.el.addEventListener('mousedown', function (event) {
          if (event.target === modal.el && !done) { done = true; resolve(false); }
        });
        modal.el.querySelector('.modal__close').addEventListener('click', function () {
          if (!done) { done = true; resolve(false); }
        });
        modal.dialog.addEventListener('keydown', function (event) {
          if (event.key === 'Escape' && !done) { done = true; resolve(false); }
        });
      });
    },

    blocked: function (opts) {
      var items = (opts.children || []).map(function (child) {
        var sample = child.sample && child.sample.length
          ? ' — ' + child.sample.join(', ') + (child.count > child.sample.length ? '…' : '')
          : '';
        return '<li><span class="blocker-count">' + UI.plural(child.count, child.label) + '</span>' +
          '<span class="blocker-sample">' + esc(sample.replace(/^ — /, '')) + '</span></li>';
      }).join('');
      var modal = UI.modal({
        eyebrow: 'Deletion blocked',
        title: opts.title || 'This record still has children',
        description: opts.message,
        body: items ? '<ul class="blocker-list">' + items + '</ul><p class="modal__note">Nothing was deleted. Remove or reassign those records first.</p>' : '',
        footer: '<button type="button" class="btn" data-close>Close</button>'
      });
      modal.footer.querySelector('[data-close]').addEventListener('click', modal.close);
      return modal;
    },

    toast: function (message, tone) {
      var stack = document.querySelector('.toast-stack');
      if (!stack) {
        stack = document.createElement('div');
        stack.className = 'toast-stack';
        stack.setAttribute('role', 'status');
        stack.setAttribute('aria-live', 'polite');
        document.body.appendChild(stack);
      }
      var toast = document.createElement('div');
      toast.className = 'toast toast--' + (tone || 'ok');
      toast.innerHTML = '<span class="dot dot--' + (tone === 'fault' ? 'fault' : tone === 'warn' ? 'warn' : 'ok') + '"></span><span>' + esc(message) + '</span>';
      stack.appendChild(toast);
      window.setTimeout(function () {
        toast.classList.add('is-out');
        window.setTimeout(function () { toast.remove(); }, 180);
      }, tone === 'fault' ? 8000 : 3600);
    },

    setError: function (form, name, message) {
      var input = form.querySelector('[name="' + name + '"]');
      var error = form.querySelector('[data-error-for="' + name + '"]');
      if (input) {
        input.classList.add('is-invalid');
        input.setAttribute('aria-invalid', 'true');
      }
      if (error) {
        error.textContent = message;
        error.classList.add('is-visible');
        if (input && error.id) {
          var described = (input.getAttribute('aria-describedby') || '').split(' ').filter(Boolean);
          if (described.indexOf(error.id) < 0) described.push(error.id);
          input.setAttribute('aria-describedby', described.join(' '));
        }
      }
    },

    clearErrors: function (form) {
      Array.prototype.forEach.call(form.querySelectorAll('.is-invalid'), function (el) {
        el.classList.remove('is-invalid');
        el.removeAttribute('aria-invalid');
      });
      Array.prototype.forEach.call(form.querySelectorAll('.field__error'), function (el) {
        el.textContent = '';
        el.classList.remove('is-visible');
      });
    },

    formError: function (form, err) {
      var box = form.querySelector('[data-form-error]');
      if (!box) {
        box = document.createElement('p');
        box.className = 'form-alert';
        box.setAttribute('data-form-error', '');
        box.setAttribute('role', 'alert');
        form.insertBefore(box, form.firstChild);
      }
      box.hidden = false;
      box.textContent = err && err.message ? err.message : String(err);
      box.scrollIntoView({ block: 'nearest' });
    },

    busy: function (modal, on, label) {
      Array.prototype.forEach.call(modal.el.querySelectorAll('button'), function (button) {
        button.disabled = !!on;
      });
      var submit = modal.el.querySelector('button[type="submit"]');
      if (submit) {
        if (on) { submit.dataset.label = submit.textContent; submit.textContent = label || 'Saving…'; }
        else if (submit.dataset.label) submit.textContent = submit.dataset.label;
      }
      if (!on) {
        var box = modal.el.querySelector('[data-form-error]');
        if (box && !box.textContent) box.hidden = true;
      }
    },

    save: function (modal, form, run, onDone) {
      var box = form.querySelector('[data-form-error]');
      if (box) { box.textContent = ''; box.hidden = true; }
      UI.busy(modal, true);
      return Promise.resolve().then(run).then(function (result) {
        UI.busy(modal, false);
        modal.close();
        if (onDone) onDone(result);
      }).catch(function (err) {
        console.error(err);
        UI.busy(modal, false);
        UI.formError(form, err);
      });
    },

    run: function (promise, success, tone, then) {
      return promise.then(function (result) {
        if (success) UI.toast(success, tone);
        if (then) then(result);
      }).catch(function (err) {
        console.error(err);
        UI.toast(err && err.message ? err.message : String(err), 'fault');
      });
    },

    focusFirstError: function (form) {
      var invalid = form.querySelector('.is-invalid');
      if (invalid) invalid.focus();
    },

    severitySort: function (a, b) {
      var rank = function (s) { return SEVERITY[s] ? SEVERITY[s].order : 9; };
      var diff = rank(a.severity) - rank(b.severity);
      if (diff !== 0) return diff;
      return String(b.triggered_at).localeCompare(String(a.triggered_at));
    }
  };

  window.UI = UI;
})();
