// Destinations as listed on paradiseyatra.com (India + International package pages and sitemap),
// with main cities/stops. Cities are a starting point; edit them in Master data.

export type SeedDestination = {
  name: string;
  type: "domestic" | "international";
  country: string;
  currency: string;
  cities: { name: string; codes?: string }[];
};

export const DESTINATIONS: SeedDestination[] = [
  // ---- Domestic (10)
  {
    name: "Andaman and Nicobar Islands", type: "domestic", country: "India", currency: "INR",
    cities: [{ name: "Port Blair", codes: "IXZ" }, { name: "Havelock (Swaraj Dweep)" }, { name: "Neil (Shaheed Dweep)" }],
  },
  {
    name: "Sikkim", type: "domestic", country: "India", currency: "INR",
    cities: [{ name: "Gangtok" }, { name: "Pelling" }, { name: "Lachung" }, { name: "Lachen" }, { name: "Darjeeling" }, { name: "Bagdogra", codes: "IXB / NJP" }],
  },
  {
    name: "Himachal Pradesh", type: "domestic", country: "India", currency: "INR",
    cities: [{ name: "Shimla" }, { name: "Manali" }, { name: "Kullu" }, { name: "Kasol" }, { name: "Chandigarh", codes: "IXC" }],
  },
  {
    name: "Jammu and Kashmir", type: "domestic", country: "India", currency: "INR",
    cities: [{ name: "Srinagar", codes: "SXR" }, { name: "Gulmarg" }, { name: "Sonmarg" }, { name: "Pahalgam" }, { name: "Jammu", codes: "IXJ / JAT" }],
  },
  {
    name: "Kerala", type: "domestic", country: "India", currency: "INR",
    cities: [{ name: "Kochi", codes: "COK" }, { name: "Munnar" }, { name: "Thekkady" }, { name: "Alleppey" }],
  },
  {
    name: "Ladakh", type: "domestic", country: "India", currency: "INR",
    cities: [{ name: "Leh", codes: "IXL" }, { name: "Nubra Valley" }, { name: "Pangong Lake" }],
  },
  {
    name: "Goa", type: "domestic", country: "India", currency: "INR",
    cities: [{ name: "North Goa", codes: "GOI / GOX" }, { name: "South Goa" }],
  },
  {
    name: "Rajasthan", type: "domestic", country: "India", currency: "INR",
    cities: [{ name: "Jaipur", codes: "JAI" }, { name: "Udaipur", codes: "UDR" }, { name: "Jodhpur", codes: "JDH" }, { name: "Jaisalmer" }],
  },
  {
    name: "Tamil Nadu", type: "domestic", country: "India", currency: "INR",
    cities: [{ name: "Chennai", codes: "MAA" }, { name: "Mahabalipuram" }, { name: "Pondicherry" }],
  },
  {
    name: "Uttarakhand", type: "domestic", country: "India", currency: "INR",
    cities: [{ name: "Rishikesh" }, { name: "Haridwar" }, { name: "Dehradun", codes: "DED" }, { name: "Kedarnath" }, { name: "Badrinath" }],
  },

  // ---- International (8)
  {
    name: "Thailand", type: "international", country: "Thailand", currency: "THB",
    cities: [{ name: "Bangkok", codes: "BKK" }, { name: "Pattaya" }, { name: "Phuket", codes: "HKT" }, { name: "Krabi", codes: "KBV" }],
  },
  {
    name: "Bali", type: "international", country: "Indonesia", currency: "IDR",
    cities: [{ name: "Kuta", codes: "DPS" }, { name: "Seminyak" }, { name: "Ubud" }, { name: "Nusa Penida" }],
  },
  {
    name: "Egypt", type: "international", country: "Egypt", currency: "USD",
    cities: [{ name: "Cairo", codes: "CAI" }, { name: "Luxor" }, { name: "Aswan" }],
  },
  {
    name: "Kenya", type: "international", country: "Kenya", currency: "USD",
    cities: [{ name: "Nairobi", codes: "NBO" }, { name: "Masai Mara" }, { name: "Lake Naivasha" }, { name: "Lake Nakuru" }],
  },
  {
    name: "Malaysia", type: "international", country: "Malaysia", currency: "MYR",
    cities: [{ name: "Kuala Lumpur", codes: "KUL" }, { name: "Genting Highlands" }, { name: "Langkawi" }],
  },
  {
    name: "Maldives", type: "international", country: "Maldives", currency: "USD",
    cities: [{ name: "Malé", codes: "MLE" }],
  },
  {
    name: "Singapore", type: "international", country: "Singapore", currency: "SGD",
    cities: [{ name: "Singapore", codes: "SIN" }],
  },
  {
    name: "Dubai", type: "international", country: "United Arab Emirates", currency: "AED",
    cities: [{ name: "Dubai", codes: "DXB" }, { name: "Abu Dhabi", codes: "AUH" }],
  },
];
