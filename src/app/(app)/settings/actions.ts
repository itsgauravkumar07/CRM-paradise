"use server";
import { z } from "zod";
import { QUOTE_STYLE_KEYS } from "@/lib/quote-styles";
import { revalidatePath } from "next/cache";
import { dbConnect } from "@/lib/db";
import { assertPermission } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { actionError, formObject } from "@/lib/action-utils";
import { firstIssue, type FormState } from "@/lib/form";
import { isPhotoLink } from "@/lib/zod-helpers";
import { isPageLink, isUploadedPhoto } from "@/lib/photos";
import { Settings } from "@/models/Settings";

const str = (max: number) => z.string().trim().max(max).optional().default("");
const companySchema = z.object({
  name: z.string().trim().min(2, "Enter the company name.").max(120),
  tagline: str(160),
  logoUrl: z.union([z.literal(""), z.string().refine(isPhotoLink, "The logo must be an uploaded image or a full https:// link.")]).optional().default(""),
  address: str(500),
  phone: str(60),
  email: z.union([z.literal(""), z.email("Enter a valid email or leave it blank.")]).optional().default(""),
  website: str(200),
  gstin: str(20),
  accountName: str(120),
  accountNumber: str(40),
  ifsc: str(20),
  bankName: str(120),
  branch: str(120),
  upiId: str(80),
  paymentTerms: str(3000),
  terms: str(10000),
  cancellationPolicy: str(10000),
  quoteValidityDays: z.coerce.number().int("Validity must be whole days.").min(0).max(365).default(7),
  pdfStyle: z.enum(QUOTE_STYLE_KEYS, { error: "Choose a PDF style." }).default("simple"),
});

/**
 * The logo must be a picture, not a website: "https://paradiseyatra.com/" was saved once and the PDF showed no logo.
 * Web-page links are refused outright; other https links are asked for their type (5 s). If the site can't be reached
 * the link is kept (the PDF falls back to the bundled logo if it never loads). Uploaded photos are always fine.
 */
async function checkLogo(url: string): Promise<string | null> {
  if (!url || isUploadedPhoto(url) || !url.startsWith("https://")) return null;
  const page = "That link is a web page, not an image, so it can't show as the logo. Upload the logo file instead (or paste a link that opens just the image, e.g. ending in .png).";
  if (isPageLink(url)) return page;
  try {
    const res = await fetch(url, { method: "GET", redirect: "follow", signal: AbortSignal.timeout(5000), headers: { Accept: "image/*" } });
    const type = res.headers.get("content-type") ?? "";
    await res.body?.cancel();
    if (res.ok && type && !type.startsWith("image/")) return page;
  } catch {
    /* unreachable from the server: keep the link */
  }
  return null;
}

export async function saveCompanySettings(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const me = await assertPermission("settings", "edit");
    const parsed = companySchema.safeParse(formObject(fd));
    if (!parsed.success) return { error: firstIssue(parsed.error) };
    const logoProblem = await checkLogo(parsed.data.logoUrl);
    if (logoProblem) return { error: logoProblem };
    const { accountName, accountNumber, ifsc, bankName, branch, ...rest } = parsed.data;
    const value = { ...rest, bank: { accountName, accountNumber, ifsc: ifsc.toUpperCase(), bankName, branch } };
    await dbConnect();
    await Settings.updateOne({ key: "company" }, { $set: { value, updatedBy: me.id } }, { upsert: true });
    await logActivity(me, "settings", "edit", "Updated company details", { entityId: "company", after: value });
  } catch (e) {
    return actionError(e);
  }
  revalidatePath("/settings");
  return { ok: true, message: "Company details saved. They appear on every quote PDF and share link straight away." };
}
