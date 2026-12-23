/* db.js — the only place that touches storage.
 *
 * Pages never read or write localStorage directly. Swapping this file for a
 * fetch()-based API client would leave the pages untouched. Tables are kept as
 * arrays of plain objects with the exact ERD column names.
 */
(function () {
  'use strict';

  var STORAGE_KEY = 'sunfield.rms.v1';
  var SCHEMA_VERSION = 2;

  var REMOTE_TABLES = [
    'user_group', 'users', 'energy_site', 'generation_unit',
    'energy_reading', 'maintenance_log', 'system_alert', 'energy_bill'
  ];

  var mode = 'local';          // 'local' or 'supabase'
  var remoteClient = null;
  var remoteError = null;
  var initPromise = null;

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

  var ID_FIELD = {
    user_group: 'group_id', users: 'user_id', energy_site: 'site_id',
    generation_unit: 'unit_id', maintenance_log: 'log_id',
    system_alert: 'alert_id', energy_bill: 'bill_id'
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

  function clone(value) {
    if (typeof structuredClone === 'function') return structuredClone(value);
    return JSON.parse(JSON.stringify(value));
  }

  function freshState() {
    var seeded = window.SEED.build();
    return { tables: seeded.tables, meta: seeded.meta };
  }

  function loadState() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || !parsed.tables || parsed.meta.schemaVersion !== SCHEMA_VERSION) return null;
      var complete = Object.keys(PK).every(function (t) {
        return Array.isArray(parsed.tables[t]);
      });
      return complete ? parsed : null;
    } catch (err) {
      console.warn('Stored demo data could not be read, starting fresh.', err);
      return null;
    }
  }

  var state = loadState() || freshState();
  var listeners = [];

  function persist() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      console.warn('Could not persist demo data to localStorage.', err);
    }
  }

  function touch() {
    state.meta.updatedAt = new Date().toISOString();
    persist();
    listeners.forEach(function (fn) { fn(state.meta); });
  }

  function table(name) {
    if (!state.tables[name]) throw new Error('Unknown table: ' + name);
    return state.tables[name];
  }

  function keyParts(tableName, id) {
    if (tableName !== 'energy_reading') return [id];
    if (id && typeof id === 'object') return [id.unit_id, id.reading_time];
    var parts = String(id).split('|');
    return [Number(parts[0]), parts.slice(1).join('|')];
  }

  function readingKey(unitId, time) { return String(unitId) + '|' + time; }

  function matchesId(tableName, row, id) {
    var fields = PK[tableName];
    var parts = keyParts(tableName, id);
    return fields.every(function (field, index) {
      return String(row[field]) === String(parts[index]);
    });
  }

  function findRow(tableName, id) {
    var rows = table(tableName);
    for (var i = 0; i < rows.length; i++) {
      if (matchesId(tableName, rows[i], id)) return i;
    }
    return -1;
  }

  function nextId(tableName) {
    var field = ID_FIELD[tableName];
    if (!field) return undefined;
    return table(tableName).reduce(function (max, row) {
      return Math.max(max, Number(row[field]) || 0);
    }, 0) + 1;
  }

  function assertUnique(tableName, row) {
    var fields = PK[tableName];
    var existing = table(tableName).find(function (other) {
      return fields.every(function (field) {
        return String(other[field]) === String(row[field]);
      });
    });
    if (existing) {
      var err = new Error('Duplicate primary key in ' + tableName);
      err.code = 'DUPLICATE_KEY';
      err.fields = fields;
      throw err;
    }
  }

  // ---- Supabase adapter -------------------------------------------------
  // Reads stay synchronous from the in-memory cache, so every page keeps its
  // current shape. Writes update the cache immediately, then sync to Supabase.

  function remoteConfig() {
    var cfg = window.SUPABASE_CONFIG || {};
    if (!cfg.url || !cfg.anonKey) return null;
    return { url: cfg.url, key: cfg.anonKey };
  }

  function remoteSelectAll(tableName) {
    var fields = PK[tableName];
    var pageSize = 1000;
    var rows = [];
    function loadPage(from) {
      var query = remoteClient.from(tableName).select('*');
      fields.forEach(function (field) {
        query = query.order(field, { ascending: true });
      });
      return query.range(from, from + pageSize - 1).then(function (result) {
        if (result.error) throw result.error;
        var data = result.data || [];
        rows = rows.concat(data);
        return data.length < pageSize ? rows : loadPage(from + pageSize);
      });
    }
    return loadPage(0);
  }

  function remoteLoadTables() {
    return Promise.all(REMOTE_TABLES.map(function (tableName) {
      return remoteSelectAll(tableName).then(function (rows) {
        return { table: tableName, rows: rows };
      });
    })).then(function (parts) {
      var tables = {};
      parts.forEach(function (part) { tables[part.table] = part.rows; });
      return tables;
    });
  }

  function remoteTablesEmpty(tables) {
    return REMOTE_TABLES.every(function (tableName) {
      return !tables[tableName] || tables[tableName].length === 0;
    });
  }

  function remoteInsertRows(tableName, rows) {
    if (!rows || !rows.length) return Promise.resolve();
    var batches = [];
    for (var i = 0; i < rows.length; i += 200) batches.push(rows.slice(i, i + 200));
    return batches.reduce(function (chain, batch) {
      return chain.then(function () {
        return remoteClient.from(tableName).insert(batch).then(function (result) {
          if (result.error) throw result.error;
        });
      });
    }, Promise.resolve());
  }

  function remoteSeedTables(tables) {
    return REMOTE_TABLES.reduce(function (chain, tableName) {
      return chain.then(function () {
        return remoteInsertRows(tableName, tables[tableName]);
      });
    }, Promise.resolve());
  }

  function remoteClearTables() {
    return REMOTE_TABLES.slice().reverse().reduce(function (chain, tableName) {
      return chain.then(function () {
        var pk = PK[tableName][0];
        return remoteClient.from(tableName).delete().gte(pk, 0).then(function (result) {
          if (result.error) throw result.error;
        });
      });
    }, Promise.resolve());
  }

  function applyRemoteTables(tables) {
    state = {
      tables: tables,
      meta: {
        seededAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        schemaVersion: SCHEMA_VERSION
      }
    };
    persist();
  }

  function remoteResync() {
    if (mode !== 'supabase') return Promise.resolve();
    return remoteLoadTables().then(function (tables) {
      applyRemoteTables(tables);
      if (window.Router && window.Router.refresh) window.Router.refresh();
    }).catch(function (err) {
      console.error('Could not reload from Supabase after a failed write.', err);
    });
  }

  function remoteKeyQuery(query, tableName, id) {
    var fields = PK[tableName];
    var parts = keyParts(tableName, id);
    fields.forEach(function (field, index) {
      query = query.eq(field, parts[index]);
    });
    return query;
  }

  function remoteWrite(action, tableName, id, row) {
    if (mode !== 'supabase' || !remoteClient) return;
    var request;
    if (action === 'insert') {
      request = remoteClient.from(tableName).insert(row);
    } else if (action === 'update') {
      request = remoteKeyQuery(remoteClient.from(tableName).update(row), tableName, id);
    } else if (action === 'remove') {
      request = remoteKeyQuery(remoteClient.from(tableName).delete(), tableName, id);
    } else {
      return;
    }
    request.then(function (result) {
      if (result.error) throw result.error;
    }).catch(function (err) {
      remoteError = err && err.message ? err.message : String(err);
      console.error('Supabase ' + action + ' failed for ' + tableName, err);
      if (window.UI && window.UI.toast) {
        window.UI.toast('Could not save to Supabase. Restoring the database copy…', 'warn');
      }
      remoteResync();
    });
  }

  function remoteFetch(input, init) {
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, 8000);
    var options = Object.assign({}, init || {}, { signal: controller.signal });
    return window.fetch(input, options).then(function (response) {
      clearTimeout(timer);
      return response;
    }).catch(function (err) {
      clearTimeout(timer);
      throw err;
    });
  }

  function remoteConnect() {
    var cfg = remoteConfig();
    if (!cfg) return Promise.resolve({ mode: 'local' });
    if (!window.supabase || typeof window.supabase.createClient !== 'function') {
      remoteError = 'The Supabase client script did not load.';
      return Promise.resolve({ mode: 'local', error: remoteError });
    }
    remoteClient = window.supabase.createClient(cfg.url, cfg.key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: remoteFetch }
    });
    return remoteLoadTables().then(function (tables) {
      if (remoteTablesEmpty(tables)) {
        var seeded = window.SEED.build();
        return remoteSeedTables(seeded.tables).then(remoteLoadTables);
      }
      return tables;
    }).then(function (tables) {
      applyRemoteTables(tables);
      mode = 'supabase';
      remoteError = null;
      return { mode: 'supabase' };
    }).catch(function (err) {
      remoteError = err && err.message ? err.message : String(err);
      mode = 'local';
      console.error('Supabase connection failed; using local demo storage.', err);
      return { mode: 'local', error: remoteError };
    });
  }

  var DB = {
    TABLES: Object.keys(PK),
    PK: PK,
    CHILD_RELATIONS: CHILD_RELATIONS,
    CO2_FACTOR: 0.42,          // kg CO2 avoided per generated kWh
    EXPORT_TARIFF: 0.07,       // USD per exported kWh (feed-in credit)

    // Call once before rendering a page. With credentials it connects to
    // Supabase; without them it keeps the original local demo storage.
    init: function () {
      if (!initPromise) initPromise = remoteConnect();
      return initPromise;
    },

    status: function () {
      return { mode: mode, error: remoteError };
    },

    reload: function () {
      if (mode !== 'supabase') return Promise.resolve({ mode: mode });
      return remoteLoadTables().then(function (tables) {
        applyRemoteTables(tables);
        return { mode: mode };
      });
    },

    getAll: function (tableName) {
      return clone(table(tableName));
    },

    getById: function (tableName, id) {
      var index = findRow(tableName, id);
      return index < 0 ? null : clone(table(tableName)[index]);
    },

    find: function (tableName, predicate) {
      return clone(table(tableName).filter(predicate));
    },

    insert: function (tableName, row) {
      var copy = clone(row);
      var idField = ID_FIELD[tableName];
      if (idField && (copy[idField] === undefined || copy[idField] === null || copy[idField] === '')) {
        copy[idField] = nextId(tableName);
      }
      assertUnique(tableName, copy);
      table(tableName).push(copy);
      touch();
      remoteWrite('insert', tableName, null, copy);
      return clone(copy);
    },

    update: function (tableName, id, patch) {
      var index = findRow(tableName, id);
      if (index < 0) throw new Error('Record not found in ' + tableName);
      var merged = Object.assign({}, table(tableName)[index], clone(patch));
      var fields = PK[tableName];
      var keyChanged = fields.some(function (field, fieldIndex) {
        return String(merged[field]) !== String(keyParts(tableName, id)[fieldIndex]);
      });
      if (keyChanged) {
        var duplicate = table(tableName).some(function (other, otherIndex) {
          if (otherIndex === index) return false;
          return fields.every(function (field) {
            return String(other[field]) === String(merged[field]);
          });
        });
        if (duplicate) {
          var err = new Error('Duplicate primary key in ' + tableName);
          err.code = 'DUPLICATE_KEY';
          err.fields = fields;
          throw err;
        }
      }
      table(tableName)[index] = merged;
      touch();
      remoteWrite('update', tableName, id, merged);
      return clone(merged);
    },

    remove: function (tableName, id) {
      var index = findRow(tableName, id);
      if (index < 0) return false;
      table(tableName).splice(index, 1);
      touch();
      remoteWrite('remove', tableName, id, null);
      return true;
    },

    // Local mode resolves immediately. Supabase mode clears the remote tables
    // and reinserts the seed, in foreign-key order.
    reset: function () {
      var fresh = freshState();
      if (mode !== 'supabase' || !remoteClient) {
        state = fresh;
        touch();
        return Promise.resolve(clone(state.meta));
      }
      return remoteClearTables()
        .then(function () { return remoteSeedTables(fresh.tables); })
        .then(remoteLoadTables)
        .then(function (tables) {
          state = { tables: tables, meta: fresh.meta };
          touch();
          return clone(state.meta);
        });
    },

    meta: function () { return clone(state.meta); },

    onChange: function (fn) {
      listeners.push(fn);
      return function () {
        listeners = listeners.filter(function (item) { return item !== fn; });
      };
    },

    // ---- join helpers (foreign keys resolved in one place) ----

    unitsBySite: function (siteId) {
      return clone(table('generation_unit').filter(function (u) {
        return String(u.site_id) === String(siteId); // FK: generation_unit.site_id → energy_site
      }));
    },

    readingsByUnit: function (unitId, fromDate, toDate) {
      return clone(table('energy_reading').filter(function (r) {
        if (String(r.unit_id) !== String(unitId)) return false;
        var day = String(r.reading_time).slice(0, 10);
        if (fromDate && day < fromDate) return false;
        if (toDate && day > toDate) return false;
        return true;
      }).sort(function (a, b) {
        return String(a.reading_time).localeCompare(String(b.reading_time));
      }));
    },

    alertsByUnit: function (unitId) {
      return clone(table('system_alert').filter(function (a) {
        return String(a.unit_id) === String(unitId); // FK: system_alert.unit_id → generation_unit
      }));
    },

    logsByUnit: function (unitId) {
      return clone(table('maintenance_log').filter(function (l) {
        return String(l.unit_id) === String(unitId); // FK: maintenance_log.unit_id → generation_unit
      }));
    },

    billsByUser: function (userId) {
      return clone(table('energy_bill').filter(function (b) {
        return String(b.customer_id) === String(userId); // FK: energy_bill.customer_id → users
      }));
    },

    sitesOwnedBy: function (userId) {
      return clone(table('energy_site').filter(function (s) {
        return String(s.owner_id) === String(userId); // FK: energy_site.owner_id → users
      }));
    },

    userGroup: function (userId) {
      var user = DB.getById('users', userId);
      return user ? DB.getById('user_group', user.group_id) : null;
    },

    siteOwner: function (siteId) {
      var site = DB.getById('energy_site', siteId);
      return site ? DB.getById('users', site.owner_id) : null;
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

    // ---- derived attributes (never stored) ----

    siteCapacity: function (siteId) {
      return table('generation_unit').reduce(function (sum, unit) {
        return String(unit.site_id) === String(siteId) ? sum + Number(unit.rated_power_kw) : sum;
      }, 0);
    },

    readingCo2: function (reading) {
      return Number(reading.generated_kwh) * DB.CO2_FACTOR;
    },

    billUsageCharge: function (bill) {
      return Number(bill.consumed_kwh) * Number(bill.rate_per_kwh);
    },

    billExportKwh: function (bill) {
      var siteIds = table('energy_site')
        .filter(function (s) { return String(s.owner_id) === String(bill.customer_id); })
        .map(function (s) { return s.site_id; });
      var unitIds = table('generation_unit')
        .filter(function (u) { return siteIds.some(function (id) { return String(id) === String(u.site_id); }); })
        .map(function (u) { return u.unit_id; });
      var billMonth = String(bill.billing_month).slice(0, 7);
      return table('energy_reading').reduce(function (sum, r) {
        var inMonth = String(r.reading_time).slice(0, 7) === billMonth;
        var inScope = unitIds.some(function (id) { return String(id) === String(r.unit_id); });
        return inMonth && inScope ? sum + Number(r.exported_kwh) : sum;
      }, 0);
    },

    billExportCredit: function (bill) {
      return DB.billExportKwh(bill) * DB.EXPORT_TARIFF;
    },

    billNet: function (bill) {
      return Math.max(0, DB.billUsageCharge(bill) - DB.billExportCredit(bill));
    },

    billCreditBalance: function (bill) {
      return Math.max(0, DB.billExportCredit(bill) - DB.billUsageCharge(bill));
    },

    // ---- integrity helpers ----

    childSummary: function (tableName, id) {
      var relations = CHILD_RELATIONS[tableName] || [];
      return relations.map(function (rel) {
        var rows = table(rel.table).filter(function (row) {
          return String(row[rel.fk]) === String(id);
        });
        return {
          table: rel.table,
          label: rel.label,
          count: rows.length,
          sample: rows.slice(0, 3).map(function (row) { return row[rel.display]; })
        };
      }).filter(function (item) { return item.count > 0; });
    },

    integrityIssues: function () {
      var issues = [];
      var fkChecks = [
        ['users', 'group_id', 'user_group', 'group_id'],
        ['energy_site', 'owner_id', 'users', 'user_id'],
        ['generation_unit', 'site_id', 'energy_site', 'site_id'],
        ['energy_reading', 'unit_id', 'generation_unit', 'unit_id'],
        ['maintenance_log', 'unit_id', 'generation_unit', 'unit_id'],
        ['maintenance_log', 'technician_id', 'users', 'user_id'],
        ['system_alert', 'unit_id', 'generation_unit', 'unit_id'],
        ['energy_bill', 'customer_id', 'users', 'user_id']
      ];
      fkChecks.forEach(function (check) {
        var childTable = check[0], fk = check[1], parentTable = check[2], pk = check[3];
        var parentIds = table(parentTable).map(function (p) { return String(p[pk]); });
        table(childTable).forEach(function (row) {
          if (parentIds.indexOf(String(row[fk])) < 0) {
            issues.push(childTable + '.' + fk + ' = ' + row[fk] + ' has no row in ' + parentTable);
          }
        });
      });
      var seen = {};
      table('energy_reading').forEach(function (r) {
        var key = readingKey(r.unit_id, r.reading_time);
        if (seen[key]) issues.push('Duplicate reading primary key ' + key);
        seen[key] = true;
      });
      table('energy_site').forEach(function (site) {
        var units = table('generation_unit').filter(function (u) {
          return String(u.site_id) === String(site.site_id);
        });
        if (!units.length) issues.push('energy_site ' + site.site_id + ' has no generation units');
      });
      return issues;
    },

    readingKey: readingKey,

    // A composite reading key that can be passed back to update/remove.
    keyOf: function (tableName, row) {
      var fields = PK[tableName];
      if (fields.length === 1) return row[fields[0]];
      return readingKey(row.unit_id, row.reading_time);
    }
  };

  window.DB = DB;
})();
