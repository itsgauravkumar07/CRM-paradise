// Client-facing quote, laid out for screen and A4 print ("Save as PDF"). Renders a QuoteView only (no costs).
// One Paradise Yatra letterhead look (lib/quote-styles.ts BRAND) with modern cards; the three styles only switch photos.
// Print: gold bar at the top and "COMPANY | TAGLINE ... Page N" footer on every page via @page margin boxes.
import type { CSSProperties, ReactNode } from "react";
import type { QuoteView } from "@/lib/quote-view";
import { BRAND, QUOTE_STYLES, type QuoteStyle } from "@/lib/quote-styles";
import { BRAND_LOGO } from "@/lib/brand-logo";
import { isPageLink } from "@/lib/photos";
import { fmtMoney } from "@/lib/master";
import { QuoteImage } from "@/components/quote-image";

type Q = QuoteView;
type Day = Q["days"][number];

const date = (s: string, opts: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short", year: "numeric" }) =>
  new Intl.DateTimeFormat("en-IN", { ...opts, timeZone: "UTC" }).format(new Date(`${s}T00:00:00Z`));
const longDate = (s: string) => date(s, { day: "numeric", month: "long", year: "numeric" });
const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Client text -> short bullet points: one per line, long lines split into sentences. */
const points = (s: string) =>
  lines(s).flatMap((l) => l.replace(/^[-•*]\s*/, "").split(/(?<=[.!?])\s+(?=[A-Z0-9"'(])/)).map((x) => x.trim()).filter(Boolean);
/** Unique activities across the trip, in order (the "highlights"). */
const highlights = (q: Q) => [...new Set(q.days.flatMap((d) => d.activities))];
/** Cities in order with nights (same city in a row merged). */
const routeStops = (q: Q) => {
  const out: { city: string; nights: number }[] = [];
  for (const st of q.stays) {
    const last = out[out.length - 1];
    if (last?.city === st.city) last.nights += st.nights;
    else out.push({ city: st.city, nights: st.nights });
  }
  return out;
};
/** CSS string literal for @page content (quotes and backslashes escaped). */
const cssText = (s: string) => `"${s.replace(/[\\"]/g, "\\$&").replace(/[\n<>]/g, " ")}"`;

/** Rounded card used everywhere (print keeps it on one page where it fits). */
const card = "break-inside-avoid rounded-xl border border-[var(--line)] bg-white";

export function QuoteDocument({ q }: { q: Q }) {
  const st = QUOTE_STYLES[q.style] ?? QUOTE_STYLES.simple;
  const vars = {
    "--navy": BRAND.navy, "--blue": BRAND.blue, "--gold": BRAND.gold, "--sb": BRAND.softBlue, "--sg": BRAND.softGold,
    "--ink": BRAND.ink, "--muted": BRAND.muted, "--line": BRAND.line,
    fontFamily: BRAND.font, printColorAdjust: "exact", WebkitPrintColorAdjust: "exact",
  } as CSSProperties;
  const footer = [q.company.name, q.company.tagline].filter(Boolean).join("  |  ").toUpperCase();
  const bar = `content: ""; border-top: 3mm solid ${BRAND.gold};`;
  const pageCss = `
@page { size: A4; margin: 16mm 13mm 16mm;
  @top-left-corner { ${bar} } @top-left { ${bar} } @top-center { ${bar} } @top-right { ${bar} } @top-right-corner { ${bar} }
  @bottom-left { content: ${cssText(footer)}; font-size: 7.5pt; font-family: Arial, sans-serif; color: ${BRAND.muted}; }
  @bottom-right { content: "Page " counter(page); font-size: 7.5pt; font-family: Arial, sans-serif; color: ${BRAND.muted}; }
}
@media print { html, body { background: #fff !important; } }`;
  const incl = [...q.inclusions, ...q.addOns];

  return (
    <article
      style={vars}
      className="quote mx-auto max-w-[210mm] bg-white text-[13px] leading-relaxed text-[var(--ink)] shadow-sm print:max-w-none print:shadow-none"
    >
      <style>{pageCss}</style>
      {/* Gold bar on screen (print draws it on every page via @page) */}
      <div className="h-3 bg-[var(--gold)] print:hidden" />
      <div className="px-8 pb-10 pt-8 sm:px-12 print:p-0">
        <Header q={q} />
        <TitleBlock q={q} st={st} />
        {q.overview && <p className="mt-5 whitespace-pre-line">{q.overview}</p>}
        <PriceBar q={q} />

        {highlights(q).length > 1 && (
          <Section title="Trip highlights">
            <div className="grid gap-2 sm:grid-cols-2 print:grid-cols-2">
              {highlights(q).slice(0, 10).map((h) => (
                <div key={h} className="flex break-inside-avoid items-center gap-2.5 rounded-lg bg-[var(--sb)] px-3 py-2">
                  <Icon name="star" className="size-4 shrink-0 text-[var(--gold)]" />
                  <span>{h}</span>
                </div>
              ))}
            </div>
          </Section>
        )}

        {st.gallery > 0 && q.gallery.length > 0 && (
          <Section title={`Glimpses of ${q.destination || "your trip"}`}>
            <div className="grid grid-cols-3 gap-2">
              {q.gallery.slice(0, st.gallery).map((u, i) => (
                <QuoteImage key={u} src={u} alt={`${q.destination} photo ${i + 1}`} className="h-[34mm] w-full rounded-lg object-cover" />
              ))}
            </div>
          </Section>
        )}

        {q.stays.length > 0 && <Section title="Hotel accommodation"><StayTable q={q} st={st} /></Section>}
        {q.cabs.length > 0 && <Section title="Transport"><Transport q={q} st={st} /></Section>}

        <Section title="Day-wise itinerary">
          <div className="space-y-3">{q.days.map((d) => <DayBlock key={d.n} d={d} st={st} />)}</div>
        </Section>

        {(incl.length > 0 || q.exclusions.length > 0) && (
          <Section title="Inclusions & exclusions">
            <div className="grid gap-3 sm:grid-cols-2 print:grid-cols-2">
              {incl.length > 0 && <ListCard title="Package inclusions" items={incl} tone="yes" />}
              {q.exclusions.length > 0 && <ListCard title="Package exclusions" items={q.exclusions} tone="no" />}
            </div>
          </Section>
        )}

        <Payment q={q} />
        {(q.company.cancellationPolicy || q.company.terms) && (
          <Section title="Good to know">
            <div className="space-y-3">
              {q.company.cancellationPolicy && <ListCard title="Cancellation policy" items={lines(q.company.cancellationPolicy)} tone="info" />}
              {q.company.terms && <ListCard title="Terms and conditions" items={lines(q.company.terms)} tone="info" />}
            </div>
          </Section>
        )}
        <ThankYou q={q} />
      </div>
    </article>
  );
}

// ---------------------------------------------------------------- header, title, price

function Header({ q }: { q: Q }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-[var(--blue)] pb-4">
      {/* Saved logo link if it loads, else the bundled Paradise Yatra logo */}
      <QuoteImage
        src={q.company.logoUrl && !isPageLink(q.company.logoUrl) ? q.company.logoUrl : BRAND_LOGO}
        fallback={BRAND_LOGO}
        alt={q.company.name}
        className="h-14 w-auto object-contain"
      />
      <div className="rounded-lg bg-[var(--sb)] px-3.5 py-2 text-right text-xs text-[var(--muted)]">
        <p className="text-sm font-bold text-[var(--navy)]">
          Quote {q.number}{q.version && <span className="font-normal text-[var(--muted)]"> · v{q.version}</span>}
        </p>
        <p>Issued {date(q.issuedOn)}</p>
        {q.validUntil && <p>Valid until {date(q.validUntil)}</p>}
      </div>
    </header>
  );
}

function TitleBlock({ q, st }: { q: Q; st: QuoteStyle }) {
  const stops = routeStops(q);
  const travellers = `${plural(q.pax.adults, "adult")}${q.pax.children ? `, ${plural(q.pax.children, "child", "children")}` : ""} · ${plural(q.pax.rooms, "room")}`;
  const cells: [IconName, string, string][] = [
    ["pin", "Destinations", stops.length ? stops.map((x) => `${x.city} (${x.nights}N)`).join(" – ") : q.destination],
    ["calendar", "Travel dates", `${longDate(q.startDate)} – ${longDate(q.endDate)}`],
    ["users", "Travellers", travellers],
    ["moon", "Duration", `${plural(q.nights, "night")} / ${plural(q.days.length, "day")}`],
    ["car", "Vehicle", q.vehicle ? `Private ${q.vehicle}, with driver` : "Not included"],
    ["meal", "Meal plan", q.meals.length ? q.meals.map(cap).join(", ") : "As per itinerary"],
  ];
  return (
    <section className="mt-6">
      <h1 className="text-[26px] font-bold uppercase leading-tight tracking-tight text-[var(--navy)]">{q.title}</h1>
      <p className="mt-1 text-xs font-bold uppercase tracking-wide text-[var(--blue)]">
        {q.nights} nights / {q.days.length} days • Private holiday package{q.clientName && ` • Prepared for ${q.clientName}`}
      </p>
      {st.cover && q.cover && <QuoteImage src={q.cover} alt={q.destination} className="mt-4 h-[68mm] w-full rounded-xl object-cover" />}
      <dl className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 print:grid-cols-2">
        {cells.map(([icon, k, v]) => (
          <div key={k} className={`${card} flex items-center gap-3 px-3 py-2.5`}>
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[var(--sb)] text-[var(--blue)]">
              <Icon name={icon} className="size-[18px]" />
            </span>
            <div className="min-w-0">
              <dt className="text-[10.5px] font-bold uppercase tracking-wide text-[var(--muted)]">{k}</dt>
              <dd className="font-semibold text-[var(--navy)]">{v}</dd>
            </div>
          </div>
        ))}
      </dl>
    </section>
  );
}

function PriceBar({ q }: { q: Q }) {
  if (!q.price) return null;
  const covers = [
    q.stays.length ? `${plural(q.nights, "night")} hotel` : "",
    q.cabs.length ? "private cab" : "",
    highlights(q).length ? "sightseeing" : "",
  ].filter(Boolean);
  return (
    <section className="mt-5 break-inside-avoid overflow-hidden rounded-xl border border-[var(--gold)]">
      <div className="grid grid-cols-[1.5fr_1fr]">
        <div className="flex flex-col justify-center px-5 py-4 text-white" style={{ background: `linear-gradient(120deg, ${BRAND.navy}, ${BRAND.blue})` }}>
          <p className="text-xs font-bold uppercase tracking-wider">Total package cost</p>
          {covers.length > 0 && (
            <p className="mt-2 flex flex-wrap gap-1.5">
              {covers.map((c) => (
                <span key={c} className="rounded-full bg-white/15 px-2 py-0.5 text-[10.5px]">✓ {cap(c)}</span>
              ))}
            </p>
          )}
        </div>
        <div className="flex flex-col justify-center bg-[var(--sg)] px-5 py-4 text-right">
          <p className="text-[26px] font-bold leading-tight text-[var(--navy)]">{fmtMoney(q.price.total, "INR")}</p>
          <p className="text-[11px] text-[var(--muted)]">{fmtMoney(q.price.perPerson, "INR")} per person (average)</p>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- hotels, cab, days

function StayTable({ q, st }: { q: Q; st: QuoteStyle }) {
  const pics = st.photos !== "none";
  return (
    <div className="overflow-hidden rounded-xl border border-[var(--line)]">
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="bg-[var(--navy)] text-[11px] uppercase tracking-wide text-white">
            <th className="px-3.5 py-2.5 font-bold">Destination</th>
            <th className="px-3.5 py-2.5 font-bold">Nights</th>
            <th className="px-3.5 py-2.5 font-bold">Hotel</th>
          </tr>
        </thead>
        <tbody>
          {q.stays.map((s, i) => (
            <tr key={i} className="break-inside-avoid border-t border-[var(--line)] odd:bg-white even:bg-[var(--sb)]">
              <td className="px-3.5 py-2.5 font-semibold text-[var(--navy)]">{s.city}</td>
              <td className="px-3.5 py-2.5">
                <span className="rounded-full bg-[var(--sg)] px-2 py-0.5 text-[11px] font-bold text-[var(--navy)]">{s.nights}N</span>
              </td>
              <td className="px-3.5 py-2.5">
                <div className="flex items-center gap-3">
                  {pics && s.images[0] && <QuoteImage src={s.images[0]} alt={s.hotel} className="h-[13mm] w-[20mm] shrink-0 rounded-md object-cover" />}
                  <div>
                    {s.hotel}
                    {s.detail && <span className="block text-[11px] text-[var(--muted)]">{s.detail}</span>}
                  </div>
                </div>
              </td>
            </tr>
          ))}
          <tr className="border-t-2 border-[var(--line)] bg-[var(--sb)] font-bold text-[var(--navy)]">
            <td className="px-3.5 py-2.5">TOTAL</td>
            <td className="px-3.5 py-2.5" colSpan={2}>{q.nights} NIGHTS</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** "Day 3", "Days 1, 2, 5" */
const dayList = (ns: number[]) => `Day${ns.length > 1 ? "s" : ""} ${ns.join(", ")}`;

function Transport({ q, st }: { q: Q; st: QuoteStyle }) {
  const several = q.cabs.length > 1;
  return (
    <div className="grid gap-2">
      {q.cabs.map((cab) => {
        const facts = [`${cab.seats} seats`, cab.luggage !== null ? `${cab.luggage} bags` : null, cab.ac ? "AC" : "Non-AC"].filter(Boolean) as string[];
        return (
          <div key={`${cab.name}-${cab.count}`} className={`${card} flex items-center gap-4 p-3`}>
            {st.photos !== "none" && cab.image ? (
              <QuoteImage src={cab.image} alt={cab.name} className="h-[18mm] w-[28mm] shrink-0 rounded-lg object-cover" />
            ) : (
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[var(--sb)] text-[var(--blue)]"><Icon name="car" className="size-5" /></span>
            )}
            <div className="min-w-0 flex-1">
              <p className="font-bold text-[var(--navy)]">
                {cab.count > 1 ? `${cab.count} × ` : ""}{cab.name} <span className="font-normal text-[var(--muted)]">· private, with driver</span>
              </p>
              <p className="mt-1 flex flex-wrap gap-1.5">
                {facts.map((f) => <Chip key={f}>{f}{cab.count > 1 && f.includes("seats") ? " each" : ""}</Chip>)}
              </p>
              <p className="mt-1 text-[12px] text-[var(--muted)]">
                {several ? `Used on ${dayList(cab.dayNumbers)}` : `All ${plural(cab.days, "day")}: transfers and sightseeing as per the itinerary`}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function DayBlock({ d, st }: { d: Day; st: QuoteStyle }) {
  const included = d.activities;
  const facts: [IconName, string, ReactNode][] = [
    ...(included.length ? [["star", "Included", included.join(", ")] as [IconName, string, ReactNode]] : []),
    ...(d.stay ? [["bed", "Hotel", <>{d.stay.name}{d.stay.detail && <span className="text-[var(--muted)]"> ({d.stay.detail})</span>}</>] as [IconName, string, ReactNode]] : []),
    ...(d.cab ? [["car", "Transport", d.cab] as [IconName, string, ReactNode]] : []),
  ];
  const photos = st.photos === "none" ? [] : d.photos;
  return (
    <div className={`${card} overflow-hidden`}>
      <div className="flex items-center gap-3 border-b border-[var(--line)] bg-[var(--sb)] px-3.5 py-2">
        <span className="shrink-0 rounded-lg bg-[var(--blue)] px-2.5 py-1 text-center leading-tight text-white">
          <span className="block text-[9.5px] font-bold uppercase tracking-wider opacity-85">Day</span>
          <span className="block text-[16px] font-bold">{d.n}</span>
        </span>
        <div className="min-w-0">
          <h3 className="text-[14px] font-bold uppercase leading-snug text-[var(--navy)]">{d.title}</h3>
          <p className="text-[11px] text-[var(--muted)]">
            {date(d.date, { weekday: "short", day: "2-digit", month: "short" })}{d.route && ` · ${d.route}`}
          </p>
        </div>
      </div>
      {st.photos === "large" && photos.length > 0 && (
        <div className={`grid gap-1.5 px-3.5 pt-3 ${photos.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
          {photos.slice(0, 2).map((u) => <QuoteImage key={u} src={u} alt={d.title} className="h-[40mm] w-full rounded-lg object-cover" />)}
        </div>
      )}
      <div className="flex gap-4 px-3.5 py-3">
        <div className="min-w-0 flex-1">
          {points(d.description).length > 0 && <Bullets items={points(d.description)} />}
          {facts.length > 0 && (
            <div className={`${points(d.description).length ? "mt-2.5 border-t border-dashed border-[var(--line)] pt-2.5" : ""} space-y-1`}>
              {facts.map(([icon, k, v]) => (
                <p key={k} className="flex items-start gap-2 text-[12.5px]">
                  <Icon name={icon} className="mt-[2px] size-4 shrink-0 text-[var(--blue)]" />
                  <span><b className="text-[var(--navy)]">{k}:</b> {v}</span>
                </p>
              ))}
            </div>
          )}
        </div>
        {st.photos === "small" && photos[0] && <QuoteImage src={photos[0]} alt={d.title} className="h-[26mm] w-[36mm] shrink-0 rounded-lg object-cover" />}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- payment, closing, bits

function Payment({ q }: { q: Q }) {
  const c = q.company;
  const bank = c.bank;
  const rows = ([
    ["Account name", bank.accountName],
    ["Account number", bank.accountNumber],
    ["IFSC", bank.ifsc],
    ["Bank", [bank.bankName, bank.branch].filter(Boolean).join(", ")],
    ["UPI", c.upiId],
  ] as [string, string][]).filter(([, v]) => v);
  if (!rows.length && !c.paymentTerms) return null;
  return (
    <Section title="Booking & payment policy">
      <div className="grid gap-3 sm:grid-cols-2 print:grid-cols-2">
        {c.paymentTerms && <ListCard title="Payment terms" items={lines(c.paymentTerms)} tone="pay" />}
        {rows.length > 0 && (
          <div className={`${card} border-[var(--gold)] bg-[var(--sg)] p-3.5 ${c.paymentTerms ? "" : "sm:col-span-2 print:col-span-2"}`}>
            <p className="mb-2 flex items-center gap-2 text-[12px] font-bold uppercase tracking-wide text-[var(--navy)]">
              <Icon name="bank" className="size-4 text-[var(--navy)]" /> Bank details
            </p>
            <dl className="space-y-1">
              {rows.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 border-b border-dashed border-[var(--gold)]/50 pb-1 last:border-0">
                  <dt className="text-[12px] text-[var(--muted)]">{k}</dt>
                  <dd className="text-right font-semibold text-[var(--navy)]">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </div>
    </Section>
  );
}

function ThankYou({ q }: { q: Q }) {
  const c = q.company;
  const contact: [IconName, string][] = ([["phone", c.phone], ["mail", c.email], ["globe", c.website]] as [IconName, string][]).filter(([, v]) => v);
  return (
    <section className="mt-8 break-inside-avoid overflow-hidden rounded-xl border border-[var(--blue)]">
      <div className="px-5 py-4 text-white" style={{ background: `linear-gradient(120deg, ${BRAND.navy}, ${BRAND.blue})` }}>
        <p className="font-bold uppercase tracking-wide">{c.name}</p>
        {c.tagline && <p className="text-[12px] uppercase text-[var(--gold)]">{c.tagline}</p>}
        <p className="mt-2">Thank you for choosing {c.name}. We look forward to making your {q.destination ? `${q.destination} ` : ""}holiday memorable.</p>
      </div>
      <div className="bg-[var(--sb)] px-5 py-3 text-xs text-[var(--muted)]">
        {contact.length > 0 && (
          <p className="flex flex-wrap gap-x-5 gap-y-1 text-[var(--navy)]">
            {contact.map(([icon, v]) => (
              <span key={icon} className="flex items-center gap-1.5"><Icon name={icon} className="size-3.5 text-[var(--blue)]" />{v}</span>
            ))}
          </p>
        )}
        {c.address && <p className="mt-1.5 whitespace-pre-line">{c.address}</p>}
        {c.gstin && <p>GSTIN {c.gstin}</p>}
        <p className="mt-2">Prices are based on rates on {date(q.issuedOn)} and are subject to availability at the time of booking.</p>
      </div>
    </section>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    // Sections flow across pages (avoiding a page break inside a whole section left half-empty pages);
    // the heading stays with what follows it, and each day / row / card keeps itself together.
    <section className="mt-8">
      <h2 className="mb-3 flex break-after-avoid items-center gap-2.5 text-[17px] font-bold uppercase text-[var(--navy)]">
        <span className="h-5 w-1.5 rounded-full bg-[var(--gold)]" />
        {title}
      </h2>
      {children}
    </section>
  );
}

const TONES = {
  yes: { icon: "check", head: "text-emerald-700", mark: "text-emerald-600", bg: "bg-emerald-50/60", border: "border-emerald-200" },
  no: { icon: "cross", head: "text-rose-700", mark: "text-rose-500", bg: "bg-rose-50/60", border: "border-rose-200" },
  info: { icon: "dot", head: "text-[var(--navy)]", mark: "text-[var(--blue)]", bg: "bg-white", border: "border-[var(--line)]" },
  pay: { icon: "check", head: "text-[var(--navy)]", mark: "text-[var(--blue)]", bg: "bg-[var(--sb)]", border: "border-[var(--line)]" },
} as const;

/** Titled card with a marked list (inclusions ✓, exclusions ✗, policies •). */
function ListCard({ title, items, tone }: { title: string; items: ReactNode[]; tone: keyof typeof TONES }) {
  const t = TONES[tone];
  return (
    <div className={`rounded-xl border p-3.5 ${t.bg} ${t.border}`}>
      <p className={`mb-2 break-after-avoid text-[12px] font-bold uppercase tracking-wide ${t.head}`}>{title}</p>
      <ul className="space-y-1">
        {items.map((x, i) => (
          <li key={i} className="flex break-inside-avoid gap-2">
            <Icon name={t.icon} className={`mt-[3px] size-3.5 shrink-0 ${t.mark}`} />
            <span>{x}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Bullets({ items }: { items: ReactNode[] }) {
  return (
    <ul className="space-y-1">
      {items.map((x, i) => (
        <li key={i} className="flex gap-2">
          <span className="mt-[7px] size-[5px] shrink-0 rounded-full bg-[var(--blue)]" />
          <span>{x}</span>
        </li>
      ))}
    </ul>
  );
}

function Chip({ children }: { children: ReactNode }) {
  return <span className="rounded-full bg-[var(--sb)] px-2 py-0.5 text-[11px] text-[var(--navy)]">{children}</span>;
}

// ---------------------------------------------------------------- icons (inline SVG: print-safe, no icon font)

type IconName = "pin" | "calendar" | "users" | "moon" | "car" | "meal" | "star" | "bed" | "check" | "cross" | "dot" | "bank" | "phone" | "mail" | "globe";
const ICONS: Record<IconName, ReactNode> = {
  pin: <><path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z" /><circle cx="12" cy="9" r="2.5" /></>,
  calendar: <><rect x="3.5" y="5" width="17" height="15.5" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
  users: <><circle cx="9" cy="8" r="3.2" /><path d="M3 20c.6-3.4 3-5.5 6-5.5s5.4 2.1 6 5.5" /><path d="M16 4.8a3.2 3.2 0 0 1 0 6.4M18 14.8c1.7.7 2.8 2.5 3 5.2" /></>,
  moon: <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />,
  car: <><path d="M5 16.5V12l1.8-4.6A2 2 0 0 1 8.7 6h6.6a2 2 0 0 1 1.9 1.4L19 12v4.5" /><path d="M3.5 12h17v4.5h-17z" /><circle cx="7.5" cy="17.5" r="1.6" /><circle cx="16.5" cy="17.5" r="1.6" /></>,
  meal: <><path d="M7 3v8M4.5 3v5a2.5 2.5 0 0 0 5 0V3M7 11v10" /><path d="M17 21V3c-2 1-3.5 3.5-3.5 7v3H17" /></>,
  star: <path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9 6.8 19.6l1-5.8-4.3-4.1 5.9-.8z" />,
  bed: <><path d="M3 18V6M3 14h18v4M21 14v-2.5a3 3 0 0 0-3-3h-7v5.5" /><circle cx="7" cy="11" r="1.8" /></>,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  cross: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  dot: <circle cx="12" cy="12" r="3.5" fill="currentColor" />,
  bank: <><path d="M3 9.5L12 4l9 5.5M4.5 20h15M6 10.5v7M10 10.5v7M14 10.5v7M18 10.5v7" /></>,
  phone: <path d="M6.6 3.5h3l1.5 4-2 1.3a11 11 0 0 0 5.1 5.1l1.3-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2z" />,
  mail: <><rect x="3" y="5.5" width="18" height="13" rx="2" /><path d="M3.5 7l8.5 6 8.5-6" /></>,
  globe: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.5 2.6 3.5 5.4 3.5 8.5s-1 5.9-3.5 8.5c-2.5-2.6-3.5-5.4-3.5-8.5s1-5.9 3.5-8.5z" /></>,
};

function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      {ICONS[name]}
    </svg>
  );
}
