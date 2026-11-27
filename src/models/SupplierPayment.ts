import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/**
 * Money operations paid to a supplier for a confirmed trip (hotel, cab operator, activity, visa…).
 * payee is typed in (suggestions: the trip's hotels, cabs, activities, add-ons); payments with the same payee name on
 * a trip belong to one supplier. payableKey is only set on payments recorded when costs were still calculated.
 * Amounts are INR. paidOn is a day (UTC midnight).
 * Never edited; a wrong entry is deleted (activity log keeps it) and entered again.
 */
const SupplierPaymentSchema = new Schema(
  {
    itineraryId: { type: Schema.Types.ObjectId, ref: "Itinerary", required: true, index: true },
    payableKey: { type: String, default: "" },
    kind: { type: String, enum: ["hotel", "cab", "activity", "addon", "custom", "other"], required: true },
    payee: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 0.01 },
    paidOn: { type: Date, required: true },
    mode: { type: String, required: true },
    /** advance | balance | full (lib/payments.ts PAYMENT_TYPES); null on payments recorded before types existed. */
    type: { type: String, enum: ["advance", "balance", "full", null], default: null },
    /** Advance only: when the rest has to be paid (a day). Drives "Supplier balances due" on the ops dashboard. */
    balanceDueOn: { type: Date, default: null, index: true },
    reference: { type: String, default: "", trim: true },
    note: { type: String, default: "", trim: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    createdByName: { type: String, default: "" },
    /** Attached screenshot / receipt (bytes in PaymentProof); null = none. */
    proof: {
      type: new Schema({ id: Schema.Types.ObjectId, name: String, type: String, size: Number }, { _id: false }),
      default: null,
    },
  },
  { timestamps: true },
);

export const SupplierPayment: Model<InferSchemaType<typeof SupplierPaymentSchema>> =
  mongoose.models.SupplierPayment ?? mongoose.model("SupplierPayment", SupplierPaymentSchema);
