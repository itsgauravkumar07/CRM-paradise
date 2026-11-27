// DEMO Kashmir pilot: invented hotels, activities and prices (not real suppliers), real-sounding itinerary text.
// Loaded by scripts/seed-kashmir.ts with demo: true; removed by `npm run demo:clear`.

export const DESTINATION = "Jammu and Kashmir";

type Rate = { roomType: string; cp: number; map: number };
export const HOTELS: { name: string; city: string; category: string; stars: number; rates: Rate[] }[] = [
  { name: "Dal View Houseboat (Demo)", city: "Srinagar", category: "Houseboat", stars: 4, rates: [{ roomType: "Deluxe Room", cp: 4500, map: 5500 }] },
  {
    name: "Srinagar Residency (Demo)", city: "Srinagar", category: "Standard", stars: 3,
    rates: [{ roomType: "Standard Room", cp: 3000, map: 3800 }, { roomType: "Deluxe Room", cp: 3800, map: 4600 }],
  },
  {
    name: "Srinagar Grand (Demo)", city: "Srinagar", category: "Deluxe", stars: 4,
    rates: [{ roomType: "Deluxe Room", cp: 5500, map: 6800 }, { roomType: "Suite", cp: 8500, map: 9800 }],
  },
  {
    name: "Gulmarg Snow Inn (Demo)", city: "Gulmarg", category: "Standard", stars: 3,
    rates: [{ roomType: "Standard Room", cp: 3500, map: 4500 }, { roomType: "Deluxe Room", cp: 4300, map: 5300 }],
  },
  { name: "Gulmarg Pines Resort (Demo)", city: "Gulmarg", category: "Deluxe", stars: 4, rates: [{ roomType: "Deluxe Room", cp: 6500, map: 8000 }] },
  {
    name: "Pahalgam River Lodge (Demo)", city: "Pahalgam", category: "Standard", stars: 3,
    rates: [{ roomType: "Standard Room", cp: 3200, map: 4000 }, { roomType: "Deluxe Room", cp: 4000, map: 4800 }],
  },
  { name: "Pahalgam Valley Resort (Demo)", city: "Pahalgam", category: "Deluxe", stars: 4, rates: [{ roomType: "Deluxe Room", cp: 6000, map: 7400 }] },
];

export const ACTIVITIES: {
  key: string; name: string; city: string; category: string; duration: string; description: string;
  childMaxAge?: number; groupMaxPax?: number; adult?: number; child?: number; perBooking?: number;
}[] = [
  { key: "shikara", name: "Shikara ride on Dal Lake (Demo)", city: "Srinagar", category: "Water activity", duration: "1 hour", groupMaxPax: 4, perBooking: 800,
    description: "A gentle ride in a traditional shikara past floating gardens and the lake's markets." },
  { key: "gardens", name: "Mughal Gardens entry (Demo)", city: "Srinagar", category: "Entry ticket", duration: "3 hours", childMaxAge: 11, adult: 50, child: 25,
    description: "Entry to Nishat Bagh, Shalimar Bagh and Chashme Shahi." },
  { key: "gondola1", name: "Gulmarg Gondola Phase 1 (Demo)", city: "Gulmarg", category: "Adventure", duration: "1–2 hours", adult: 900,
    description: "Cable car ride to Kongdoori meadow with views over the Gulmarg bowl." },
  { key: "gondola2", name: "Gulmarg Gondola Phase 2 (Demo)", city: "Gulmarg", category: "Adventure", duration: "2 hours", adult: 1100,
    description: "Continues from Kongdoori to Apharwat peak (weather permitting)." },
  { key: "baisaran", name: "Baisaran pony ride (Demo)", city: "Pahalgam", category: "Adventure", duration: "3 hours", adult: 1500,
    description: "Pony ride up to the Baisaran meadow, known as Mini Switzerland." },
  { key: "thajiwas", name: "Thajiwas Glacier pony ride (Demo)", city: "Sonmarg", category: "Snow activity", duration: "3 hours", adult: 1400,
    description: "Pony ride from Sonmarg to the Thajiwas glacier." },
];

export const ROUTES = [
  { key: "pickup", name: "Srinagar Airport → Srinagar hotel", kind: "transfer", from: "Srinagar", to: "Srinagar", km: 15, hours: 1 },
  { key: "drop", name: "Srinagar hotel → Srinagar Airport", kind: "transfer", from: "Srinagar", to: "Srinagar", km: 15, hours: 1 },
];
/** Demo route price as a share of each vehicle's per-day rate. */
export const ROUTE_PRICE_SHARE = 0.4;

