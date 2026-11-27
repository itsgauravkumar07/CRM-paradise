import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/** Sightseeing, tickets, rides… (no prices: the salesperson types the price of a quote). */
const ActivitySchema = new Schema(
  {
    destinationId: { type: Schema.Types.ObjectId, ref: "Destination", required: true, index: true },
    cityId: { type: Schema.Types.ObjectId, ref: "City", required: true, index: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, required: true },
    duration: { type: String, default: "" },
    /** Client-facing text for the itinerary PDF */
    description: { type: String, default: "" },
    images: { type: [String], default: [] },
    notes: { type: String, default: "" },
    active: { type: Boolean, default: true, index: true },
  },
  { timestamps: true },
);
ActivitySchema.index({ cityId: 1, name: 1 }, { unique: true });

export const Activity: Model<InferSchemaType<typeof ActivitySchema>> = mongoose.models.Activity ?? mongoose.model("Activity", ActivitySchema);
