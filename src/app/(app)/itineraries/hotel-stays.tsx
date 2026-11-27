"use client";
import { Button, Input, Select } from "@/components/ui";
import { HOTEL_CATEGORIES, MEAL_PLANS, type MealPlan } from "@/lib/master";
import type { HotelOpt } from "@/lib/package-shape";
import type { ItineraryDay, Stay } from "@/lib/pricing-types";

/** Hotel select value for a hotel typed in for this quote. */
const OWN_HOTEL = "__own";
const mealLabel = (m: string) => MEAL_PLANS.find((x) => x.key === m)?.label ?? m;

/** One night's hotel: saved hotel (or "+ Add a hotel" typed in), room type, meal plan. */
export function HotelPicker({ stay, cityId, cityLabel, hotels, onChange }: {
  stay: Stay | null;
  cityId: string;
  /** City name for the "added to the hotel list of …" note */
  cityLabel: string;
  hotels: HotelOpt[];
  onChange: (stay: Stay | null) => void;
}) {
  const own = !!stay && !stay.hotelId;
  const h = stay?.hotelId ? hotels.find((x) => x.id === stay.hotelId) : undefined;
  return (
    <div>
      <div className="grid gap-2 sm:grid-cols-[1fr_11rem_11rem]">
        <Select
          value={own ? OWN_HOTEL : stay?.hotelId ?? ""}
          onChange={(e) => {
            const v = e.target.value;
            if (v === OWN_HOTEL) return onChange({ hotelId: "", hotelName: "", hotelCategory: "Standard", roomType: "", mealPlan: stay?.mealPlan ?? "CP" });
            const nh = hotels.find((x) => x.id === v);
            onChange(nh ? { hotelId: nh.id, hotelName: "", roomType: nh.roomTypes.includes(stay?.roomType ?? "") ? stay!.roomType : nh.roomTypes[0] ?? "", mealPlan: stay?.mealPlan ?? "CP" } : null);
          }}
          aria-label="Hotel"
        >
          <option value="">Choose hotel…</option>
          {hotels.filter((x) => x.cityId === cityId && (x.active || x.id === stay?.hotelId)).map((x) => (
            <option key={x.id} value={x.id}>{x.name} · {x.category}{x.stars ? ` ${x.stars}★` : ""}</option>
          ))}
          <option value={OWN_HOTEL}>+ Add a hotel (type the name)…</option>
        </Select>
        {own ? (
          <Input value={stay!.roomType} onChange={(e) => onChange({ ...stay!, roomType: e.target.value })} placeholder="Room type (optional)" maxLength={80} aria-label="Room type" />
        ) : (
          <Select value={stay?.roomType ?? ""} disabled={!h} onChange={(e) => stay && onChange({ ...stay, roomType: e.target.value })} aria-label="Room type">
            {!h && <option value="">Room type</option>}
            {h?.roomTypes.map((r) => <option key={r}>{r}</option>)}
          </Select>
        )}
        <Select value={stay?.mealPlan ?? "CP"} disabled={!stay} onChange={(e) => stay && onChange({ ...stay, mealPlan: e.target.value as MealPlan })} aria-label="Meal plan">
          {MEAL_PLANS.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
        </Select>
      </div>
      {own && (
        <>
          <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_11rem]">
            <Input
              value={stay!.hotelName ?? ""} onChange={(e) => onChange({ ...stay!, hotelName: e.target.value })}
              placeholder="Hotel name, e.g. Hotel Snow Land" maxLength={120} aria-label="Hotel name" autoFocus
            />
            <Select value={stay!.hotelCategory ?? "Standard"} onChange={(e) => onChange({ ...stay!, hotelCategory: e.target.value })} aria-label="Hotel category">
              {HOTEL_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </Select>
          </div>
          <p className="mt-1 text-xs text-muted">Saving the quote adds this hotel to the hotel list of {cityLabel.replace(/ \(new\)$/, "") || "this city"}, so it can be picked next time.</p>
        </>
      )}
    </div>
  );
}

/** Night number (1-based) of each day; 0 = no night (departure day). */
export function nightNumbers(days: ItineraryDay[]): number[] {
  let n = 0;
  return days.map((d) => (d.overnightCityId ? ++n : 0));
}

type StayGroup = { cityId: string; days: number[]; nights: number[] };

/** Consecutive nights in the same city = one stay (Srinagar nights 1–3, Pahalgam nights 4–5…). */
export function stayGroups(days: ItineraryDay[]): StayGroup[] {
  const nights = nightNumbers(days);
  const groups: StayGroup[] = [];
  days.forEach((d, i) => {
    if (!d.overnightCityId) return;
    const last = groups[groups.length - 1];
    if (last && last.cityId === d.overnightCityId && last.days[last.days.length - 1] === i - 1) {
      last.days.push(i);
      last.nights.push(nights[i]);
    } else groups.push({ cityId: d.overnightCityId, days: [i], nights: [nights[i]] });
  });
  return groups;
}

const stayKey = (s: Stay | null) =>
  !s ? "" : `${s.hotelId}|${s.hotelId ? "" : (s.hotelName ?? "").trim().toLowerCase()}|${s.hotelId ? "" : s.hotelCategory ?? ""}|${s.roomType}|${s.mealPlan}`;

/**
 * "Hotels" box above the days: one row per stay (consecutive nights in one city). Picking a hotel there fills every
 * night of that stay; a single night can still be changed under its day, and the stay then shows as mixed.
 */
export function HotelStays({ days, hotels, cityName, hotelName, onSetStay, disabled }: {
  days: ItineraryDay[];
  hotels: HotelOpt[];
  cityName: (id: string) => string;
  /** Display name of a stay's hotel (saved or typed) */
  hotelName: (s: Stay) => string;
  /** Sets the stay of these day indexes */
  onSetStay: (dayIdx: number[], stay: Stay | null) => void;
  disabled?: boolean;
}) {
  const groups = stayGroups(days);
  if (!groups.length) return null;
  return (
    <div className="border-t border-border px-5 py-4">
      <p className="font-medium">Hotels</p>
      <p className="mb-3 text-sm text-muted">One hotel per stay fills every night of it. To change a single night, open that day below.</p>
      <fieldset disabled={disabled} className="space-y-4">
        {groups.map((g) => {
          const stays = g.days.map((i) => days[i].stay);
          const mixed = new Set(stays.map(stayKey)).size > 1;
          const first = stays.find((s) => !!s && (s.hotelId || s.hotelName?.trim()));
          const nightsLabel = g.nights.length === 1 ? `Night ${g.nights[0]}` : `Nights ${g.nights[0]}–${g.nights[g.nights.length - 1]}`;
          const city = cityName(g.cityId);
          return (
            <div key={g.days[0]} className="grid gap-2 lg:grid-cols-[13rem_1fr]">
              <div className="pt-1.5">
                <span className="font-medium">{city}</span>
                <span className="block text-xs text-muted">{nightsLabel} · {g.nights.length} {g.nights.length === 1 ? "night" : "nights"}</span>
              </div>
              <div>
                {mixed ? (
                  <div className="space-y-2">
                    <ul className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm">
                      <li className="mb-1 font-medium text-amber-800">Different hotels on these nights</li>
                      {g.days.map((i, k) => {
                        const s = days[i].stay;
                        return (
                          <li key={i} className="text-muted">
                            Night {g.nights[k]}: {s && (s.hotelId || s.hotelName?.trim()) ? `${hotelName(s)}${s.roomType ? ` – ${s.roomType}` : ""}, ${mealLabel(s.mealPlan)}` : <span className="text-amber-700">no hotel</span>}
                          </li>
                        );
                      })}
                    </ul>
                    <div className="flex flex-wrap items-center gap-2">
                      {first && (
                        <Button type="button" variant="secondary" onClick={() => onSetStay(g.days, { ...first })}>
                          Use {hotelName(first)} for all {g.nights.length} nights
                        </Button>
                      )}
                      <span className="text-sm text-muted">or pick one hotel for all of them:</span>
                    </div>
                    <HotelPicker stay={null} cityId={g.cityId} cityLabel={city} hotels={hotels} onChange={(s) => s && onSetStay(g.days, s)} />
                  </div>
                ) : (
                  <HotelPicker stay={stays[0]} cityId={g.cityId} cityLabel={city} hotels={hotels} onChange={(s) => onSetStay(g.days, s)} />
                )}
              </div>
            </div>
          );
        })}
      </fieldset>
    </div>
  );
}
