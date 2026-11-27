import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/**
 * Money the CLIENT paid Paradise Yatra for a confirmed trip, recorded by operations. Counted against the trip's sale
 * value (pricing.rounded). type advance | balance | full (lib/payments.ts PAYMENT_TYPES); an advance may say when the
 * rest is due (balanceDueOn), otherwise the rest is due by the travel date. Never edited, only deleted (activity log).
 */
const ClientPaymentSchema = new Schema(
  {
    itineraryId: { type: Schema.Types.ObjectId, ref: "Itinerary", required: true, index: true },
    amount: { type: Number, required: true, min: 0.01 },
    receivedOn: { type: Date, required: true },
    mode: { type: String, required: true },
    type: { type: String, enum: ["advance", "balance", "full"], required: true },
    balanceDueOn: { type: Date, default: null },
    reference: { type: String, default: "", trim: true },
    note: { type: String, default: "", trim: true },
    proof: {
      type: new Schema({ id: Schema.Types.ObjectId, name: String, type: String, size: Number }, { _id: false }),
      default: null,
    },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    createdByName: { type: String, default: "" },
  },
  { timestamps: true },
);

export const ClientPayment: Model<InferSchemaType<typeof ClientPaymentSchema>> =
  mongoose.models.ClientPayment ?? mongoose.model("ClientPayment", ClientPaymentSchema);
