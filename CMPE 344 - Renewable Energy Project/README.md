# Sunfield Energy Co-op — Renewable Energy Management System

A static operations console for a small renewable energy co-op, built for
CMPE 344. It manages sites, generation units, readings, maintenance, alerts,
billing, users and groups around the eight-table schema specified for the course.

There is no framework or bundler. With Supabase credentials the app keeps its
eight tables in Supabase; without them it falls back to the original browser
demo storage so the project still opens with a double-click.

## Run it

**Simplest:** double-click `index.html`. The project uses classic scripts (not ES
modules), so it works from `file://` as well as from a static server.

**Recommended for development:**

```bash
cd "CMPE 344 - Renewable Energy Project"
python -m http.server 8000
```

Then open <http://localhost:8000/>.

No `npm install` is required. Fonts load from Google Fonts; if the machine is
offline, the CSS falls back to Georgia, Segoe UI and Consolas.

## Supabase setup

1. Create a project in the [Supabase dashboard](https://supabase.com/dashboard).
2. Open **SQL Editor**, paste `supabase/schema.sql`, and run it. This creates the
   eight tables, foreign keys, checks, indexes and demo access policies.
3. Copy `.env.example` to `.env.local` and paste your project URL and **anon
   public** key:

   ```dotenv
   SUPABASE_URL=https://your-project-ref.supabase.co
   SUPABASE_ANON_KEY=your-anon-public-key
   ```

4. Turn those values into a browser-readable config:

   ```bash
   node scripts/make-config.mjs
   ```

   The browser cannot read `.env.local` directly, so this writes
   `js/supabase-config.js`.

5. Open the site. The top line should read **Supabase · live**. If the tables are
   empty, the app inserts the demo seed on first load.

Never put the `service_role` key in `.env.local` or in the browser. The anon key
is public by design, but it is only safe when Row Level Security policies are in
place. The included policies are deliberately open for this course demo; replace
them before storing real data.

For a host that injects environment variables (Vercel, Netlify, GitHub Actions),
run `node scripts/make-config.mjs` as a build step. The script also reads
`SUPABASE_URL` / `SUPABASE_ANON_KEY` from the process environment.

## Demo accounts

| Access level | Name | Username | Password |
|---|---|---|---|
| Administrator | Andreas Petrou | `apetrou` | `sun-admin` |
| Technician | Marinos Kyriakou | `mkyriakou` | `sun-tech` |
| Customer | Melis Arslan | `marslan` | `sun-cust` |

The login page has one-click buttons for these three accounts. The other seeded
users share the password of their group:

- admin: `apetrou`, `shadjicosta` — `sun-admin`
- technician: `mkyriakou`, `dozturk`, `csavva` — `sun-tech`
- customer: `marslan`, `pdemetriou`, `akilic` — `sun-cust`

Passwords are stored in `users.password_hash` as a small demonstration hash. This
is deliberately not production authentication: it is not Supabase Auth, has no
salt, and the session is just a `localStorage` user id. The database may be
remote, but login still happens in the browser.

### Real accounts alongside the demo accounts

Demo accounts are ordinary rows in `public.users`, not a special case in the
login code. Real accounts therefore use exactly the same form: they are added to
the same table and sign in the same way.

**Recommended:** sign in as an administrator and use **Users & groups → New
user**. This writes the user to Supabase in live mode and stores the correct
password hash.

**If you add users in the Supabase dashboard instead**, generate the hash first:

```bash
node scripts/hash-password.mjs "your-password"
```

Paste the `rms1$…` output into `users.password_hash`, choose a `group_id` from
`user_group` (the seed groups are `1` admin, `2` technician, `3` customer), and
leave `user_id` empty so the database assigns it. `created_at` also has a
default. The login form matches usernames case-insensitively.

Things to know before mixing demo and real accounts:

- Seed only runs when **all eight tables are empty**. Load the site once with
  Supabase configured so the demo dataset is created, then add real users.
  Adding a user to an empty database first will stop the auto-seed.
- **Reset demo data** clears and re-seeds the shared Supabase tables. Do not use
  it after adding real users, sites, readings or bills — it deletes them.
- Users created in **Supabase Authentication → Users** are a different system
  and cannot sign in through this form. This project uses its own `users` table.
- Deleting a demo user in Supabase removes that login. Reset is the only
  automatic way to restore it, and reset deletes real data too.

## Pages

| Route | Page | What it does |
|---|---|---|
| `#/overview` | Overview | Fleet or account summary, capacity, recent generation, open alerts, unpaid bills |
| `#/sites` | Sites | Site list, detail, create with first units, edit, blocked delete |
| `#/units` | Generation units | Unit list, detail, create/edit, blocked delete |
| `#/readings` | Readings | One unit at a time, date filters, chart, ledger, add/edit/delete |
| `#/maintenance` | Maintenance | Service log list, filters, add/edit/delete |
| `#/alerts` | Alerts | Severity-ordered list, filters, resolve/reopen, add/edit/delete |
| `#/billing` | Billing | Bill list, filters, live net-payable preview, invoice, print |
| `#/admin` | Users & groups | Group and user management, admin only |
| `#/schema` | Schema | Read-only ERD reference and cardinalities |

Detail routes are `#/sites/:id`, `#/units/:id` and `#/billing/:id`.

## Data model

Eight tables, exactly the column names used in the pages and in `js/db.js`:

```text
user_group 1 ── * users 1 ── * energy_site 1 ── * generation_unit
                                      │                    ├── * energy_reading
                                      │                    ├── * maintenance_log * ── 1 users
                                      │                    └── * system_alert
                                      └── * energy_bill (issued to users)
```

### Tables and keys

| Table | Primary key | Foreign keys / notes |
|---|---|---|
| `user_group` | `group_id` | `group_name` is unique |
| `users` | `user_id` | `group_id → user_group` |
| `energy_site` | `site_id` | `owner_user_id → users` |
| `generation_unit` | `unit_id` | `site_id → energy_site` |
| `energy_reading` | `(unit_id, reading_time)` | `unit_id → generation_unit`; weak entity |
| `maintenance_log` | `log_id` | `unit_id → generation_unit`, `performed_by → users` |
| `system_alert` | `alert_id` | `unit_id → generation_unit` |
| `energy_bill` | `bill_id` | `user_id → users` |

`energy_reading` has no surrogate `reading_id`. `reading_time` is its
discriminator inside the composite key; the identifying relationship to
`generation_unit` is `unit_reading`.

### Seed data

The first load (or a reset) creates:

- 3 user groups, 8 users
- 6 Cyprus sites: Kyrenia Ridge Solar, Nicosia South Rooftop, Famagusta Wind
  Cluster, Limassol Coastal Array, Troodos Hydro Intake, Larnaca Salt Lake Solar
- 14 generation units (solar, wind and hydro)
- 30 daily readings per unit (420 readings), including a deliberate multi-day
  failure pattern on one wind unit
- 10 maintenance logs, 8 alerts, 10 bills in paid / pending / overdue states

Reading dates and bill months are anchored to the date of first load or the most
recent reset, so the demo does not go stale.

## Derived values (calculated, never stored)

The UI marks these with a small `calc` label. No form offers them for editing and
none of them appears in stored rows.

| Derived value | Formula |
|---|---|
| `energy_site.total_capacity_kw` | `SUM(generation_unit.rated_power_kw)` for the site |
| `energy_reading.co2_saved_kg` | `generated_kwh × 0.42` kg CO₂ / kWh |
| `energy_bill.net_payable_usd` | `max(0, consumed_kwh × rate_per_kwh − export_credit)` |
| export credit | exported kWh from the owner's sites in the billing month × `$0.07` |
| credit carried forward | `max(0, export_credit − consumption_charge)` |

The CO₂ factor (`0.42`) and feed-in tariff (`0.07`) live in `js/db.js`, not in a
column. Invoice line items show the breakdown; `energy_bill` stores only
`consumed_kwh`, `rate_per_kwh`, `billing_month` and `payment_status`.

## Integrity rules implemented in the UI

- Every child form requires its parent through a dropdown: `users.group_id`,
  `energy_site.owner_user_id`, `generation_unit.site_id`,
  `energy_reading.unit_id`, `maintenance_log.unit_id`, `performed_by`,
  `system_alert.unit_id`, `energy_bill.user_id`.
- Creating a site requires an owner and at least one unit; the units are created
  with the site.
- Deleting a site with units is blocked, and the dialog lists the child records
  that would be orphaned.
- Deleting a unit with readings, logs or alerts is blocked. Deleting or moving
  the last unit of a site is also blocked, because every site must keep at least
  one unit.
- Deleting a group with users, or a user with sites/logs/bills, is blocked.
  Administrators cannot delete their own account.
- A second reading for the same `(unit_id, reading_time)` is rejected inline.
- Duplicate group names, usernames, emails and unit serial numbers are rejected.
- Foreign keys cannot be cleared through the edit forms; delete checks use
  `DB.childSummary()` and `DB.integrityIssues()`.

## Access matrix

| Page | Admin | Technician | Customer |
|---|---|---|---|
| Overview | full fleet | full fleet | own sites |
| Sites | read/write | read only | own sites, read only |
| Generation units | read/write | read/write | hidden |
| Readings | read/write | read/write | own readings, read only |
| Maintenance | read/write | read/write | hidden |
| Alerts | read/write | read/write | own alerts, read only |
| Billing | read/write | hidden | own bills, read only |
| Users & groups | read/write | hidden | hidden |
| Schema | read | read | read |

The sidebar is filtered by access level, and the router blocks a typed URL with an
access-denied page. Customer lists are scoped in `Auth.visibleSites()`,
`visibleUnits()`, `visibleAlerts()` and `visibleBills()`.

## Persistence and reset

Two modes are supported by `js/db.js`:

| Mode | When it is used | Data location |
|---|---|---|
| **Supabase** | `SUPABASE_URL` and `SUPABASE_ANON_KEY` are present in `js/supabase-config.js` | Shared Supabase tables |
| **Local fallback** | No credentials, the CDN is unavailable, or Supabase rejects the request | `localStorage` key `sunfield.rms.v1` |

- The session is always `localStorage` key `sunfield.session`.
- Supabase reads are cached in memory. Writes update the cache immediately and
  sync to Supabase in the background, so the pages keep their synchronous API.
- If a write fails, the app shows a warning and reloads the remote tables to
  repair the cache.
- **Reset demo data** in the sidebar clears and rebuilds the tables. In Supabase
  mode this affects everyone using the project; in local mode it only affects
  this browser.
- The first Supabase load seeds the demo dataset automatically when all eight
  tables are empty.

The top-line status tells you which mode is active: **Supabase · live**,
**Local demo**, or **Local fallback**.

## Project structure

```text
index.html                 Login page
app.html                   Console shell (sidebar, top line, footer, boot)
README.md
.env.local                 Your Supabase URL and anon key (ignored by git)
.env.example               Template for .env.local
.gitignore

supabase/
  schema.sql               Tables, constraints, indexes, demo RLS policies

scripts/
  make-config.mjs          .env.local -> js/supabase-config.js
  hash-password.mjs        Demo password hash for users added in Supabase

css/
  base.css                 Tokens, reset, typography, accessibility
  layout.css               Shell, sidebar/top nav, page header, footer
  components.css           Buttons, fields, tables, panels, modals, toasts
  pages.css                Login, overview, details, charts, invoice, schema, print

js/
  supabase-config.js       Generated browser config (ignored by git)
  seed.js                  Deterministic demo dataset and demoHash()
  db.js                    Supabase/local cache, CRUD, composite keys, joins, derived values
  auth.js                  Login/session and the access matrix
  ui.js                    Formatting, marks, modals, validation, toasts
  charts.js                Inline SVG bar/line chart and sparkline
  router.js                Hash routing, nav filtering, route guard
  pages/
    overview.js
    sites.js
    units.js
    readings.js
    maintenance.js
    alerts.js
    billing.js
    admin.js
    schema.js
```

All page code reads and writes through `window.DB` (`getAll`, `getById`, `insert`,
`update`, `remove`, join helpers). No page touches `localStorage` directly. The
Supabase adapter keeps the same synchronous read API by loading the eight tables
into memory at startup.

## Print

Open any invoice at `#/billing/:id` and use **Print invoice**. The print stylesheet
hides the console chrome and page header, switches the invoice to black on white,
and targets A4 with 16 mm margins. The on-screen print button is hidden in the
printed output.

## Notes and limitations

- The password hash is a demo checksum for a course project, not a security
  mechanism. Authentication is still browser-side; it is not Supabase Auth.
- The included RLS policies let anyone with the anon key read and write every
  table. That is a deliberate demo trade-off. Replace them with Supabase Auth and
  per-role policies before using real data.
- Writes are optimistic: the UI updates immediately, then syncs. If the network
  or a policy rejects a write, the app warns and reloads the remote tables.
- There is no concurrency control, audit trail or real-time subscription. Two
  users editing the same row can overwrite each other.
- Resetting while signed in leaves the session active, but if the signed-in user
  is removed from the seed the next navigation signs out.
- Charts are hand-built SVG; there is no chart library.
- Fonts are loaded from Google Fonts; otherwise the local fallbacks are used.