export const DAY_PLANS: {
  key: string; title: string; city: string; overnight: string | null; cab: "none" | "day" | "route"; route?: string; activities: string[]; description: string;
}[] = [
  { key: "arrive", title: "Arrival in Srinagar and Shikara ride", city: "Srinagar", overnight: "Srinagar", cab: "day", activities: ["shikara"],
    description: "Arrive at Srinagar airport, where our driver meets you and takes you to your hotel. In the evening, enjoy a shikara ride on Dal Lake as the sun sets over the Zabarwan hills." },
  { key: "local", title: "Srinagar local sightseeing", city: "Srinagar", overnight: "Srinagar", cab: "day", activities: ["gardens"],
    description: "Visit the Mughal Gardens (Nishat Bagh, Shalimar Bagh and Chashme Shahi), then the Shankaracharya temple viewpoint. Free evening at the Boulevard Road markets." },
  { key: "toGulmarg", title: "Srinagar to Gulmarg", city: "Srinagar", overnight: "Gulmarg", cab: "day", activities: ["gondola1"],
    description: "Drive to Gulmarg (about 2 hours), the meadow of flowers. Ride the Gondola to Kongdoori and enjoy the snow views. Overnight in Gulmarg." },
  { key: "toPahalgam", title: "Gulmarg to Pahalgam", city: "Gulmarg", overnight: "Pahalgam", cab: "day", activities: [],
    description: "Drive to Pahalgam via saffron fields and the Awantipora ruins. Evening walk along the Lidder river. Overnight in Pahalgam." },
  { key: "pahalgam", title: "Pahalgam sightseeing", city: "Pahalgam", overnight: "Pahalgam", cab: "day", activities: ["baisaran"],
    description: "Explore Betaab Valley, Aru Valley and Chandanwari. Optional pony ride to the Baisaran meadow." },
  { key: "toSrinagar", title: "Pahalgam to Srinagar", city: "Pahalgam", overnight: "Srinagar", cab: "day", activities: [],
    description: "Return to Srinagar. Afternoon free for shopping for pashmina, papier-mâché and dry fruits." },
  { key: "sonmarg", title: "Sonmarg day trip", city: "Srinagar", overnight: "Srinagar", cab: "day", activities: ["thajiwas"],
    description: "Day trip to Sonmarg, the meadow of gold, along the Sindh river. Optional pony ride to the Thajiwas glacier. Return to Srinagar." },
  { key: "gulmargTrip", title: "Gulmarg day trip", city: "Srinagar", overnight: "Srinagar", cab: "day", activities: ["gondola1"],
    description: "Day trip to Gulmarg with a Gondola ride to Kongdoori. Return to Srinagar in the evening." },
  { key: "depart", title: "Departure from Srinagar", city: "Srinagar", overnight: null, cab: "route", route: "drop", activities: [],
    description: "After breakfast, check out and transfer to Srinagar airport for your onward journey." },
];

export const ADDON = {
  name: "Kashmir travel insurance (Demo)", kind: "insurance", basis: "person", adult: 450, child: 300,
  description: "Travel insurance covering medical emergencies and trip cancellation for the duration of the tour.",
};

