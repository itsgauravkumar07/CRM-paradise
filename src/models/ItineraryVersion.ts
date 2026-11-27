import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/**
 * A copy of a quote as it was each time it was saved as "quoted" (i.e. each version sent to the client).
 * `data` holds the itinerary's quote fields (days, rooms, items, client text, pricing snapshot, pricedAt…),
 * so the version can be printed again or restored. Never edited after it is written.
 */
const ItineraryVersionSchema = new Schema(
  {
    itineraryId: { type: Schema.Types.ObjectId, ref: "Itinerary", required: true },
    n: { type: Number, required: true },
    total: { type: Number, default: 0 },
    data: { type: Schema.Types.Mixed, required: true },
    savedBy: { type: Schema.Types.ObjectId, ref: "User" },
    savedByName: { type: String, default: "" },
  },
  { timestamps: { createdAt: true, updatedAt: false }, minimize: false },
);
ItineraryVersionSchema.index({ itineraryId: 1, n: 1 }, { unique: true });

export const ItineraryVersion: Model<InferSchemaType<typeof ItineraryVersionSchema>> =
  mongoose.models.ItineraryVersion ?? mongoose.model("ItineraryVersion", ItineraryVersionSchema);
