import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/** Visa, insurance, permits, guides… destinationId null = offered for every destination. */
const AddOnSchema = new Schema(
  {
    destinationId: { type: Schema.Types.ObjectId, ref: "Destination", default: null, index: true },
    name: { type: String, required: true, trim: true },
    kind: { type: String, enum: ["visa", "insurance", "permit", "guide", "other"], required: true, index: true },
    /** Client-facing text for the itinerary PDF */
    description: { type: String, default: "" },
    /** Visa only */
    processingDays: { type: Number, min: 0, default: null },
    documents: { type: [String], default: [] },
    notes: { type: String, default: "" },
    active: { type: Boolean, default: true, index: true },
  },
  { timestamps: true },
);
AddOnSchema.index({ destinationId: 1, name: 1 }, { unique: true });

export const AddOn: Model<InferSchemaType<typeof AddOnSchema>> = mongoose.models.AddOn ?? mongoose.model("AddOn", AddOnSchema);
