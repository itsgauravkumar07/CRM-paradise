// Company details shown on quotes (PDF + share link). Client-safe.
import type { QuoteStyleKey } from "@/lib/quote-styles";

export type CompanySettings = {
  name: string;
  tagline: string;
  logoUrl: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  gstin: string;
  bank: { accountName: string; accountNumber: string; ifsc: string; bankName: string; branch: string };
  upiId: string;
  paymentTerms: string;
  terms: string;
  cancellationPolicy: string;
  /** Quote valid for this many days after it was priced (0 = don't show) */
  quoteValidityDays: number;
  /** Default PDF design for new quotes (each quote can pick its own) */
  pdfStyle: QuoteStyleKey;
};

export const DEFAULT_COMPANY: CompanySettings = {
  name: "Paradise Yatra",
  tagline: "",
  logoUrl: "",
  address: "",
  phone: "",
  email: "",
  website: "",
  gstin: "",
  bank: { accountName: "", accountNumber: "", ifsc: "", bankName: "", branch: "" },
  upiId: "",
  paymentTerms: "",
  terms: "",
  cancellationPolicy: "",
  quoteValidityDays: 7,
  pdfStyle: "simple",
};
