@AGENTS.md

# Paradise Yatra CRM — project context

Internal itinerary builder + CRM for Paradise Yatra (travel agency). Built from the spec
"Paradise Yatra CRM — v1 Product Spec". Staff build client itineraries from master data
(hotels, cabs, activities…), **type the price themselves** (line items → total; since 2026-11-26 there are no
supplier rates and no pricing engine), and share a branded PDF.

> **Keep this file current.** After finishing any feature, update: the build status table,
> the "Built so far" section, the data model list, and the change log at the bottom.
> Record decisions and gotchas here, not just what files exist.

## Stack

- **Next.js 16.4** (App Router, Turbopack), **React 19.3**, TypeScript. This is a newer Next than
  most training data: read `node_modules/next/dist/docs/` before using an unfamiliar API.
  - Middleware is now **`src/proxy.ts`** (exported `proxy` function), not `middleware.ts`.
  - Classic dynamic rendering; Cache Components are intentionally **not** enabled.
- **MongoDB Atlas + Mongoose 9** (`serverExternalPackages: ["mongoose"]`).
- **Tailwind CSS 4** via `@tailwindcss/turbopack` loader (see `next.config.ts`); theme tokens in `src/app/globals.css`.
- **zod 4** for validation, **jose** for signed session cookies, **bcryptjs** for passwords.
- Scripts run with **tsx**. `mongodb-memory-server` is available for tests (no test suite yet).

## Commands

```
npm run dev                     # http://localhost:3000 (first visit → /setup creates admin)
npm run build / npm start
npm run lint
npm run seed:destinations       # 18 destinations, 62 cities (idempotent; adds missing only)
npm run seed:cabs -- "Jammu and Kashmir"   # demo vehicles (idempotent)
npm run seed:kashmir            # demo Kashmir pilot: hotels, activities, routes, day plans, 2 packages
npm run seed:demo               # all of the above in order (destinations → J&K cabs → Kashmir pilot)
npm run demo:clear [-- --yes] [--delete-quotes]   # preview / remove seeded demo data + ALL old rate/season docs (+ all test quotes)
npm run demo:photos [-- --yes]   # preview / fill EMPTY photo fields of the demo Kashmir records (never overwrites)
npm run db:reset [-- --yes] [--keep-company]   # preview / delete EVERY record in every collection (users too) → /setup again
npm run roles:defaults [-- --yes]   # preview / add default roles missing from the DB (e.g. Operations); never edits existing roles
npm run reset-admin-password [-- email]   # interactive; unlocks + reactivates + signs out everywhere
```

Env (`.env.local`): `MONGODB_URI` (incl. db name), `SESSION_SECRET` (32+ chars).

**Dev gotcha: restart `npm run dev` after changing a Mongoose schema.** Models are cached in `mongoose.models`, so a
running dev server keeps the OLD schema and strict mode silently drops new fields. (Seen 2026-11-16: "Save as quoted"
crashed because `version` was dropped. Version numbers now come from ItineraryVersion and are written with `strict: false`.)

**Windows gotcha:** open the folder as `Paradise-CRM` (real on-disk casing). Opening it as
`paradise-CRM` makes the bundler load React twice → "Cannot read properties of null (reading 'useContext')".

## Build status (roadmap)

| Step | Scope | State |
|---|---|---|
| 1 | Login, users, roles & permissions, pricing-visibility levels, activity log | Done |
| 2a | Master data: destinations, cities, hotels (rates + seasons removed 2026-11-26) | Done |
| 2b | Cabs (vehicles, routes), activities, add-ons/visa, day plans (no rates) | Done |
| 2c | Excel master sheet: download / fill / upload (hotels, activities, vehicles) | Done |
| 3 | Packages (store choices, never prices) + Kashmir pilot data (demo) | Done |
| 4 | Itinerary builder; price typed by the salesperson as line items (engine removed 2026-11-26) | Done |
| 5 | Custom itineraries + branded PDF (print → Save as PDF) + share link + Settings → Company | Done |
| 6 | Dashboard, My Itineraries extras (outcomes, versions, follow-ups, duplicate) | Done |
| 7 | Operations role: confirmed trips → ops dashboard, /operations list, assignee + booking checklist + notes | Done |

All v1 steps are built. Remaining ideas: real .pdf files, browser testing end to end (especially the 2026-11-26
manual-price change). The live DB was emptied on 2026-11-27 for the team trial (see change log).

## Directory map

```
src/proxy.ts                 signed-out redirect + sliding session refresh (optimistic only)
src/app/(auth)/              login, setup (first admin), change-password; actions.ts
src/app/(app)/layout.tsx     authenticated shell + Sidebar (nav built from permissions)
src/app/(app)/admin/         users, roles, activity log
src/app/(app)/master-data/   destinations (+cities), hotels, tabs.tsx  (no prices anywhere in master data)
  cabs/                      destination list → cabs/[destId]: VehicleManager, RouteManager (cab-panels.tsx)
  activities/, addons/       list / new / [id] (form)
  day-plans/                 list / new / [id] (DayPlanForm: cities, cab, activity checkboxes)
  import/                    MASTER SHEET: page (download + ImportPanel: Check → Import), actions.ts (checkMasterSheet,
                             importMasterSheet), sheet/route.ts (GET .xlsx; ?destination=&empty=1)
src/app/(app)/packages/      list (duration, route, Ready / "N to fix"), new (destination picker first), [id]
                             (Duplicate, Activate); package-editor.tsx (client); actions.ts (save / active / duplicate)
src/app/(app)/page.tsx       DASHBOARD: tiles (open quotes, confirmed this month, win rate 90d, new this month), follow-ups due,
                             waiting on the client (validity), travelling soon, recently updated, hotel rate health; Mine/Everyone
src/app/(app)/itineraries/   list (own, or all with editOthers; status filter incl. "open"; next follow-up column), [id];
                             new/ (page + new-trip-wizard.tsx: client & dates → destination → package / custom → builder);
                             itinerary-builder.tsx (client; "5. Price" = PriceLines); hotel-stays.tsx (Hotels box per stay); actions.ts (saveItinerary,
                             setShareLink, setOutcome, restoreVersion, duplicateItinerary); follow-up-actions.ts;
                             quote-panels.tsx (OutcomePanel, FollowUpsPanel, VersionsPanel, DuplicateButton, QuickDoneButton)
src/app/(app)/operations/   list of confirmed trips (filters: when / progress / who / destination); actions.ts (assignOps, saveOps);
                             ops-panel.tsx (OpsPanel on a confirmed itinerary); ops-dashboard.tsx (OpsDashboard, used by page.tsx)
src/app/(app)/settings/      Company only (logo, contact, GSTIN, bank/UPI, payment terms, T&C, cancellation policy,
                             quote validity). The Pricing tab was removed 2026-11-26.
src/app/files/photo/[id]     PUBLIC route handler: uploaded master-data photo / logo bytes (proxy PUBLIC_PATHS has /files/photo)
src/app/(app)/photo-actions.ts  uploadPhoto(fd) → { url: /files/photo/<id> } (masterData / packages create|edit, settings edit)
src/components/photo-field.tsx  PhotoField (label + box) / PhotoBox: upload, drag-drop, Ctrl+V, paste link, Main, remove
src/lib/master-sheet/       spec.ts (tabs + columns, matched by HEADER on import), cells.ts (Excel value readers), export.ts
                             (buildMasterSheet), import.ts (runMasterSheet: check / apply), report.ts (ImportReport, client-safe)
src/lib/photos.ts            isPhotoSrc (= zod-helpers isPhotoLink), sniffImageType, MAX_PHOTO_BYTES, PHOTO_MAX_SIDE  (client-safe)
src/app/files/payment-proof/[id]  route handler: payment screenshot bytes (auth + operations + full costs)
src/app/print/itinerary/[id] internal printable quote (auth + itineraryScope), outside the app shell; ?v=N prints version N
src/app/print/sample         PDF style preview on a made-up quote (lib/quote-sample.ts); ?style=…
src/app/q/[token]            PUBLIC client share page (no login; proxy PUBLIC_PATHS includes /q)
src/components/quote-document.tsx   client-facing quote layout (screen + A4 print); renders a QuoteView only
src/components/print-button.tsx     window.print() — the "PDF" is the browser's Save as PDF
src/app/(app)/forbidden/     shown when requirePermission fails
src/components/ui.tsx        Button, Input, Select, Textarea, Field, Card, PageHeader, Badge, Alert, Table, EmptyState, cx
src/components/action-form.tsx   ActionForm (keeps input on error; resetOnSuccess), useActionFormPending
src/components/{submit-button,action-button,sidebar,coming-soon}.tsx
src/components/filter-select.tsx   Select for GET filter forms: applies on change; `clears` empties dependent fields (city)
src/lib/permissions.ts       MODULES, ACTIONS, PRICING_VISIBILITY, DEFAULT_ROLES, can()  (client-safe)
src/lib/auth.ts              getCurrentUser (cached), requireUser/requirePermission (pages), assertPermission (actions)
src/lib/session-token.ts     jose sign/verify, cookie "py_session", 12h idle
src/lib/action-utils.ts      actionError(), formObject()
src/lib/form.ts              FormState type, firstIssue()  (client-safe)
src/lib/master.ts            master-data constants + UTC date/money helpers  (client-safe)
src/lib/rates.ts             canSeeCosts(user) = pricingVisibility "full" = may see / record SUPPLIER PAYMENTS
src/lib/operations.ts        OPS_CHECKS, opsChecksFor(trip), opsState (new|in_progress|ready), tripPhase/tripEnd  (client-safe)
src/lib/operations-server.ts opsUsers(): active users whose role has operations:edit (or Admin)
src/lib/format.ts            str(), escapeRegex() and other small formatting helpers
src/lib/quote-styles.ts      shared styles for the quote document
src/lib/master-queries.ts    destinationOptions(), dayPlanOptions() for selects
src/lib/package-shape.ts     package types, packageDuration(), packageIssues()  (client-safe; editor + server)
src/lib/packages.ts          packageOptions(destId), toStructure(doc)
src/lib/pricing-types.ts     Room/Stay/ItineraryDay types, PriceItem, QuotePrice, priceQuote(lines, rooms) (sum + per person),
                             savedTotal(pricing), priceItemsOf(stored, pricing) (legacy quote → one "Package price" line)  (client-safe)
src/lib/payments.ts          PAYMENT_TYPES/MODES, SUPPLIER_KINDS, supplierSuggestions(quoteView), payeeKey(), proof helpers (client-safe)
src/lib/settings.ts          getCompanySettings() (defaults merged)
src/lib/company.ts           CompanySettings type + DEFAULT_COMPANY (client-safe)
src/lib/quote-view.ts        buildQuoteView(itinerary): the ONLY data the PDF / share page get (no costs, margin, notes)
src/lib/itinerary-shape.ts   ItineraryPayload, BuilderOptions (client-safe)
src/lib/itineraries.ts       builderOptions(), itineraryScope(), canEditItinerary(), toPayload()
src/lib/zod-helpers.ts       amount, checkbox, objectId, optionalObjectId, day, lines
src/lib/activity.ts          logActivity() — never throws
src/lib/bootstrap.ts         ensureDefaultRoles(), hasAnyUser()
src/lib/db.ts                cached mongoose connection (dbConnect)
src/models/                  Mongoose models (see below)
scripts/                     reset-admin-password.ts, seed-destinations.ts, seed-cabs.ts (vehicles only), seed-kashmir.ts,
                             clear-demo.ts, demo-photos.ts, data/destinations.ts, data/cab-rate-card.ts (DEMO_VEHICLES),
                             data/kashmir-pilot.ts (still holds old demo price numbers; unused)
```

