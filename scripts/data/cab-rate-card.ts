// Demo vehicles (from the supplier sheet, Nov 2026). Seats exclude the driver and are assumptions.
// Prices are no longer stored: the salesperson types the price of each quote.

/** image: demo photo in public/demo-photos (only the Innovas have one). */
export const DEMO_VEHICLES: { name: string; capacity: number; image?: string }[] = [
  { name: "WagonR", capacity: 4 },
  { name: "Swift Dzire", capacity: 4 },
  { name: "Ertiga", capacity: 6 },
  { name: "Tata Sumo", capacity: 7 },
  { name: "Innova", capacity: 7, image: "/demo-photos/innova-crysta.jpg" },
  { name: "Innova Crysta", capacity: 7, image: "/demo-photos/innova-crysta.jpg" },
];
