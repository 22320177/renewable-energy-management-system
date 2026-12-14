(function () {
  'use strict';

  var pages = window.Pages || {};
  var viewRoot = null;

  var TITLES = {
    overview: 'Overview', sites: 'Sites', units: 'Generation units',
    readings: 'Readings', maintenance: 'Maintenance log', alerts: 'Alerts',
    billing: 'Billing', reports: 'Reports', admin: 'Users & groups', schema: 'Schema reference'
  };

  function parseHash() {
    var raw = window.location.hash.replace(/^#\/?/, '');
    var queryIndex = raw.indexOf('?');
    var path = queryIndex >= 0 ? raw.slice(0, queryIndex) : raw;
    var queryString = queryIndex >= 0 ? raw.slice(queryIndex + 1) : '';
    var segments = path.split('/').filter(Boolean).map(decodeURIComponent);
    var query = {};
    queryString.split('&').forEach(function (pair) {
      if (!pair) return;
      var bits = pair.split('=');
      query[decodeURIComponent(bits[0])] = decodeURIComponent((bits[1] || '').replace(/\+/g, ' '));
    });
    return {
      page: segments[0] || 'overview',
      id: segments[1] || null,
      query: query
    };
  }

  function setActiveNav(page) {
    Array.prototype.forEach.call(document.querySelectorAll('[data-page]'), function (link) {
      var active = link.getAttribute('data-page') === page;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
  }

  function hideNav() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-page]'), function (link) {
      link.hidden = !window.Auth.canAccess(link.getAttribute('data-page'));
    });
    Array.prototype.forEach.call(document.querySelectorAll('.nav-group'), function (group) {
      var visible = Array.prototype.some.call(group.querySelectorAll('[data-page]'), function (link) {
        return !link.hidden;
      });
      group.hidden = !visible;
    });
  }

  function renderNotice(title, message, action) {
    viewRoot.innerHTML = '<div class="view">' +
      window.UI.pageHead({ num: '—', section: 'Access', title: title }) +
      '<div class="panel panel--pad notice-panel">' +
        '<p>' + window.UI.esc(message) + '</p>' +
        (action || '') +
      '</div></div>';
  }

  function render() {
    var route = parseHash();
    var page = pages[route.page];
    var user = window.Auth.current();

    if (!user) {
      window.location.replace('index.html');
      return;
    }

    hideNav();

    if (!page) {
      renderNotice('Page not found', 'That page does not exist in this console.',
        '<a class="btn" href="#/overview">Back to overview</a>');
      document.title = 'Not found · Renewable Energy';
      return;
    }

    if (!window.Auth.canAccess(route.page)) {
      renderNotice('You do not have access to this page',
        'Your group, ' + window.Auth.roleLabel().toLowerCase() + ', is not permitted to open ' +
        (TITLES[route.page] || route.page) + '. Try one of the pages in the sidebar.',
        '<a class="btn" href="#/overview">Back to overview</a>');
      setActiveNav('');
      document.title = 'Access denied · Renewable Energy';
      return;
    }

    document.title = (TITLES[route.page] || 'Console') + ' · Renewable Energy';
    setActiveNav(route.page);

    try {
      viewRoot.innerHTML = '<div class="view"></div>';
      var mount = viewRoot.firstElementChild;
      page.render(mount, { id: route.id, query: route.query, page: route.page });
    } catch (err) {
      console.error(err);
      renderNotice('This page could not be drawn', 'An unexpected error stopped the page. Nothing was changed in the database.',
        '<button type="button" class="btn" onclick="location.reload()">Reload</button>');
    }

    Array.prototype.forEach.call(document.querySelectorAll('[data-last-updated]'), function (el) {
      el.textContent = window.UI.fmtDateTime(window.DB.loadedAt());
    });
    window.scrollTo(0, 0);
  }

  window.Router = {
    start: function () {
      viewRoot = document.getElementById('view');
      if (!viewRoot) return;
      hideNav();
      if (!window.location.hash) {
        window.location.replace(window.location.pathname + '#/overview');
      }
      window.addEventListener('hashchange', render);
      render();
    },
    refresh: render,
    navigate: function (target) {
      if (window.location.hash === target) render();
      else window.location.hash = target;
    },
    currentRoute: parseHash
  };

  document.addEventListener('DOMContentLoaded', function () {
    window.DB.init().then(function (status) {
      if (!status.connected) { window.location.replace('index.html'); return; }
      window.Router.start();
    });
  });
})();
