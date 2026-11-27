"use server";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { dbConnect } from "@/lib/db";
import { MAX_PHOTO_BYTES, photoUrl, sniffImageType } from "@/lib/photos";
import { Photo } from "@/models/Photo";

export type UploadResult = { url: string } | { error: string };

/**
 * Stores one photo (form field "photo") and returns its link, which the form then saves in the record's photo field
 * like any pasted link. Allowed for anyone who can add or edit master data or packages, or edit settings (the logo).
 * The record save is what gets logged; a photo removed or never saved just stays unused.
 */
export async function uploadPhoto(fd: FormData): Promise<UploadResult> {
  const me = await getCurrentUser();
  if (!me) return { error: "Your session has expired. Please sign in again." };
  const p = me.role.permissions;
  const allowed = (["masterData", "packages"] as const).some((m) => can(p, m, "create") || can(p, m, "edit")) || can(p, "settings", "edit");
  if (!allowed) return { error: "You don't have permission to upload photos." };

  const f = fd.get("photo");
  if (!(f instanceof File) || f.size === 0) return { error: "Choose a photo." };
  if (f.size > MAX_PHOTO_BYTES) return { error: "This photo is larger than 4 MB. Save it smaller (e.g. as JPEG) and try again." };
  const data = Buffer.from(await f.arrayBuffer());
  const type = sniffImageType(data);
  if (!type) return { error: "Upload a JPEG, PNG or WebP photo." };

  await dbConnect();
  const doc = await Photo.create({ filename: f.name.slice(0, 150), contentType: type, size: data.byteLength, data, createdBy: me.id });
  return { url: photoUrl(String(doc._id)) };
}
