import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/**
 * The screenshot / receipt attached to a SupplierPayment (one per payment). Kept in its own collection so payment
 * lists never load the file bytes. Served only through /files/payment-proof/[id] (login + operations; supplier ones also need "full" access).
 * Allowed: PNG, JPEG, WebP, PDF up to MAX_PROOF_BYTES (lib/payments.ts); checked by file signature, not the name.
 */
const PaymentProofSchema = new Schema(
  {
    /** A SupplierPayment or a ClientPayment id (see `for`). */
    paymentId: { type: Schema.Types.ObjectId, required: true, unique: true },
    /** Whose payment: "supplier" (only full-cost roles may open it) or "client". Missing on old docs = supplier. */
    for: { type: String, enum: ["supplier", "client"], default: "supplier" },
    itineraryId: { type: Schema.Types.ObjectId, ref: "Itinerary", required: true, index: true },
    filename: { type: String, default: "" },
    contentType: { type: String, required: true },
    size: { type: Number, required: true },
    data: { type: Buffer, required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

export const PaymentProof: Model<InferSchemaType<typeof PaymentProofSchema>> =
  mongoose.models.PaymentProof ?? mongoose.model("PaymentProof", PaymentProofSchema);
