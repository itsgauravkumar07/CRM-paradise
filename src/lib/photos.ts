// Uploaded master-data photos (models/Photo.ts). Client-safe: no imports.

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
/** After the browser has shrunk it; an original above this is refused if shrinking failed. */
export const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
/** Longest side the browser shrinks photos to before upload (sharp in an A4 PDF, small in MongoDB). */
export const PHOTO_MAX_SIDE = 1600;

export const photoUrl = (id: string) => `/files/photo/${id}`;
export const isUploadedPhoto = (u: string) => /^\/files\/photo\/[a-f0-9]{24}$/.test(u);
/**
 * A usable photo link: https (http images are blocked on https pages and in the PDF), an uploaded photo, or a bundled
 * demo photo (public/demo-photos, removed before go-live).
 */
export const isPhotoSrc = (u: unknown): u is string =>
  typeof u === "string" && (/^https:\/\/\S+$/.test(u) || isUploadedPhoto(u) || /^\/demo-photos\/[\w-]+\.jpg$/.test(u));

/**
 * A link that can't be a picture: a website's home page or another web page (e.g. "https://paradiseyatra.com/").
 * Pasting the website instead of the logo image is an easy mistake; such links are never tried as images.
 */
export function isPageLink(u: string) {
  try {
    const p = new URL(u, "https://x.invalid").pathname;
    return p === "" || p.endsWith("/") || /\.(html?|php|aspx?|jsp)$/i.test(p);
  } catch {
    return true;
  }
}

/** Real type from the first bytes (never trust the browser's type or the file name). */
export function sniffImageType(b: Uint8Array): (typeof PHOTO_TYPES)[number] | null {
  const at = (i: number, ...v: number[]) => v.every((x, k) => b[i + k] === x);
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (at(0, 0x89, 0x50, 0x4e, 0x47)) return "image/png";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp";
  return null;
}
