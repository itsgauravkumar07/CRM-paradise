"use client";
import { useEffect, useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Badge, Button, Card, Field, Input, Select, cx } from "@/components/ui";
import { parseDay } from "@/lib/master";
import { MAX_DAYS, packageDuration, packageIssues, type DayPlanOpt } from "@/lib/package-shape";
import { MAX_ADULTS_PER_ROOM, MAX_CHILDREN_PER_ROOM, MAX_ROOMS, NO_MARGIN, type Room } from "@/lib/pricing-types";
import {
  customDay, fitVehicleTo, newCityId, packageDays, packageNights, tripDayLabel, type BuilderOptions, type ItineraryPayload,
} from "@/lib/itinerary-shape";
import { addDestinationForQuote, saveItinerary } from "../actions";
import { RoomsPicker } from "../rooms-picker";
import { PackagePreview } from "../package-preview";

export type DestinationCard = { id: string; name: string; type: string; packages: number };

const nightsText = (n: number) => (n === 0 ? "Day trip (no night)" : `${n} Night${n === 1 ? "" : "s"} / ${n + 1} Days`);
const NIGHT_CHOICES = Array.from({ length: MAX_DAYS }, (_, n) => n); // 0 … 29 nights = 1 … 30 days
/** Packages this many nights shorter / longer are offered under "Close to …". */
const CLOSE_NIGHTS = 2;

type Step = 1 | 2 | 3;
type Client = { name: string; phone: string; email: string };

// ---- steps kept in this browser (survive a refresh or closing the tab) until the draft quote is created
const STORE_KEY = "py:new-itinerary:v1";
const STORE_DAYS = 7;
type Stored = { step: Step; client: Client; startDate: string; nights: number; rooms: Room[]; dest: string; savedAt: number };

function readStored(): Stored | null {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY) ?? "null") as Partial<Stored> | null;
    if (!s || typeof s !== "object" || Date.now() - Number(s.savedAt) > STORE_DAYS * 864e5) return null;
    const client = { name: String(s.client?.name ?? ""), phone: String(s.client?.phone ?? ""), email: String(s.client?.email ?? "") };
    const rooms = Array.isArray(s.rooms) && s.rooms.length && s.rooms.length <= MAX_ROOMS
      ? s.rooms.map((r) => ({
          adults: clamp(r?.adults, 1, MAX_ADULTS_PER_ROOM, 2),
          childrenWithBed: clamp(r?.childrenWithBed, 0, MAX_CHILDREN_PER_ROOM, 0),
          childrenNoBed: clamp(r?.childrenNoBed, 0, MAX_CHILDREN_PER_ROOM, 0),
        }))
      : null;
    if (!rooms) return null;
    return {
      step: s.step === 2 || s.step === 3 ? s.step : 1, client, startDate: String(s.startDate ?? ""), nights: clamp(s.nights, 0, MAX_DAYS - 1, 4),
      rooms, dest: String(s.dest ?? ""), savedAt: Number(s.savedAt),
    };
  } catch {
    return null;
  }
}
function writeStored(s: Omit<Stored, "savedAt">) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ ...s, savedAt: Date.now() }));
  } catch {
    /* private window / storage blocked: the steps still work, they just aren't kept */
  }
}
function clearStored() {
  try {
    localStorage.removeItem(STORE_KEY);
  } catch {
    /* ignore */
  }
}
function clamp(v: unknown, min: number, max: number, fallback: number) {
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}

const noSubscribe = () => () => {};

/**
 * New itinerary in 3 short steps: 1 client, start date, nights, travellers → 2 destination → 3 a ready package (same
 * nights first, close ones below) or a custom trip of exactly those days. Every step is saved in this browser when
 * the salesperson moves on (so a refresh or closed tab continues where they were); choosing the package / custom trip
 * in step 3 creates the DRAFT quote at once and opens it. Picking a destination puts it in the URL (?destination=) so
 * the server loads that destination's options.
 * Rendered only in the browser (it starts from the saved steps, which the server can't see).
 */
export function NewTripWizard(props: { destinations: DestinationCard[]; destId: string; options: BuilderOptions | null; today: string }) {
  const inBrowser = useSyncExternalStore(noSubscribe, () => true, () => false);
  if (!inBrowser) return <p className="py-10 text-center text-muted">Loading…</p>;
  return <Wizard {...props} />;
}

