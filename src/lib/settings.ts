import "server-only";
import { resolveQuoteStyle } from "@/lib/quote-styles";
import { Settings } from "@/models/Settings";
import { DEFAULT_COMPANY, type CompanySettings } from "@/lib/company";

/** Company details for quotes, with defaults for anything never saved. */
export async function getCompanySettings(): Promise<CompanySettings> {
  const doc = await Settings.findOne({ key: "company" }).lean();
  const v = (doc?.value as Partial<CompanySettings>) ?? {};
  // pdfStyle: old style names (before the 2026-11-23 brand designs) map to the new ones.
  return { ...DEFAULT_COMPANY, ...v, bank: { ...DEFAULT_COMPANY.bank, ...(v.bank ?? {}) }, pdfStyle: resolveQuoteStyle(v.pdfStyle) };
}
