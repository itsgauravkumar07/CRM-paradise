// Supplier payments for confirmed trips. Shared by server and client: no server-only imports here.
import type { QuoteView } from "@/lib/quote-view";

export const PAYMENT_MODES = ["Bank transfer", "UPI", "Cash", "Cheque", "Card", "Other"] as const;

/**
 * What a payment is towards a supplier's bill. advance = part now, rest later (optional "balance due by" date);
 * balance = paying (part of) what is left after an advance; full = the whole bill in one go.
 * Payments recorded before types existed have none.
 */
export const PAYMENT_TYPES = [
  { key: "advance", label: "Advance" },
  { key: "balance", label: "Balance" },
  { key: "full", label: "Full payment" },
] as const;
export type PaymentType = (typeof PAYMENT_TYPES)[number]["key"];
export const PAYMENT_TYPE_LABEL = Object.fromEntries(PAYMENT_TYPES.map((t) => [t.key, t.label])) as Record<PaymentType, string>;

/** What a supplier payment is for. "custom" only on payments recorded before prices were typed in. */
export const SUPPLIER_KINDS = [
  { key: "hotel", label: "Hotel" },
  { key: "cab", label: "Cab" },
  { key: "activity", label: "Activity" },
  { key: "addon", label: "Add-on / visa" },
  { key: "other", label: "Other" },
] as const;
export type SupplierKind = (typeof SUPPLIER_KINDS)[number]["key"];
export const SUPPLIER_KIND_LABEL: Record<string, string> = { ...Object.fromEntries(SUPPLIER_KINDS.map((k) => [k.key, k.label])), custom: "Other cost" };

/** A supplier this trip probably has to pay (offered when recording a payment; any other name can be typed). */
export type SupplierSuggestion = { name: string; kind: SupplierKind; detail: string };

/** Hotels, cabs, activities and add-ons on the trip, from its QuoteView (names, not prices: there are no costs). */
export function supplierSuggestions(q: Pick<QuoteView, "stays" | "cabs" | "days" | "addOns">): SupplierSuggestion[] {
  const out: SupplierSuggestion[] = [];
  const seen = new Set<string>();
  const add = (s: SupplierSuggestion) => {
    const k = s.name.toLowerCase();
    if (!s.name || seen.has(k)) return;
    seen.add(k);
    out.push(s);
  };
  const nights = new Map<string, number>();
  for (const s of q.stays) nights.set(s.hotel, (nights.get(s.hotel) ?? 0) + s.nights);
  for (const [hotel, n] of nights) add({ name: hotel, kind: "hotel", detail: `${n} night${n === 1 ? "" : "s"}` });
  for (const c of q.cabs) add({ name: `${c.name} cab`, kind: "cab", detail: `${c.count > 1 ? `${c.count} cars, ` : ""}${c.days} day${c.days === 1 ? "" : "s"}` });
  for (const d of q.days) for (const a of d.activities) add({ name: a, kind: "activity", detail: `day ${d.n}` });
  for (const a of q.addOns) add({ name: a, kind: "addon", detail: "" });
  return out;
}

/** Supplier names are matched without case / extra spaces (one supplier = one payee name per trip). */
export const payeeKey = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();

/** Payment screenshot / receipt: one file per payment. next.config.ts allows 6 MB server-action bodies for this. */
export const MAX_PROOF_BYTES = 5 * 1024 * 1024;
export const PROOF_TYPES = ["image/png", "image/jpeg", "image/webp", "application/pdf"] as const;
export const PROOF_ACCEPT = "image/png,image/jpeg,image/webp,application/pdf";

/** The real type from the first bytes (the browser's type and the file name can't be trusted). */
export function sniffProofType(b: Uint8Array): (typeof PROOF_TYPES)[number] | null {
  const at = (i: number, ...v: number[]) => v.every((x, k) => b[i + k] === x);
  if (at(0, 0x89, 0x50, 0x4e, 0x47)) return "image/png";
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp";
  if (at(0, 0x25, 0x50, 0x44, 0x46)) return "application/pdf";
  return null;
}

export type PaymentStatus = "unpaid" | "part" | "paid" | "over";
export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = { unpaid: "Unpaid", part: "Part paid", paid: "Paid", over: "Overpaid" };
export const PAYMENT_STATUS_TONE = { unpaid: "amber", part: "teal", paid: "green", over: "red" } as const satisfies Record<PaymentStatus, string>;

/** Within ₹1 counts as settled (costs have paise, people pay round amounts). */
export function paymentStatus(due: number, paid: number): PaymentStatus {
  if (paid <= 0) return due > 0 ? "unpaid" : "paid";
  if (paid > due + 1) return "over";
  return paid >= due - 1 ? "paid" : "part";
}