function Wizard({ destinations, destId, options, today }: {
  destinations: DestinationCard[];
  /** Destination whose `options` were loaded (from ?destination=) */
  destId: string;
  options: BuilderOptions | null;
  today: string;
}) {
  const router = useRouter();
  const [restored] = useState(readStored);
  const [step, setStep] = useState<Step>(restored?.step ?? 1);
  const [client, setClient] = useState<Client>(restored?.client ?? { name: "", phone: "", email: "" });
  const [startDate, setStartDate] = useState(restored?.startDate || today);
  const [nights, setNights] = useState(restored?.nights ?? 4);
  const [rooms, setRooms] = useState<Room[]>(restored?.rooms ?? [{ adults: 2, childrenWithBed: 0, childrenNoBed: 0 }]);
  const [dest, setDest] = useState(restored && destinations.some((d) => d.id === restored.dest) ? restored.dest : "");
  const [resumed, setResumed] = useState(!!restored?.client.name.trim());
  const [showAll, setShowAll] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [creating, start] = useTransition();

  const step1Ok = client.name.trim().length >= 2 && !!parseDay(startDate);
  const destName = destinations.find((d) => d.id === dest)?.name ?? "";
  const loaded = !!options && destId === dest;

  // Continuing on step 3 after a refresh: load the saved destination's packages.
  useEffect(() => {
    if (step === 3 && dest && dest !== destId) router.replace(`/itineraries/new?destination=${dest}`, { scroll: false });
  }, [step, dest, destId, router]);

  /** Saves the steps in this browser, then shows step `next`. */
  const go = (next: Step, destination = dest) => {
    writeStored({ step: next, client, startDate, nights, rooms, dest: destination });
    setError("");
    setStep(next);
    window.scrollTo({ top: 0 });
  };
  const pickDestination = (id: string) => {
    setDest(id);
    setShowAll(false);
    go(3, id);
  };
  const startOver = () => {
    if (!confirm("Start a new itinerary from the beginning? The saved steps for this client will be cleared.")) return;
    clearStored();
    setClient({ name: "", phone: "", email: "" });
    setStartDate(today);
    setNights(4);
    setRooms([{ adults: 2, childrenWithBed: 0, childrenNoBed: 0 }]);
    setDest("");
    setResumed(false);
    setError("");
    setStep(1);
  };

  const base = (): ItineraryPayload => ({
    title: "", client: { name: client.name.trim(), phone: client.phone.trim(), email: client.email.trim() }, packageId: "", tierKey: "",
    startDate, rooms, cabMode: "trip", vehicleId: "", vehicleCount: 1, days: [], addOnIds: [], priceItems: [], margin: NO_MARGIN,
    overview: "", inclusions: [], exclusions: [], notes: "",
  });
  /** Step 3 is the last step: create the draft quote now and open it in the builder. */
  const createDraft = (draft: ItineraryPayload) =>
    start(async () => {
      setError("");
      const payload = options ? fitVehicleTo(draft, options.vehicles) : draft; // a cab that seats everyone
      const r = await saveItinerary(dest, null, payload, "draft");
      if (r.error || !r.id) return setError(r.error ?? "The draft could not be created. Please try again.");
      clearStored();
      router.push(`/itineraries/${r.id}?created=1&wanted=${nights}`);
    });

  const choosePackage = (pkgId: string, tierKey: string) => {
    const pk = options?.packages.find((x) => x.id === pkgId);
    if (!pk || !options) return;
    const days = packageDays(pk, tierKey, new Map(options.dayPlans.map((d) => [d.id, d])));
    createDraft({ ...base(), title: pk.name, packageId: pk.id, tierKey: tierKey || pk.tiers[0]?.key || "", days, overview: pk.description, inclusions: pk.inclusions, exclusions: pk.exclusions });
  };
  /** `firstCity` = a city typed on the card when the destination has no cities yet (saved to master data with the draft). */
  const startCustom = (firstCity = "") => {
    if (!options) return;
    const city = options.cities[0]?.id ?? (firstCity.trim().length >= 2 ? newCityId(firstCity) : "");
    if (!city) return setError("Type the city where the trip starts (2 letters or more).");
    const n = nights + 1;
    // Every day has a night except the last one (departure day); a day trip is one day without a night.
    // Titles are placeholders so the draft can be saved; the salesperson renames each day.
    const days = Array.from({ length: n }, (_, i) => ({
      ...customDay(city, i === n - 1 ? "" : city),
      title: n > 1 && i === n - 1 ? "Departure" : i === 0 ? "Arrival" : `Day ${i + 1}`,
    }));
    createDraft({ ...base(), days });
  };

  return (
    <div className="max-w-4xl">
      <h1 className="text-2xl font-semibold">New itinerary</h1>
      <Steps step={step} onGo={(s) => go(s)} can={{ 2: step1Ok, 3: step1Ok && !!dest }} />

      {resumed && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-md border border-border bg-brand-soft/40 px-4 py-2.5 text-sm">
          <span className="mr-auto">Continuing the itinerary you started for <span className="font-medium">{client.name}</span>.</span>
          <Button type="button" variant="ghost" onClick={startOver}>Start over</Button>
        </div>
      )}

      {step === 1 && (
        <Card className="p-6">
          <h2 className="font-semibold">Client and trip</h2>
          <p className="mb-5 mt-0.5 text-muted">Who is travelling, when, and for how long.</p>
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Client name" required><Input value={client.name} onChange={(e) => setClient({ ...client, name: e.target.value })} autoFocus maxLength={120} /></Field>
              <Field label="Phone"><Input type="tel" value={client.phone} onChange={(e) => setClient({ ...client, phone: e.target.value })} maxLength={30} /></Field>
              <Field label="Email"><Input type="email" value={client.email} onChange={(e) => setClient({ ...client, email: e.target.value })} maxLength={120} /></Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Travel starts on" required><Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} /></Field>
              <Field label="How long" required>
                <Select value={nights} onChange={(e) => setNights(Number(e.target.value))}>
                  {NIGHT_CHOICES.map((n) => <option key={n} value={n}>{nightsText(n)}</option>)}
                </Select>
              </Field>
              <div className="rounded-md border border-border bg-background/50 px-4 py-2.5">
                <p className="text-xs text-muted">Trip ends on</p>
                <p className="font-medium">{tripDayLabel(startDate, nights) || "Choose the start date"}</p>
                <p className="text-xs text-muted">{nights ? "Departure day, no hotel that night" : "Same day"}</p>
              </div>
            </div>
            <RoomsPicker rooms={rooms} onChange={setRooms} />
          </div>
          <div className="mt-6 flex items-center justify-end gap-3 border-t border-border pt-4">
            {!step1Ok && <span className="text-sm text-muted">Enter the client name and start date to continue.</span>}
            <Button type="button" onClick={() => go(2)} disabled={!step1Ok}>Save and next: destination →</Button>
          </div>
        </Card>
      )}

      {step === 2 && (
        <Card className="p-6">
          <h2 className="font-semibold">Where is {client.name.trim() || "the client"} going?</h2>
          <p className="mb-5 mt-0.5 text-muted">{nightsText(nights)} from {tripDayLabel(startDate)}. Click a destination to save and continue.</p>
          {destinations.length === 0 && (
            <p className="mb-3 text-muted">No destinations are saved yet. Type the client&apos;s destination below to start a custom trip.</p>
          )}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {destinations.map((d) => (
                <button
                  key={d.id} type="button" onClick={() => pickDestination(d.id)}
                  className={cx("rounded-md border p-4 text-left transition hover:border-brand hover:bg-brand-soft/40", d.id === dest ? "border-brand bg-brand-soft/40" : "border-border")}
                >
                  <span className="block font-medium">{d.name}</span>
                  <span className="text-xs text-muted">
                    {d.type === "international" ? "International" : "India"} · {d.packages ? `${d.packages} ready package${d.packages === 1 ? "" : "s"}` : "custom trips only"}
                  </span>
                </button>
              ))}
              <NewDestinationCard open={destinations.length === 0} onAdded={pickDestination} />
          </div>
          <div className="mt-6 flex border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={() => go(1)}>← Back</Button>
          </div>
        </Card>
      )}

      {step === 3 && (
        <Card className="p-6">
          <h2 className="font-semibold">{destName}: ready package or custom trip?</h2>
          <p className="mb-5 mt-0.5 text-muted">
            Packages for {nightsText(nights)} are listed first. Your choice is saved as a <span className="font-medium text-foreground">draft quote</span> right
            away and opens with the days, hotels, cab and activities filled in; you can still change anything.
          </p>
          {error && <div className="mb-4"><Alert>{error}</Alert></div>}
          {creating ? (
            <p className="py-6 text-center text-muted">Saving the draft…</p>
          ) : !loaded ? (
            <p className="py-6 text-center text-muted">Loading packages…</p>
          ) : (
            <PackageChoice
              options={options!} nights={nights} showAll={showAll} onShowAll={() => setShowAll(true)}
              onView={setViewing} onUse={choosePackage} onCustom={startCustom}
            />
          )}
          <div className="mt-6 flex border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={() => go(2)} disabled={creating}>← Back</Button>
          </div>
        </Card>
      )}

      {viewing && loaded && !creating && options!.packages.some((x) => x.id === viewing) && (
        <PackagePreview
          pkg={options!.packages.find((x) => x.id === viewing)!} options={options!} initialTier="" canUse
          onClose={() => setViewing(null)}
          onUse={(tierKey) => { const id = viewing; setViewing(null); choosePackage(id, tierKey); }}
        />
      )}
    </div>
  );
}

