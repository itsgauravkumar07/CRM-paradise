import mongoose from "mongoose";
import { dbConnect } from "@/lib/db";
import { PHOTO_TYPES } from "@/lib/photos";
import { Photo } from "@/models/Photo";

/**
 * An uploaded master-data photo. PUBLIC (no login): the client share page /q/<token> and the PDF show these, and they
 * are hotel / place / vehicle pictures, not client data. Bytes never change, so browsers may cache them for good.
 */
export async function GET(_req: Request, ctx: RouteContext<"/files/photo/[id]">) {
  const { id } = await ctx.params;
  if (!mongoose.isValidObjectId(id)) return new Response("Not found.", { status: 404 });
  await dbConnect();
  // Not .lean(): lean returns the bytes as a BSON Binary, a hydrated doc gives a Buffer.
  const p = await Photo.findById(id);
  if (!p) return new Response("Not found.", { status: 404 });
  // Only sniffed image types are stored; never serve anything else inline.
  const type = (PHOTO_TYPES as readonly string[]).includes(p.contentType) ? p.contentType : "application/octet-stream";
  const bytes = new Uint8Array(p.data);
  return new Response(bytes, {
    headers: {
      "Content-Type": type,
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
