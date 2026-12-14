(function () {
  'use strict';

  window.Pages = window.Pages || {};

  var ACCESS_OPTIONS = window.UI.ACCESS_OPTIONS;
  var EMAIL_PATTERN = /^[^@ ]+@[^@ ]+\.[^@ ]+$/;
  var PHONE_PATTERN = /^[0-9+() -]{7,20}$/;

  function accessTag(level) {
    var role = window.Auth.roleFor(level);
    return window.UI.tag(level + ' · ' + (window.Auth.ROLE_LABEL[role] || 'none'), role === 'admin' ? 'warn' : 'neutral');
  }

  function openGroupForm(group) {
    var UI = window.UI, DB = window.DB;
    var editing = !!group;
    group = group || null;
    var modal = UI.modal({
      eyebrow: editing ? 'Edit group' : 'New group',
      title: editing ? group.group_name : 'Create a user group',
      description: 'The access level (1–5) decides which pages members of the group can open and change.',
      body: '<form id="group-form" novalidate><div class="form-grid">' +
        UI.field({ formId: 'gf', label: 'Group name', name: 'group_name', required: true, value: group ? group.group_name : '', placeholder: 'Field Supervisor' }) +
        UI.field({ formId: 'gf', label: 'Access level', name: 'access_level', type: 'select', required: true,
          options: ACCESS_OPTIONS, value: group ? group.access_level : 1 }) +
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
      if (!values.access_level) { UI.setError(form, 'access_level', 'Choose an access level.'); ok = false; }
      if (!ok) { UI.focusFirstError(form); return; }
      var payload = {
        group_name: values.group_name.trim(),
        access_level: Number(values.access_level),
        description: values.description.trim() || null
      };
      UI.save(modal, form, function () {
        return editing ? DB.update('user_group', group.group_id, payload) : DB.insert('user_group', payload);
      }, function () {
        UI.toast(editing ? 'Group updated.' : 'Group created.');
        window.Router.refresh();
      });
    });
  }

  function openUserForm(user) {
    var UI = window.UI, DB = window.DB;
    var editing = !!user;
    user = user || null;
    var groupOptions = DB.getAll('user_group').map(function (group) {
      return { value: group.group_id, label: group.group_name + ' · access level ' + group.access_level };
    });
    var modal = UI.modal({
      eyebrow: editing ? 'Edit user' : 'New user',
      title: editing ? user.first_name + ' ' + user.last_name : 'Create a user account',
      description: 'Every user belongs to exactly one group. The password is hashed with bcrypt before it is stored in password_hash.',
      wide: true,
      body: '<form id="user-form" novalidate><div class="form-grid">' +
        UI.field({ formId: 'usf', label: 'First name', name: 'first_name', required: true, value: user ? user.first_name : '' }) +
        UI.field({ formId: 'usf', label: 'Last name', name: 'last_name', required: true, value: user ? user.last_name : '' }) +
        UI.field({ formId: 'usf', label: 'Username', name: 'username', required: true, mono: true, value: user ? user.username : '' }) +
        UI.field({ formId: 'usf', label: 'Group', name: 'group_id', type: 'select', required: true,
          options: groupOptions, value: user ? user.group_id : '', placeholder: 'Choose the user group…',
          hint: 'FK: users.group_id → user_group' }) +
        UI.field({ formId: 'usf', label: 'Email', name: 'email', type: 'email', required: true, value: user ? user.email : '' }) +
        UI.field({ formId: 'usf', label: 'Phone', name: 'phone_no', type: 'tel', value: user ? user.phone_no : '', placeholder: '+90 392 555 0100',
          hint: 'Optional. Digits, spaces, + ( ) and -.' }) +
        UI.field({ formId: 'usf', label: editing ? 'New password (optional)' : 'Password', name: 'password', type: 'password',
          required: !editing, wide: true,
          hint: editing ? 'Leave blank to keep the current password.' : 'At least 6 characters. Stored as a bcrypt hash, never in plain text.' }) +
      '</div></form>',
      footer: '<button type="button" class="btn" data-cancel>Cancel</button>' +
        '<button type="submit" class="btn btn--primary" form="user-form">' + (editing ? 'Save user' : 'Create user') + '</button>'
    });
    var form = modal.el.querySelector('#user-form');
    modal.footer.querySelector('[data-cancel]').addEventListener('click', modal.close);

    form.addEventListener('submit', function (event) {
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
      if (!EMAIL_PATTERN.test(values.email.trim())) {
        UI.setError(form, 'email', 'Enter a valid email address.'); ok = false;
      } else {
        var dupEmail = DB.getAll('users').some(function (other) {
          return other.email.toLowerCase() === values.email.trim().toLowerCase() && (!editing || other.user_id !== user.user_id);
        });
        if (dupEmail) { UI.setError(form, 'email', 'That email is already attached to a user.'); ok = false; }
      }
      if (values.phone_no.trim() && !PHONE_PATTERN.test(values.phone_no.trim())) {
        UI.setError(form, 'phone_no', 'Use 7–20 digits, spaces, + ( ) or -.'); ok = false;
      }
      if (!editing && !values.password) { UI.setError(form, 'password', 'Set a password for the new account.'); ok = false; }
      if (values.password && values.password.length < 6) {
        UI.setError(form, 'password', 'Use at least 6 characters.'); ok = false;
      }
      if (!ok) { UI.focusFirstError(form); return; }

      var payload = {
        first_name: values.first_name.trim(),
        last_name: values.last_name.trim(),
        username: username,
        email: values.email.trim(),
        phone_no: values.phone_no.trim() || null,
        group_id: Number(values.group_id)
      };
      UI.save(modal, form, function () {
        if (values.password) payload.password_hash = window.Auth.hashPassword(values.password);
        return editing ? DB.update('users', user.user_id, payload) : DB.insert('users', payload);
      }, function () {
        UI.toast(editing ? 'User updated.' : 'User created.');
        window.Router.refresh();
      });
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
      UI.run(window.DB.remove('user_group', group.group_id), 'Group deleted.', 'warn', function () {
        window.Router.refresh();
      });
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
      UI.run(window.DB.remove('users', user.user_id), 'User deleted.', 'warn', function () {
        window.Router.refresh();
      });
    });
  }

  function render(root) {
    var DB = window.DB, UI = window.UI, Auth = window.Auth;
    if (!Auth.isAdmin()) {
      root.innerHTML = UI.pageHead({ num: '09', section: 'Users & groups', title: 'Administrator only', description: 'This page is restricted to access level 5.' });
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
        '<td>' + accessTag(group.access_level) + '</td>' +
        '<td class="desc-cell">' + UI.esc(group.description || '') + '</td>' +
        '<td class="num">' + members.length + '</td>' +
        '<td class="cell-actions">' +
          '<button type="button" class="btn btn--ghost btn--sm" data-edit-group="' + group.group_id + '">Edit</button>' +
          '<button type="button" class="btn btn--ghost btn--sm btn--quiet-danger" data-delete-group="' + group.group_id + '">Delete</button>' +
        '</td></tr>';
    }).join('');

    var userRows = users.map(function (user) {
      var group = DB.getById('user_group', user.group_id);
      var siteCount = DB.sitesOwnedBy(user.user_id).length;
      return '<tr>' +
        '<td><span class="row-link">' + UI.esc(user.first_name + ' ' + user.last_name) + '</span>' +
          '<div class="cell-note mono">' + UI.esc(user.username) + '</div></td>' +
        '<td>' + UI.esc(group ? group.group_name : '—') + '</td>' +
        '<td>' + (group ? accessTag(group.access_level) : '—') + '</td>' +
        '<td>' + UI.esc(user.email) + '</td>' +
        '<td class="mono">' + UI.esc(user.phone_no || '—') + '</td>' +
        '<td class="num">' + siteCount + '</td>' +
        '<td class="mono">' + UI.fmtDate(user.created_at) + '</td>' +
        '<td class="cell-actions">' +
          '<button type="button" class="btn btn--ghost btn--sm" data-edit-user="' + user.user_id + '">Edit</button>' +
          '<button type="button" class="btn btn--ghost btn--sm btn--quiet-danger" data-delete-user="' + user.user_id + '">Delete</button>' +
        '</td></tr>';
    }).join('');

    var html = UI.pageHead({
      num: '09',
      section: 'Users & groups',
      title: 'Users and groups',
      description: UI.plural(users.length, 'user') + ' in ' + UI.plural(groups.length, 'group') +
        ' · the group’s access level decides what each user can open and change',
      actions: '<button type="button" class="btn" id="new-group">New group</button>' +
        '<button type="button" class="btn btn--primary" id="new-user">New user</button>'
    });

    html += '<section class="panel">' +
      '<div class="panel__head"><div><p class="eyebrow">Table 01</p><h2>user_group</h2></div>' +
        '<span class="panel__meta">' + UI.plural(groups.length, 'group') + '</span></div>' +
      '<div class="table-wrap"><table class="table--ledger">' +
        '<caption class="sr-only">User groups and their access levels</caption>' +
        '<thead><tr><th scope="col">Group</th><th scope="col">Access level</th><th scope="col">Description</th>' +
        '<th scope="col" class="num">Members</th><th scope="col"></th></tr></thead>' +
        '<tbody>' + groupRows + '</tbody></table></div></section>';

    html += '<section class="panel users-panel">' +
      '<div class="panel__head"><div><p class="eyebrow">Table 02</p><h2>users</h2></div>' +
        '<span class="panel__meta">' + UI.plural(users.length, 'account') + '</span></div>' +
      '<div class="table-wrap"><table class="table--ledger">' +
        '<caption class="sr-only">Users with group, access level and contact details</caption>' +
        '<thead><tr><th scope="col">Name</th><th scope="col">Group</th><th scope="col">Access</th>' +
        '<th scope="col">Email</th><th scope="col">Phone</th><th scope="col" class="num">Sites</th>' +
        '<th scope="col">Created</th><th scope="col"></th></tr></thead>' +
        '<tbody>' + userRows + '</tbody></table></div></section>' +
      '<p class="page-footnote">Deleting a group with users, or a user with sites, logs or bills, is blocked. ' +
        'Those are the foreign keys users.group_id, energy_site.owner_id, maintenance_log.technician_id and energy_bill.customer_id.</p>';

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