/**
 * Step 2: a destination that isn't saved yet. Saving adds it to master data (or reuses one with the same name), then
 * continues to step 3 with it, where a custom trip can start (its first city is typed there).
 */
function NewDestinationCard({ open: startOpen, onAdded }: { open: boolean; onAdded: (id: string) => void }) {
  const [open, setOpen] = useState(startOpen);
  const [name, setName] = useState("");
  const [type, setType] = useState<"domestic" | "international">("domestic");
  const [country, setCountry] = useState("");
  const [error, setError] = useState("");
  const [saving, start] = useTransition();

  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="rounded-md border border-dashed border-brand/60 p-4 text-left text-brand transition hover:bg-brand-soft/40">
        <span className="block font-medium">+ Other destination</span>
        <span className="text-xs text-muted">Not in the list? Type it in.</span>
      </button>
    );

  const ok = name.trim().length >= 2 && (type === "domestic" || country.trim().length >= 2);
  const save = () =>
    start(async () => {
      setError("");
      const r = await addDestinationForQuote({ name, type, country });
      if (r.error || !r.id) return setError(r.error ?? "The destination could not be added. Please try again.");
      onAdded(r.id);
    });

  return (
    <div className="space-y-3 rounded-md border border-brand p-4 sm:col-span-2 lg:col-span-3">
      <p className="font-medium">New destination</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Destination" required>
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="e.g. Kerala, Dubai" autoFocus={!startOpen}
            onKeyDown={(e) => { if (e.key === "Enter" && ok && !saving) { e.preventDefault(); save(); } }} />
        </Field>
        <Field label="Where">
          <Select value={type} onChange={(e) => setType(e.target.value as typeof type)}>
            <option value="domestic">India</option>
            <option value="international">International</option>
          </Select>
        </Field>
        {type === "international" && (
          <Field label="Country" required><Input value={country} onChange={(e) => setCountry(e.target.value)} maxLength={80} placeholder="e.g. UAE" /></Field>
        )}
      </div>
      {error && <Alert>{error}</Alert>}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" onClick={save} disabled={!ok || saving}>{saving ? "Saving…" : "Save and next →"}</Button>
        {!startOpen && <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={saving}>Cancel</Button>}
        <span className="text-xs text-muted">It is added to Master data → Destinations so the whole team can use it.</span>
      </div>
    </div>
  );
}

