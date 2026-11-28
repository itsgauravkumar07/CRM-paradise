"use client";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { saveItinerary, setPdfStyle, setShareLink } from "./actions";
import { QUOTE_STYLES, QUOTE_STYLE_KEYS, type QuoteStyleKey } from "@/lib/quote-styles";
import { Alert, Badge, Button, Card, Field, Input, Select, Textarea, buttonClass, cx } from "@/components/ui";
import { ADDON_KINDS, MEAL_PLANS, addDays, fmtMoney, parseDay } from "@/lib/master";
import { MAX_DAYS } from "@/lib/package-shape";
import {
  MAX_PRICE_LINES, PRICE_LINE_SUGGESTIONS, paxOf, priceQuote,
  type CabMode, type DayCab, type ItineraryDay, type Margin, type MarginMode, type PriceItem, type Room,
} from "@/lib/pricing-types";
import { SHAREABLE, STATUS_LABEL, STATUS_TONE, customDay, dayFromPlan, durationLabel, fitVehicleTo, packageDays, packageNights, tripDayLabel, newAddOnId, newAddOnOf, newCityId, newCityName, newVehicleOf, type TypedAddOnKind, type BuilderOptions, type ItineraryPayload, type ItineraryStatus } from "@/lib/itinerary-shape";
import { RoomsPicker } from "./rooms-picker";
import { CabPicker } from "./cab-picker";
import { PackagePreview } from "./package-preview";
import { HotelPicker, HotelStays, nightNumbers } from "./hotel-stays";

const inr = (v: number | undefined) => fmtMoney(v ?? 0, "INR");
const noSubscribe = () => () => {};
const newKey = () => `i${Math.random().toString(36).slice(2, 9)}`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const dayLabel = (start: string, i: number) => {
  const d = parseDay(start);
  return d ? new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "2-digit", month: "short", timeZone: "UTC" }).format(addDays(d, i)) : "";
};
const mealLabel = (m: string) => MEAL_PLANS.find((x) => x.key === m)?.label ?? m;

type Saved = {
  id: string; number: string; status: ItineraryStatus;
  share: { enabled: boolean; token: string | null };
  /** Saved PDF style (or the company default) */
  pdfStyle: QuoteStyleKey;
};

/**
 * Itinerary builder, laid out for sales: client + travellers (cab picked automatically), package and hotel tier as
 * one click, days as one-line summaries (Edit opens the details), add-ons and quote text folded away, and the price
 * typed in as a few lines (Hotels, Cab…) whose total shows in a sticky bar with the save buttons.
 */
