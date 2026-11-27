import { z } from "zod";
import mongoose from "mongoose";
import { parseDay } from "@/lib/master";
import { isPhotoSrc } from "@/lib/photos";

/** Optional money / quantity input: "" → null, "1,500" → 1500 (2 decimals). */
export const amount = z
  .string()
  .optional()
  .transform((v, ctx) => {
    if (v === undefined || v === "") return null;
    const n = Number(v.replace(/,/g, ""));
    if (!Number.isFinite(n) || n < 0) {
      ctx.addIssue({ code: "custom", message: "Amounts must be positive numbers." });
      return z.NEVER;
    }
    return Math.round(n * 100) / 100;
  });

/** Checkbox: present ("on") → true. */
export const checkbox = z
  .string()
  .optional()
  .transform((v) => v === "on" || v === "true");

export const objectId = (message: string) => z.string().refine((v) => mongoose.isValidObjectId(v), message);
export const optionalObjectId = z
  .string()
  .optional()
  .refine((v) => !v || mongoose.isValidObjectId(v), "Invalid choice.")
  .transform((v) => v || null);

export const day = (message: string) => z.string().refine((s) => !!parseDay(s), message);

/** Textarea → unique trimmed lines (newline or comma separated). */
export const lines = (s: string | undefined) => [...new Set((s ?? "").split(/[\n,]/).map((x) => x.trim()).filter(Boolean))];

/**
 * Textarea of photo links → unique links, one per line. Split on new lines only: image-CDN links can contain commas
 * (e.g. Cloudinary "w_800,h_600"). Returns an error message when a link is not https (http images are blocked on
 * https pages and in the PDF).
 */
export function photoLinks(s: string | undefined, max = 20): { urls: string[] } | { error: string } {
  const urls = [...new Set((s ?? "").split(/\r?\n/).map((x) => x.trim()).filter(Boolean))];
  if (urls.some((u) => !isPhotoLink(u))) return { error: "Photo links must be full https:// links, one per line." };
  if (urls.length > max) return { error: `At most ${max} photo links.` };
  return { urls };
}

/** https links, uploaded photos and bundled demo photos (lib/photos.ts). */
export const isPhotoLink = isPhotoSrc;
