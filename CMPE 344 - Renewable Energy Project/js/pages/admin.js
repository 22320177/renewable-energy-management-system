/* Users & groups — admin-only management of user_group and users. */
(function () {
  'use strict';

  window.Pages = window.Pages || {};

  // user_group.access_level is an integer from 1 to 5.
  var ACCESS_OPTIONS = [
    { value: '5', label: '5 — Administrator: everything' },
    { value: '4', label: '4 — Operations lead: operations' },
    { value: '3', label: '3 — Technician: operations' },
    { value: '2', label: '2 — Site owner: own sites, read only' },
    { value: '1', label: '1 — Customer: own records, read only' }
  ];

  function openGroupForm(group) {
    var UI = window.UI, DB = window.DB;
    var editing = !!group;
    group = group || null;
    var modal = UI.modal({
      eyebrow: editing ? 'Edit group' : 'New group',
      title: editing ? group.group_name : 'Create a user group',
      description: 'The access level drives which pages are shown and which routes are allowed.',
      body: '<form id="group-form" novalidate><div class="form-grid">' +
        UI.field({ formId: 'gf', label: 'Group name', name: 'group_name', required: true, value: group ? group.group_name : '', placeholder: 'operator' }) +
        UI.field({ formId: 'gf', label: 'Access level (1–5)', name: 'access_level', type: 'select', required: true,
          options: ACCESS_OPTIONS, value: group ? String(group.access_level) : '1' }) +
        UI.field({ formId: 'gf', label: 'Description', name: 'description', type: 'textarea', rows: 3, wide: true,
          value: group ? group.description : '', placeholder: 'What can people in this group do?' }) +
      '</div></form>',
      footer: '<button type="button" class="btn" data-cancel>Cancel</button>' +
        '<button type="submit" class="btn btn--primary" form="group-form">' + (editing ? 'Save group' : 'Create group') + '</button>'
    });
    var form = modal.el.querySelector('#group-form');
    modal.footer.querySelector('[data-cancel]').addEventListener('click', modal.close);
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      UI.clearErrors(form);
      var values = Object.fromEntries(new FormData(form).entries());
      var ok = true;
      if (!values.group_name.trim()) { UI.setError(form, 'group_name', 'Give the group a name.'); ok = false; }
      var duplicate = DB.getAll('user_group').some(function (other) {
        return other.group_name.toLowerCase() === values.group_name.trim().toLowerCase() &&
          (!editing || other.group_id !== group.group_id);
      });
      if (duplicate) { UI.setError(form, 'group_name', 'That group name is already in use.'); ok = false; }
      var accessLevel = Number(values.access_level);
      if (!accessLevel || accessLevel < 1 || accessLevel > 5) {
        UI.setError(form, 'access_level', 'Choose an access level from 1 to 5.'); ok = false;
      }
      if (!ok) { UI.focusFirstError(form); return; }
      var payload = {
        group_name: values.group_name.trim(),
        access_level: accessLevel,
        description: values.description.trim()
      };
      if (editing) {
        DB.update('user_group', group.group_id, payload);
        UI.toast('Group updated.');
      } else {
        DB.insert('user_group', payload);
        UI.toast('Group created.');
      }
      modal.close();
      window.Router.refresh();
    });
  }

  function openUserForm(user) {
    var UI = window.UI, DB = window.DB, Auth = window.Auth;
    var editing = !!user;
    user = user || null;
    var groupOptions = DB.getAll('user_group').map(function (group) {
      return { value: group.group_id, label: group.group_name + ' · ' + UI.accessLevelLabel(group.access_level) };
    });
    var modal = UI.modal({
      eyebrow: editing ? 'Edit user' : 'New user',
      title: editing ? user.first_name + ' ' + user.last_name : 'Create a user account',
      description: 'Every user belongs to exactly one group. The password is hashed with salted SHA-256 before it is stored.',
      wide: true,
      body: '<form id="user-form" novalidate><div class="form-grid">' +
        UI.field({ formId: 'usf', label: 'First name', name: 'first_name', required: true, value: user ? user.first_name : '' }) +
        UI.field({ formId: 'usf', label: 'Last name', name: 'last_name', required: true, value: user ? user.last_name : '' }) +
        UI.field({ formId: 'usf', label: 'Username', name: 'username', required: true, mono: true, value: user ? user.username : '' }) +
        UI.field({ formId: 'usf', label: 'Group', name: 'group_id', type: 'select', required: true,
          options: groupOptions, value: user ? user.group_id : '', placeholder: 'Choose the user group…',
          hint: 'FK: users.group_id → user_group' }) +
        UI.field({ formId: 'usf', label: 'Email', name: 'email', type: 'email', required: true, value: user ? user.email : '' }) +
        UI.field({ formId: 'usf', label: 'Phone', name: 'phone_no', type: 'tel', required: true, value: user ? user.phone_no : '', placeholder: '+357 99 000 000' }) +
        UI.field({ formId: 'usf', label: editing ? 'New password (optional)' : 'Password', name: 'password', type: 'password',
          required: !editing, wide: true,
          hint: editing ? 'Leave blank to keep the existing hash.' : 'Stored as a salted SHA-256 hash, never in plain text.' }) +
      '</div></form>',
      footer: '<button type="button" class="btn" data-cancel>Cancel</button>' +
        '<button type="submit" class="btn btn--primary" form="user-form">' + (editing ? 'Save user' : 'Create user') + '</button>'
    });
    var form = modal.el.querySelector('#user-form');
    var submitButton = modal.footer.querySelector('[form="user-form"]');
    modal.footer.querySelector('[data-cancel]').addEventListener('click', modal.close);

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      UI.clearErrors(form);
      var values = Object.fromEntries(new FormData(form).entries());
      var ok = true;
      if (!values.first_name.trim()) { UI.setError(form, 'first_name', 'First name is required.'); ok = false; }
      if (!values.last_name.trim()) { UI.setError(form, 'last_name', 'Last name is required.'); ok = false; }
      var username = values.username.trim();
      if (!username) { UI.setError(form, 'username', 'Username is required.'); ok = false; }
      else if (!/^[a-z0-9._-]{3,}$/i.test(username)) {
        UI.setError(form, 'username', 'Use at least 3 letters, numbers, dots, dashes or underscores.'); ok = false;
      } else {
        var dupUser = DB.getAll('users').some(function (other) {
          return other.username.toLowerCase() === username.toLowerCase() && (!editing || other.user_id !== user.user_id);
        });
        if (dupUser) { UI.setError(form, 'username', 'That username is already taken.'); ok = false; }
      }
      if (!values.group_id) { UI.setError(form, 'group_id', 'Choose a group.'); ok = false; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
        UI.setError(form, 'email', 'Enter a valid email address.'); ok = false;
      } else {
        var dupEmail = DB.getAll('users').some(function (other) {
          return other.email.toLowerCase() === values.email.trim().toLowerCase() && (!editing || other.user_id !== user.user_id);
        });
        if (dupEmail) { UI.setError(form, 'email', 'That email is already attached to a user.'); ok = false; }
      }
      if (!values.phone_no.trim()) { UI.setError(form, 'phone_no', 'Phone number is required.'); ok = false; }
      else if (!/^[0-9+() -]{7,20}$/.test(values.phone_no.trim())) {
        UI.setError(form, 'phone_no', 'Use 7–20 digits, spaces, plus, parentheses or dashes.'); ok = false;
      }
      if (!editing && !values.password) { UI.setError(form, 'password', 'Set a password for the new account.'); ok = false; }
      if (values.password && values.password.length < 6) {
        UI.setError(form, 'password', 'Use at least 6 characters.'); ok = false;
      }
      if (values.password && !Auth.canHash()) {
        UI.setError(form, 'password', Auth.CRYPTO_MESSAGE); ok = false;
      }
      if (!ok) { UI.focusFirstError(form); return; }

      var payload = {
        first_name: values.first_name.trim(),
        last_name: values.last_name.trim(),
        username: username,
        email: values.email.trim(),
        phone_no: values.phone_no.trim(),
        group_id: Number(values.group_id)
      };

      if (values.password) {
        var originalLabel = submitButton.textContent;
        submitButton.disabled = true;
        submitButton.textContent = 'Hashing…';
        try {
          payload.password_hash = await Auth.createPasswordHash(values.password);
        } catch (err) {
          submitButton.disabled = false;
          submitButton.textContent = originalLabel;
          UI.setError(form, 'password', Auth.CRYPTO_MESSAGE);
          UI.focusFirstError(form);
          return;
        }
        submitButton.disabled = false;
        submitButton.textContent = originalLabel;
      }

      if (editing) {
        DB.update('users', user.user_id, payload);
        UI.toast('User updated.');
      } else {
        payload.created_at = UI.nowLocal();
        DB.insert('users', payload);
        UI.toast('User created.');
      }
      modal.close();
      window.Router.refresh();
    });
  }

  function deleteGroup(group) {
    var UI = window.UI;
    var children = window.DB.childSummary('user_group', group.group_id);
    if (children.length) {
      UI.blocked({
        title: 'This group still has users',
        message: '“' + group.group_name + '” cannot be deleted while users belong to it.',
        children: children
      });
      return;
    }
    UI.confirm({
      eyebrow: 'Delete group',
      title: 'Delete group “' + group.group_name + '”?',
      message: 'No users belong to this group.',
      confirmLabel: 'Delete group', danger: true
    }).then(function (yes) {
      if (!yes) return;
      window.DB.remove('user_group', group.group_id);
      UI.toast('Group deleted.', 'warn');
      window.Router.refresh();
    });
  }

  function deleteUser(user) {
    var UI = window.UI;
    if (window.Auth.current().user_id === user.user_id) {
      UI.blocked({
        title: 'You cannot delete your own account',
        message: 'Sign in as another administrator if this account really needs to be removed.',
        children: []
      });
      return;
    }
    var children = window.DB.childSummary('users', user.user_id);
    if (children.length) {
      UI.blocked({
        title: 'This user still owns or is referenced by records',
        message: user.first_name + ' ' + user.last_name + ' cannot be deleted yet.',
        children: children
      });
      return;
    }
    UI.confirm({
      eyebrow: 'Delete user',
      title: 'Delete ' + user.first_name + ' ' + user.last_name + '?',
      message: 'No sites, maintenance logs or bills point to this user.',
      confirmLabel: 'Delete user', danger: true
    }).then(function (yes) {
      if (!yes) return;
      window.DB.remove('users', user.user_id);
      UI.toast('User deleted.', 'warn');
      window.Router.refresh();
    });
  }

  function render(root) {
    var DB = window.DB, UI = window.UI, Auth = window.Auth;
    if (!Auth.isAdmin()) {
      root.innerHTML = UI.pageHead({ num: '08', section: 'Users & groups', title: 'Administrator only', description: 'This page is restricted to the admin access level.' });
      return;
    }

    var groups = DB.getAll('user_group').sort(function (a, b) { return a.group_id - b.group_id; });
    var users = DB.getAll('users').sort(function (a, b) {
      return (a.first_name + ' ' + a.last_name).localeCompare(b.first_name + ' ' + b.last_name);
    });

    var groupRows = groups.map(function (group) {
      var members = users.filter(function (u) { return u.group_id === group.group_id; });
      return '<tr>' +
        '<td><span class="row-link">' + UI.esc(group.group_name) + '</span></td>' +
        '<td>' + UI.accessLevelTag(group.access_level) + '</td>' +
        '<td>' + Number(group.access_level) + '</td>' +
        '<td class="desc-cell">' + UI.esc(group.description) + '</td>' +
        '<td class="num">' + members.length + '</td>' +
        '<td class="cell-actions">' +
          '<button type="button" class="btn btn--ghost btn--sm" data-edit-group="' + group.group_id + '">Edit</button>' +
          '<button type="button" class="btn btn--ghost btn--sm btn--quiet-danger" data-delete-group="' + group.group_id + '">Delete</button>' +
        '</td></tr>';
    }).join('');

    var userRows = users.map(function (user) {
      var group = DB.getById('user_group', user.group_id);
      var siteCount = DB.sitesOwnedBy(user.user_id).length;
      var hash = String(user.password_hash || '');
      var hashCell = hash
        ? '<span class="mono hash-peek">' + UI.esc(hash.slice(0, 6)) + '…</span>' +
          '<div class="cell-note">' + (Auth.isLegacyHash(hash) ? 'legacy' : 'salted SHA-256') + '</div>'
        : '—';
      return '<tr>' +
        '<td><span class="row-link">' + UI.esc(user.first_name + ' ' + user.last_name) + '</span>' +
          '<div class="cell-note mono">' + UI.esc(user.username) + '</div></td>' +
        '<td>' + UI.esc(group ? group.group_name : '—') + '</td>' +
        '<td>' + (group ? UI.accessLevelTag(group.access_level) : '—') + '</td>' +
        '<td>' + UI.esc(user.email) + '</td>' +
        '<td class="mono">' + UI.esc(user.phone_no) + '</td>' +
        '<td>' + hashCell + '</td>' +
        '<td class="num">' + siteCount + '</td>' +
        '<td class="mono">' + UI.fmtDate(user.created_at) + '</td>' +
        '<td class="cell-actions">' +
          '<button type="button" class="btn btn--ghost btn--sm" data-edit-user="' + user.user_id + '">Edit</button>' +
          '<button type="button" class="btn btn--ghost btn--sm btn--quiet-danger" data-delete-user="' + user.user_id + '">Delete</button>' +
        '</td></tr>';
    }).join('');

    var html = UI.pageHead({
      num: '08',
      section: 'Users & groups',
      title: 'Users and groups',
      description: UI.plural(users.length, 'user') + ' in ' + UI.plural(groups.length, 'group') +
        ' · access levels drive the navigation and the route guard',
      actions: '<button type="button" class="btn" id="new-group">New group</button>' +
        '<button type="button" class="btn btn--primary" id="new-user">New user</button>'
    });

    html += '<section class="panel">' +
      '<div class="panel__head"><div><p class="eyebrow">Table 01</p><h2>user_group</h2></div>' +
        '<span class="panel__meta">' + UI.plural(groups.length, 'group') + '</span></div>' +
      '<div class="table-wrap"><table class="table--ledger">' +
        '<caption class="sr-only">User groups and their access levels</caption>' +
        '<thead><tr><th scope="col">Group</th><th scope="col">Access level</th><th scope="col" class="num">Level</th><th scope="col">Description</th>' +
        '<th scope="col" class="num">Members</th><th scope="col"></th></tr></thead>' +
        '<tbody>' + groupRows + '</tbody></table></div></section>';

    html += '<section class="panel users-panel">' +
      '<div class="panel__head"><div><p class="eyebrow">Table 02</p><h2>users</h2></div>' +
        '<span class="panel__meta">' + UI.plural(users.length, 'account') + '</span></div>' +
      '<div class="table-wrap"><table class="table--ledger">' +
        '<caption class="sr-only">Users with group, access level and contact details</caption>' +
        '<thead><tr><th scope="col">Name</th><th scope="col">Group</th><th scope="col">Access</th>' +
        '<th scope="col">Email</th><th scope="col">Phone</th><th scope="col">Password hash</th>' +
        '<th scope="col" class="num">Sites</th>' +
        '<th scope="col">Created</th><th scope="col"></th></tr></thead>' +
        '<tbody>' + userRows + '</tbody></table></div></section>' +
      '<p class="page-footnote">Deleting a group with users, or a user with sites, logs or bills, is blocked. ' +
        'Those are the foreign keys user_group → users and users → energy_site / maintenance_log / energy_bill.</p>';

    root.innerHTML = html;

    root.querySelector('#new-group').addEventListener('click', function () { openGroupForm(null); });
    root.querySelector('#new-user').addEventListener('click', function () { openUserForm(null); });

    Array.prototype.forEach.call(root.querySelectorAll('[data-edit-group]'), function (button) {
      button.addEventListener('click', function () { openGroupForm(DB.getById('user_group', Number(button.getAttribute('data-edit-group')))); });
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-delete-group]'), function (button) {
      button.addEventListener('click', function () { deleteGroup(DB.getById('user_group', Number(button.getAttribute('data-delete-group')))); });
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-edit-user]'), function (button) {
      button.addEventListener('click', function () { openUserForm(DB.getById('users', Number(button.getAttribute('data-edit-user')))); });
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-delete-user]'), function (button) {
      button.addEventListener('click', function () { deleteUser(DB.getById('users', Number(button.getAttribute('data-delete-user')))); });
    });
  }

  window.Pages.admin = {
    title: 'Users & groups',
    render: render
  };
})();
