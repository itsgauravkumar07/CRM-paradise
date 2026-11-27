import "server-only";
import type { CurrentUser } from "@/lib/auth";
import { MAX_PROOF_BYTES, sniffProofType } from "@/lib/payments";
import { PaymentProof } from "@/models/PaymentProof";

/** Shared by supplier and client payments: the optional screenshot / receipt in form field "proof". */
export type ProofFile = { name: string; type: string; size: number; data: Buffer };

/** null = no file chosen; checked by size and by its real (sniffed) type, never the browser's. */
export async function readProof(fd: FormData): Promise<ProofFile | null | { error: string }> {
  const f = fd.get("proof");
  if (!(f instanceof File) || f.size === 0) return null;
  if (f.size > MAX_PROOF_BYTES) return { error: "The screenshot is larger than 5 MB. Crop it or save it as JPEG." };
  const data = Buffer.from(await f.arrayBuffer());
  const type = sniffProofType(data);
  if (!type) return { error: "Attach a PNG, JPEG or WebP screenshot, or a PDF receipt." };
  return { name: f.name.slice(0, 150) || "screenshot", type, size: f.size, data };
}

/** Stores (replacing any previous) proof for a payment; returns the meta to keep on the payment as `proof`. */
export async function storeProof(me: CurrentUser, of: { paymentId: string; itineraryId: string; for: "supplier" | "client" }, p: ProofFile) {
  await PaymentProof.deleteOne({ paymentId: of.paymentId });
  const doc = await PaymentProof.create({
    paymentId: of.paymentId, itineraryId: of.itineraryId, for: of.for,
    filename: p.name, contentType: p.type, size: p.size, data: p.data, createdBy: me.id,
  });
  return { id: doc._id, name: p.name, type: p.type, size: p.size };
}
