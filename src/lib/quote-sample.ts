import "server-only";
import { existsSync } from "node:fs";
import path from "node:path";
import { addDays, dayString, todayUTC } from "@/lib/master";
import { getCompanySettings } from "@/lib/settings";
import { resolveQuoteStyle } from "@/lib/quote-styles";
import type { QuoteView } from "@/lib/quote-view";

/**
 * A made-up quote used only to show what each PDF style looks like (Settings → Company, and the quote's style picker).
 * Uses the real company settings (logo, contact, bank, terms) and the bundled demo photos when they are still there
 * (they go with the demo data before go-live; the sample then simply has no photos).
 */
const photo = (name: string) => {
  const u = `/demo-photos/${name}.jpg`;
  return existsSync(path.join(process.cwd(), "public", u)) ? u : null;
};
const photos = (...names: string[]) => names.map(photo).filter((x): x is string => !!x);

export async function sampleQuoteView(style: string | null): Promise<QuoteView> {
  const company = await getCompanySettings();
  const start = addDays(todayUTC(), 30);
  const day = (i: number) => dayString(addDays(start, i));
  const houseboat = { name: "Sample Houseboat", detail: "Deluxe room · Breakfast and dinner", image: photo("houseboat") };
  const hotel = { name: "Sample Hill Resort", detail: "Super deluxe room · Breakfast and dinner", image: photo("hotel-room") };
  const lodge = { name: "Sample River Lodge", detail: "Deluxe room · Breakfast and dinner", image: photo("hotel-room-2") };
  const cover = photo("dal-lake");

  return {
    style: resolveQuoteStyle(style, null, company.pdfStyle),
    company,
    number: "PY-SAMPLE-0001",
    version: null,
    title: "Kashmir holiday (sample)",
    clientName: "Sample client",
    destination: "Kashmir",
    cover,
    gallery: photos("gulmarg", "pahalgam", "shikara", "sonamarg", "shalimar"),
    issuedOn: dayString(todayUTC()),
    validUntil: company.quoteValidityDays > 0 ? dayString(addDays(todayUTC(), company.quoteValidityDays)) : null,
    startDate: day(0),
    endDate: day(4),
    nights: 4,
    days: [
      {
        n: 1, date: day(0), title: "Arrival in Srinagar", route: "Srinagar",
        description: "Pickup at Srinagar airport and transfer to your houseboat on Dal Lake. Evening shikara ride on the lake.",
        cab: "Srinagar Airport → houseboat by Innova", stay: houseboat, activities: ["Shikara ride"],
        photos: photos("shikara", "houseboat"),
      },
      {
        n: 2, date: day(1), title: "Srinagar to Gulmarg", route: "Srinagar → Gulmarg",
        description: "Drive to Gulmarg, the meadow of flowers. Ride the Gondola cable car for views of the Himalaya.",
        cab: "Private Innova for the day", stay: hotel, activities: ["Gulmarg Gondola (phase 1)"],
        photos: photos("gondola", "gulmarg-2"),
      },
      {
        n: 3, date: day(2), title: "Gulmarg to Pahalgam", route: "Gulmarg → Pahalgam",
        description: "Drive to Pahalgam through saffron fields, with a stop at the Awantipora ruins on the way.",
        cab: "Private Innova for the day", stay: lodge, activities: [],
        photos: photos("pahalgam"),
      },
      {
        n: 4, date: day(3), title: "Pahalgam sightseeing", route: "Pahalgam → Srinagar",
        description: "Visit Betaab Valley and Aru Valley, then return to Srinagar and the Mughal gardens.",
        cab: "Private Innova for the day", stay: houseboat, activities: ["Betaab & Aru Valley tour", "Shalimar Bagh"],
        photos: photos("pahalgam-2", "shalimar"),
      },
      {
        n: 5, date: day(4), title: "Departure", route: "Srinagar",
        description: "Breakfast, then transfer to Srinagar airport for your flight home.",
        cab: "Houseboat → Srinagar Airport by Innova", stay: null, activities: [],
        photos: photos("srinagar"),
      },
    ],
    stays: [
      { city: "Srinagar", nights: 1, hotel: houseboat.name, detail: houseboat.detail, images: photos("houseboat") },
      { city: "Gulmarg", nights: 1, hotel: hotel.name, detail: hotel.detail, images: photos("hotel-room") },
      { city: "Pahalgam", nights: 1, hotel: lodge.name, detail: lodge.detail, images: photos("hotel-room-2") },
      { city: "Srinagar", nights: 1, hotel: houseboat.name, detail: houseboat.detail, images: photos("houseboat") },
    ],
    pax: { adults: 2, children: 1, rooms: 1 },
    meals: ["breakfast + dinner"],
    vehicle: "Innova",
    cabs: [{ name: "Innova Crysta", count: 1, seats: 7, luggage: 4, ac: true, image: photo("innova-crysta"), days: 5, dayNumbers: [1, 2, 3, 4, 5] }],
    overview: "A relaxed 4-night Kashmir holiday: a night on a Dal Lake houseboat, the Gulmarg Gondola, Pahalgam's valleys and Srinagar's Mughal gardens.",
    inclusions: ["4 nights' stay as listed", "Daily breakfast and dinner", "Private Innova for all transfers and sightseeing", "Shikara ride on Dal Lake"],
    exclusions: ["Flights", "Gondola and pony rides unless listed", "Lunch and personal expenses"],
    addOns: ["Travel insurance"],
    price: { total: 58500, perPerson: 19500 },
  };
}