/** Step dots: 1 Client & trip · 2 Destination · 3 Package. Done steps can be clicked to go back. */
function Steps({ step, onGo, can }: { step: Step; onGo: (s: Step) => void; can: Record<2 | 3, boolean> }) {
  const items: [Step, string][] = [[1, "Client & trip"], [2, "Destination"], [3, "Package or custom"]];
  return (
    <ol className="mb-5 mt-3 flex flex-wrap items-center gap-2 text-sm">
      {items.map(([n, label], i) => {
        const reachable = n === 1 || can[n as 2 | 3];
        const current = n === step;
        return (
          <li key={n} className="flex items-center gap-2">
            {i > 0 && <span className="h-px w-6 bg-border" aria-hidden />}
            <button
              type="button" disabled={!reachable || current} onClick={() => onGo(n)} aria-current={current ? "step" : undefined}
              className={cx("flex items-center gap-2 rounded-full border px-3 py-1",
                current ? "border-brand bg-brand text-white" : n < step ? "border-brand text-brand hover:bg-brand-soft" : "border-border text-muted")}
            >
              <span className="font-semibold">{n < step ? "✓" : n}</span> {label}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** Step 3: packages with the same nights, close ones (±2 nights), all others on request, and the custom trip card. */
function PackageChoice({ options, nights, showAll, onShowAll, onView, onUse, onCustom }: {
  options: BuilderOptions; nights: number; showAll: boolean; onShowAll: () => void;
  onView: (id: string) => void; onUse: (id: string, tierKey: string) => void; onCustom: (firstCity: string) => void;
}) {
  const [firstCity, setFirstCity] = useState("");
  const needCity = options.cities.length === 0;
  const rows = useMemo(() => {
    const plans = new Map(options.dayPlans.map((d) => [d.id, d]));
    const planOpts = new Map<string, DayPlanOpt>(options.dayPlans.map((d) => [d.id, { ...d, activities: d.activityIds.length }]));
    const hotels = new Map(options.hotels.map((h) => [h.id, h]));
    const cityName = new Map(options.cities.map((c) => [c.id, c.name]));
    return options.packages.map((pk) => {
      const n = packageNights(pk, plans);
      return { pk, n, diff: n - nights, route: packageDuration(pk.days, planOpts, cityName).route, issues: packageIssues(pk, planOpts, hotels).length };
    });
  }, [options, nights]);

  const exact = rows.filter((r) => r.diff === 0);
  const close = rows.filter((r) => r.diff !== 0 && Math.abs(r.diff) <= CLOSE_NIGHTS).sort((a, b) => Math.abs(a.diff) - Math.abs(b.diff) || a.diff - b.diff);
  const others = rows.filter((r) => Math.abs(r.diff) > CLOSE_NIGHTS).sort((a, b) => a.n - b.n);

  const card = (r: (typeof rows)[number]) => (
    <div key={r.pk.id} className="flex flex-col rounded-md border border-border p-4">
      <div className="flex flex-wrap items-baseline gap-2">
        <p className="font-medium">{r.pk.name}</p>
        <Badge tone={r.diff === 0 ? "green" : "amber"}>{r.n}N / {r.pk.days.length}D</Badge>
        {r.diff !== 0 && <span className="text-xs text-amber-700">{Math.abs(r.diff)} night{Math.abs(r.diff) === 1 ? "" : "s"} {r.diff < 0 ? "shorter" : "longer"}</span>}
      </div>
      {r.route && <p className="mt-0.5 text-xs text-muted">{r.route}</p>}
      {r.pk.description && <p className="mt-1 line-clamp-2 text-sm text-muted">{r.pk.description}</p>}
      {r.issues > 0 && <p className="mt-1 text-xs text-amber-700">Some nights have no hotel in this package: you will choose them in the itinerary.</p>}
      <div className="mt-auto flex flex-wrap gap-2 pt-4">
        <Button type="button" variant="ghost" onClick={() => onView(r.pk.id)}>View trip</Button>
        {(r.pk.tiers.length ? r.pk.tiers : [{ key: "", name: "Use this package" }]).map((t) => (
          <Button key={t.key || "x"} type="button" variant="secondary" onClick={() => onUse(r.pk.id, t.key)}>{t.name}</Button>
        ))}
      </div>
    </div>
  );

  const customCard = (
    <div className="flex flex-col rounded-md border border-dashed border-brand/60 p-4">
      <p className="font-medium">Custom trip</p>
      <p className="mt-1 text-sm text-muted">
        Start with {nights + 1} blank day{nights ? "s" : ""} ({nightsText(nights)}) and build it yourself: saved hotels and activities, or type in your own.
      </p>
      {needCity && (
        <div className="mt-3">
          <Field label="Trip starts in (city)" required>
            <Input value={firstCity} onChange={(e) => setFirstCity(e.target.value)} maxLength={80} placeholder="e.g. Srinagar"
              onKeyDown={(e) => { if (e.key === "Enter" && firstCity.trim().length >= 2) { e.preventDefault(); onCustom(firstCity); } }} />
          </Field>
          <p className="mt-1 text-xs text-muted">No cities are saved for this destination yet. You can change or add cities for each day later.</p>
        </div>
      )}
      <div className="mt-auto pt-4">
        <Button type="button" onClick={() => onCustom(firstCity)} disabled={needCity && firstCity.trim().length < 2}>Start custom trip</Button>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <section>
        <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">{nightsText(nights)}</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          {exact.map(card)}
          {customCard}
        </div>
        {exact.length === 0 && <p className="mt-2 text-sm text-muted">No ready package for exactly {nights} night{nights === 1 ? "" : "s"}{close.length ? ": see the close ones below, or start a custom trip." : ". Start a custom trip."}</p>}
      </section>
      {close.length > 0 && (
        <section>
          <h3 className="mb-1 text-sm font-semibold uppercase tracking-wide text-muted">Close to {nights} night{nights === 1 ? "" : "s"}</h3>
          <p className="mb-2 text-xs text-muted">Picking one keeps the package&apos;s days, so the end date changes to fit it.</p>
          <div className="grid gap-3 sm:grid-cols-2">{close.map(card)}</div>
        </section>
      )}
      {others.length > 0 && (
        showAll ? (
          <section>
            <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">Other packages</h3>
            <div className="grid gap-3 sm:grid-cols-2">{others.map(card)}</div>
          </section>
        ) : (
          <button type="button" onClick={onShowAll} className="text-sm text-brand hover:underline">Show all other packages ({others.length})</button>
        )
      )}
    </div>
  );
}
