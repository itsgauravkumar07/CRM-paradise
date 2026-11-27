"use client";
import { useActionState, useMemo, useState } from "react";
import { savePackage } from "./actions";
import { Alert, Badge, Button, Card, Field, Input, Select, Textarea, cx } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { ActionForm } from "@/components/action-form";
import { PhotoField } from "@/components/photo-field";
import { ADDON_KINDS, MEAL_PLANS, type MealPlan } from "@/lib/master";
import {
  MAX_DAYS, MAX_TIERS, SUGGESTED_TIERS, packageDuration, packageIssues,
  type AddOnOpt, type CityOpt, type DayPlanOpt, type HotelOpt, type PackageDay, type PackageStay, type PackageStructure, type PackageTier,
} from "@/lib/package-shape";

export type PackageInfo = {
  id: string | null; name: string; description: string; coverImage: string; inclusions: string[]; exclusions: string[]; notes: string;
};

const newKey = () => `t${Math.random().toString(36).slice(2, 9)}`;

export function PackageEditor({ destinationId, destinationName, info, initial, options, readOnly }: {
  destinationId: string;
  destinationName: string;
  info: PackageInfo;
  initial: PackageStructure;
  options: { cities: CityOpt[]; dayPlans: DayPlanOpt[]; hotels: HotelOpt[]; addOns: AddOnOpt[] };
  readOnly?: boolean;
}) {
  const [state, action] = useActionState(savePackage.bind(null, destinationId, info.id), undefined);
  const [tiers, setTiers] = useState<PackageTier[]>(initial.tiers.length ? initial.tiers : [{ key: newKey(), name: "Standard" }]);
  const [days, setDays] = useState<PackageDay[]>(initial.days);
  const [addOnIds, setAddOnIds] = useState<string[]>(initial.addOnIds);
  const [pick, setPick] = useState("");

  const planMap = useMemo(() => new Map(options.dayPlans.map((d) => [d.id, d])), [options.dayPlans]);
  const hotelMap = useMemo(() => new Map(options.hotels.map((h) => [h.id, h])), [options.hotels]);
  const cityName = useMemo(() => new Map(options.cities.map((c) => [c.id, c.name])), [options.cities]);
  const structure: PackageStructure = { tiers, days, addOnIds };
  const issues = packageIssues(structure, planMap, hotelMap);
  const duration = packageDuration(days, planMap, cityName);
  const activePlans = options.dayPlans.filter((d) => d.active);

  // ---- day helpers
  const staysFor = (overnightCityId: string, prev?: PackageDay) => {
    const prevCity = prev && planMap.get(prev.dayPlanId)?.overnightCityId;
    return overnightCityId && prevCity === overnightCityId ? prev!.stays.map((s) => ({ ...s })) : [];
  };
  const addDay = () => {
    const plan = planMap.get(pick);
    if (!plan || days.length >= MAX_DAYS) return;
    setDays((ds) => [...ds, { dayPlanId: plan.id, stays: staysFor(plan.overnightCityId, ds[ds.length - 1]) }]);
  };
  const changePlan = (i: number, planId: string) =>
    setDays((ds) =>
      ds.map((d, j) => {
        if (j !== i) return d;
        const city = planMap.get(planId)?.overnightCityId ?? "";
        const keep = d.stays.filter((s) => hotelMap.get(s.hotelId)?.cityId === city);
        return { dayPlanId: planId, stays: keep.length ? keep : staysFor(city, ds[i - 1]) };
      }),
    );
  const move = (i: number, dir: -1 | 1) =>
    setDays((ds) => {
      const j = i + dir;
      if (j < 0 || j >= ds.length) return ds;
      const copy = [...ds];
      [copy[i], copy[j]] = [copy[j], copy[i]];
      return copy;
    });
  const removeDay = (i: number) => setDays((ds) => ds.filter((_, j) => j !== i));
  const setStay = (i: number, tierKey: string, patch: Partial<PackageStay> | null) =>
    setDays((ds) =>
      ds.map((d, j) => {
        if (j !== i) return d;
        const others = d.stays.filter((s) => s.tierKey !== tierKey);
        if (!patch) return { ...d, stays: others };
        const cur = d.stays.find((s) => s.tierKey === tierKey);
        const next = { tierKey, hotelId: "", roomType: "", mealPlan: "CP" as MealPlan, ...cur, ...patch };
        return { ...d, stays: [...others, next] };
      }),
    );
  const copyPrevious = (i: number) => setDays((ds) => ds.map((d, j) => (j === i ? { ...d, stays: ds[i - 1].stays.map((s) => ({ ...s })) } : d)));

  // ---- tier helpers
  const addTier = () => {
    if (tiers.length >= MAX_TIERS) return;
    const used = new Set(tiers.map((t) => t.name.toLowerCase()));
    const name = SUGGESTED_TIERS.find((n) => !used.has(n.toLowerCase())) ?? `Tier ${tiers.length + 1}`;
    setTiers((ts) => [...ts, { key: newKey(), name }]);
  };
  const removeTier = (key: string) => {
    setTiers((ts) => ts.filter((t) => t.key !== key));
    setDays((ds) => ds.map((d) => ({ ...d, stays: d.stays.filter((s) => s.tierKey !== key) })));
  };

  return (
    <ActionForm action={action} state={state} className="space-y-5">
      <input type="hidden" name="structure" value={JSON.stringify(structure)} />
      {state?.error && <Alert>{state.error}</Alert>}
      {state?.ok && <Alert tone="success">{state.message}</Alert>}

      <fieldset disabled={readOnly} className="space-y-5">
        {/* ---- Basics */}
        <Card className="p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Package name" required hint="As shown to clients, e.g. Kashmir Paradise 5N/6D">
              <Input name="name" defaultValue={info.name} required />
            </Field>
            <PhotoField label="Cover photo" name="coverImage" max={1} defaultValue={[info.coverImage]} disabled={readOnly}
              hint="Top of the quote PDF; empty = the destination's cover." />
            <div className="sm:col-span-2">
              <Field label="Overview for clients" hint="Opening paragraph of the itinerary PDF">
                <Textarea name="description" rows={3} defaultValue={info.description} />
              </Field>
            </div>
            <Field label="Inclusions" hint="One per line">
              <Textarea name="inclusions" rows={5} defaultValue={info.inclusions.join("\n")} placeholder={"Accommodation on twin sharing\nDaily breakfast and dinner\nAll transfers and sightseeing by private cab"} />
            </Field>
            <Field label="Exclusions" hint="One per line">
              <Textarea name="exclusions" rows={5} defaultValue={info.exclusions.join("\n")} placeholder={"Airfare\nPony rides and gondola tickets unless listed\nPersonal expenses"} />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Internal notes" hint="Not shown to clients"><Textarea name="notes" rows={2} defaultValue={info.notes} /></Field>
            </div>
          </div>
        </Card>

        {/* ---- Summary + tiers */}
        <Card className="p-6">
          <div className="flex flex-wrap items-start gap-4">
            <div className="mr-auto">
              <h2 className="font-semibold">{destinationName} · {duration.label}</h2>
              <p className="mt-0.5 text-muted">{duration.route || "Add days to see the route."}</p>
            </div>
            {issues.length === 0 ? <Badge tone="green">Ready to quote</Badge> : <Badge tone="amber">{issues.length} to fix</Badge>}
          </div>
          <div className="mt-4">
            <p className="mb-1.5 font-medium">Hotel tiers</p>
            <p className="mb-2 text-xs text-muted">Each tier is a hotel option the client can choose (e.g. Standard, Deluxe). Pick a hotel per night for every tier.</p>
            <div className="flex flex-wrap items-center gap-2">
              {tiers.map((t) => (
                <span key={t.key} className="inline-flex items-center gap-1 rounded-md border border-border bg-background/50 py-1 pl-1 pr-1">
                  <Input
                    value={t.name}
                    onChange={(e) => setTiers((ts) => ts.map((x) => (x.key === t.key ? { ...x, name: e.target.value } : x)))}
                    className="h-8 w-32"
                    aria-label="Tier name"
                    maxLength={30}
                  />
                  {tiers.length > 1 && (
                    <button type="button" onClick={() => removeTier(t.key)} className="px-1.5 text-muted hover:text-danger" aria-label={`Remove tier ${t.name}`}>✕</button>
                  )}
                </span>
              ))}
              {tiers.length < MAX_TIERS && <Button type="button" variant="secondary" onClick={addTier}>Add tier</Button>}
            </div>
          </div>
        </Card>

        {/* ---- Days */}
        <Card>
          <div className="px-5 pb-3 pt-5">
            <h2 className="font-semibold">Day by day</h2>
            <p className="mt-0.5 text-muted">Pick day plans in order. Nights in the same city as the night before copy its hotels.</p>
          </div>
          {days.length === 0 && <p className="border-t border-border px-5 py-6 text-muted">No days yet. Add the first day below.</p>}
          <ol>
            {days.map((d, i) => {
              const plan = planMap.get(d.dayPlanId);
              const night = plan?.overnightCityId ?? "";
              const prevNight = i > 0 ? planMap.get(days[i - 1].dayPlanId)?.overnightCityId : "";
              const cityHotels = options.hotels.filter((h) => h.cityId === night);
              return (
                <li key={i} className="border-t border-border px-5 py-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="w-14 shrink-0 font-semibold text-brand">Day {i + 1}</span>
                    <Select value={d.dayPlanId} onChange={(e) => changePlan(i, e.target.value)} className="w-auto min-w-64 flex-1" aria-label={`Day ${i + 1} plan`}>
                      {!plan && <option value={d.dayPlanId}>Missing day plan</option>}
                      {options.dayPlans.filter((p) => p.active || p.id === d.dayPlanId).map((p) => (
                        <option key={p.id} value={p.id}>{p.title}{p.active ? "" : " (inactive)"}</option>
                      ))}
                    </Select>
                    <span className="flex gap-1">
                      <Button type="button" variant="ghost" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">↑</Button>
                      <Button type="button" variant="ghost" onClick={() => move(i, 1)} disabled={i === days.length - 1} aria-label="Move down">↓</Button>
                      <Button type="button" variant="ghost" onClick={() => removeDay(i)} aria-label="Remove day">✕</Button>
                    </span>
                  </div>
                  {plan && (
                    <p className="ml-16 mt-1 text-xs text-muted">
                      {cityName.get(plan.cityId) ?? "?"} → {night ? `night in ${cityName.get(night) ?? "?"}` : "departure (no hotel)"}
                      {" · "}{plan.cab === "none" ? "no cab" : plan.cab === "route" ? "cab on route" : "full-day cab"}
                      {plan.activities ? ` · ${plan.activities} activit${plan.activities === 1 ? "y" : "ies"}` : ""}
                    </p>
                  )}
                  {night && (
                    <div className="ml-0 mt-3 space-y-2 sm:ml-16">
                      {cityHotels.length === 0 && <p className="text-sm text-danger">No hotels in {cityName.get(night)} yet. Add them under Master data → Hotels.</p>}
                      {tiers.map((t) => {
                        const s = d.stays.find((x) => x.tierKey === t.key);
                        const h = s ? hotelMap.get(s.hotelId) : undefined;
                        return (
                          <div key={t.key} className="grid grid-cols-1 gap-2 sm:grid-cols-[7rem_1fr_11rem_11rem] sm:items-center">
                            <span className="text-xs font-semibold uppercase tracking-wide text-muted">{t.name || "Tier"}</span>
                            <Select
                              value={s?.hotelId ?? ""}
                              onChange={(e) => {
                                const hotel = hotelMap.get(e.target.value);
                                setStay(i, t.key, hotel ? { hotelId: hotel.id, roomType: hotel.roomTypes.includes(s?.roomType ?? "") ? s!.roomType : hotel.roomTypes[0] ?? "" } : null);
                              }}
                              aria-label={`Day ${i + 1} ${t.name} hotel`}
                              className={cx(!s && "text-muted")}
                            >
                              <option value="">Choose hotel…</option>
                              {cityHotels.filter((x) => x.active || x.id === s?.hotelId).map((x) => (
                                <option key={x.id} value={x.id}>{x.name} · {x.category}{x.stars ? ` ${x.stars}★` : ""}{x.active ? "" : " (inactive)"}</option>
                              ))}
                            </Select>
                            <Select value={s?.roomType ?? ""} disabled={!h} onChange={(e) => setStay(i, t.key, { roomType: e.target.value })} aria-label="Room type">
                              {!h && <option value="">Room type</option>}
                              {h && !h.roomTypes.includes(s!.roomType) && <option value={s!.roomType}>{s!.roomType} (removed)</option>}
                              {h?.roomTypes.map((r) => <option key={r}>{r}</option>)}
                            </Select>
                            <Select value={s?.mealPlan ?? "CP"} disabled={!h} onChange={(e) => setStay(i, t.key, { mealPlan: e.target.value as MealPlan })} aria-label="Meal plan">
                              {MEAL_PLANS.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
                            </Select>
                          </div>
                        );
                      })}
                      {i > 0 && prevNight === night && (
                        <button type="button" onClick={() => copyPrevious(i)} className="text-xs text-brand hover:underline">Same hotels as the night before</button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          {days.length < MAX_DAYS && (
            <div className="flex flex-wrap items-center gap-2 border-t border-border bg-background/50 px-5 py-3">
              <Select value={pick} onChange={(e) => setPick(e.target.value)} className="w-auto min-w-64 flex-1" aria-label="Day plan to add">
                <option value="">{activePlans.length ? "Choose a day plan to add…" : "No day plans yet: add them under Master data → Day plans"}</option>
                {activePlans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} ({cityName.get(p.cityId) ?? "?"} → {p.overnightCityId ? cityName.get(p.overnightCityId) ?? "?" : "departure"})
                  </option>
                ))}
              </Select>
              <Button type="button" variant="secondary" onClick={addDay} disabled={!pick}>Add day {days.length + 1}</Button>
            </div>
          )}
        </Card>

        {/* ---- Add-ons */}
        <Card className="p-6">
          <h2 className="font-semibold">Optional add-ons</h2>
          <p className="mb-3 mt-0.5 text-muted">Offered with this package (visa, insurance…). The client can add them when the itinerary is built.</p>
          {options.addOns.length === 0 ? (
            <p className="text-muted">No add-ons for this destination yet.</p>
          ) : (
            <div className="grid gap-1 sm:grid-cols-2">
              {options.addOns.filter((a) => a.active || addOnIds.includes(a.id)).map((a) => (
                <label key={a.id} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={addOnIds.includes(a.id)}
                    onChange={(e) => setAddOnIds((ids) => (e.target.checked ? [...ids, a.id] : ids.filter((x) => x !== a.id)))}
                    className="accent-brand"
                  />
                  {a.name} <span className="text-xs text-muted">{ADDON_KINDS.find((k) => k.key === a.kind)?.label}</span>
                </label>
              ))}
            </div>
          )}
        </Card>
      </fieldset>

      {issues.length > 0 && (
        <Card className="border-amber-200 bg-amber-50/60 p-5">
          <p className="font-medium text-amber-800">Before this package can be quoted:</p>
          <ul className="mt-2 list-disc space-y-0.5 pl-5 text-amber-800">
            {issues.slice(0, 12).map((x, i) => <li key={i}>{x}</li>)}
            {issues.length > 12 && <li>…and {issues.length - 12} more</li>}
          </ul>
          <p className="mt-2 text-xs text-amber-700">You can save an unfinished package and complete it later.</p>
        </Card>
      )}

      {!readOnly && (
        <div className="sticky bottom-0 -mx-4 border-t border-border bg-background/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-lg sm:border">
          <SubmitButton>{info.id ? "Save package" : "Create package"}</SubmitButton>
        </div>
      )}
    </ActionForm>
  );
}