## Data model (`src/models/`)

- **User** — email (unique, lowercase), passwordHash (`select: false`), roleId, status active|inactive,
  mustChangePassword, failedLogins/lockedUntil, lastLoginAt, `sessionVersion` (bump to kill sessions).
- **Role** — name (unique), `permissions` (Mixed: `{ module: action[] }`), `flags`
  `{ pricingVisibility: final|net|full, editOthers, approveLowMargin }`, `isSystem` (Admin).
- **ActivityLog** — userId/userName, module, action, entityId, summary, before/after, at.
- **Destination** — name (unique), type domestic|international, country, currency, active.
- **City** — destinationId, name (unique per destination), codes (airport/rail), active.
- **Hotel** — destinationId (derived from city), cityId, name (unique per city), category, stars,
  roomTypes[], amenities[], images[] (https URLs), check-in/out, active.
- **Vehicle** — destinationId, name (unique per destination), capacity (seats excl. driver), luggage, ac, notes, active.
- **CabRoute** — destinationId, name (unique per destination), kind transfer|sightseeing|intercity, from/toCityId, km, hours, active.
- **Activity** — destinationId (from city), cityId, name (unique per city), category, duration, description (client),
  images, active. (childMaxAge / groupMaxPax removed 2026-11-26; old docs may still hold them.)
- **AddOn** — destinationId (null = all destinations), name, kind visa|insurance|permit|guide|other,
  description, processingDays + documents[] (visa only), active. (`basis` removed 2026-11-26.)
- **Removed 2026-11-26:** HotelRate, CabRate, ItemRate, Season models. Their collections (hotelrates, cabrates, itemrates,
  seasons) may still exist in a DB; nothing reads them; `npm run demo:clear -- --yes` deletes ALL their docs.
- **DayPlan** — destinationId, title (unique per destination), description (client text for the PDF), cityId (start),
  overnightCityId (null = departure day; drives hotel choice), cab none|day|route (+cabRouteId), activityIds[], active.
  Stores choices only (no prices).
- **Package** — destinationId (fixed after creation), name (unique per destination), description, coverImage,
  inclusions[], exclusions[], `tiers` [{key, name}] (1–4, e.g. Standard / Deluxe), `days` [{dayPlanId, stays:
  [{tierKey, hotelId, roomType, mealPlan}]}] in order (max 30), addOnIds[], notes, active, createdBy.
  Hotels are chosen PER NIGHT per tier (night 1 houseboat, night 5 hotel in the same city is fine). Days without an
  overnight city have no stays. Never stores prices. Nights = days whose day plan has an overnight city.
- **Photo** — uploaded photo bytes {filename, contentType (sniffed JPEG/PNG/WebP), size, data Buffer, createdBy}. Records store
  only the link `/files/photo/<id>` in their usual images / coverImage / image / logoUrl fields (links and uploads mix).