type Stay = { hotel: string; roomType: string; mealPlan: "CP" | "MAP" };
export const PACKAGES: {
  name: string; description: string; inclusions: string[]; exclusions: string[];
  days: { plan: string; standard?: Stay; deluxe?: Stay }[];
}[] = [
  {
    name: "Kashmir Paradise 5N/6D",
    description: "Srinagar, Gulmarg and Pahalgam in one relaxed trip: houseboats, meadows, gondola rides and river valleys.",
    inclusions: ["Accommodation on twin sharing", "Daily breakfast and dinner", "All transfers and sightseeing by private cab", "Shikara ride on Dal Lake"],
    exclusions: ["Airfare", "Gondola tickets and pony rides unless listed", "Personal expenses and tips"],
    days: [
      { plan: "arrive", standard: { hotel: "Srinagar Residency (Demo)", roomType: "Standard Room", mealPlan: "MAP" }, deluxe: { hotel: "Dal View Houseboat (Demo)", roomType: "Deluxe Room", mealPlan: "MAP" } },
      { plan: "toGulmarg", standard: { hotel: "Gulmarg Snow Inn (Demo)", roomType: "Standard Room", mealPlan: "MAP" }, deluxe: { hotel: "Gulmarg Pines Resort (Demo)", roomType: "Deluxe Room", mealPlan: "MAP" } },
      { plan: "toPahalgam", standard: { hotel: "Pahalgam River Lodge (Demo)", roomType: "Standard Room", mealPlan: "MAP" }, deluxe: { hotel: "Pahalgam Valley Resort (Demo)", roomType: "Deluxe Room", mealPlan: "MAP" } },
      { plan: "pahalgam", standard: { hotel: "Pahalgam River Lodge (Demo)", roomType: "Standard Room", mealPlan: "MAP" }, deluxe: { hotel: "Pahalgam Valley Resort (Demo)", roomType: "Deluxe Room", mealPlan: "MAP" } },
      { plan: "toSrinagar", standard: { hotel: "Srinagar Residency (Demo)", roomType: "Standard Room", mealPlan: "MAP" }, deluxe: { hotel: "Srinagar Grand (Demo)", roomType: "Deluxe Room", mealPlan: "MAP" } },
      { plan: "depart" },
    ],
  },
  {
    name: "Srinagar Getaway 3N/4D",
    description: "A short break based in Srinagar with day trips to Gulmarg and Sonmarg.",
    inclusions: ["Accommodation on twin sharing", "Daily breakfast", "All transfers and sightseeing by private cab", "Shikara ride on Dal Lake"],
    exclusions: ["Airfare", "Lunch and dinner", "Gondola tickets and pony rides", "Personal expenses and tips"],
    days: [
      { plan: "arrive", standard: { hotel: "Srinagar Residency (Demo)", roomType: "Standard Room", mealPlan: "CP" }, deluxe: { hotel: "Dal View Houseboat (Demo)", roomType: "Deluxe Room", mealPlan: "CP" } },
      { plan: "gulmargTrip", standard: { hotel: "Srinagar Residency (Demo)", roomType: "Standard Room", mealPlan: "CP" }, deluxe: { hotel: "Srinagar Grand (Demo)", roomType: "Deluxe Room", mealPlan: "CP" } },
      { plan: "sonmarg", standard: { hotel: "Srinagar Residency (Demo)", roomType: "Standard Room", mealPlan: "CP" }, deluxe: { hotel: "Srinagar Grand (Demo)", roomType: "Deluxe Room", mealPlan: "CP" } },
      { plan: "depart" },
    ],
  },
];

// ---- Demo photos: files in public/demo-photos/ (from Wikimedia Commons, free licences; sources in its README).
// Served by the app itself. Hotels are invented, so they get generic room / scenery photos.
const f = (name: string) => `/demo-photos/${name}.jpg`;
const P = {
  dal: f("dal-lake"), shikara: f("shikara"), srinagar: f("srinagar"), houseboat: f("houseboat"), shalimar: f("shalimar"),
  shalimar2: f("shalimar-2"), gulmarg: f("gulmarg"), gulmarg2: f("gulmarg-2"), gulmarg3: f("gulmarg-3"), gondola: f("gondola"),
  gondola2: f("gondola-2"), pahalgam: f("pahalgam"), pahalgam2: f("pahalgam-2"), sonamarg: f("sonamarg"), thajiwas: f("thajiwas"),
  room: f("hotel-room"), room2: f("hotel-room-2"),
};
export const DEMO_PHOTOS = {
  destination: { cover: P.dal, images: [P.srinagar, P.gulmarg, P.pahalgam, P.sonamarg, P.shalimar, P.gulmarg3] },
  hotels: {
    "Dal View Houseboat (Demo)": [P.houseboat, P.shikara, P.room],
    "Srinagar Residency (Demo)": [P.room, P.srinagar],
    "Srinagar Grand (Demo)": [P.room2, P.dal, P.room],
    "Gulmarg Snow Inn (Demo)": [P.room, P.gulmarg2],
    "Gulmarg Pines Resort (Demo)": [P.gulmarg2, P.room2, P.gulmarg],
    "Pahalgam River Lodge (Demo)": [P.room2, P.pahalgam2],
    "Pahalgam Valley Resort (Demo)": [P.pahalgam, P.room, P.pahalgam2],
  } as Record<string, string[]>,
  activities: {
    shikara: [P.shikara], gardens: [P.shalimar2], gondola1: [P.gondola], gondola2: [P.gondola2], baisaran: [P.pahalgam2], thajiwas: [P.thajiwas],
  } as Record<string, string[]>,
  packages: { "Kashmir Paradise 5N/6D": P.gulmarg3, "Srinagar Getaway 3N/4D": P.dal } as Record<string, string>,
};
