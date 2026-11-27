# Paradise Yatra CRM

Internal itinerary builder and CRM for Paradise Yatra (v1 spec: "Paradise Yatra CRM — v1 Product Spec").

## Status

| Step | Scope | State |
|---|---|---|
| 1 | Login, users, roles and permissions, pricing-visibility levels, activity log | Done |
| 2a | Master data: destinations, cities, seasons, hotels, dated hotel rates, "change price from date", rate health | Done |
| 2b | Cabs, activities, add-ons/visa, day plans | Done |
| 2c | Excel upload/export, bulk "+x% from date" rate change | Deferred (next candidate) |
| 3 | Packages (store choices, never prices) + Kashmir pilot data (demo) | Done |
| 4 | Itinerary builder + pricing engine (net price at last step, margin with guardrails, re-price) + Settings → Pricing | Done |
| 5 | Custom itineraries, branded PDF + share link, Settings → Company | Done |
| 6 | Dashboard, quote outcomes (confirmed / lost), versions, follow-ups, duplicate | Done |

## Run locally

1. Copy `.env.example` to `.env.local` and fill in:
   - `MONGODB_URI`: your MongoDB Atlas connection string, including the database name
   - `SESSION_SECRET`: a random string of 32+ characters
2. `npm install`
3. `npm run dev` and open http://localhost:3000
4. The first visit opens **/setup** to create the admin account. Default roles (Admin, Manager, Sales, Data entry, Viewer) are created automatically.

**Load the website's destinations** (18 destinations, 62 cities; safe to re-run, only adds missing ones):
`npm run seed:destinations`

> **All seeded data is demo data.** Before go-live, run `npm run demo:clear` to preview what will be removed,
> then `npm run demo:clear -- --yes` to remove it (add `--delete-quotes` to also delete every test quote). Demo records that real data still uses (e.g. a city with a real
> hotel in it) are kept and become real.

**Load all demo data in one go** (destinations, Jammu and Kashmir cabs, and the Kashmir pilot with hotels,
activities, day plans and two packages): `npm run seed:demo`. Safe to re-run.

**Load the per-day cab rate card** (WagonR to Innova Crysta) into a destination; safe to re-run:
`npm run seed:cabs -- "Jammu and Kashmir"` (optionally add start and end dates as `YYYY-MM-DD`; default is today to 31 March)

**Forgot a password / locked out?** Run `npm run reset-admin-password` (or add the email:
`npm run reset-admin-password -- you@example.com`). It lists users, asks for the new password
twice (hidden while typing), unlocks and reactivates the account, and signs it out everywhere.

> **Windows:** open this folder as `Paradise-CRM` (capital P, its real name on disk).
> Opening it as `paradise-CRM` makes the bundler load React twice and the build fails with
> "Cannot read properties of null (reading 'useContext')".

## Deploying

Run behind **HTTPS**. In production the session cookie is `Secure`, so sign-in will not work over plain HTTP.

## Security notes

- Passwords hashed with bcrypt; new and reset users must change their password at first sign-in
- 5 failed logins lock the account for 15 minutes
- Sessions expire after 12 hours idle; signing out, a password change/reset or deactivation ends existing sessions
- Every server action re-checks the permission; the proxy check is only a fast redirect
- Users are never deleted, only deactivated; the last active admin can't be deactivated or demoted

## Code map

- `src/lib/permissions.ts`: modules, actions, pricing-visibility levels, default roles
- `src/lib/auth.ts`: current user, `requirePermission` (pages), `assertPermission` (actions)
- `src/proxy.ts`: signed-out redirect + sliding session refresh
- `src/models/`: Mongoose models
- `src/app/(auth)/`: login, setup, change password
- `src/app/(app)/admin/`: users, roles, activity log
