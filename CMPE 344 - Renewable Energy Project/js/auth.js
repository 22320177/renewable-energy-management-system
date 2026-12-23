/* auth.js — demo authentication and the access matrix.
 *
 * Passwords are stored as salted SHA-256 hashes using the browser's Web Crypto
 * API: sha256$<salt>$<hex digest>. There is no server; the signed-in user_id is
 * kept in localStorage. Legacy rms1$ checksums from older datasets are still
 * accepted so existing local data can sign in, and a demo-data reset rewrites
 * them in the new format.
 */
(function () {
  'use strict';

  var SESSION_KEY = 'sunfield.session';
  var CRYPTO_MESSAGE = "This browser can't hash passwords here. Open the app over localhost or https.";
  var MISMATCH = "That username and password don't match.";

  var PAGES = {
    admin: ['overview', 'sites', 'units', 'readings', 'maintenance', 'alerts', 'billing', 'admin', 'schema'],
    technician: ['overview', 'sites', 'units', 'readings', 'maintenance', 'alerts', 'schema'],
    customer: ['overview', 'sites', 'readings', 'alerts', 'billing', 'schema']
  };

  var WRITE_PAGES = {
    admin: ['sites', 'units', 'readings', 'maintenance', 'alerts', 'billing', 'admin'],
    technician: ['units', 'readings', 'maintenance', 'alerts'],
    customer: []
  };

  // user_group.access_level is an integer from 1 to 5 in the project schema:
  // 5 Administrator, 4 operations lead, 3 Technician, 2 Site Owner, 1 Customer.
  // The UI's navigation guard has three permission tiers.
  function roleForLevel(level) {
    var n = Number(level);
    if (!isFinite(n)) return null;
    if (n >= 5) return 'admin';
    if (n >= 3) return 'technician';
    if (n >= 1) return 'customer';
    return null;
  }

  var ROLE_LABEL = {
    5: 'Administrator',
    4: 'Operations lead',
    3: 'Field technician',
    2: 'Site owner',
    1: 'Customer'
  };

  function readSession() {
    try {
      var raw = window.localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (err) {
      return null;
    }
  }

  function writeSession(userId) {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify({ user_id: userId, at: new Date().toISOString() }));
  }

  function toHex(bytes) {
    return Array.prototype.map.call(bytes, function (byte) {
      return byte.toString(16).padStart(2, '0');
    }).join('');
  }

  function canHash() {
    return !!(window.crypto && window.crypto.subtle &&
      typeof window.crypto.subtle.digest === 'function' &&
      typeof window.crypto.getRandomValues === 'function' &&
      typeof window.TextEncoder === 'function');
  }

  function generateSalt() {
    if (!canHash()) throw new Error(CRYPTO_MESSAGE);
    var bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    return toHex(bytes);
  }

  function hashPassword(password, salt) {
    if (!canHash()) return Promise.reject(new Error(CRYPTO_MESSAGE));
    var data = new TextEncoder().encode(String(salt) + String(password));
    return window.crypto.subtle.digest('SHA-256', data).then(function (digest) {
      return toHex(new Uint8Array(digest));
    });
  }

  function createPasswordHash(password) {
    var salt;
    try {
      salt = generateSalt();
    } catch (err) {
      return Promise.reject(err);
    }
    return hashPassword(password, salt).then(function (hash) {
      return 'sha256$' + salt + '$' + hash;
    });
  }

  // Compares two equal-purpose hex strings without returning early on a
  // mismatched character. The length difference is folded into the result.
  function constantTimeEqual(a, b) {
    var left = String(a);
    var right = String(b);
    var diff = left.length ^ right.length;
    var length = Math.max(left.length, right.length);
    for (var i = 0; i < length; i++) {
      var l = i < left.length ? left.charCodeAt(i) : 0;
      var r = i < right.length ? right.charCodeAt(i) : 0;
      diff |= l ^ r;
    }
    return diff === 0;
  }

  function verifyPassword(password, stored) {
    var match = /^sha256\$([0-9a-f]+)\$([0-9a-f]{64})$/.exec(String(stored || ''));
    if (!match) return Promise.resolve(false);
    return hashPassword(password, match[1]).then(function (actual) {
      return constantTimeEqual(actual, match[2]);
    }).catch(function () {
      return false;
    });
  }

  // Legacy rms1$ checksum from datasets created before salted SHA-256.
  // It is only used to verify an existing row; reset re-seeds with sha256$.
  function legacyHash(password) {
    var h = 0x811c9dc5;
    var text = 'sunfield:' + String(password);
    for (var i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return 'rms1$' + (h >>> 0).toString(16).padStart(8, '0');
  }

  function isLegacyHash(stored) {
    return !!stored && String(stored).indexOf('sha256$') !== 0;
  }

  var Auth = {
    login: function (username, password) {
      var clean = String(username || '').trim().toLowerCase();
      if (!clean || !password) {
        return Promise.resolve({ error: 'Enter both a username and a password.' });
      }
      var user = window.DB.getAll('users').find(function (u) {
        return String(u.username).toLowerCase() === clean;
      });
      if (!user) return Promise.resolve({ error: MISMATCH });

      var stored = String(user.password_hash || '');
      var check;
      if (stored.indexOf('sha256$') === 0) {
        if (!canHash()) return Promise.resolve({ error: CRYPTO_MESSAGE });
        check = verifyPassword(password, stored);
      } else {
        check = Promise.resolve(constantTimeEqual(legacyHash(password), stored));
      }

      return check.then(function (ok) {
        if (!ok) return { error: MISMATCH };
        writeSession(user.user_id);
        return { user: user };
      }).catch(function () {
        return { error: CRYPTO_MESSAGE };
      });
    },

    logout: function () {
      window.localStorage.removeItem(SESSION_KEY);
    },

    current: function () {
      var session = readSession();
      if (!session || !session.user_id) return null;
      return window.DB.getById('users', session.user_id);
    },

    group: function () {
      var user = Auth.current();
      return user ? window.DB.getById('user_group', user.group_id) : null;
    },

    accessLevel: function () {
      var group = Auth.group();
      return group ? Number(group.access_level) : null;
    },

    role: function () {
      return roleForLevel(Auth.accessLevel());
    },

    roleLabel: function () {
      var level = Auth.accessLevel();
      if (level == null) return 'Unknown role';
      return ROLE_LABEL[level] || ('Access level ' + level);
    },

    isAdmin: function () { return Auth.role() === 'admin'; },
    isCustomer: function () { return Auth.role() === 'customer'; },
    isTechnician: function () { return Auth.role() === 'technician'; },

    canAccess: function (page) {
      var role = Auth.role();
      return !!(role && PAGES[role] && PAGES[role].indexOf(page) >= 0);
    },

    canWrite: function (page) {
      var role = Auth.role();
      return !!(role && WRITE_PAGES[role] && WRITE_PAGES[role].indexOf(page) >= 0);
    },

    visiblePages: function () {
      return PAGES[Auth.role()] || [];
    },

    // Customers only see their own records. Admin and technician are
    // operations roles, so they see every site; the write matrix still stops
    // technicians from editing sites or bills.
    visibleSites: function () {
      var user = Auth.current();
      if (!user) return [];
      if (Auth.isCustomer()) return window.DB.sitesOwnedBy(user.user_id);
      return window.DB.getAll('energy_site');
    },

    visibleSiteIds: function () {
      return Auth.visibleSites().map(function (site) { return String(site.site_id); });
    },

    visibleUnits: function () {
      var ids = Auth.visibleSiteIds();
      return window.DB.getAll('generation_unit').filter(function (unit) {
        return ids.indexOf(String(unit.site_id)) >= 0;
      });
    },

    visibleUnitIds: function () {
      return Auth.visibleUnits().map(function (unit) { return String(unit.unit_id); });
    },

    visibleAlerts: function () {
      var ids = Auth.visibleUnitIds();
      return window.DB.getAll('system_alert').filter(function (alert) {
        return ids.indexOf(String(alert.unit_id)) >= 0;
      });
    },

    visibleLogs: function () {
      if (Auth.isCustomer()) return [];
      return window.DB.getAll('maintenance_log');
    },

    visibleBills: function () {
      var user = Auth.current();
      if (!user) return [];
      if (Auth.isAdmin()) return window.DB.getAll('energy_bill');
      return window.DB.billsByUser(user.user_id);
    }
  };

  // Password helpers used by the admin form. Keep them on Auth so all hashing
  // goes through the same Web Crypto path as login.
  Auth.generateSalt = generateSalt;
  Auth.hashPassword = hashPassword;
  Auth.createPasswordHash = createPasswordHash;
  Auth.verifyPassword = verifyPassword;
  Auth.roleForLevel = roleForLevel;
  Auth.canHash = canHash;
  Auth.isLegacyHash = isLegacyHash;
  Auth.CRYPTO_MESSAGE = CRYPTO_MESSAGE;

  window.Auth = Auth;
})();
