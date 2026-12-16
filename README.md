# Renewable Energy Management System

CMPE 344 term project. A PostgreSQL database for a renewable energy company, hosted on
Supabase, with a web interface for managing sites, generation units, readings,
maintenance, alerts, billing, users and user groups.

## Repository contents

| File | What it is |
|---|---|
| `create_tables.sql` | DDL: the eight tables, keys and constraints |
| `views.sql, functions.sql, triggers.sql, procedures_with cursors.sql` | DDL: the relevant views, functions, procedures & triggers|
| `insert_data.sql` | DML: sample data |
| `update_data.sql`, `delete_data.sql` | DML: update and delete examples |
| `test_database.sql` | Checks and queries over the finished database |
| `interface_setup.sql` | Passwords for the sample users and access policies for the web interface |
| `Renewable Energy Management System ERD (1) (1).pdf` | ER diagram |
| `CMPE 344 - Renewable Energy Project/` | The web interface (HTML, CSS, JavaScript) |
| `index.html` | Sends GitHub Pages visitors to the web interface |

## Set up the database in Supabase

1. Create a project in the [Supabase dashboard](https://supabase.com/dashboard) and invite
   the other group members.
2. Open **SQL Editor** and run, in this order:
   1. `create_tables.sql`
   2. `insert_data.sql`
   3. the backend scripts (views.sql, functions.sql, procedures_with_cursors.sql, triggers.sql)
   4. `interface_setup.sql`

   `create_tables.sql` drops and refills the tables, so whenever it is run again, run the others
   again in the same order.
3. Open **Project Settings → API** and copy the **Project URL** and the **anon public** key into
   `CMPE 344 - Renewable Energy Project/js/supabase-config.js`:

   ```js
   window.SUPABASE_CONFIG = {
     url: 'https://your-project-ref.supabase.co',
     anonKey: 'your-anon-public-key'
   };
   ```

   The anon key is public by design, so this file can be committed. Never put the
   `service_role` key in it.

## Run the interface

Open `CMPE 344 - Renewable Energy Project/index.html` in a browser, or serve the folder:

```bash
cd "CMPE 344 - Renewable Energy Project"
python -m http.server 8000
```

and open <http://localhost:8000/>. The sign-in page shows **Supabase · connected** and live
row counts when the connection works. If it says **Database not set up**, the config file is
still empty.

No build step or `npm install` is needed. The Supabase and bcrypt libraries load from the
jsDelivr CDN, so the computer needs internet access.

## Deploy with GitHub Pages

1. Commit `js/supabase-config.js` with the URL and anon key filled in.
2. In the GitHub repository, open **Settings → Pages**, choose **Deploy from a branch**, branch
   `main`, folder `/ (root)`, and save.
3. After a minute the site is at `https://<user>.github.io/<repository>/`. The root
   `index.html` forwards visitors to the interface.

## Sign in

`interface_setup.sql` gives every sample user the password of their group:

| Group | access_level | Example username | Password |
|---|---|---|---|
| Administrator | 5 | `admin_laura` | `admin123` |
| Technician | 3 | `tech_james`, `tech_sofia`, `tech_omar` | `tech123` |
| Site Owner | 2 | `owner_marco`, `owner_elena`, `owner_kemal` | `owner123` |
| Customer | 1 | `cust_nina`, `cust_david`, `cust_mei`, `cust_lucas` | `customer123` |

The sign-in page has one-click buttons for one user of each group. The password is checked
with bcrypt against `users.password_hash`. New users created on the **Users & groups** page get
a bcrypt hash as well.

## What each group can do

The role comes from `user_group.access_level`: 5 = administrator, 3–4 = technician,
2 = site owner, 1 = customer.

| Page | Administrator | Technician | Site owner | Customer |
|---|---|---|---|---|
| Overview | everything | everything | own sites | own bills |
| Sites | read/write | read | own sites, read | — |
| Generation units | read/write | read/write | own units, read | — |
| Readings | read/write | read/write | own units, read | — |
| Maintenance | read/write | read/write | own units, read | — |
| Alerts | read/write | read/write | own units, read | — |
| Billing | read/write | — | — | own bills, read |
| Reports | read | read | — | — |
| Users & groups | read/write | — | — | — |
| Schema | read | read | read | read |

"Own" means `energy_site.owner_id` (site owners) or `energy_bill.customer_id` (customers) is the
signed-in user. The sidebar hides pages a group cannot open, and typing the address of one shows
an access-denied page.

## How the interface uses the database

`js/db.js` is the database connection code. On start-up it reads the eight tables through the
Supabase JavaScript client. Each insert, update or delete is sent to Supabase, and the screen
changes only after the database accepts it:

```js
// INSERT … RETURNING *
client.from('energy_bill').insert(row).select();
// UPDATE … WHERE bill_id = 3 RETURNING *
client.from('energy_bill').update(patch).eq('bill_id', 3).select();
// DELETE … WHERE unit_id = 1 AND reading_time = '2026-06-15 08:00:00'
client.from('energy_reading').delete().eq('unit_id', 1).eq('reading_time', '2026-06-15T08:00:00').select();
```

Database functions are called the same way:

```js
// SELECT fn_resolve_unit_alerts(6)
client.rpc('fn_resolve_unit_alerts', { p_unit_id: 6 });
```

If the database rejects a change (a `CHECK`, `UNIQUE` or `FOREIGN KEY` constraint, for example),
the form stays open and shows the reason with the constraint name, such as
`uq_generation_unit_serial`. The forms also check the same rules before sending, so most
mistakes are caught early.

New rows are inserted without an ID, so PostgreSQL's identity columns assign `site_id`,
`unit_id` and the others. **Reload data** in the sidebar reads all tables again, to show changes
made by other people or in the SQL Editor.

### What the interface expects from the backend

The interface already has the screens and buttons for the backend part. Each one starts working as
soon as the database object with this exact name exists; until then it shows a short "not created
yet" message instead of an error.

| Name | Kind | Arguments → result | Used by |
|---|---|---|---|
| `v_report_site_capacity` | View | any columns | Reports page |
| `v_report_unit_output` | View | any columns | Reports page |
| `v_report_units_above_average` | View | any columns | Reports page |
| `v_report_technician_workload` | View | any columns | Reports page |
| `v_report_open_alerts` | View | any columns | Reports page |
| `v_report_customer_billing` | View | any columns | Reports page |
| `v_report_users_per_group` | View | any columns | Reports page |
| `fn_resolve_unit_alerts` | Function | `(p_unit_id INTEGER)` → `INTEGER`, number of alerts resolved | Generation unit page: **Resolve all open alerts** |
| `fn_mark_overdue_bills` | Function | `(p_as_of DATE)` → `INTEGER`, number of bills changed | Billing page: **Mark overdue bills** |

The Reports page shows whatever columns a view returns, with a bar next to `total_rated_kw`,
`total_generated_kwh`, `total_cost_usd` or `total_billed_usd` when the view has that column.
Column names ending in `_usd`, `_kwh`, `_kw`, `_pct` or `_at` are formatted as money, energy,
power, percentages or dates. To use other view names, change the list at the top of
`js/pages/reports.js`.

Triggers need nothing from the interface. After a reading is added, the Readings page reloads
the alerts, so an alert created by a trigger shows up straight away.

A function the interface calls can be a wrapper around a procedure: a procedure cannot be called
from the browser, but a function can `CALL` it and return the result.

`interface_setup.sql` lets the interface read every view and call every function in the `public`
schema, including ones created after it ran.

### Calculated values (not stored)

| Value | Formula |
|---|---|
| Site capacity | `SUM(generation_unit.rated_power_kw)` for the site |
| CO₂ saved | `generated_kwh × 0.42` kg |
| Bill amount due | `consumed_kwh × rate_per_kwh` |

## Interface files

```text
CMPE 344 - Renewable Energy Project/
  index.html             Sign-in page
  app.html               Main screen (sidebar, header, page area)
  css/                   Styles
  js/
    supabase-config.js   Supabase URL and anon key
    db.js                Database connection: loading, insert, update, delete, functions, views, errors
    auth.js              Sign-in with bcrypt, and what each group can do
    ui.js                Formatting, forms, dialogs, allowed values from the CHECK constraints
    charts.js            SVG charts
    router.js            Page navigation and the access check
    pages/               One file per page: overview, sites, units, readings,
                         maintenance, alerts, billing, reports, admin (users & groups), schema
```

## Limitations

- Sign-in is checked in the browser, not by Supabase Auth, and the access policies in
  `interface_setup.sql` let anyone with the anon key read and change every table, including
  password hashes. That is acceptable for a course project with fictional data, not for a real
  system.
- Two people editing the same row at the same time can overwrite each other's change.
