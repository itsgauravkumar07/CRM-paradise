import "server-only";
import { MEAL_PLANS, addDays, dayString } from "@/lib/master";
import { getCompanySettings } from "@/lib/settings";
import type { CompanySettings } from "@/lib/company";
import { savedTotal } from "@/lib/pricing-types";
import { isPhotoLink } from "@/lib/zod-helpers";
import { resolveQuoteStyle, type QuoteStyleKey } from "@/lib/quote-styles";
import { Destination } from "@/models/Destination";
import { City } from "@/models/City";
import { Hotel } from "@/models/Hotel";
import { Activity } from "@/models/Activity";
import { AddOn } from "@/models/AddOn";
import { Vehicle } from "@/models/Vehicle";
import { CabRoute } from "@/models/CabRoute";
import { Package } from "@/models/Package";

/**
 * Everything a client may see about a quote. Deliberately has NO price lines or internal notes (not even supplier /
 * vehicle notes), only the total: the PDF and the public share link render only this.
 */
export type QuoteView = {
  style: QuoteStyleKey;
  company: CompanySettings;
  number: string;
  /** Shown as "v2" etc. when the quote was sent more than once. */
  version: number | null;
  title: string;
  clientName: string;
  destination: string;
  /** Big photo for the header: package cover, else destination cover, else first destination photo */
  cover: string | null;
  /** Destination photos (without the cover) */
  gallery: string[];
  issuedOn: string; // YYYY-MM-DD (when it was priced)
  validUntil: string | null;
  startDate: string;
  endDate: string;
  nights: number;
  days: {
    n: number; date: string; title: string; description: string; route: string;
    /** e.g. "Private Innova for the day", "Srinagar Airport → hotel by Innova"; "" = no cab */
    cab: string;
    stay: { name: string; detail: string; image: string | null } | null;
    activities: string[];
    /** Activity photos first, then the night's hotel */
    photos: string[];
  }[];
  stays: { city: string; nights: number; hotel: string; detail: string; images: string[] }[];
  pax: { adults: number; children: number; rooms: number };
  /** Meal plans of the nights, e.g. ["Breakfast", "Breakfast and dinner"] */
  meals: string[];
  /** Summary, e.g. "Innova" or "Swift Dzire, Innova" when the cab changes by day */
  vehicle: string | null;
  /** Cab details for the transport section: one entry per vehicle (and count) used, with the days it is used. */
  cabs: { name: string; count: number; seats: number; luggage: number | null; ac: boolean; image: string | null; days: number; dayNumbers: number[] }[];
  overview: string;
  inclusions: string[];
  exclusions: string[];
  addOns: string[];
  price: { total: number; perPerson: number } | null;
};

type Doc = {
  number: string; title?: string | null; client?: { name?: string | null } | null; destinationId: unknown; packageId?: unknown; startDate: Date;
  rooms: { adults?: number | null; childrenWithBed?: number | null; childrenNoBed?: number | null }[];
  cabMode?: string | null; vehicleId?: unknown; vehicleCount?: number | null;
  days: {
    title?: string | null; description?: string | null; cityId?: unknown; overnightCityId?: unknown; cab?: string | null; cabRouteId?: unknown;
    vehicleId?: unknown; vehicleCount?: number | null;
    stay?: { hotelId?: unknown; hotelName?: string | null; roomType?: string | null; mealPlan?: string | null } | null; activityIds: unknown[];
    customActivities?: string[] | null;
  }[];
  addOnIds: unknown[]; overview?: string | null; inclusions?: string[] | null; exclusions?: string[] | null;
  pricing?: unknown; pricedAt?: Date | null; version?: number | null; pdfStyle?: string | null;
};

const s = (v: unknown) => (v ? String(v) : "");
const https = isPhotoLink; // https links (or bundled demo photos)