- **Settings** — `{ key, value }` documents; key "company" (below). An old "pricing" doc may remain; nothing reads it.
- **Itinerary** — number `PY-<year>-0001` (from **Counter** `itinerary-<year>`), title, client {name, phone, email},
  destinationId (fixed), packageId + tierKey (what it started from), startDate, rooms[{adults 1–3, childrenWithBed,
  childrenNoBed}], `cabMode` trip|day (default trip), vehicleId + vehicleCount (the trip's cab; in "day" mode the default),
  `days`[{dayPlanId (null = custom day), title, description, cityId,
  overnightCityId (null = no night), cab none|day|route, cabRouteId, vehicleId (null = trip's) + vehicleCount (0 = trip's;
  cabMode "day" only, cleared on save in "trip" mode), stay {hotelId, hotelName, roomType, mealPlan} | null (typed hotels
  are added to master data on save, so hotelName is only set on a few quotes saved early on 2026-11-26), activityIds[], customActivities[] (typed-in names)}] — each day is the quote's OWN COPY (from a day plan via `dayFromPlan`, then editable),
  addOnIds[], `priceItems` [{key, label, amount INR}] (typed by the salesperson, max 30), overview/inclusions/exclusions
  (client text, copied from the package), `margin` {mode percent|amount, value} | null, `pricing` = QuotePrice snapshot {lines, pax, subtotal, margin, marginAmount,
  total (= subtotal + marginAmount), rounded (= total), perPerson}
  + pricedAt. Old quotes keep their old PricingResult snapshot (items / overrides / margin fields may remain in the doc);
  their `pricing.rounded` is read as the total and shown as one "Package price" line when reopened. shareToken + shareEnabled,
  notes (internal), createdBy/updatedBy, status draft|quoted|confirmed|lost + outcomeAt + lostReason, `version` (times
  saved as quoted), `ops` {assignedTo, checks[] (OPS_CHECKS keys), notes, updatedAt, updatedBy} | null (operations work on a
  confirmed trip; kept when reopened). shareToken has NO default (see change log 2026-11-21).
  Later package / day-plan edits never change a saved quote.
  Quotes saved before days had their own fields are filled from the day plan by `toPayload(it, plans)`.
- **ItineraryVersion** — itineraryId, n (unique per quote), total, `data` (Mixed copy of the quote fields incl. pricing +
  pricedAt; **ids stored as strings**), savedBy/savedByName, createdAt. Written on every save as "quoted"; never edited.
- **SupplierPayment** — payment to a supplier for a confirmed trip (see "Operations"): itineraryId, kind (SUPPLIER_KINDS),
  payee (typed; grouped by `payeeKey`), amount, paidOn, mode, type advance|balance|full|null, balanceDueOn (advance only),
  reference, note. `payableKey` is legacy (old payments). Never edited, only deleted.
  `proof` {id, name, type, size} | null → **PaymentProof** {paymentId (unique), itineraryId, filename, contentType, size,
  data Buffer, createdBy}: the screenshot bytes. Deleted with its payment.
- **ClientPayment** — itineraryId, amount, receivedOn, mode, type advance|balance|full, balanceDueOn (advance), reference,
  note, proof {id,name,type,size}|null, createdBy/createdByName. Never edited, only deleted.
- **FollowUp** — itineraryId, ownerId (= itinerary.createdBy, so it shows on the owner's dashboard), dueAt (UTC day), note,
  done/doneAt/doneBy/result, createdBy. Done ones are kept as contact history.
- **Settings "company"** — CompanySettings: name, tagline, logoUrl, address, phone, email, website, gstin,
  bank {accountName, accountNumber, ifsc, bankName, branch}, upiId, paymentTerms, terms, cancellationPolicy,
  quoteValidityDays.

## Conventions (follow these for new features)

**Auth & permissions**
- Modules: `users, settings, masterData, packages, itineraries, operations, dashboard, activityLog`;
  actions: `view, create, edit, delete, export`. New modules go in `MODULES` in `permissions.ts`.
- Pages call `requirePermission(module, action)` (redirects). Server actions call
  `assertPermission(module, action)` (throws `PermissionError`). **Every** action re-checks;
  the proxy is just a fast redirect.
- Supplier payments are visible / recordable only when `canSeeCosts(user)` (`pricingVisibility === "full"`), in both
  pages and actions. "final" and "net" now behave the same (quote price only); the role form hides "net" unless a role
  already has it and no longer shows `approveLowMargin` (kept in stored roles, unused).
- Default roles: Admin, Manager, Sales (net), Operations (full), Data entry (full), Viewer (final). Default roles are only
  inserted on first setup; `npm run roles:defaults` adds new ones to an existing DB.
- The system Admin role (`isSystem`) always gets every module/action in `getCurrentUser`, whatever is stored, so new
  modules reach it automatically.

**Server actions** (pattern in `master-data/hotels/actions.ts`)
- File-level `"use server"`; signature `(boundArgs…, _prev: FormState, fd: FormData) => Promise<FormState>`.
- Inside `try`: assertPermission → `schema.safeParse(formObject(fd))` → `return { error: firstIssue(...) }`
  → `dbConnect()` → write → `logActivity(me, module, action, summary, { entityId, before, after })`.
- `catch (e) { return actionError(e, "duplicate message") }` — handles PermissionError, Mongo 11000; rethrows the rest.
- `revalidatePath(...)` and `redirect(...)` go **after** the try/catch (redirect throws).
- Return `{ ok: true, message }` on success. User-facing messages are plain, friendly sentences.

**Data rules**
- Users are never deleted, only deactivated. The last active admin can't be deactivated/demoted.
- Dates are stored as UTC midnight; forms use `YYYY-MM-DD` (`parseDay`, `dayString`, `fmtDay`).
- Money rounded to 2 decimals; display via `fmtMoney` (en-IN).
- Master data and packages store **choices, never prices**. The price is typed into each quote.
- Prefer `active: false` over delete for master data referenced elsewhere. Vehicles/routes can be deleted only while
  no quote (or day plan, for routes) uses them; activities, add-ons and day plans are deactivated, not deleted.

**Packages**
- Permission module `packages` (not masterData). The editor is one client component holding tiers/days/add-ons in
  state and submitting them as JSON in a hidden `structure` field; `savePackage` validates with zod, then
  `cleanStructure` checks everything against the destination's master data (day plans and hotels in this
  destination, hotel in the overnight city, room type exists; stays for removed tiers are dropped).
- Incomplete packages CAN be saved; `packageIssues()` lists what blocks quoting (missing hotel per tier, inactive
  day plan/hotel, removed room type) and shows as "N to fix" / "Ready". The itinerary builder should refuse or
  warn on packages with issues.
- Packages are deactivated, never deleted. Duplicate makes an inactive "(copy)" and opens it.

**Pricing (manual since 2026-11-26)** — user decision: no calculation system at all.
- The builder's "5. Price" card: the salesperson types line items (label + amount in ₹; suggestions Hotels, Cab /
  transport, Activities, Flights…, quick-add buttons). `priceQuote(lines, rooms)` sums them (2 decimals) and divides by
  all travellers for the per-person price. Computed in the browser as they type; the server recomputes on save.
- The typed price **includes everything** (taxes): no GST, rounding or exchange-rate settings.
- **Margin (since 2026-11-27):** under the lines, a margin as % of the lines (rounded UP to the whole rupee) or a fixed ₹
  amount; final price = lines + margin. Stored as `Itinerary.margin` {mode percent|amount, value} (null on older quotes =
  none, read via `marginOf`); the snapshot holds subtotal, margin, marginAmount. Internal: PDF / share page show only the
  total. Trip view "Money" lists the lines + margin. Max 500 % or 10 crore.
- PDF / share page show only the total and per person (never the lines). Operations trip view and full roles see the lines.
- Saving as **quoted** needs total > 0; drafts may have no price. No issues / margin guardrails any more.
- Every role that can edit a quote can type the price (no per-role stripping). Max 30 lines, amount 0 – 10 crore.
- Old quotes / versions / duplicates: `priceItemsOf` turns an old total (`pricing.rounded`) into one "Package price" line.
- Totals everywhere (dashboard, ops money, client payments) read `pricing.rounded` via `savedTotal`, which works for
  old and new snapshots.

**Code style**
- Server-only modules start with `import "server-only"`. Client-safe shared files (`permissions.ts`,
  `master.ts`, `form.ts`) must not import server code.
- Models: `mongoose.models.X ?? mongoose.model("X", schema)`, typed via `InferSchemaType`; use `.lean()` for reads.
- Path alias `@/*` → `src/*`. Forms use `ActionForm` + `useActionState` + `SubmitButton`.
- `formObject(fd)` keeps one value per name: read multi-value checkboxes with `fd.getAll(name)` (see day-plans/actions.ts).
- Client components: never branch on `typeof window` while rendering (hydration mismatch). Browser-only values such as
  `window.location.origin` use `useSyncExternalStore(noop, () => value, () => "")`.
- One-per-line textareas keep the raw `value.split("\n")` in state; trimming or dropping blank lines on every keystroke
  breaks Enter. The server schema trims and drops blank lines.
- List filter forms: use `FilterSelect` (applies on change) and give the <form> a `key` built from the current params
  so its uncontrolled fields reset after navigation. Changing destination clears the city; the server also ignores a
  city that isn't in the chosen destination (hotels, activities).
- Shared zod pieces live in `lib/zod-helpers.ts` (`"use server"` files may only export async functions).

