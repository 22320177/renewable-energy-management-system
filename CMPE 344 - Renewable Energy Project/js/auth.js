(function () {
  'use strict';

  var SESSION_KEY = 'renewable.session';
  var BCRYPT_COST = 10;

  var PAGES = {
    admin: ['overview', 'sites', 'units', 'readings', 'maintenance', 'alerts', 'billing', 'reports', 'admin', 'schema'],
    technician: ['overview', 'sites', 'units', 'readings', 'maintenance', 'alerts', 'reports', 'schema'],
    owner: ['overview', 'sites', 'units', 'readings', 'maintenance', 'alerts', 'schema'],
    customer: ['overview', 'billing', 'schema']
  };

  var WRITE_PAGES = {
    admin: ['sites', 'units', 'readings', 'maintenance', 'alerts', 'billing', 'admin'],
    technician: ['units', 'readings', 'maintenance', 'alerts'],
    owner: [],
    customer: []
  };

  var ROLE_LABEL = {
    admin: 'Administrator',
    technician: 'Technician',
    owner: 'Site owner',
    customer: 'Customer'
  };

  function roleFor(level) {
    level = Number(level);
    if (level >= 5) return 'admin';
    if (level >= 3) return 'technician';
    if (level === 2) return 'owner';
    if (level === 1) return 'customer';
    return null;
  }

  function bcrypt() {
    return window.dcodeIO && window.dcodeIO.bcrypt;
  }

  function isBcryptHash(hash) {
    return /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(String(hash || ''));
  }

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

  var Auth = {
    roleFor: roleFor,
    ROLE_LABEL: ROLE_LABEL,

    login: function (username, password) {
      var clean = String(username || '').trim().toLowerCase();
      if (!clean || !password) return Promise.resolve({ error: 'Enter both a username and a password.' });
      var lib = bcrypt();
      if (!lib) return Promise.resolve({ error: 'The password library did not load. Check the internet connection.' });

      var user = window.DB.getAll('users').find(function (u) {
        return String(u.username).toLowerCase() === clean;
      });
      if (!user) return Promise.resolve({ error: 'That username and password do not match an account.' });
      if (!isBcryptHash(user.password_hash)) {
        return Promise.resolve({ error: 'This account has no usable password yet. Run interface_setup.sql in Supabase.' });
      }
      return new Promise(function (resolve) {
        lib.compare(password, user.password_hash, function (err, same) {
          if (err || !same) {
            resolve({ error: 'That username and password do not match an account.' });
            return;
          }
          var group = window.DB.getById('user_group', user.group_id);
          if (!group || !roleFor(group.access_level)) {
            resolve({ error: 'This account’s user group has no valid access level (1–5).' });
            return;
          }
          writeSession(user.user_id);
          resolve({ user: user });
        });
      });
    },

    hashPassword: function (password) {
      return bcrypt().hashSync(password, BCRYPT_COST);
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

    role: function () {
      var group = Auth.group();
      return group ? roleFor(group.access_level) : null;
    },

    roleLabel: function () {
      return ROLE_LABEL[Auth.role()] || 'Unknown role';
    },

    isAdmin: function () { return Auth.role() === 'admin'; },
    isTechnician: function () { return Auth.role() === 'technician'; },
    isOwner: function () { return Auth.role() === 'owner'; },
    isCustomer: function () { return Auth.role() === 'customer'; },

    canAccess: function (page) {
      var role = Auth.role();
      return !!(role && PAGES[role].indexOf(page) >= 0);
    },

    canWrite: function (page) {
      var role = Auth.role();
      return !!(role && WRITE_PAGES[role].indexOf(page) >= 0);
    },

    visibleSites: function () {
      var user = Auth.current();
      if (!user) return [];
      if (Auth.isOwner()) return window.DB.sitesOwnedBy(user.user_id);
      if (Auth.isAdmin() || Auth.isTechnician()) return window.DB.getAll('energy_site');
      return [];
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
      var ids = Auth.visibleUnitIds();
      return window.DB.getAll('maintenance_log').filter(function (log) {
        return ids.indexOf(String(log.unit_id)) >= 0;
      });
    },

    visibleBills: function () {
      var user = Auth.current();
      if (!user) return [];
      if (Auth.isAdmin()) return window.DB.getAll('energy_bill');
      if (Auth.isCustomer()) return window.DB.billsByCustomer(user.user_id);
      return [];
    }
  };

  window.Auth = Auth;
})();
