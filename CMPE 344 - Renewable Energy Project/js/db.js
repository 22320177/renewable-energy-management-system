(function () {
  'use strict';

  var TABLES = [
    'user_group', 'users', 'energy_site', 'generation_unit',
    'energy_reading', 'maintenance_log', 'system_alert', 'energy_bill'
  ];

  var PK = {
    user_group: ['group_id'],
    users: ['user_id'],
    energy_site: ['site_id'],
    generation_unit: ['unit_id'],
    energy_reading: ['unit_id', 'reading_time'],
    maintenance_log: ['log_id'],
    system_alert: ['alert_id'],
    energy_bill: ['bill_id']
  };

  var CHILD_RELATIONS = {
    user_group: [
      { table: 'users', fk: 'group_id', label: 'user', display: 'username' }
    ],
    users: [
      { table: 'energy_site', fk: 'owner_id', label: 'site', display: 'site_name' },
      { table: 'maintenance_log', fk: 'technician_id', label: 'maintenance log', display: 'issue_notes' },
      { table: 'energy_bill', fk: 'customer_id', label: 'bill', display: 'billing_month' }
    ],
    energy_site: [
      { table: 'generation_unit', fk: 'site_id', label: 'generation unit', display: 'serial_number' }
    ],
    generation_unit: [
      { table: 'energy_reading', fk: 'unit_id', label: 'reading', display: 'reading_time' },
      { table: 'maintenance_log', fk: 'unit_id', label: 'maintenance log', display: 'issue_notes' },
      { table: 'system_alert', fk: 'unit_id', label: 'alert', display: 'alert_message' }
    ]
  };

  var NUMERIC = {
    user_group: ['group_id', 'access_level'],
    users: ['user_id', 'group_id'],
    energy_site: ['site_id', 'owner_id'],
    generation_unit: ['unit_id', 'site_id', 'rated_power_kw', 'install_year'],
    energy_reading: ['unit_id', 'generated_kwh', 'exported_kwh', 'temperature_c'],
    maintenance_log: ['log_id', 'technician_id', 'unit_id', 'cost_usd'],
    system_alert: ['alert_id', 'unit_id'],
    energy_bill: ['bill_id', 'customer_id', 'rate_per_kwh', 'consumed_kwh']
  };

  var client = null;
  var status = { connected: false, configured: false, error: null };
  var initPromise = null;
  var tables = {};
  var loadedAt = null;

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function normTime(value) {
    if (value == null || value === '') return value;
    var text = String(value).replace(' ', 'T');
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(text)) text += ':00';
    return text.slice(0, 19);
  }

  function fromDb(tableName, row) {
    var out = Object.assign({}, row);
    (NUMERIC[tableName] || []).forEach(function (col) {
      if (out[col] != null && out[col] !== '') out[col] = Number(out[col]);
    });
    if (tableName === 'energy_reading') out.reading_time = normTime(out.reading_time);
    if (tableName === 'system_alert') out.triggered_at = normTime(out.triggered_at);
    if (tableName === 'users' && out.created_at) out.created_at = normTime(out.created_at);
    if (tableName === 'energy_bill' && out.billing_month) out.billing_month = String(out.billing_month).slice(0, 7);
    return out;
  }

  function toDb(tableName, row) {
    var out = {};
    Object.keys(row).forEach(function (key) {
      if (row[key] !== undefined) out[key] = row[key];
    });
    if (tableName === 'energy_reading' && out.reading_time) out.reading_time = normTime(out.reading_time);
    if (tableName === 'system_alert' && out.triggered_at) out.triggered_at = normTime(out.triggered_at);
    if (tableName === 'energy_bill' && out.billing_month && /^\d{4}-\d{2}$/.test(out.billing_month)) {
      out.billing_month = out.billing_month + '-01';
    }
    return out;
  }

  function readingKey(unitId, time) { return String(unitId) + '|' + normTime(time); }

  function keyParts(tableName, id) {
    if (tableName !== 'energy_reading') return [id];
    if (id && typeof id === 'object') return [id.unit_id, normTime(id.reading_time)];
    var text = String(id);
    var bar = text.indexOf('|');
    return [Number(text.slice(0, bar)), normTime(text.slice(bar + 1))];
  }

  function matchesId(tableName, row, id) {
    var parts = keyParts(tableName, id);
    return PK[tableName].every(function (field, index) {
      return String(row[field]) === String(parts[index]);
    });
  }

  function table(name) {
    if (!tables[name]) throw new Error('Unknown table: ' + name);
    return tables[name];
  }

  function findIndex(tableName, id) {
    var rows = table(tableName);
    for (var i = 0; i < rows.length; i++) {
      if (matchesId(tableName, rows[i], id)) return i;
    }
    return -1;
  }

  function whereKey(query, tableName, id) {
    var parts = keyParts(tableName, id);
    PK[tableName].forEach(function (field, index) {
      query = query.eq(field, parts[index]);
    });
    return query;
  }

  function friendlyError(err) {
    if (!err) return 'Unknown database error.';
    if (err.friendly) return err.message;
    var code = err.code || '';
    var message = err.message || String(err);
    var constraint = (message.match(/constraint "([^"]+)"/) || [])[1];
    var text;
    if (code === 'P0001') {
      return message;
    } else if (code === 'PGRST202' || /Could not find the function|function .* does not exist/i.test(message)) {
      return 'This needs a database function that has not been created yet (backend part).';
    } else if (code === 'PGRST205' || code === '42P01' || /Could not find the table|relation .* does not exist/i.test(message)) {
      return 'This report view has not been created yet (backend part).';
    } else if (code === '23505') {
      text = 'That value already exists, and the database requires it to be unique';
    } else if (code === '23503') {
      text = /update or delete/.test(message)
        ? 'Other records still point to this one, so the database will not delete it'
        : 'The linked record does not exist';
    } else if (code === '23514') {
      text = 'The database rejected a value that breaks one of its rules';
    } else if (code === '23502') {
      text = 'A required value is missing';
    } else if (code === '22P02' || code === '22007' || code === '22008') {
      text = 'A value is in the wrong format';
    } else if (code === '42501' || /row-level security/i.test(message)) {
      text = 'The database did not allow this change. Check the access policies from interface_setup.sql';
    } else if (/Failed to fetch|NetworkError|aborted/i.test(message)) {
      text = 'The database could not be reached. Check the internet connection';
    } else {
      return 'Database error: ' + message;
    }
    return text + (constraint ? ' (' + constraint + ').' : '.');
  }

  function fail(err) {
    var error = new Error(friendlyError(err));
    error.friendly = true;
    error.code = err && err.code;
    error.original = err;
    throw error;
  }

  function nothingChanged(action) {
    var error = new Error('The database did not ' + action + ' any row. The record may have been changed by someone else ' +
      '(press Reload data), or an access policy is missing (see interface_setup.sql).');
    error.friendly = true;
    throw error;
  }

  function config() {
    var cfg = window.SUPABASE_CONFIG || {};
    if (!cfg.url || !cfg.anonKey) return null;
    return { url: String(cfg.url).replace(/\/+$/, ''), key: cfg.anonKey };
  }

  function selectAll(tableName) {
    var pageSize = 1000;
    var rows = [];
    function page(from) {
      var query = client.from(tableName).select('*');
      PK[tableName].forEach(function (field) { query = query.order(field, { ascending: true }); });
      return query.range(from, from + pageSize - 1).then(function (result) {
        if (result.error) throw result.error;
        var data = result.data || [];
        rows = rows.concat(data);
        return data.length < pageSize ? rows : page(from + pageSize);
      });
    }
    return page(0);
  }

  function loadAll() {
    return Promise.all(TABLES.map(function (name) {
      return selectAll(name).then(function (rows) {
        return { name: name, rows: rows.map(function (row) { return fromDb(name, row); }) };
      });
    })).then(function (parts) {
      var next = {};
      parts.forEach(function (part) { next[part.name] = part.rows; });
      tables = next;
      loadedAt = new Date().toISOString();
    });
  }

  function timedFetch(input, init) {
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, 15000);
    return window.fetch(input, Object.assign({}, init || {}, { signal: controller.signal }))
      .finally(function () { clearTimeout(timer); });
  }

  function connect() {
    TABLES.forEach(function (name) { tables[name] = []; });
    var cfg = config();
    if (!cfg) {
      status = { connected: false, configured: false,
        error: 'No database settings. Put the Supabase URL and anon key in js/supabase-config.js.' };
      return Promise.resolve(status);
    }
    if (!window.supabase || typeof window.supabase.createClient !== 'function') {
      status = { connected: false, configured: true,
        error: 'The Supabase library did not load. Check the internet connection.' };
      return Promise.resolve(status);
    }
    client = window.supabase.createClient(cfg.url, cfg.key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: timedFetch }
    });
    return loadAll().then(function () {
      status = { connected: true, configured: true, error: null };
      return status;
    }).catch(function (err) {
      console.error('Could not load the tables from Supabase.', err);
      status = { connected: false, configured: true, error: friendlyError(err) };
      return status;
    });
  }

  var DB = {
    TABLES: TABLES,
    PK: PK,
    CHILD_RELATIONS: CHILD_RELATIONS,
    CO2_FACTOR: 0.42,

    init: function () {
      if (!initPromise) initPromise = connect();
      return initPromise;
    },

    status: function () { return clone(status); },

    reload: function () {
      if (!client) return Promise.resolve(DB.status());
      return loadAll().then(function () { return DB.status(); }).catch(fail);
    },

    loadedAt: function () { return loadedAt; },

    reloadTable: function (tableName) {
      return selectAll(tableName).then(function (rows) {
        tables[tableName] = rows.map(function (row) { return fromDb(tableName, row); });
      }).catch(fail);
    },

    rpc: function (name, args) {
      return client.rpc(name, args || {}).then(function (result) {
        if (result.error) fail(result.error);
        return result.data;
      });
    },

    fetchView: function (name) {
      return client.from(name).select('*').then(function (result) {
        if (result.error) fail(result.error);
        return result.data || [];
      });
    },

    getAll: function (tableName) { return clone(table(tableName)); },

    getById: function (tableName, id) {
      var index = findIndex(tableName, id);
      return index < 0 ? null : clone(table(tableName)[index]);
    },

    find: function (tableName, predicate) {
      return clone(table(tableName).filter(predicate));
    },

    insert: function (tableName, row) {
      return client.from(tableName).insert(toDb(tableName, row)).select().then(function (result) {
        if (result.error) fail(result.error);
        if (!result.data || !result.data.length) nothingChanged('insert');
        var saved = fromDb(tableName, result.data[0]);
        table(tableName).push(saved);
        return clone(saved);
      });
    },

    update: function (tableName, id, patch) {
      var query = whereKey(client.from(tableName).update(toDb(tableName, patch)), tableName, id);
      return query.select().then(function (result) {
        if (result.error) fail(result.error);
        if (!result.data || !result.data.length) nothingChanged('update');
        var saved = fromDb(tableName, result.data[0]);
        var index = findIndex(tableName, id);
        if (index >= 0) table(tableName)[index] = saved;
        else table(tableName).push(saved);
        return clone(saved);
      });
    },

    remove: function (tableName, id) {
      var query = whereKey(client.from(tableName).delete(), tableName, id);
      return query.select().then(function (result) {
        if (result.error) fail(result.error);
        if (!result.data || !result.data.length) nothingChanged('delete');
        var index = findIndex(tableName, id);
        if (index >= 0) table(tableName).splice(index, 1);
        return true;
      });
    },

    errorMessage: friendlyError,
    normTime: normTime,
    readingKey: readingKey,

    keyOf: function (tableName, row) {
      if (PK[tableName].length === 1) return row[PK[tableName][0]];
      return readingKey(row.unit_id, row.reading_time);
    },

    unitsBySite: function (siteId) {
      return DB.find('generation_unit', function (u) { return String(u.site_id) === String(siteId); });
    },

    readingsByUnit: function (unitId, fromDate, toDate) {
      return DB.find('energy_reading', function (r) {
        if (String(r.unit_id) !== String(unitId)) return false;
        var day = String(r.reading_time).slice(0, 10);
        if (fromDate && day < fromDate) return false;
        if (toDate && day > toDate) return false;
        return true;
      }).sort(function (a, b) { return String(a.reading_time).localeCompare(String(b.reading_time)); });
    },

    alertsByUnit: function (unitId) {
      return DB.find('system_alert', function (a) { return String(a.unit_id) === String(unitId); });
    },

    logsByUnit: function (unitId) {
      return DB.find('maintenance_log', function (l) { return String(l.unit_id) === String(unitId); });
    },

    billsByCustomer: function (userId) {
      return DB.find('energy_bill', function (b) { return String(b.customer_id) === String(userId); });
    },

    sitesOwnedBy: function (userId) {
      return DB.find('energy_site', function (s) { return String(s.owner_id) === String(userId); });
    },

    userGroup: function (userId) {
      var user = DB.getById('users', userId);
      return user ? DB.getById('user_group', user.group_id) : null;
    },

    unitContext: function (unitId) {
      var unit = DB.getById('generation_unit', unitId);
      if (!unit) return null;
      var site = DB.getById('energy_site', unit.site_id);
      var owner = site ? DB.getById('users', site.owner_id) : null;
      return { unit: unit, site: site, owner: owner };
    },

    userName: function (userId) {
      var user = DB.getById('users', userId);
      return user ? user.first_name + ' ' + user.last_name : 'Unknown user';
    },

    unitSerial: function (unitId) {
      var unit = DB.getById('generation_unit', unitId);
      return unit ? unit.serial_number : 'Unknown unit';
    },

    siteCapacity: function (siteId) {
      return table('generation_unit').reduce(function (sum, unit) {
        return String(unit.site_id) === String(siteId) ? sum + Number(unit.rated_power_kw) : sum;
      }, 0);
    },

    readingCo2: function (reading) {
      return Number(reading.generated_kwh) * DB.CO2_FACTOR;
    },

    billTotal: function (bill) {
      return Number(bill.consumed_kwh) * Number(bill.rate_per_kwh);
    },

    childSummary: function (tableName, id) {
      return (CHILD_RELATIONS[tableName] || []).map(function (rel) {
        var rows = table(rel.table).filter(function (row) { return String(row[rel.fk]) === String(id); });
        return {
          table: rel.table,
          label: rel.label,
          count: rows.length,
          sample: rows.slice(0, 3).map(function (row) { return row[rel.display]; })
        };
      }).filter(function (item) { return item.count > 0; });
    }
  };

  window.DB = DB;
})();