**Verifying changes**
- `npx next typegen` (needed for new routes' `PageProps`), then `npx tsc --noEmit`, `npx eslint src scripts`,
  and `npx next build` run from the `Paradise-CRM` casing.
- Logic tests: tsx + `mongodb-memory-server`, stubbing `server-only` through `require.cache`. Don't use
  `--conditions=react-server`: it breaks React imports pulled in through next/navigation.
- HTTP checks: `next start -p 3123` with MONGODB_URI pointing at mongodb-memory-server; on Windows stop it with
  `taskkill /F /T /PID` (app.kill() leaves the node child running on the port).
- Server actions can be driven directly in such a test by also stubbing `next/headers` (cookies → a token from
  `signSession`) and `next/cache` (revalidatePath no-op), with SESSION_SECRET set. Test files live in the
  session scratchpad, not the repo (no test suite yet).
- The Bash tool on this machine fails on heredocs containing apostrophes: write files with the Write/Edit tools.

## Demo data (decided 2026-11-16)

**Everything the seed scripts load is demo data**, used while the app is being built, and is removed once it is
fully built (before go-live). Rules for any seed script, now and later:
- Every inserted record gets `demo: true` (`demo: false` = a demo record kept because real data uses it).
- Extend `scripts/clear-demo.ts` for any new collection a seed script writes to: add a `step(collection, label,
  candidates, refs)` in children-before-parents order, listing every collection that can reference it. Anything a
  surviving record references is kept and marked `demo: false`.
- Demo hotels/activities carry "(Demo)" in their names (invented suppliers and prices); day plan and package text
  is realistic. The Kashmir pilot lives in `scripts/data/kashmir-pilot.ts`.
- `npm run demo:clear` previews and changes nothing; `-- --yes` deletes and writes one activity-log entry. Users,
  roles, settings and the activity log are never touched. Itineraries are never demo-flagged: demo records a quote
  uses are kept, unless `--delete-quotes` is added (deletes ALL itineraries and resets quote numbering). Destinations/cities seeded before the flag existed are recognised by
  name (from `scripts/data/destinations.ts`) only when they have no `demo` field at all.
- The app's models don't declare `demo`; it is written only by scripts through the raw driver.

## Quote PDF and share link (step 5)

- PDF = `/print/itinerary/[id]` + browser "Save as PDF" (A4 print CSS in QuoteDocument). No server-side PDF
  library; if a real .pdf file (e.g. to attach to emails automatically) is needed later, render QuoteView with a PDF
  lib or headless Chrome.
- Share link = `/q/<token>`: 18 random bytes base64url, created once by `setShareLink` (needs itineraries:export and
  own quote or editOthers); only for status "quoted"; switching off sets shareEnabled=false (same link works again if
  re-enabled). Page is noindex and 404s for unknown/disabled tokens.
- Both render `buildQuoteView()` only. Never pass the Itinerary doc or PricingResult to QuoteDocument.
- They show the SAVED snapshot (pricedAt), not live prices. "Valid until" = pricedAt + quoteValidityDays.

## Dashboard and My Itineraries (step 6)

- Status flow: draft → quoted → confirmed | lost (reason from `LOST_REASONS`, optional "Reason: detail"). Confirmed / lost
  are **locked** (`isLocked`): saveItinerary and restoreVersion refuse until "Reopen" (→ quoted). Lost switches the share
  link off; share links work for `SHAREABLE` = quoted + confirmed. Outcome needs itineraries:edit + own/editOthers.
- Versions: each save as quoted bumps `version` atomically ($inc) and writes an ItineraryVersion. Restore copies the
  version's data back as a DRAFT (old price shown until saved, which re-prices). The PDF shows "· vN" when N > 1.
  The builder holds the quote in state, so the page reloads after a restore.
- Duplicate: new number, draft, no pricing/share/versions/follow-ups; items dropped for "final" roles, overrides kept
  only for "full". Sales can only copy quotes in their scope.
- Follow-ups: itineraries:edit + own/editOthers; date today or later. Dashboard lists overdue + next 7 days.
- Dashboard numbers are scoped by createdBy (or everyone via `?who=all` for editOthers). Month = India calendar month.
  Win rate = confirmed / (confirmed + lost) decided in the last 90 days. No money on the sales dashboard (see Operations).
  Aggregates need `new mongoose.Types.ObjectId(me.id)` ($match doesn't cast strings).
- `demo:clear` checks ItineraryVersion data too (both ObjectId and string forms); `--delete-quotes` also deletes all
  versions and follow-ups.

## Operations (step 7)

- Module `operations` (view = see every confirmed trip + ops dashboard; edit = assign, tick checklist, notes). Role
  "Operations": masterData view, itineraries view, operations view+edit, dashboard; pricing "full" (pays suppliers).
- `itineraryScope` for a non-editOthers user with operations:view = own OR status "confirmed" (an `$or`: other filters
  must go in `$and`, e.g. the itineraries list search). Editing the quote itself still needs canEditItinerary.
- Flow: sales marks a quote confirmed → it appears on the ops dashboard ("Newly confirmed") and /operations. Ops takes
  it (assignee = a user with operations:edit), ticks the checklist, writes notes (internal). Actions refuse non-confirmed.
- Checklist items shown per trip (`opsChecksFor`): hotels (stay or manual hotel item), cab (any cab day), activities,
  extras (add-ons or non-hotel manual items), vouchers (always). State: ready = all needed ticked; new = none ticked and
  unassigned; else in progress. Derived, never stored. Trip phase from startDate + days (≤ 30 days, so lists only load
  trips starting in the last 31 days unless "Completed"/"All").
- Dashboard: an operations-only role (no itineraries:create) sees OpsDashboard; Admin/Manager get a Sales | Operations
  switch (`/?view=ops`). Sales "Travelling soon" shows the ops progress badge; the itinerary page shows OpsPanel to
  everyone who can open a confirmed quote (read-only without operations:edit). Activity log module "operations".
- **Trip view:** a confirmed itinerary opened by anyone with operations:view shows `TripView` (operations/trip-view.tsx):
  cards for client / travel / travellers / trip, day-by-day (stay, cab, activities, extras), hotels to book, transport,
  add-ons, money (cost groups only for "full"), sales notes; built from buildQuoteView + internal fields, server-rendered
  only. Follow-ups and versions are hidden there; `?view=form` shows the normal (locked) builder with a "Trip summary" link
  back. Sales without operations still get the builder.
- **Supplier payments (typed since 2026-11-26):** collection SupplierPayment {itineraryId, kind, payee, amount INR, paidOn
  (day), mode (PAYMENT_MODES), reference, note, createdBy/createdByName}. There are no supplier costs to pay against:
  ops types the payee (suggestions from the trip's hotels, cabs, activities, add-ons via `supplierSuggestions`, shown as
  "Not paid yet" chips) and the amount. The panel totals payments per payee (`payeeKey` = lowercased, trimmed name;
  first spelling kept) and shows "Sale minus paid".
  Needs operations:edit + canSeeCosts; only on confirmed trips; date not in the future. Never edited: delete own entry
  (operations:delete for others'), logged with before. PaymentsPanel sits under the summary card in TripView; ops list
  has a Payments column, ops dashboard Money card adds Paid to suppliers / Still to pay (full roles only).
  `demo:clear --delete-quotes` also deletes supplierpayments and paymentproofs.
- **Payment screenshots:** one optional file per payment (PNG/JPEG/WebP/PDF, ≤ 5 MB), chosen or pasted (Ctrl+V) in the
  pay form, or added / replaced later from the history (own payments; operations:delete for others'). Bytes live in
  PaymentProof (separate collection, so lists stay light); SupplierPayment.proof holds {id, name, type, size}. Type is
  SNIFFED from the bytes (`sniffProofType`), never trusted from the browser. Served by route handler
  `/files/payment-proof/[id]` (signed in + operations:view + canSeeCosts; nosniff; ?download=1). **Gotcha:** `.lean()`
  returns Buffer fields as BSON `Binary` — the route reads a hydrated doc to get a real Buffer. `next.config.ts` sets
  `experimental.serverActions.bodySizeLimit: "6mb"` (default 1 MB) for these uploads. No file storage service exists;
  if files grow a lot, move bytes to S3/R2 and keep the same route.
- **Advance / Balance / Full** (`PAYMENT_TYPES`, user decision 2026-11-21: advances are TO SUPPLIERS here; clients below):
  every supplier payment has a type. Rules per payee (server-checked): balance needs an earlier payment to that payee;
  full only when nothing was paid to them. An advance may set `balanceDueOn` (≥ paid date); while that advance is the
  payee's latest payment the row shows "Balance due / overdue since", and the ops dashboard lists "Supplier balances due"
  (overdue up to 90 days back + next 14 days, full roles; shows the advance amount, not a balance).
  Old payments without a type show no label.
- **Client payments** (ClientPayment, operations:edit; any operations viewer sees them — the sale value isn't a cost):
  received from the client against pricing.rounded, same advance / balance / full rules, overpayment refused. The
  balance is due by the latest advance's `balanceDueOn`, else the travel date. ClientPaymentsPanel sits above supplier
  payments in TripView (price, received, balance due, progress bar, history). Ops dashboard: "Client balances due"
  panel (overdue or due within 14 days, trips started up to 90 days ago) and Money figures "Received from clients" /
  "Due from clients" + a "Received" column per salesperson. /operations list: Client column (Unpaid / Advance / Paid)
  + Suppliers column (full roles). Screenshots shared via `lib/payment-proofs.ts` (readProof, storeProof);
  PaymentProof.for = "client" | "supplier": client receipts open for operations:view, supplier ones also need full costs.
  `demo:clear --delete-quotes` deletes clientpayments too. No refunds yet (delete a wrong entry instead).
- **Money lives on the operations dashboard, not the sales one** (user decision 2026-11-21). Sales dashboard shows counts
  only. Ops dashboard "Money" card: confirmed trips, sale value (pricing.rounded), received from clients, due from
  clients, and for full roles paid to suppliers + "Sale minus paid", overall + one row per salesperson (createdBy).
  (Supplier cost / margin columns were removed 2026-11-26.) Periods (?period=): "" upcoming + on trip, month (India month,
  by outcomeAt), 90 days, fy (Indian financial year from 1 April). Trip rows also show their sale value.

## Security

bcrypt hashes; forced password change for new/reset users; 5 failed logins → 15 min lock;
12h idle sessions (sliding refresh in proxy, document GETs only); sign-out, password change/reset or
deactivation bumps `sessionVersion`; cookie is `Secure` in production (must deploy behind HTTPS).

## Open issues / notes

- `.env.example` must only ever hold placeholders (it is committed; `.env.local` holds real values).
- No automated test suite yet (2b logic was verified with a throwaway in-memory Mongo script).
- Supplier cab rate card (Nov 2026), per day: WagonR 3,500 · Swift Dzire 4,000 · Ertiga 5,000 · Tata Sumo 5,500 ·
  Innova 6,000 · Innova Crysta 6,200. Driver allowance, toll, parking and state tax are extra "as applicable" (amounts
  not known yet). Demo data: `scripts/data/cab-rate-card.ts`, loaded by `seed:cabs`; seat counts (4/4/6/7/7/7) are guesses.
- Not yet browser-tested end to end (needs a signed-in session); build, types and lint are verified.
- Backup of the app before the 2026-11-26 manual-price change: `../paradise-CRM-backup-before-manual-pricing` (src, scripts,
  CLAUDE.md, package.json, next.config.ts). The repo has no commit of the app yet.

## Change log

Add one line per feature: date — what was built — notable decisions.

- 2026-11-27 — **Leave warning + PDF only when complete** (user). Builder keeps `savedJson` (JSON of the payload as last
  saved; set after every save) → `dirty`. While dirty: a document click listener (capture phase, so Next `<Link>` doesn't
  run) catches same-origin links to another page and shows `LeavePopup`: "Save as draft and leave" (a QUOTED quote is
  saved as quoted instead, "Save quote and leave", so its share link stays on) / "Leave without saving" / "Stay here"
  (Esc); `beforeunload` gives the browser's own prompt on reload / closing the tab. Not covered: the browser Back button
  and sign-out. PDF: "Open PDF" / "Preview styles" / "Create share link" are disabled with an amber reason until the
  checklist is complete (client, dates, days, hotel every night, price), nothing is unsaved and the status isn't draft.
  The print page refuses the same (draft, no client, no days, night without hotel, no price) with a "not ready" page;
  `?v=N` versions still print. Verified: tsc, eslint, build. Not browser-tested.

- 2026-11-27 — **Custom trips without master data** (user: on the empty DB a salesperson had no way forward after the
  client step). Wizard step 2 always has a "+ Other destination" card (opened by itself when none exist): name, India /
  International (+ country) → `addDestinationForQuote` (itineraries/actions.ts; needs only itineraries:create, reuses a
  same-name destination any case + reactivates, else creates it with currency INR, country India for domestic; logged as
  masterData/create) → step 3 with it. Step 3's Custom trip card asks "Trip starts in (city)" when the destination has no
  cities; the days get `newCityId(name)`, which saveItinerary turns into a real city. Verified: 9 checks on an empty
  in-memory DB (add / reuse / reactivate / country rule / viewer refused / custom draft with typed city), tsc, eslint, build.

- 2026-11-27 — **Live DB emptied for deploy / team trial** (user: remove all demo + other data and all accounts). Added
  `npm run db:reset` (scripts/reset-db.ts: preview by default; `--yes` deletes every document in every collection, indexes
  kept; `--keep-company` keeps Settings "company"). Ran with `--yes --keep-company` on `paradise_crm`: 309 records deleted
  (3 users, 6 roles, 9 quotes + versions, all master data, old rate docs, payments, follow-ups, activity log, counter, old
  "pricing" setting). Only Settings → Company remains. First visit → /setup recreates the default roles + first admin.
  The team must enter real destinations / cities / hotels etc. (or run `seed:destinations` for the 18 destinations).

- 2026-11-27 — Fix (user: "there is no cab selection option"): wizard drafts were saved with no cab (the builder only
  auto-picked for unsaved quotes) and the cab picker was hidden inside the folded client card. Now: `fitVehicleTo(x,
  vehicles)` in itinerary-shape.ts (shared; smallest active vehicle seating everyone, else several of the biggest) is
  applied by the wizard before creating the draft and by the builder for new quotes AND saved quotes without a vehicle;
  the Cab picker is its own always-visible card under the client summary. Verified: draft check 12/12 (cab saved).

- 2026-11-27 — **Every new-itinerary step is saved** (user: "save every step then go to next step"; chose "browser +
  auto draft"). Steps 1–2 can't be a quote yet (a quote needs its destination), so each "Save and next" / destination
  click writes the steps to localStorage `py:new-itinerary:v1` (client, start date, nights, rooms, destination, step;
  kept 7 days, read in a try/catch, values clamped). Coming back resumes there with "Continuing the itinerary you started
  for X · Start over". The wizard renders only in the browser (useSyncExternalStore gate) so it can start from storage
  without a hydration mismatch. Step 3 is the last step: choosing a package tier or Custom trip calls
  `saveItinerary(..., "draft")` at once (PY number, shows in My Itineraries), clears the storage and opens
  `/itineraries/[id]?created=1&wanted=N`; that page says "Draft … saved. Check the days and hotels, type the price, then
  press Save quote." plus the end-date note when the package's nights differ from N. The in-wizard builder (step 4) is
  gone. Custom days get placeholder titles (Arrival / Day N / Departure) because drafts need day titles; a destination
  without cities can't start a custom trip (message says to add a city). Client name needs 2+ letters (as the server).
  Verified: 8 checks driving the real saveItinerary on in-memory Mongo (both demo packages × both tiers, custom 0N / 1N /
  5N, short name refused), tsc, eslint, build. Not browser-tested.

- 2026-11-27 — **New itinerary in steps** (user: easier for new salespeople). /itineraries/new = `NewTripWizard`:
  1 client (name, phone, email), start date, **"How long" dropdown** (Day trip / 1 Night / 2 Days … 29N / 30D; user
  preferred nights over typing an end date; the end date is SHOWN, never typed), travellers (RoomsPicker) → 2 destination
  cards (with ready-package count) → 3 packages with exactly those nights, "Close to N nights" (±2, amber "1 night
  shorter"), "Show all other packages", and a Custom trip card (nights + 1 days, last = departure) → the builder, filled
  in. Decisions (user, "go with your recommendations"): exact first then close; a close package keeps ITS days so the end
  date changes (green note says so); travellers asked in step 1. Picking a destination does `router.replace(?destination=)`
  so the server loads `builderOptions`; wizard state survives (same component, no loading.tsx). "← Back to the steps"
  discards builder edits after a confirm. Nothing saved until Save draft. Old `?start=custom&days=` links are gone.
  Builder: client card folds to one summary line (name, phone, dates, xN/yD, travellers, cab) when a client name is
  known (new from wizard or saved quotes); Trip header shows xN/yD + dates; package cards show xN/yD; sticky bar has a
  checklist (Client, Dates, xN/yD, nights without hotel, Price) instead of the price hint. Helpers in itinerary-shape.ts:
  packageDays (shared with applyPackage), packageNights, durationLabel, tripDayLabel. End date is not stored (start +
  days). Verified: 9 helper checks, tsc, eslint, build. Not browser-tested.

- 2026-11-27 — **Hotels by stay in the builder** (user: 5N/6D was confusing; nights make hotels easy but activities
  belong to days). Days stay the unit (activities, cab, text per day); a "Hotels" box above the days (`hotel-stays.tsx`:
  HotelStays, HotelPicker, nightNumbers, stayGroups) groups consecutive nights in one city into a stay ("Srinagar ·
  Nights 1–2") and one pick fills every night of it. A single night can still be changed under its day; the stay then
  shows "Different hotels on these nights" with "Use X for all N nights" or a picker for all. Day rows show "Night N" /
  "No night". UI only: payload, save, PDF unchanged. Verified: grouping check, tsc, eslint, build. Not browser-tested.
  Move up / down: nights belong to the POSITION. When a move involves the last day and the trip ended with a departure
  day, the day leaving the last place takes the night (overnight city + hotel) of its new slot and the new last day
  becomes the departure day. Moves between middle days swap whole days (nights included).
  Add / remove follow the same rule (only when the trip ends with a departure day): a new day (saved plan or "Write my
  own day") is inserted BEFORE the departure day ("Add day N (before departure)"), taking the previous day's hotel when
  its night is in the same city; a new day without a night goes last and the old departure day gets a night in the new
  day's start city. Removing the departure day turns the new last day into the departure day (its night + hotel cleared),
  after a confirm naming that night's city and hotel.

- 2026-11-27 — Cleanup after manual pricing: master-data screens no longer mention rates (new hotel / activity / add-on
  subtitles, room types hint, day plan cab hint + list subtitle); removed unused `RateError`; dropped the stale ItemRate
  entry from the data model. No behaviour change.

- 2026-11-27 — **Margin on quotes** (user: "add option in the margin in the itinerary"). Builder "5. Price": Margin row
  (% or ₹) under the price lines; shows Price lines / Margin / Final price. `priceQuote(lines, rooms, margin)`; % margin
  rounds up to the rupee. Saved on the itinerary + versions; restore / duplicate keep it; old quotes = no margin. Trip view
  shows it under Money. Client never sees it. Verified: price checks, tsc, eslint, build. Restart `npm run dev` (schema).

- 2026-11-26 — **Typed add-ons** (user: "let them type custom add-ons too"). Builder section "3. Add-ons" is always shown
  now: saved add-ons as checkboxes + "Add your own" (name + kind from ADDON_KINDS) → "new:<kind>:<name>" in addOnIds
  (`newAddOnId` / `newAddOnOf`), listed as "· new" (untick removes). A name matching a listed add-on ticks that one. On
  save `addTypedRecords` reuses an add-on with the same name for this destination OR for all destinations (reactivated),
  else creates it for this destination (another destination's add-on is never used). Logged with the other typed
  records. Verified: 9 action checks on in-memory Mongo, tsc, eslint, build.

- 2026-11-26 — **Typed vehicles + typed hotels added to master data** (user: "let them type a custom vehicle too and also
  custom hotel add option"). CabPicker (trip cab and per-day cab) has "+ Other vehicle (type it)…": name + seats (1–60,
  without driver) → "new:<seats>:<name>" (`newVehicleId` / `newVehicleOf`), shown as "(new)", seat check works. Hotel
  dropdown "+ Add a hotel (type the name)…" now also asks the category (HOTEL_CATEGORIES). On save, after all checks,
  `addTypedRecords` (replaces resolveNewCities; generic `findOrCreate`, any-case match, reactivates, E11000-safe) adds
  cities → hotels (in the night's city; stars 0; typed room type added to roomTypes; blank room type at an existing hotel
  = its first) → vehicles (AC, typed seats; an existing one keeps its own seats). The quote stores only real ids, so
  hotelName stays "" for new saves (the hotelName branches remain for quotes saved earlier on 2026-11-26). One activity-log
  entry lists everything added. saveItinerary returns the cleaned `payload`; the builder adopts it (setP) so a re-save
  adds nothing. A saved hotel's empty room type is accepted only when the hotel has no room types. Verified: 17 action
  checks on in-memory Mongo, tsc, eslint, build.

- 2026-11-26 — **Typed cities in quotes** (user: "let them type a city too"). Every city dropdown in the builder (day starts
  in / night in) has "Other city (type the name)…"; a name matching a listed city picks it, else the day holds
  "new:<name>" (`newCityId` / `newCityName` in itinerary-shape.ts) and shows "(new)". On save, AFTER all other checks
  pass, `resolveNewCities` (itineraries/actions.ts) reuses a city of the destination with the same name (any case;
  reactivates an inactive one) or creates it (City, spaces tidied, E11000 race handled), logged as masterData/create. So
  typed cities become real master-data cities (decision: reusable next time; admins can rename / deactivate them).
  Needs only itineraries create/edit. A saved hotel can't be in a new city (use "Other hotel"). Custom trip on a
  destination without cities now starts with blank cities. Verified: 11 action checks on in-memory Mongo, tsc, eslint, build.

- 2026-11-26 — **Custom trips** (user: salespeople add their own hotels / activities and start a custom trip from the
  destination screen). /itineraries/new now offers "Use a package" or "Custom trip" + number of days (?start=custom&days=N:
  N blank days in the first city, last = departure; day 1 opens). In each day: hotel select has "Other hotel (type the
  name)…" (name + free-text room type + meal plan; saved as stay.hotelId null + hotelName) and "Add your own activity"
  chips (customActivities, max 20/day, deduped). Custom days open "More for this day" (cities, cab, text). Typed hotels /
  activities show on the PDF / share page / trip view, count for the ops checklist and appear as supplier-payment
  suggestions. `customDay()` in itinerary-shape.ts. Verified: 12 action checks on in-memory Mongo, tsc, eslint, build.
  Restart `npm run dev` (Itinerary schema changed).

- 2026-11-26 — **Manual pricing; calculation system removed** (user: "salespeople enter the price themselves, we don't need
  the calculation system at all"). Decisions (user): price = typed line items + total (PDF shows total + per person);
  the typed price includes all taxes (Settings → Pricing removed); old rates removed completely; ops types supplier +
  amount for supplier payments. Removed: pricing engine (pricing-engine.ts, pricing.ts), HotelRate / CabRate / ItemRate /
  Season models, monthly rate grid + Hotel rates tab, item-rate panels, cab rate panel, rate health (overview, dashboard,
  hotel list), rate columns, the master sheet's rate tabs, activity child-age / group-size, add-on basis, seasons,
  `rates:monthly` script, margin / overrides / manual cost items in the builder. Itinerary gets `priceItems`; pricing
  snapshot = QuotePrice. Supplier payments: typed payee + kind, totals per payee (no cost / balance). Role form: "Money
  access" (quote price only / + supplier payments). seed:cabs loads vehicles only; seed:kashmir writes no rates;
  demo:clear deletes all old rate + season docs. Old quotes keep working (old total → one "Package price" line).
  Verified: tsc, eslint, build, price-logic checks. Not browser-tested. Restart `npm run dev` (schemas changed).

- 2026-11-24 — Full pre-handover check (no code changes): tsc, eslint, build; in-memory Mongo + all seeds + one user per
  default role; sales flow (package quote = 70,200 regression, save quoted, version, share, follow-up, duplicate, low-margin
  refusal, confirm + lock), ops flow (assign, checklist, client advance + overpay refusal, supplier advance, future date
  refused), master sheet round trip, 51 pages × 6 roles over `next start` (no 500s), supplier rates hidden from Sales /
  Viewer pages, share page has no cost data. 52/52 passed. Found: the user's DB has 22 old demo hotel rates with label
  "Demo" (shows as season "Demo" until demo data is cleared); Viewer role sees no quotes (scope = own only).

- 2026-11-24 — Master sheet: "Season" column on the Hotel rates tab (user: prices change every few months for peak /
  festival seasons). One row per season (From → To month); the name is stored in HotelRate.`label` of each month (it was
  always ""). Dropdown = Off season / Regular / Peak / Festival / Holiday + the destinations' Season names, any text allowed.
  Season is part of the rate row: a blank or renamed season counts as a change. Export splits runs on a label change, so
  each season comes back as its own row. "How to fill" has a 4-season example. (A "Full year" column was tried the same
  day and removed at the user's request.) Verified: 8 checks on in-memory Mongo (import, labels, export rows, round trip,
  overlap error), tsc, eslint.
- 2026-11-24 — Season names in the monthly hotel rate grid: MonthlyRow.seasons (12, from HotelRate.label); each price cell
  shows its season under it (colour: festival rose, peak / holiday amber, off / low sky), tooltip too; a "Season" tab
  edits the names (datalist = SEASON_SUGGESTIONS in lib/monthly.ts + names in the grid; only months with a price can have
  one). Fill → and Clear copy / clear names. saveMonthlyRates takes optional `seasons` (missing = keep saved names); a
  name-only edit counts as a change; logged in before/after. Verified: 8 action checks on in-memory Mongo, build.

- 2026-11-23 — Fix: logo still missing in the PDF. The saved logo link was the website (https://paradiseyatra.com/), and the
  browser-side fallback (QuoteImage onError) didn't fire reliably. Now `isPageLink()` (lib/photos.ts: path "/" or ending "/",
  .html/.php…) is checked BEFORE rendering: such links render the bundled BRAND_LOGO directly. Settings → Company refuses web
  page links on save (and asks other https links for their Content-Type, 5 s, kept if unreachable); the form shows a warning
  for a saved page link and leaves it out of the field, so saving clears it. Upload the logo file there.

- 2026-11-23 — Master sheet (step 2c, user: "my team updates only one sheet"): Master data → Import / export. One .xlsx
  workbook (exceljs, server-only; in serverExternalPackages) with tabs How to fill, Hotels, Hotel rates, Activities,
  Activity rates, Vehicles, Cab rates (+ hidden Lists for dropdowns and the download time in Lists!Z1). Download needs
  masterData:export (blank template: create/edit too); rate tabs only for canSeeCosts. Upload: "Check sheet" (writes
  nothing) shows per-tab New / Changed / No change and errors with tab + row; "Import" re-checks and writes only when there
  are no errors. Rules: match by name (hotels / activities + city, vehicles per destination; case-insensitive); new name =
  new record; never deletes (Active = No hides); blank cell = keep (rate rows are whole rates: blank price = null); unknown
  city in a known destination is created (warning); destinations, routes, day plans, packages, add-ons stay in the app.
  Hotel rates: one row per season From month → To month, written as the usual monthly docs (normalizeHotelRates first,
  like the grid); export collapses equal consecutive months. Activity / cab rates: same From date as a saved rate =
  update it (incl. To date), else new; overlaps (rows or saved rates not in the sheet) are errors. Permissions like the
  forms (adds need create, changes edit, removing a room type with rates refused). Rows changed in the app after the
  download → warning. One activity-log entry per import (action "import", before/after per row, first 1000). Writes are
  sequential (no transaction). Verified: 45 logic checks on in-memory Mongo (round trip, splits, new city, errors, roles,
  stale), HTTP (page per role, download, 403s), build. Restart `npm run dev` (next.config changed).

- 2026-11-23 — Photo upload: hotels, activities, destinations (cover + gallery), package cover, vehicles and the company logo
  use PhotoField instead of link boxes: upload (several at once), drag and drop, Ctrl+V, or paste an https link; thumbnails
  with "Main" (first = used first in the PDF) and remove. The browser shrinks photos to 1600 px JPEG before upload (logo
  uploads as-is to keep transparency); server sniffs JPEG / PNG / WebP, ≤ 4 MB. Bytes in MongoDB (Photo), served PUBLICLY
  (share page + PDF need them) by /files/photo/[id], cached immutable, nosniff + CSP none. Field submits the links one per
  line in the same hidden name, so record actions only had to accept `/files/photo/<id>` (isPhotoLink; package cover and
  logo now use it instead of z.url). Not done: removing a photo or abandoning a form leaves an unused Photo doc (no
  cleanup yet); no SVG uploads (script risk). Verified: action per role / fake + oversized files, public route over HTTP
  (signed out 200, 404s, payment proofs still need login), build, rendered field. Restart `npm run dev` (new model + proxy).

- 2026-11-23 — PDF "modern touch" (same letterhead, content and section order): info grid as icon cards, gradient navy→blue
  price card with ✓ chips, highlights as star tiles, hotel table in a rounded card with night pills, cab cards with
  seat / bag / AC chips, each day a card (blue DAY N badge, date · route, bullets, then Included / Hotel / Transport with
  icons), inclusions (green ✓) and exclusions (red ✗) side by side, payment terms + bank details cards, cancellation +
  terms as cards under "Good to know", gradient thank-you card with contact icons. Section headings have a gold marker.
  Added `npm run demo:photos` (scripts/demo-photos.ts): fills only EMPTY photo fields of demo Kashmir hotels, activities,
  packages, Innova vehicles and the destination (matched by name; it has no demo flag) from `DEMO_PHOTOS` / `RATE_CARD`.
  Ran it on the user's DB (19 records) so real quotes show photos. Verified: tsc, build, Edge print of all 3 styles.

- 2026-11-23 — PDF restyled after the user's "Kerala Highlights" sample (look only; our content and section order kept):
  one letterhead look for all styles (`BRAND` in quote-styles.ts, Arial): gold top bar (print: `@page` margin boxes on every
  page + "COMPANY | TAGLINE … Page N" footer), logo + quote no. with blue rule, big navy uppercase title + blue subline,
  2-column info grid (destinations, dates, travellers, duration, vehicle, meal plan), blue + soft-gold price bar, navy
  uppercase section headings, hotel table with navy header + TOTAL row, blue uppercase "DAY N – date | TITLE" with bullets
  (description sentences + Included / Hotel / Transport), plain bullet inclusions / exclusions / policies, gold rule before
  payment, blue thank-you box with contact details. Styles now differ only in photos: simple (none), photo (cover + 2 large
  photos per day), showcase (cover + gallery + small day / hotel / cab photos). QuoteView gained `meals`. **Logo bug:** the
  saved Settings logo link was `https://paradiseyatra.com/` (a web page, not an image) so the logo never showed; the logo
  is now embedded as a data URI (`lib/brand-logo.ts`) and QuoteImage falls back to it when a saved logo link fails.
- 2026-11-23 — Brand PDF designs (superseded by the entry above): the 6 styles were replaced by 3 in the Paradise Yatra colours (navy #0f172b, blue #155dfc,
  gold from the logo pin), one system sans font: **Simple** (text + cards, no photos; navy + blue), **Photo** (hero cover,
  large day photos; blue + gold), **Showcase** (centered letterhead + cover, gallery, hotel cards, timeline; navy + gold).
  `QuoteStyle.accent2` = second accent (`--b`: icons, heading rules). Old keys map via `LEGACY` in `resolveQuoteStyle`
  (classic / minimal / compact → simple, modern → photo, elegant / gallery → showcase); `getCompanySettings` normalises the
  stored default. Logo: `public/brand/paradise-yatra-logo.png` is used when Settings → Company has no logo link (the logo
  contains the name, so the header shows no company-name text). The logo file is only 198×57 px: ask for an SVG / large PNG.

- 2026-11-23 — Quote PDF made scannable (`components/quote-document.tsx`, all 6 styles): icon fact tiles (dates, duration,
  travellers, transport), route chips (city + nights), "Trip highlights" (unique activities), "price includes" ticks in the
  price box, day descriptions split into bullet points (`points()`: per line, then per sentence) with a Stay / Transport /
  Included info box per day, days as cards in the list style, Included / Not included as green / red cards, payment terms +
  bank details as cards, cancellation + terms under "Good to know". Inline SVG icons (print-safe). Verified by rendering the
  sample quote to HTML and screenshotting with headless Edge.

- 2026-11-23 — PDF style previews: `/print/sample?style=&back=` renders every style on a made-up quote (`lib/quote-sample.ts`:
  real company settings, bundled demo photos only if they still exist, no client/cost data; needs itineraries:view or
  settings:view). "Preview styles" button next to Settings → Company → Default PDF style (opens the sample in a new tab
  with the chosen style) and next to the Style picker on a saved quote (opens the real quote's print page in that style,
  where the existing chips switch / "Use … for this quote" saves).

- 2026-11-23 — Package preview in the builder (`itineraries/package-preview.tsx`): "View trip" on each package card and
  "View package" next to the chosen one open a read-only popup (nights per city, day by day with text, night city, hotel
  for the selected tier, cab type, activities; inclusions / exclusions; add-ons offered) with tier switch and "Use this
  package (tier)". Built from BuilderOptions only, no prices. Esc / backdrop closes.

- 2026-11-23 — Simpler cab choice (`itineraries/cab-picker.tsx`, trip cab + per-day cab): one dropdown whose options include
  the cars needed ("2 cars: Innova (14 seats in total)"), a seat check line (✓ / "Only X seats…"), and "Need more cars?"
  to show a Number of cars select (shown anyway when seats are short or the count is above what's needed). No more "×".

- 2026-11-23 — More people per room: up to 8 adults and 6 children (any CWB/CNB mix) per room (was 3 adults, 2 CWB, 2 CNB).
  Engine: 4+ adults = triple + extra bed each after the 3rd (else double + extra beds). Server zod, picker dropdowns and
  trip view follow the shared constants. Verified: engine cases, tsc, eslint, build.

- 2026-11-23 — Travellers/rooms as dropdowns (`itineraries/rooms-picker.tsx`, user's choice): Rooms (1–10) → per room
  Adults (1–3) + Children (0–4) → per child "With bed (CWB)" / "Without bed (CNB)", shown only once children > 0. New
  children default to CWB while the room has < 2; max 2 of each per room (the other option is disabled). Replaced an
  earlier totals + auto-split version the same day. rooms[] unchanged.
- 2026-11-23 — Simpler itinerary builder for sales (UI only; payload, engine, actions unchanged): packages as cards with
  one button per hotel tier (switching tier on the same package only swaps hotels, keeping edits); cab auto-picked to
  seat everyone (kept while the chosen one still fits); rooms with +/- counters; days as one-line summaries (hotel,
  activities; "No hotel chosen" flagged) with Edit to open hotel/activities and "More for this day" for cities/cab/text;
  add-ons + extra costs and quote text/notes folded; price auto-updates in a sticky bar with Save draft / Save quote;
  cost lines folded under the totals. Verified: tsc, eslint, build. Not yet browser-tested.

- 2026-11-21 — Client payments + supplier advances: operations records money received from the client (advance /
  balance / full, balance due by date or travel date, screenshot) and marks supplier payments as advance / balance /
  full with an optional balance due date. Dashboard: client + supplier balances due, received / due from clients;
  /operations: Client + Suppliers columns. Verified: actions per role + rules, HTTP renders, build. Restart `npm run dev`.
- 2026-11-21 — Payment screenshots: attach (or paste) a screenshot / PDF receipt when recording a supplier payment, or
  add / replace it later; thumbnail in the history opens the file. Stored in MongoDB (PaymentProof), type checked by
  file signature, served only to operations + full-cost roles. Verified: actions (real PNG/PDF, fake PNG, > 5 MB, replace,
  delete), HTTP (bytes + headers, sales 403, signed-out redirect), build. Restart `npm run dev` (new model + next.config).
- 2026-11-21 — Supplier payments by operations: per-supplier cost / paid / balance on the trip view, pay form (amount,
  date, mode, reference, note), "Other payment", history with remove, payment status on /operations, paid / to pay on the
  dashboard. Verified: actions per role + validation, HTTP renders, build. Restart `npm run dev` (new model).
- 2026-11-21 — Operations trip view: confirmed itineraries open as a card summary (no form) for operations users; full
  form at ?view=form. Verified: HTTP renders per role, build.
- 2026-11-21 — Money moved: removed all amounts from the sales dashboard; ops dashboard got a Money card (overall + per
  salesperson: trips, sale value, supplier cost, margin; periods upcoming / month / 90 days / financial year) and the sale
  value on each trip row. monthStartIST moved to lib/format.ts. Verified: HTTP renders per role, build.
- 2026-11-21 — Operations role: `operations` module + default "Operations" role, ops dashboard (new confirmations, departing
  soon not ready, on trip now, recently confirmed), /operations list, OpsPanel (assignee, "Take it", booking checklist,
  notes) on confirmed itineraries, ops badge on sales "Travelling soon", `npm run roles:defaults`. System Admin now always
  has all permissions. Fixed: itineraries list search replaced the scope's `$or`. **Fixed a pre-existing bug:**
  `shareToken` had `default: null` under a unique sparse index, so on a fresh DB the 2nd quote failed with E11000; the
  default is removed (on an existing DB, if index `shareToken_1` never built because of many nulls, run
  `db.itineraries.updateMany({shareToken: null}, {$unset: {shareToken: 1}})` and let it rebuild). Verified: server actions
  per role, scope, HTTP renders against `next start`, roles script, build. Restart `npm run dev` (Itinerary schema changed).

- 2026-11-17 — Cab per day in the itinerary builder: "One cab for the whole trip" / "Choose the cab day by day" toggle
  (Rooms and cab), per-day vehicle + count on each day row, priced per day, PDF/share page show the cab per day and one
  transport card per vehicle. Decisions: empty day = default vehicle; switching back to one cab asks and clears the
  per-day picks; state tax once per vehicle type. `demo:clear` also checks days.vehicleId. Verified: engine cases,
  save/restore/duplicate/legacy quotes, quote view, build, HTTP render. Restart `npm run dev` (Itinerary schema changed).

- 2026-11-17 — Fix: the remaining list filters (destinations, itineraries, packages, users, activity log) also use
  FilterSelect; destinations got a Clear link. Every list page's dropdown filters now apply on change.
- 2026-11-17 — Fix: master-data list filters (hotels, activities, add-ons, day plans, hotel rates) apply as soon as a
  dropdown changes (before, a destination only applied after pressing Filter, so other destinations' hotels stayed
  listed); changing destination clears the city, a stale city is ignored; hotel destination dropdown shows counts.

- 2026-11-17 — Monthly hotel rates: new Master data → Hotel rates tab (destination + year grid, Jan–Dec, tabs for the
  six per-night prices, Fill →, add row, per-row currency, unsaved-changes warning); hotel page shows the same grid for
  that hotel. Removed the date-range rate form, "Change price from date" (hotels only; cabs/activities/add-ons keep it)
  and the "rates ending in 30 days" check; the 90-day "no rates" check stays. `seed:kashmir` writes monthly rates;
  `npm run rates:monthly` converts existing ranges (partial month → whole month). Decisions (user): monthly grid
  replaces ranges, all 6 prices per month. Verified: action per role/scope, conversion (demo flag kept, conflicts),
  build, HTTP render of the new pages against `next start`.

- 2026-11-16 — Step 6: real dashboard (tiles, follow-ups due, waiting on client with validity, travelling soon, recent,
  rate health, Mine/Everyone), quote outcomes (confirmed / lost with reason, locked until reopened), versions on every
  "save as quoted" (PDF per version, restore as draft), follow-ups per quote (owner's dashboard, done with result),
  duplicate quote, list filter + next follow-up column. Verified: server actions per role, HTTP renders of dashboard /
  itinerary / version PDF against `next start`, demo:clear with versions + follow-ups, earlier step 5 tests.

- 2026-11-16 — Step 5 + custom itineraries: quote days are own copies (editable title/text/cities/cab; custom days),
  manual cost items, per-line price overrides (full role), per-quote overview/inclusions/exclusions; Settings →
  Company; printable branded quote (/print/itinerary/[id], Save as PDF) and public share link (/q/[token]) with
  copy + WhatsApp buttons. Verified: pricing of custom day/manual items/overrides per role, share rules, client view
  has no cost data, and an HTTP test against `next start` (public page 200, bad/disabled token 404, print needs login).
- 2026-11-16 — Step 4: Settings → Pricing (margin % or ₹ with min/max, custom tax lines, rounding up, exchange
  rates), pricing engine, itinerary builder (client, package + tier, rooms with child options, vehicle best-fit,
  per-day hotel/activities, add-ons, live price per role, draft/quoted with guardrails, PY-year-NNNN numbers).
  Decisions (user): margin can be percent OR fixed amount; taxes are user-defined; rounding configurable (default
  whole rupees); children/extra beds chosen per room per quote. Verified: engine vs hand calculation, real server
  actions per role (stubbed request APIs), build. `demo:clear` now respects quotes (+ `--delete-quotes`).
- 2026-11-16 — Step 3: packages (tiers, per-night hotels per tier, ordered day plans, add-ons, inclusions/exclusions,
  live readiness checks, duplicate) + demo Kashmir pilot (`seed:kashmir`, `seed:demo`: 7 hotels, 22 rates, 6
  activities, 9 day plans, 2 packages, transfer routes). `demo:clear` rewritten to cover every collection.
  Decisions: hotels per night (not per city); 2c deferred until after step 4. Verified on in-memory Mongo + build.
- 2026-11-16 — Seeded data declared demo-only: seed scripts now set `demo: true`; added `npm run demo:clear`
  (preview by default, `--yes` to delete, keeps demo records that real data depends on). Verified on in-memory Mongo.
- 2026-11-16 — Step 2b: cabs (vehicles, routes, dated rates per day / route / km + extras), activities and add-ons/visa
  (shared ItemRate: adult / child / per group), day plans (reusable day templates), `seed:cabs`. Decisions: cab pricing
  supports all three bases; vehicles are entered per destination (no global defaults); activities priced per person with
  an optional per-group price; day plans link cab + activities but never store prices.
- 2026-11-16 — Created CLAUDE.md. State: steps 1 and 2a done (auth/users/roles/activity log;
  destinations, cities, seasons, hotels, dated rates, price-change-from-date, rate health).
