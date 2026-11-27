// Designs for the client quote (PDF + share page). Client-safe.
// All three share the Paradise Yatra letterhead look (gold top bar, navy headings, blue day titles, info grid, price bar,
// hotel table, page footer); they differ only in photos. components/quote-document.tsx renders them.

export const QUOTE_STYLE_KEYS = ["simple", "photo", "showcase"] as const;
export type QuoteStyleKey = (typeof QUOTE_STYLE_KEYS)[number];

export type QuoteStyle = {
  key: QuoteStyleKey;
  label: string;
  description: string;
  /** Colour of the style's dot in the style pickers */
  accent: string;
  /** Big cover photo under the title */
  cover: boolean;
  /** Day photos: none, a small one beside the day, or a large strip under the day title. Also hotel / cab thumbnails. */
  photos: "none" | "small" | "large";
  /** Destination photo gallery (up to N photos; 0 = none) */
  gallery: number;
};

/** Brand colours (logo: navy text, blue tagline, gold pin) and the one plain font. */
export const BRAND = {
  navy: "#132a4f",
  blue: "#155dfc",
  gold: "#f6b51b",
  softBlue: "#eef4fe",
  softGold: "#fff7e0",
  ink: "#1f2937",
  muted: "#64748b",
  line: "#d8e3f4",
  font: "Arial, 'Helvetica Neue', Helvetica, ui-sans-serif, system-ui, sans-serif",
};

export const QUOTE_STYLES: Record<QuoteStyleKey, QuoteStyle> = {
  simple: {
    key: "simple", label: "Simple", description: "Text only, no photos. Smallest file: quick on WhatsApp, prints on any printer.",
    accent: BRAND.navy, cover: false, photos: "none", gallery: 0,
  },
  photo: {
    key: "photo", label: "Photo", description: "Cover photo, and two large photos under every day.",
    accent: BRAND.blue, cover: true, photos: "large", gallery: 0,
  },
  showcase: {
    key: "showcase", label: "Showcase", description: "Cover photo, destination gallery, a photo beside each day and hotel photos.",
    accent: BRAND.gold, cover: true, photos: "small", gallery: 6,
  },
};

/** Styles from before the brand redesign (2026-11-23) → the closest new one, so saved quotes keep working. */
const LEGACY: Record<string, QuoteStyleKey> = {
  classic: "simple", minimal: "simple", compact: "simple", modern: "photo", elegant: "showcase", gallery: "showcase",
};

export const isQuoteStyle = (s: unknown): s is QuoteStyleKey => typeof s === "string" && (QUOTE_STYLE_KEYS as readonly string[]).includes(s);
/** The quote's own style, else the company default, else Simple. Old style names map to the new designs. */
export const resolveQuoteStyle = (...candidates: unknown[]): QuoteStyleKey => {
  for (const c of candidates) {
    if (isQuoteStyle(c)) return c;
    if (typeof c === "string" && LEGACY[c]) return LEGACY[c];
  }
  return "simple";
};