/** `style` overrides the quote's saved style (print-page preview). */
export async function buildQuoteView(it: Doc, opts: { style?: string | null } = {}): Promise<QuoteView> {
  const ids = (xs: unknown[]) => [...new Set(xs.map(s).filter(Boolean))];
  const byDay = it.cabMode === "day";
  /** The vehicle and count a day's cab uses: its own in cab mode "day", else the trip's. */
  const cabOf = (d: Doc["days"][number]) =>
    byDay && d.vehicleId ? { id: s(d.vehicleId), count: Math.max(1, d.vehicleCount || 1) } : { id: s(it.vehicleId), count: Math.max(1, it.vehicleCount || 1) };
  const [company, dest, cities, hotels, acts, addOns, vehicles, routes, pkg] = await Promise.all([
    getCompanySettings(),
    Destination.findById(it.destinationId).select("name coverImage images").lean(),
    City.find({ _id: { $in: ids(it.days.flatMap((d) => [d.cityId, d.overnightCityId])) } }).select("name").lean(),
    Hotel.find({ _id: { $in: ids(it.days.map((d) => d.stay?.hotelId)) } }).select("name category stars images").lean(),
    Activity.find({ _id: { $in: ids(it.days.flatMap((d) => d.activityIds)) } }).select("name images").lean(),
    AddOn.find({ _id: { $in: ids(it.addOnIds) } }).select("name").lean(),
    Vehicle.find({ _id: { $in: ids(it.days.filter((d) => d.cab && d.cab !== "none").map((d) => cabOf(d).id)) } }).select("name capacity luggage ac image").lean(),
    CabRoute.find({ _id: { $in: ids(it.days.filter((d) => d.cab === "route").map((d) => d.cabRouteId)) } }).select("name").lean(),
    it.packageId ? Package.findById(it.packageId).select("coverImage").lean() : null,
  ]);
  const city = new Map(cities.map((c) => [String(c._id), c.name]));
  const hotel = new Map(hotels.map((h) => [String(h._id), h]));
  const act = new Map(acts.map((a) => [String(a._id), a]));
  const route = new Map(routes.map((r) => [String(r._id), r.name]));
  const start = it.startDate;
  const vehicle = new Map(vehicles.map((v) => [String(v._id), v]));
  const vName = (c: { id: string; count: number }) => {
    const v = vehicle.get(c.id);
    return v ? `${c.count > 1 ? `${c.count} × ` : ""}${v.name}` : "";
  };
  const hotelDetail = (h: { category?: string | null; stars?: number | null }, roomType?: string | null, meal?: string | null) =>
    [h.category, h.stars ? `${h.stars}★` : null, roomType, MEAL_PLANS.find((m) => m.key === meal)?.label.split(": ")[1]].filter(Boolean).join(" · ");

  const days = it.days.map((d, i) => {
    const n = i + 1;
    const night = s(d.overnightCityId);
    const h = d.stay?.hotelId ? hotel.get(s(d.stay.hotelId)) : undefined;
    let stay: QuoteView["days"][number]["stay"] = null;
    if (night && h) stay = { name: h.name, detail: hotelDetail(h, d.stay?.roomType, d.stay?.mealPlan), image: h.images.find(https) ?? null };
    else if (night && !d.stay?.hotelId && d.stay?.hotelName) // hotel typed in for this quote
      stay = { name: d.stay.hotelName, detail: hotelDetail({}, d.stay.roomType, d.stay.mealPlan), image: null };
    const from = city.get(s(d.cityId)) ?? "";
    const to = night ? city.get(night) ?? "" : "";
    const dayActs = d.activityIds.map((a) => act.get(s(a))).filter((a): a is NonNullable<typeof a> => !!a);
    const vn = vName(cabOf(d));
    let cab = "";
    if (vn && d.cab === "day") cab = `Private ${vn} for the day`;
    else if (vn && d.cab === "route") cab = `${route.get(s(d.cabRouteId)) ?? "Transfer"} by ${vn}`;
    return {
      n, date: dayString(addDays(start, i)), title: d.title ?? "", description: d.description ?? "",
      route: night && to !== from ? `${from} → ${to}` : from,
      cab,
      stay,
      activities: [...dayActs.map((a) => a.name), ...(d.customActivities ?? [])],
      photos: [...dayActs.map((a) => a.images.find(https)), stay?.image].filter(https).filter((u, j, xs) => xs.indexOf(u) === j).slice(0, 3),
    };
  });

  const stays: QuoteView["stays"] = [];
  for (const [i, d] of days.entries()) {
    if (!d.stay) continue;
    const c = d.route.split(" → ").pop() ?? "";
    const last = stays[stays.length - 1];
    if (last && last.hotel === d.stay.name && last.city === c && days[i - 1]?.stay?.name === d.stay.name) last.nights++;
    else {
      const h = it.days[i].stay?.hotelId ? hotel.get(s(it.days[i].stay!.hotelId)) : undefined;
      stays.push({ city: c, nights: 1, hotel: d.stay.name, detail: d.stay.detail, images: (h?.images ?? []).filter(https).slice(0, 3) });
    }
  }

  const destPhotos = [dest?.coverImage, ...(dest?.images ?? [])].filter(https);
  const cover = [pkg?.coverImage, ...destPhotos].find(https) ?? null;
  const total = savedTotal(it.pricing);
  const issued = it.pricedAt ?? new Date();
  const adults = it.rooms.reduce((t, r) => t + (r.adults ?? 0), 0);
  const children = it.rooms.reduce((t, r) => t + (r.childrenWithBed ?? 0) + (r.childrenNoBed ?? 0), 0);
  const cabs: QuoteView["cabs"] = [];
  for (const [i, d] of it.days.entries()) {
    if (!days[i].cab) continue;
    const c = cabOf(d);
    const v = vehicle.get(c.id)!;
    const same = cabs.find((x) => x.name === v.name && x.count === c.count);
    if (same) { same.days++; same.dayNumbers.push(i + 1); }
    else
      cabs.push({
        name: v.name, count: c.count, seats: v.capacity, luggage: v.luggage ?? null, ac: v.ac !== false,
        image: https(v.image) ? v.image! : null, days: 1, dayNumbers: [i + 1],
      });
  }
  return {
    style: resolveQuoteStyle(opts.style, it.pdfStyle, company.pdfStyle),
    company,
    number: it.number,
    version: it.version && it.version > 1 ? it.version : null,
    title: it.title || dest?.name || "Your trip",
    clientName: it.client?.name ?? "",
    destination: dest?.name ?? "",
    cover,
    gallery: [...new Set(destPhotos)].filter((u) => u !== cover).slice(0, 6),
    issuedOn: dayString(issued),
    validUntil: company.quoteValidityDays > 0 ? dayString(addDays(issued, company.quoteValidityDays)) : null,
    startDate: dayString(start),
    endDate: dayString(addDays(start, Math.max(it.days.length - 1, 0))),
    nights: days.filter((d) => it.days[d.n - 1].overnightCityId).length,
    days,
    stays,
    pax: { adults, children, rooms: it.rooms.length },
    meals: [
      ...new Set(
        it.days
          .filter((d) => d.overnightCityId && d.stay?.mealPlan)
          .map((d) => MEAL_PLANS.find((m) => m.key === d.stay!.mealPlan)?.label.split(": ")[1] ?? "")
          .filter(Boolean),
      ),
    ],
    vehicle: cabs.length ? [...new Set(cabs.map((c) => `${c.count > 1 ? `${c.count} × ` : ""}${c.name}`))].join(", ") : null,
    cabs,
    overview: it.overview ?? "",
    inclusions: it.inclusions ?? [],
    exclusions: it.exclusions ?? [],
    addOns: addOns.map((a) => a.name),
    price: total > 0 ? { total, perPerson: adults + children ? Math.round((total / (adults + children)) * 100) / 100 : 0 } : null,
  };
}
