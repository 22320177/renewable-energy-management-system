/* auth.js — demo authentication and the access matrix.
 *
 * There is no server. The password is compared to the hash stored in the
 * users table, and the signed-in user_id is kept in localStorage.
 */
(function () {
  'use strict';

  var SESSION_KEY = 'sunfield.session';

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

  var ROLE_LABEL = {
    admin: 'Administrator',
    technician: 'Field technician',
    customer: 'Customer'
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

  var Auth = {
    login: function (username, password) {
      var clean = String(username || '').trim().toLowerCase();
      if (!clean || !password) {
        return { error: 'Enter both a username and a password.' };
      }
      var user = window.DB.getAll('users').find(function (u) {
        return String(u.username).toLowerCase() === clean;
      });
      if (!user || user.password_hash !== window.SEED.demoHash(password)) {
        return { error: 'That username and password do not match an account.' };
      }
      writeSession(user.user_id);
      return { user: user };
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
      return group ? group.access_level : null;
    },

    roleLabel: function () {
      return ROLE_LABEL[Auth.accessLevel()] || 'Unknown role';
    },

    isAdmin: function () { return Auth.accessLevel() === 'admin'; },
    isCustomer: function () { return Auth.accessLevel() === 'customer'; },
    isTechnician: function () { return Auth.accessLevel() === 'technician'; },

    canAccess: function (page) {
      var level = Auth.accessLevel();
      return !!(level && PAGES[level] && PAGES[level].indexOf(page) >= 0);
    },

    canWrite: function (page) {
      var level = Auth.accessLevel();
      return !!(level && WRITE_PAGES[level] && WRITE_PAGES[level].indexOf(page) >= 0);
    },

    visiblePages: function () {
      return PAGES[Auth.accessLevel()] || [];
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

  window.Auth = Auth;
})();
