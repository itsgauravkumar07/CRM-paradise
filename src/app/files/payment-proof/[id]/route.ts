import mongoose from "mongoose";
import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { canSeeCosts } from "@/lib/rates";
import { dbConnect } from "@/lib/db";
import { PROOF_TYPES } from "@/lib/payments";
import { PaymentProof } from "@/models/PaymentProof";

/**
 * A supplier payment's screenshot / receipt. Same access as the payments panel: signed in, operations:view and full
 * cost visibility. ?download=1 saves it instead of opening it.
 */
export async function GET(req: NextRequest, ctx: RouteContext<"/files/payment-proof/[id]">) {
  const me = await getCurrentUser();
  if (!me) return new Response("Please sign in.", { status: 401 });
  if (!can(me.role.permissions, "operations")) return new Response("Not allowed.", { status: 403 });
  const { id } = await ctx.params;
  if (!mongoose.isValidObjectId(id)) return new Response("Not found.", { status: 404 });
  await dbConnect();
  // Not .lean(): lean returns the bytes as a BSON Binary, a hydrated doc gives a Buffer.
  const p = await PaymentProof.findById(id);
  if (!p) return new Response("Not found.", { status: 404 });
  // Supplier receipts need supplier payment access; client receipts only the sale value every operations user sees.
  if (p.for !== "client" && !canSeeCosts(me)) return new Response("Not allowed.", { status: 403 });
  // Only types sniffed on upload are ever stored; never serve anything else (e.g. HTML) inline.
  const type = (PROOF_TYPES as readonly string[]).includes(p.contentType) ? p.contentType : "application/octet-stream";
  const name = (p.filename || "screenshot").replace(/[^\w.\- ]+/g, "_");
  const download = req.nextUrl.searchParams.get("download") === "1";
  const bytes = new Uint8Array(p.data);
  return new Response(bytes, {
    headers: {
      "Content-Type": type,
      "Content-Length": String(bytes.byteLength),
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${name}"`,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