export function ItineraryBuilder({ destinationId, options, initial, saved, readOnly, canShare }: {
  destinationId: string;
  options: BuilderOptions;
  initial: ItineraryPayload;
  saved: Saved | null;
  readOnly?: boolean;
  canShare?: boolean;
}) {
  const router = useRouter();

  const fitVehicle = (x: ItineraryPayload) => fitVehicleTo(x, options.vehicles);
  // New quotes, and drafts saved without a cab (e.g. created by the new-itinerary steps), get a cab that seats everyone.
  const [p, setP] = useState<ItineraryPayload>(() => (readOnly || (saved && initial.vehicleId) ? initial : fitVehicle(initial)));
  // What was last saved (as JSON): anything different = unsaved changes (leave warning, PDF locked).
  const [savedJson, setSavedJson] = useState(() => JSON.stringify(p));
  const pJson = useMemo(() => JSON.stringify(p), [p]);
  const dirty = !readOnly && (!saved || pJson !== savedJson);
  /** In-app page the salesperson tried to open while there were unsaved changes (shows the leave popup). */
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  const [leaveError, setLeaveError] = useState("");
  const [msg, setMsg] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [picking, setPicking] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);
  const closePreview = useCallback(() => setViewing(null), []);
  const [pickPlan, setPickPlan] = useState("");
  // Client card: a one-line summary once the client is known (from the new-trip steps or a saved quote).
  const [editClient, setEditClient] = useState(() => !initial.client.name.trim());
  // A new custom trip opens on day 1 so the salesperson can start typing.
  const [openDay, setOpenDay] = useState<number | null>(() => (!saved && initial.days[0] && !initial.days[0].dayPlanId && !initial.days[0].title ? 0 : null));
  const [share, setShare] = useState(saved?.share ?? { enabled: false, token: null });
  const [pdfStyle, setStyle] = useState<QuoteStyleKey>(saved?.pdfStyle ?? "simple");
  const changeStyle = (k: QuoteStyleKey) =>
    start(async () => {
      if (!saved) return;
      const r = await setPdfStyle(saved.id, k);
      if (r.error) return setMsg({ tone: "error", text: r.error });
      setStyle(k);
    });

  const planMap = useMemo(() => new Map(options.dayPlans.map((d) => [d.id, d])), [options.dayPlans]);
  const hotelMap = useMemo(() => new Map(options.hotels.map((h) => [h.id, h])), [options.hotels]);
  // Saved cities + cities typed into this quote ("new:<name>", created when the quote is saved).
  const typedCities = [...new Set(p.days.flatMap((d) => [d.cityId, d.overnightCityId]).filter((id) => newCityName(id)))];
  const cityList = [...options.cities.map((c) => ({ id: c.id, name: c.name })), ...typedCities.map((id) => ({ id, name: `${newCityName(id)} (new)` }))];
  const cityName = new Map(cityList.map((c) => [c.id, c.name]));
  const actName = useMemo(() => new Map(options.activities.map((a) => [a.id, a.name])), [options.activities]);
  // Saved vehicles + vehicles typed into this quote ("new:<seats>:<name>", added to master data on save).
  const typedVehicles = [...new Set([p.vehicleId, ...p.days.map((d) => d.vehicleId)])].flatMap((id) => {
    const nv = newVehicleOf(id);
    return nv ? [{ id, name: `${nv.name} (new)`, capacity: nv.seats, active: true }] : [];
  });
  const vehicleList = [...options.vehicles, ...typedVehicles];
  const vehicleMap = new Map(vehicleList.map((v) => [v.id, v]));
  const pkg = options.packages.find((x) => x.id === p.packageId);
  const pax = paxOf(p.rooms);
  const price = priceQuote(p.priceItems, p.rooms, p.margin);
  const locked = !!readOnly || pending;
  const set = <K extends keyof ItineraryPayload>(k: K, v: ItineraryPayload[K]) => setP((x) => ({ ...x, [k]: v }));
  const setDays = (fn: (ds: ItineraryDay[]) => ItineraryDay[]) => setP((x) => ({ ...x, days: fn(x.days) }));
  const setRooms = (fn: (rs: Room[]) => Room[]) => setP((x) => fitVehicle({ ...x, rooms: fn(x.rooms) }));
  const setDay = (i: number, patch: Partial<ItineraryDay>) => setDays((ds) => ds.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  const setLines = (fn: (xs: PriceItem[]) => PriceItem[]) => setP((x) => ({ ...x, priceItems: fn(x.priceItems) }));

  // ---- package + hotel tier in one click
  const applyPackage = (pkgId: string, tierKey: string) => {
    const pk = options.packages.find((x) => x.id === pkgId);
    if (!pk) return;
    const tier = pk.tiers.find((t) => t.key === tierKey) ?? pk.tiers[0];
    const stayFor = (i: number) => {
      const s = pk.days[i]?.stays.find((st) => st.tierKey === tier?.key);
      return s ? { hotelId: s.hotelId, hotelName: "", roomType: s.roomType, mealPlan: s.mealPlan } : null;
    };
    // Same package, same days: only swap the hotels, keeping any other edits (quick Standard ↔ Deluxe compare).
    const sameDays = p.packageId === pk.id && p.days.length === pk.days.length && pk.days.every((d, i) => p.days[i].dayPlanId === d.dayPlanId);
    if (sameDays) {
      setP((x) => ({ ...x, tierKey: tier?.key ?? "", days: x.days.map((d, i) => (d.overnightCityId ? { ...d, stay: stayFor(i) } : d)) }));
      setPicking(false);
      return;
    }
    if (p.days.length && !confirm(`Replace the current ${plural(p.days.length, "day")} and quote text with ${pk.name}${tier ? ` (${tier.name})` : ""}?`)) return;
    const days = packageDays(pk, tier?.key ?? "", planMap);
    setP((x) => fitVehicle({
      ...x, packageId: pk.id, tierKey: tier?.key ?? "", title: x.title && x.packageId === "" ? x.title : pk.name, days,
      overview: pk.description, inclusions: pk.inclusions, exclusions: pk.exclusions,
    }));
    setOpenDay(null);
    setPicking(false);
  };

  // ---- days
  // Rule: when the trip ends with a departure day (no night), it stays the last day. A new day goes in just before
  // it; removing it makes the new last day the departure day. (Moves: see `move`.)
  const endsWithDeparture = (ds: ItineraryDay[]) => ds.length > 1 && !ds[ds.length - 1].overnightCityId;
  /** Where a new day goes: before the departure day, else at the end. */
  const insertAt = (ds: ItineraryDay[]) => (endsWithDeparture(ds) ? ds.length - 1 : ds.length);
  /** Same hotel as the day before when the night is in the same city (continuing stay). */
  const stayAfter = (prev: ItineraryDay | undefined, night: string) => (night && prev?.overnightCityId === night && prev.stay ? { ...prev.stay } : null);
  const insertDay = (ds: ItineraryDay[], make: (prev: ItineraryDay | undefined) => ItineraryDay): ItineraryDay[] => {
    const at = insertAt(ds);
    const day = make(ds[at - 1]);
    if (at === ds.length || day.overnightCityId) return [...ds.slice(0, at), day, ...ds.slice(at)];
    // The new day has no night either (another departure-type day): it goes last and the old departure day gets a
    // night in the city the new day starts from.
    const old = ds[ds.length - 1];
    const night = day.cityId || old.cityId;
    return [...ds.slice(0, -1), { ...old, overnightCityId: night, stay: stayAfter(ds[ds.length - 2], night) }, day];
  };
  const addDay = () => {
    const plan = planMap.get(pickPlan);
    if (!plan) return;
    setDays((ds) => insertDay(ds, (prev) => dayFromPlan(plan, stayAfter(prev, plan.overnightCityId))));
    setPickPlan("");
  };
  const addCustomDay = () => {
    const at = insertAt(p.days);
    setDays((ds) =>
      insertDay(ds, (prev) => {
        const city = prev?.overnightCityId || prev?.cityId || options.cities[0]?.id || "";
        return customDay(city, city, stayAfter(prev, city));
      }),
    );
    setOpenDay(at);
    setPicking(false);
  };
  const changePlan = (i: number, id: string) =>
    setDays((ds) =>
      ds.map((d, j) => {
        if (j !== i) return d;
        const plan = planMap.get(id);
        if (!plan) return { ...d, dayPlanId: "" };
        const keep = d.stay && (d.stay.hotelId ? hotelMap.get(d.stay.hotelId)?.cityId === plan.overnightCityId : d.overnightCityId === plan.overnightCityId) ? d.stay : null;
        return { ...dayFromPlan(plan, keep), customActivities: d.customActivities };
      }),
    );
  const move = (i: number, dir: -1 | 1) => {
    setDays((ds) => {
      const j = i + dir;
      if (j < 0 || j >= ds.length) return ds;
      const c = [...ds];
      [c[i], c[j]] = [c[j], c[i]];
      // The last day is the departure day. When a move involves it, the nights stay where they were: the day that
      // left the last place takes over the night (city + hotel) of the slot it moved into, and the new last day
      // becomes the departure day (no night, no hotel).
      const last = ds.length - 1;
      if ((i === last || j === last) && !ds[last].overnightCityId && c[last].overnightCityId) {
        const k = last - 1;
        c[k] = { ...c[k], overnightCityId: c[last].overnightCityId, stay: c[last].stay };
        c[last] = { ...c[last], overnightCityId: "", stay: null };
      }
      return c;
    });
    setOpenDay(i + dir);
  };
  const removeDay = (i: number) => {
    const before = p.days[i - 1];
    if (i === p.days.length - 1 && endsWithDeparture(p.days) && before?.overnightCityId) {
      const hotel = before.stay ? (before.stay.hotelId ? hotelMap.get(before.stay.hotelId)?.name : before.stay.hotelName?.trim()) : "";
      const what = `its night in ${cityName.get(before.overnightCityId) ?? "?"}${hotel ? ` (${hotel})` : ""}`;
      if (!confirm(`Remove the departure day? Day ${i} becomes the departure day, so ${what} will be removed.`)) return;
    }
    setDays((ds) => {
      const left = ds.filter((_, j) => j !== i);
      // Removing the departure day: the new last day becomes the departure day (no night, no hotel).
      if (i === ds.length - 1 && endsWithDeparture(ds) && left.length) left[left.length - 1] = { ...left[left.length - 1], overnightCityId: "", stay: null };
      return left;
    });
    setOpenDay(null);
  };

  // ---- cab per day
  const ownCabDays = p.days.filter((d) => d.vehicleId).length;
  const setCabMode = (mode: CabMode) => {
    if (mode === p.cabMode) return;
    if (mode === "trip" && ownCabDays) {
      const v = vehicleMap.get(p.vehicleId);
      if (!confirm(`Use ${v ? v.name : "one vehicle"} for every day? The cab chosen on ${plural(ownCabDays, "day")} will be removed.`)) return;
    }
    setP((x) => ({ ...x, cabMode: mode, days: mode === "trip" ? x.days.map((d) => ({ ...d, vehicleId: "", vehicleCount: 0 })) : x.days }));
  };

  // ---- server calls
  const save = (status: "draft" | "quoted") =>
    start(async () => {
      setMsg(null);
      const r = await saveItinerary(destinationId, saved?.id ?? null, p, status);
      if (r.error) return setMsg({ tone: "error", text: r.error });
      if (!saved && r.id) return router.push(`/itineraries/${r.id}?created=1`);
      if (r.payload) setP(r.payload); // typed cities / hotels / vehicles were added to master data: use their ids
      setSavedJson(JSON.stringify(r.payload ?? p));
      setMsg({ tone: "success", text: status === "quoted" ? "Quote saved. You can send it to the client below." : "Draft saved." });
      router.refresh();
    });

  // Leaving with unsaved changes: links inside the app open the popup below; closing / reloading the browser tab gets
  // the browser's own "Leave site?" question (browsers don't allow a custom popup there).
  useEffect(() => {
    if (!dirty) return;
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return; // other sites: the browser question covers it
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      e.preventDefault();
      e.stopPropagation(); // keeps Next's <Link> from navigating
      setLeaveError("");
      setLeaveTo(url.pathname + url.search + url.hash);
    };
    const onUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    document.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [dirty]);
  // A sent quote stays a quote when saved on the way out (saving it as a draft would switch its share link off).
  const leaveStatus: "draft" | "quoted" = saved && saved.status === "quoted" ? "quoted" : "draft";
  const saveAndLeave = () =>
    start(async () => {
      if (!leaveTo) return;
      setLeaveError("");
      const r = await saveItinerary(destinationId, saved?.id ?? null, p, leaveStatus);
      if (r.error) return setLeaveError(r.error);
      setSavedJson(pJson);
      router.push(leaveTo);
    });
  const leaveWithoutSaving = () => {
    if (!leaveTo) return;
    setSavedJson(pJson);
    router.push(leaveTo);
  };

  const toggleShare = (enabled: boolean) =>
    start(async () => {
      if (!saved) return;
      const r = await setShareLink(saved.id, enabled);
      if (r.error) return setMsg({ tone: "error", text: r.error });
      setShare({ enabled, token: r.token ?? share.token });
    });
  // The origin is only known in the browser: "" on the server and during hydration, so both renders match.
  const origin = useSyncExternalStore(noSubscribe, () => window.location.origin, () => "");
  const shareUrl = share.token && origin ? `${origin}/q/${share.token}` : "";

  const activePlans = options.dayPlans.filter((d) => d.active);
  const citySelect = (value: string, onChange: (v: string) => void, label: string, allowNone?: string) => (
    <CityPicker value={value} onChange={onChange} cities={cityList} label={label} allowNone={allowNone} />
  );
  const hasHotel = (d: ItineraryDay) => !!d.stay && (d.stay.hotelId ? hotelMap.has(d.stay.hotelId) : !!d.stay.hotelName?.trim());
  const nights = nightNumbers(p.days);
  const nightsWithoutHotel = p.days.filter((d) => d.overnightCityId && !hasHotel(d)).length;
  const showPicker = !readOnly && (picking || p.days.length === 0);
  const tierName = pkg?.tiers.find((t) => t.key === p.tierKey)?.name;
  const tripDates = p.days.length > 1 ? `${tripDayLabel(p.startDate)} – ${tripDayLabel(p.startDate, p.days.length - 1)}` : tripDayLabel(p.startDate) || "No start date";
  const travellersLabel = `${plural(pax.adults, "adult")}${pax.children ? `, ${plural(pax.children, "child", "children")}` : ""} · ${plural(p.rooms.length, "room")}`;

  // What is still missing before "Save quote" (shown as a checklist in the sticky bar).
  const checks: { label: string; ok: boolean }[] = [
    { label: p.client.name.trim() ? "Client" : "Client name missing", ok: !!p.client.name.trim() },
    { label: parseDay(p.startDate) ? "Dates" : "Start date missing", ok: !!parseDay(p.startDate) },
    { label: p.days.length ? `${durationLabel(p.days)}` : "No days yet", ok: p.days.length > 0 },
    { label: nightsWithoutHotel ? `${plural(nightsWithoutHotel, "night")} without a hotel` : "Hotels", ok: !nightsWithoutHotel },
    { label: price.total > 0 ? "Price" : "No price yet", ok: price.total > 0 },
  ];
  // The PDF / share link open only for a complete quote that is saved as it is now (the PDF shows the saved quote).
  const missing = checks.filter((c) => !c.ok).map((c) => c.label);
  const pdfBlocked = !saved
    ? ""
    : missing.length
      ? `Not ready for the client yet: ${missing.join(", ")}.`
      : dirty
        ? "You have unsaved changes. Press Save quote first."
        : saved.status === "draft"
          ? "This is still a draft. Press Save quote to open the PDF."
          : "";


  return (
    <div className="space-y-5">
      {/* ---- 1. Client, travellers, cab: one summary line once filled in (Edit opens the form) */}
      {!editClient ? (
        <Card className="flex flex-wrap items-center gap-x-4 gap-y-2 px-6 py-4">
          <div className="mr-auto min-w-0">
            <p className="font-semibold">
              {p.client.name || <span className="text-amber-700">No client name</span>}
              {p.client.phone && <span className="ml-2 font-normal text-muted">{p.client.phone}</span>}
            </p>
            <p className="text-sm text-muted">
              {tripDates} · <span className="font-medium text-foreground">{durationLabel(p.days)}</span> · {travellersLabel}
              {vehicleMap.get(p.vehicleId) && <> · {p.vehicleCount > 1 ? `${p.vehicleCount} × ` : ""}{vehicleMap.get(p.vehicleId)!.name}{p.cabMode === "day" ? " (some days differ)" : ""}</>}
            </p>
          </div>
          <Button type="button" variant="ghost" onClick={() => setEditClient(true)}>{readOnly ? "Details" : "Edit client, dates, travellers"}</Button>
        </Card>
      ) : (
      <Card className="p-6">
        <div className="mb-4 flex items-center gap-3">
          <h2 className="mr-auto font-semibold">1. Client and travellers</h2>
          {p.client.name.trim() && <Button type="button" variant="secondary" onClick={() => setEditClient(false)}>Done</Button>}
        </div>
        <fieldset disabled={locked} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Client name" required><Input value={p.client.name} onChange={(e) => set("client", { ...p.client, name: e.target.value })} /></Field>
            <Field label="Phone"><Input type="tel" value={p.client.phone} onChange={(e) => set("client", { ...p.client, phone: e.target.value })} /></Field>
            <Field label="Email"><Input type="email" value={p.client.email} onChange={(e) => set("client", { ...p.client, email: e.target.value })} /></Field>
            <Field label="Travel starts on" required hint={p.days.length ? `Ends ${tripDayLabel(p.startDate, p.days.length - 1)} · ${durationLabel(p.days)} (follows the days below)` : undefined}>
              <Input type="date" value={p.startDate} onChange={(e) => set("startDate", e.target.value)} />
            </Field>
          </div>

          <RoomsPicker rooms={p.rooms} onChange={(rs) => setRooms(() => rs)} />
        </fieldset>
      </Card>
      )}

      {/* ---- Cab: always visible (not folded with the client details) */}
      <Card className="p-6">
        <h2 className="font-semibold">Cab</h2>
        <p className="mb-3 mt-0.5 text-sm text-muted">Picked automatically to seat {plural(pax.total, "traveller")}; change it if the client wants another car.</p>
        <fieldset disabled={locked}>
          <CabPicker
            vehicles={vehicleList} vehicleId={p.vehicleId} count={p.vehicleCount} travellers={pax.total}
            onChange={(vehicleId, n) => setP((x) => ({ ...x, vehicleId, vehicleCount: Math.max(1, n) }))}
            label={p.cabMode === "trip" ? "Cab" : "Usual cab"}
          />
          <label className="mt-2 flex items-center gap-2 text-sm text-muted">
            <input type="checkbox" className="accent-brand" checked={p.cabMode === "day"} onChange={(e) => setCabMode(e.target.checked ? "day" : "trip")} />
            Different cab on some days (choose it on the day)
          </label>
        </fieldset>
      </Card>

      {/* ---- 2. Trip: package + days */}
      <Card>
        <div className="flex flex-wrap items-center gap-3 px-5 pb-3 pt-5">
          <h2 className="mr-auto font-semibold">
            2. Trip
            {p.days.length > 0 && <span className="ml-2 font-normal text-muted">{durationLabel(p.days)} · {tripDates}</span>}
          </h2>
          {!showPicker && pkg && (
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-muted">{pkg.name}</span>
              {pkg.tiers.length > 1 && !readOnly && (
                <span className="inline-flex overflow-hidden rounded-md border border-border" role="group" aria-label="Hotel tier">
                  {pkg.tiers.map((t) => (
                    <button
                      key={t.key} type="button" disabled={locked} onClick={() => applyPackage(pkg.id, t.key)}
                      className={cx("px-3 py-1 text-sm", t.key === p.tierKey ? "bg-brand text-white" : "hover:bg-background")}
                    >
                      {t.name}
                    </button>
                  ))}
                </span>
              )}
              {pkg.tiers.length <= 1 && tierName && <Badge>{tierName}</Badge>}
              <Button type="button" variant="ghost" onClick={() => setViewing(pkg.id)}>View package</Button>
            </span>
          )}
          {!showPicker && !readOnly && options.packages.length > 0 && (
            <Button type="button" variant="ghost" onClick={() => setPicking(true)} disabled={locked}>{pkg ? "Change package" : "Use a package"}</Button>
          )}
        </div>

        {showPicker && (
          <div className="border-t border-border px-5 py-4">
            <div className="mb-3 flex items-baseline justify-between gap-2">
              <p className="text-muted">Pick a package and hotel tier: days, hotels, cab and activities are filled in for you.</p>
              {picking && p.days.length > 0 && <Button type="button" variant="ghost" onClick={() => setPicking(false)}>Cancel</Button>}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {options.packages.map((pk) => (
                <div key={pk.id} className={cx("flex flex-col rounded-md border p-4", pk.id === p.packageId ? "border-brand" : "border-border")}>
                  <p className="font-medium">{pk.name}</p>
                  <p className="text-xs text-muted">{packageNights(pk, planMap)}N / {pk.days.length}D</p>
                  {pk.description && <p className="mt-1 line-clamp-2 text-sm text-muted">{pk.description}</p>}
                  <div className="mt-auto flex flex-wrap gap-2 pt-4">
                    <Button type="button" variant="ghost" onClick={() => setViewing(pk.id)}>View trip</Button>
                    {(pk.tiers.length ? pk.tiers : [{ key: "", name: "Use this package" }]).map((t) => (
                      <Button key={t.key || "x"} type="button" variant={pk.id === p.packageId && t.key === p.tierKey ? "primary" : "secondary"} onClick={() => applyPackage(pk.id, t.key)} disabled={locked}>
                        {t.name}
                      </Button>
                    ))}
                  </div>
                </div>
              ))}
              <div className="flex flex-col rounded-md border border-dashed border-border p-4">
                <p className="font-medium">Custom trip</p>
                <p className="mt-1 text-sm text-muted">Build it day by day: saved day plans or your own days, with any hotel and activities (type them in if they aren&apos;t listed).</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button type="button" variant="secondary" onClick={addCustomDay} disabled={locked}>Start a custom trip</Button>
                </div>
              </div>
            </div>
          </div>
        )}

        {!showPicker && (
          <HotelStays
            days={p.days} hotels={options.hotels} disabled={locked}
            cityName={(id) => cityName.get(id) ?? "?"}
            hotelName={(s) => (s.hotelId ? hotelMap.get(s.hotelId)?.name ?? "?" : s.hotelName?.trim() || "New hotel")}
            onSetStay={(idx, s) => setDays((ds) => ds.map((d, j) => (idx.includes(j) ? { ...d, stay: s ? { ...s } : null } : d)))}
          />
        )}

        <ol>
          {p.days.map((d, i) => {
            const night = d.overnightCityId;
            const h = d.stay ? hotelMap.get(d.stay.hotelId) : undefined;
            const cityActs = options.activities.filter((a) => (a.active || d.activityIds.includes(a.id)) && (a.cityId === d.cityId || a.cityId === night || d.activityIds.includes(a.id)));
            const isOpen = openDay === i;
            const dayVehicle = d.vehicleId ? vehicleMap.get(d.vehicleId) : undefined;
            const noHotel = night && !hasHotel(d);
            const acts = [...d.activityIds.map((a) => actName.get(a) ?? "?"), ...d.customActivities];
            return (
              <li key={i} className={cx("border-t border-border px-5 py-3", isOpen && "bg-background/40")}>
                <div className="flex items-start gap-3">
                  <span className="w-20 shrink-0 pt-0.5">
                    <span className="block font-semibold text-brand">Day {i + 1}</span>
                    <span className="block text-xs text-muted">{dayLabel(p.startDate, i)}</span>
                    <span className="text-xs text-muted">{nights[i] ? `Night ${nights[i]}` : "No night"}</span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {d.title || <span className="text-muted">Untitled day</span>}
                      {!d.dayPlanId && <span className="ml-2"><Badge tone="teal">Custom day</Badge></span>}
                    </p>
                    <p className="text-sm text-muted">
                      {night ? (
                        <>
                          Night {nights[i]} in {cityName.get(night) ?? "?"} ·{" "}
                          {!noHotel && d.stay ? `${h ? h.name : d.stay.hotelName}${d.stay.roomType ? ` – ${d.stay.roomType}` : ""}, ${mealLabel(d.stay.mealPlan)}` : <span className="font-medium text-amber-700">No hotel chosen</span>}
                        </>
                      ) : "Departure day, no hotel"}
                      {acts.length > 0 && <> · {acts.join(", ")}</>}
                      {p.cabMode === "day" && dayVehicle && d.cab !== "none" && <> · Cab: {d.vehicleCount > 1 ? `${d.vehicleCount} cars, ` : ""}{dayVehicle.name}</>}
                      {d.cab === "none" && <> · No cab</>}
                    </p>
                  </div>
                  <Button type="button" variant={noHotel && !isOpen ? "secondary" : "ghost"} onClick={() => setOpenDay(isOpen ? null : i)}>
                    {isOpen ? "Done" : readOnly ? "Details" : noHotel ? "Choose hotel" : "Edit"}
                  </Button>
                </div>

                {isOpen && (
                  <div className="mt-3 space-y-4 sm:ml-23">
                  <fieldset disabled={locked} className="space-y-4">
                    <Field label="Day title"><Input value={d.title} onChange={(e) => setDay(i, { title: e.target.value })} placeholder="e.g. Srinagar to Gulmarg" maxLength={120} /></Field>

                    {night && (
                      <div>
                        <p className="mb-1 text-sm font-medium">Hotel for night {nights[i]} in {cityName.get(night) ?? "?"} <span className="font-normal text-muted">(this night only; the Hotels box above sets the whole stay)</span></p>
                        <HotelPicker stay={d.stay} cityId={night} cityLabel={cityName.get(night) ?? ""} hotels={options.hotels} onChange={(s) => setDay(i, { stay: s })} />
                      </div>
                    )}

                    <div>
                      <p className="mb-1 text-sm font-medium">Activities</p>
                      {cityActs.length > 0 && (
                        <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1">
                          {cityActs.map((a) => (
                            <label key={a.id} className="flex items-center gap-1.5 text-sm">
                              <input
                                type="checkbox" className="accent-brand" checked={d.activityIds.includes(a.id)}
                                onChange={(e) => setDay(i, { activityIds: e.target.checked ? [...d.activityIds, a.id] : d.activityIds.filter((x) => x !== a.id) })}
                              />
                              {a.name}
                            </label>
                          ))}
                        </div>
                      )}
                      <OwnActivities items={d.customActivities} onChange={(xs) => setDay(i, { customActivities: xs })} readOnly={!!readOnly} />
                    </div>

                    {p.cabMode === "day" && d.cab !== "none" && (
                      <div>
                        <p className="mb-1 text-sm font-medium">Cab this day</p>
                        <CabPicker
                          vehicles={vehicleList} vehicleId={d.vehicleId} count={d.vehicleCount} travellers={pax.total}
                          onChange={(vehicleId, n) => setDay(i, { vehicleId, vehicleCount: vehicleId ? n : 0 })}
                          sameAsTrip={vehicleMap.get(p.vehicleId) ? `Same as usual: ${p.vehicleCount > 1 ? `${p.vehicleCount} cars, ` : ""}${vehicleMap.get(p.vehicleId)!.name}` : "Same as usual (choose it above)"}
                          label={`Day ${i + 1} cab`}
                        />
                      </div>
                    )}
                  </fieldset>

                    <Fold title="More for this day" summary="Cities, cab type, text for the client" plain defaultOpen={!d.dayPlanId}>
                      <fieldset disabled={locked} className="space-y-3">
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                          <Field label="Based on day plan">
                            <Select value={d.dayPlanId} onChange={(e) => changePlan(i, e.target.value)}>
                              <option value="">Custom (typed in)</option>
                              {options.dayPlans.filter((x) => x.active || x.id === d.dayPlanId).map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
                            </Select>
                          </Field>
                          <Field label="Day starts in">{citySelect(d.cityId, (v) => setDay(i, { cityId: v }), "Start city")}</Field>
                          <Field label="Night in">
                            {citySelect(night, (v) => setDay(i, { overnightCityId: v, stay: d.stay && (d.stay.hotelId ? hotelMap.get(d.stay.hotelId)?.cityId === v : !!v) ? d.stay : null }), "Overnight city", "No night (departure)")}
                          </Field>
                          <Field label="Cab">
                            <Select value={d.cab} onChange={(e) => setDay(i, { cab: e.target.value as DayCab })}>
                              <option value="none">No cab</option>
                              <option value="day">Full-day cab</option>
                              <option value="route">Cab on a route</option>
                            </Select>
                          </Field>
                          {d.cab === "route" && (
                            <Field label="Route">
                              <Select value={d.cabRouteId} onChange={(e) => setDay(i, { cabRouteId: e.target.value })}>
                                <option value="">Choose…</option>
                                {options.routes.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                              </Select>
                            </Field>
                          )}
                        </div>
                        <Field label="Description for the client" hint="Shown under this day in the PDF">
                          <Textarea rows={4} value={d.description} onChange={(e) => setDay(i, { description: e.target.value })} />
                        </Field>
                        {d.dayPlanId && planMap.get(d.dayPlanId) && (
                          <button type="button" className="text-xs text-brand hover:underline" onClick={() => setDay(i, { title: planMap.get(d.dayPlanId)!.title, description: planMap.get(d.dayPlanId)!.description })}>
                            Reset title and text to the saved day plan
                          </button>
                        )}
                      </fieldset>
                    </Fold>

                    {!readOnly && (
                      <fieldset disabled={locked} className="flex flex-wrap gap-1 border-t border-border pt-3">
                        <Button type="button" variant="ghost" onClick={() => move(i, -1)} disabled={i === 0}>↑ Move up</Button>
                        <Button type="button" variant="ghost" onClick={() => move(i, 1)} disabled={i === p.days.length - 1}>↓ Move down</Button>
                        <Button type="button" variant="ghost" onClick={() => removeDay(i)}>Remove day</Button>
                        <span className="flex-1" />
                        <Button type="button" variant="secondary" onClick={() => setOpenDay(null)}>Done</Button>
                      </fieldset>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        {!readOnly && p.days.length > 0 && p.days.length < MAX_DAYS && (
          <fieldset disabled={locked} className="flex flex-wrap items-center gap-2 border-t border-border bg-background/50 px-5 py-3">
            <span className="text-muted">Add a day:</span>
            <Select value={pickPlan} onChange={(e) => setPickPlan(e.target.value)} className="w-auto min-w-56 flex-1" aria-label="Day plan to add">
              <option value="">Choose a saved day plan…</option>
              {activePlans.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
            </Select>
            <Button type="button" variant="secondary" onClick={addDay} disabled={!pickPlan}>
              Add day {insertAt(p.days) + 1}{endsWithDeparture(p.days) ? " (before departure)" : ""}
            </Button>
            <span className="text-muted">or</span>
            <Button type="button" variant="ghost" onClick={addCustomDay}>Write my own day</Button>
          </fieldset>
        )}
        {nightsWithoutHotel > 0 && <p className="border-t border-border px-5 py-2 text-sm text-amber-700">{plural(nightsWithoutHotel, "night")} still without a hotel.</p>}
      </Card>

      {/* ---- 3. Add-ons (folded): saved ones as checkboxes, plus any typed in (added to master data on save) */}
      <Fold
        title="3. Add-ons"
        summary={p.addOnIds.length ? plural(p.addOnIds.length, "add-on") : "Visa, insurance, permits, guide… (optional)"}
        defaultOpen={p.addOnIds.length > 0}
      >
        <fieldset disabled={locked} className="space-y-4">
          <div className="grid gap-1 sm:grid-cols-2">
            {options.addOns.filter((a) => a.active || p.addOnIds.includes(a.id)).map((a) => (
              <label key={a.id} className="flex items-center gap-2">
                <input type="checkbox" className="accent-brand" checked={p.addOnIds.includes(a.id)} onChange={(e) => set("addOnIds", e.target.checked ? [...p.addOnIds, a.id] : p.addOnIds.filter((x) => x !== a.id))} />
                {a.name}
                <span className="text-xs text-muted">{ADDON_KINDS.find((k) => k.key === a.kind)?.label}{pkg?.addOnIds.includes(a.id) ? " · offered with package" : ""}</span>
              </label>
            ))}
            {p.addOnIds.flatMap((id) => {
              const na = newAddOnOf(id);
              return na ? [(
                <label key={id} className="flex items-center gap-2">
                  <input type="checkbox" className="accent-brand" checked onChange={() => set("addOnIds", p.addOnIds.filter((x) => x !== id))} />
                  {na.name}
                  <span className="text-xs text-muted">{ADDON_KINDS.find((k) => k.key === na.kind)?.label} · new</span>
                </label>
              )] : [];
            })}
          </div>
          {!readOnly && p.addOnIds.length < 50 && (
            <OwnAddOn
              onAdd={(kind, name) => {
                const same = options.addOns.find((a) => a.name.toLowerCase() === name.toLowerCase());
                const id = same ? same.id : newAddOnId(kind, name);
                if (!p.addOnIds.some((x) => x === id || newAddOnOf(x)?.name.toLowerCase() === name.toLowerCase())) set("addOnIds", [...p.addOnIds, id]);
              }}
            />
          )}
        </fieldset>
      </Fold>

      {/* ---- 4. Quote text (folded) */}
      <Fold title="4. Quote text and notes" summary={pkg ? "Filled from the package; change it for this client if needed" : "Title, overview, inclusions, exclusions, internal notes"}>
        <fieldset disabled={locked} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field label="Trip title" hint="Shown on the quote, e.g. Kashmir honeymoon for the Sharmas">
              <Input value={p.title} onChange={(e) => set("title", e.target.value)} maxLength={120} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Overview"><Textarea rows={3} value={p.overview} onChange={(e) => set("overview", e.target.value)} /></Field>
          </div>
          {/* Kept exactly as typed (blank lines, trailing spaces) so Enter works; the server trims and drops blank lines. */}
          <Field label="Inclusions" hint="One per line"><Textarea rows={5} value={p.inclusions.join("\n")} onChange={(e) => set("inclusions", e.target.value.split("\n"))} /></Field>
          <Field label="Exclusions" hint="One per line"><Textarea rows={5} value={p.exclusions.join("\n")} onChange={(e) => set("exclusions", e.target.value.split("\n"))} /></Field>
          <div className="sm:col-span-2">
            <Field label="Internal notes" hint="Not shown to the client"><Textarea rows={2} value={p.notes} onChange={(e) => set("notes", e.target.value)} /></Field>
          </div>
        </fieldset>
      </Fold>

      {/* ---- Price (typed in) */}
      <Card className="p-6">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="mr-auto font-semibold">5. Price</h2>
          {saved && <Badge tone={STATUS_TONE[saved.status]}>{saved.number} · {STATUS_LABEL[saved.status]}</Badge>}
        </div>
        <p className="mb-4 mt-0.5 text-muted">
          Type the price for this client in rupees, for the whole group, including taxes. Split it into lines if that helps
          (Hotels, Cab, Activities…), then add your margin. The client sees only the final price and the price per person,
          never the lines or the margin.
        </p>
        <PriceLines lines={p.priceItems} onChange={setLines} readOnly={!!readOnly} disabled={locked} />
        <MarginInput margin={p.margin} onChange={(m) => set("margin", m)} disabled={locked} />
        <dl className="ml-auto mt-4 max-w-sm space-y-1.5 tabular-nums">
          {price.marginAmount > 0 && (
            <>
              <Row label="Price lines" value={inr(price.subtotal)} muted />
              <Row
                label={`Margin${p.margin.mode === "percent" ? ` (${p.margin.value}%)` : ""}`}
                value={`+ ${inr(price.marginAmount)}`}
                muted
              />
            </>
          )}
          <div className="flex items-baseline justify-between border-t border-border pt-2">
            <dt className="font-semibold">Final price</dt>
            <dd className="text-xl font-semibold">{inr(price.total)}</dd>
          </div>
          <Row label={`Per person (${plural(pax.total, "traveller")})`} value={inr(price.perPerson)} muted />
        </dl>
      </Card>

      {/* ---- PDF & share */}
      {saved && (
        <Card className="p-6">
          <h2 className="font-semibold">Send to the client</h2>
          <p className="mb-4 mt-0.5 text-muted">The PDF and link show the saved quote: days, hotels, inclusions and the final price only (never the price lines or notes).</p>
          <div className="flex flex-wrap items-center gap-2">
            {canShare ? (
              <Select value={pdfStyle} onChange={(e) => changeStyle(e.target.value as QuoteStyleKey)} disabled={pending} className="w-auto" aria-label="PDF style">
                {QUOTE_STYLE_KEYS.map((k) => <option key={k} value={k}>Style: {QUOTE_STYLES[k].label}</option>)}
              </Select>
            ) : (
              <span className="text-xs text-muted">Style: {QUOTE_STYLES[pdfStyle].label}</span>
            )}
            {pdfBlocked ? (
              <>
                <Button type="button" variant="ghost" disabled title={pdfBlocked}>Preview styles</Button>
                <Button type="button" variant="secondary" disabled title={pdfBlocked}>Open PDF</Button>
              </>
            ) : (
              <>
                <a href={`/print/itinerary/${saved.id}?style=${pdfStyle}`} target="_blank" rel="noopener" className={buttonClass("ghost")} title="See this quote in every PDF style and pick one">
                  Preview styles
                </a>
                <a href={`/print/itinerary/${saved.id}`} target="_blank" rel="noopener" className={buttonClass("secondary")}>Open PDF</a>
              </>
            )}
            {canShare && SHAREABLE.includes(saved.status) && (share.enabled || !pdfBlocked) && (
              share.enabled ? (
                <Button type="button" variant="danger" onClick={() => toggleShare(false)} disabled={pending}>Turn off share link</Button>
              ) : (
                <Button type="button" onClick={() => toggleShare(true)} disabled={pending}>Create share link</Button>
              )
            )}
            {canShare && saved.status === "lost" && <span className="text-xs text-muted">Lost quotes can&apos;t be shared.</span>}
          </div>
          {pdfBlocked && <p className="mt-3 text-sm font-medium text-amber-700">⚠ {pdfBlocked}</p>}
          {share.enabled && SHAREABLE.includes(saved.status) && shareUrl && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Input readOnly value={shareUrl} className="min-w-72 flex-1" onFocus={(e) => e.target.select()} aria-label="Share link" />
              <Button type="button" variant="secondary" onClick={() => navigator.clipboard?.writeText(shareUrl)}>Copy link</Button>
              <a href={`https://wa.me/?text=${encodeURIComponent(`Your trip quote ${saved.number}: ${shareUrl}`)}`} target="_blank" rel="noopener" className={buttonClass("secondary")}>WhatsApp</a>
            </div>
          )}
        </Card>
      )}

      {viewing && options.packages.some((x) => x.id === viewing) && (
        <PackagePreview
          pkg={options.packages.find((x) => x.id === viewing)!}
          options={options}
          initialTier={viewing === p.packageId ? p.tierKey : ""}
          canUse={!locked}
          onClose={closePreview}
          onUse={(tierKey) => { const id = viewing; setViewing(null); applyPackage(id, tierKey); }}
        />
      )}

      {leaveTo && (
        <LeavePopup
          status={leaveStatus} error={leaveError} pending={pending}
          onSave={saveAndLeave} onLeave={leaveWithoutSaving} onStay={() => setLeaveTo(null)}
        />
      )}

      {/* ---- Sticky price + save bar */}
      <div className="sticky bottom-0 z-10 rounded-lg border border-border bg-surface/95 px-5 py-3 shadow-lg backdrop-blur">
        {msg && <div className="mb-2"><Alert tone={msg.tone}>{msg.text}</Alert></div>}
        <div className="flex flex-wrap items-center gap-3">
          <div className="mr-auto min-w-0">
            {price.total > 0 ? (
              <p className="tabular-nums">
                <span className="text-xl font-semibold">{inr(price.total)}</span>
                <span className="ml-2 text-muted">{inr(price.perPerson)} per person · {plural(pax.total, "traveller")}</span>
              </p>
            ) : null}
            {!readOnly && (
              <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs" aria-label="Before saving the quote">
                {checks.map((c) => (
                  <li key={c.label} className={c.ok ? "text-emerald-700" : "font-medium text-amber-700"}>{c.ok ? "✓" : "⚠"} {c.label}</li>
                ))}
              </ul>
            )}
          </div>
          {!readOnly && (
            <>
              <Button type="button" variant="secondary" onClick={() => save("draft")} disabled={pending}>Save draft</Button>
              <Button type="button" onClick={() => save("quoted")} disabled={pending} title="Saves the quote with its price and lets you send the PDF / link">
                {pending ? "Saving…" : "Save quote"}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** "You have unsaved changes" popup shown when leaving the itinerary for another page of the app. */
function LeavePopup({ status, error, pending, onSave, onLeave, onStay }: {
  status: "draft" | "quoted"; error: string; pending: boolean; onSave: () => void; onLeave: () => void; onStay: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !pending) onStay(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onStay, pending]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => !pending && onStay()}>
      <div role="dialog" aria-modal="true" aria-labelledby="leave-title" className="w-full max-w-md rounded-lg bg-surface p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h2 id="leave-title" className="text-lg font-semibold">Save this itinerary before leaving?</h2>
        <p className="mt-1 text-muted">
          You have changes that are not saved yet. {status === "quoted"
            ? "Save them to the quote (the client's link and PDF will show them), or leave without saving."
            : "Save them as a draft so you can continue later, or leave without saving."}
        </p>
        {error && <div className="mt-3"><Alert>{error}</Alert></div>}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onStay} disabled={pending}>Stay here</Button>
          <Button type="button" variant="danger" onClick={onLeave} disabled={pending}>Leave without saving</Button>
          <Button type="button" onClick={onSave} disabled={pending} autoFocus>
            {pending ? "Saving…" : status === "quoted" ? "Save quote and leave" : "Save as draft and leave"}
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Collapsible section. `plain` = no card (used inside a day). The toggle stays usable on read-only quotes. */
function Fold({ title, summary, defaultOpen, plain, children }: { title: string; summary?: string; defaultOpen?: boolean; plain?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(!!defaultOpen);
  const head = (
    <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className={cx("flex w-full items-baseline gap-3 text-left", plain ? "py-1" : "px-6 py-4")}>
      <span className={plain ? "text-sm font-medium text-brand" : "font-semibold"}>{open ? "▾" : "▸"} {title}</span>
      {summary && <span className="min-w-0 flex-1 truncate text-sm text-muted">{summary}</span>}
    </button>
  );
  if (plain) return <div>{head}{open && <div className="mt-2">{children}</div>}</div>;
  return (
    <Card>
      {head}
      {open && <div className="border-t border-border px-6 py-5">{children}</div>}
    </Card>
  );
}

/** The typed-in price: one row per line (name + rupees), add / remove. Empty amount = NaN, refused on save. */
function PriceLines({ lines, onChange, readOnly, disabled }: { lines: PriceItem[]; onChange: (fn: (xs: PriceItem[]) => PriceItem[]) => void; readOnly: boolean; disabled: boolean }) {
  const edit = (key: string, patch: Partial<PriceItem>) => onChange((xs) => xs.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const used = new Set(lines.map((l) => l.label));
  const add = (label = "") => onChange((xs) => [...xs, { key: newKey(), label, amount: NaN }]);
  return (
    <fieldset disabled={disabled} className="space-y-2">
      <datalist id="price-line-names">{PRICE_LINE_SUGGESTIONS.map((x) => <option key={x} value={x} />)}</datalist>
      {lines.map((l) => (
        <div key={l.key} className="flex flex-wrap items-center gap-2">
          <Input
            value={l.label} onChange={(e) => edit(l.key, { label: e.target.value })} list="price-line-names"
            placeholder="e.g. Hotels" className="min-w-48 flex-1" aria-label="Price line" maxLength={120}
          />
          <span className="text-muted">₹</span>
          <Input
            value={Number.isFinite(l.amount) ? l.amount : ""} inputMode="decimal" placeholder="Amount" className="w-36 text-right tabular-nums" aria-label={`${l.label || "Line"} amount`}
            onChange={(e) => {
              const v = e.target.value.replace(/[,\s₹]/g, "");
              edit(l.key, { amount: v === "" ? NaN : Number(v) });
            }}
          />
          {!readOnly && <Button type="button" variant="ghost" onClick={() => onChange((xs) => xs.filter((x) => x.key !== l.key))}>Remove</Button>}
        </div>
      ))}
      {!readOnly && lines.length < MAX_PRICE_LINES && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button type="button" variant="secondary" onClick={() => add()}>Add price line</Button>
          {lines.length === 0 && (
            <>
              <span className="text-xs text-muted">or quick add:</span>
              {PRICE_LINE_SUGGESTIONS.slice(0, 4).filter((x) => !used.has(x)).map((x) => (
                <button key={x} type="button" className="text-sm text-brand hover:underline" onClick={() => add(x)}>{x}</button>
              ))}
            </>
          )}
        </div>
      )}
      {readOnly && lines.length === 0 && <p className="text-muted">No price entered.</p>}
    </fieldset>
  );
}

/** Margin on top of the price lines: % of the lines or a fixed ₹ amount. Empty box = 0. Internal only. */
function MarginInput({ margin, onChange, disabled }: { margin: Margin; onChange: (m: Margin) => void; disabled: boolean }) {
  const pct = margin.mode === "percent";
  // The box keeps its own text so "12." can be typed on the way to "12.5".
  const [text, setText] = useState(margin.value ? String(margin.value) : "");
  return (
    <fieldset disabled={disabled} className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
      <span className="min-w-48 flex-1 font-medium">Margin <span className="text-xs font-normal text-muted">(internal, added to the price)</span></span>
      <Select
        value={margin.mode} className="w-auto" aria-label="Margin type"
        onChange={(e) => onChange({ mode: e.target.value as MarginMode, value: margin.value })}
      >
        <option value="percent">%</option>
        <option value="amount">₹</option>
      </Select>
      <Input
        value={text} inputMode="decimal" placeholder="0" className="w-36 text-right tabular-nums"
        aria-label={pct ? "Margin percent" : "Margin amount"}
        onChange={(e) => {
          setText(e.target.value);
          const v = Number(e.target.value.replace(/[,\s₹%]/g, ""));
          onChange({ mode: margin.mode, value: Number.isFinite(v) && v > 0 ? v : 0 });
        }}
      />
      {pct && <span className="text-xs text-muted">rounded up to the rupee</span>}
    </fieldset>
  );
}

const TYPE_CITY = "__type";
/**
 * City dropdown with "+ Add a city (type the name)…": a typed name that matches a listed city picks it, else it becomes
 * "new:<name>" (the city is added to the destination when the quote is saved).
 */
function CityPicker({ value, onChange, cities, label, allowNone }: {
  value: string; onChange: (v: string) => void; cities: { id: string; name: string }[]; label: string; allowNone?: string;
}) {
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState("");
  const done = () => {
    const name = text.trim().replace(/\s+/g, " ");
    if (name.length < 2) return;
    const same = cities.find((c) => c.name.replace(/ \(new\)$/, "").toLowerCase() === name.toLowerCase());
    onChange(same ? same.id : newCityId(name));
    setTyping(false);
    setText("");
  };
  if (typing)
    return (
      <div className="flex gap-1">
        <Input
          value={text} onChange={(e) => setText(e.target.value)} placeholder="City name" maxLength={60} autoFocus aria-label={label}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); done(); } if (e.key === "Escape") setTyping(false); }}
        />
        <Button type="button" variant="secondary" onClick={done} disabled={text.trim().length < 2}>OK</Button>
        <Button type="button" variant="ghost" onClick={() => setTyping(false)} aria-label="Cancel">×</Button>
      </div>
    );
  return (
    <Select value={value} onChange={(e) => (e.target.value === TYPE_CITY ? setTyping(true) : onChange(e.target.value))} aria-label={label}>
      {allowNone !== undefined ? <option value="">{allowNone}</option> : !value && <option value="" disabled>Choose city…</option>}
      {cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      <option value={TYPE_CITY}>+ Add a city (type the name)…</option>
    </Select>
  );
}

/** Type an add-on that isn't listed (name + kind); saving the quote adds it to the destination's add-ons. */
function OwnAddOn({ onAdd }: { onAdd: (kind: TypedAddOnKind, name: string) => void }) {
  const [name, setName] = useState("");
  const [kind, setKind] = useState<TypedAddOnKind>("other");
  const add = () => {
    const v = name.trim().replace(/\s+/g, " ");
    if (v.length < 2) return;
    onAdd(kind, v);
    setName("");
  };
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <Input
          value={name} onChange={(e) => setName(e.target.value)} placeholder="Add your own, e.g. Snow boots and jackets" maxLength={120}
          className="min-w-56 flex-1" aria-label="Own add-on"
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
        />
        <Select value={kind} onChange={(e) => setKind(e.target.value as TypedAddOnKind)} className="w-auto" aria-label="Add-on type">
          {ADDON_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
        </Select>
        <Button type="button" variant="secondary" onClick={add} disabled={name.trim().length < 2}>Add</Button>
      </div>
      <p className="mt-1 text-xs text-muted">Saving the quote adds it to this destination&apos;s add-ons, so it can be ticked next time.</p>
    </div>
  );
}

/** Activities typed in for this day (not in master data): chips with remove + a box to add one. */
function OwnActivities({ items, onChange, readOnly }: { items: string[]; onChange: (xs: string[]) => void; readOnly: boolean }) {
  const [text, setText] = useState("");
  const add = () => {
    const v = text.trim();
    if (!v) return;
    if (!items.some((x) => x.toLowerCase() === v.toLowerCase())) onChange([...items, v]);
    setText("");
  };
  return (
    <div className="space-y-2">
      {items.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {items.map((x) => (
            <span key={x} className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-0.5 text-sm">
              {x}
              {!readOnly && <button type="button" className="text-muted hover:text-foreground" onClick={() => onChange(items.filter((y) => y !== x))} aria-label={`Remove ${x}`}>×</button>}
            </span>
          ))}
        </div>
      )}
      {!readOnly && items.length < 20 && (
        <div className="flex flex-wrap gap-2">
          <Input
            value={text} onChange={(e) => setText(e.target.value)} placeholder="Add your own activity, e.g. Sunset shikara ride" maxLength={120}
            className="min-w-56 flex-1" aria-label="Own activity"
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
          />
          <Button type="button" variant="secondary" onClick={add} disabled={!text.trim()}>Add activity</Button>
        </div>
      )}
    </div>
  );
}

function Row({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className={cx("flex items-baseline justify-between gap-4", muted && "text-muted")}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
