import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/**
 * Reusable day template, e.g. "Srinagar → Gulmarg day trip". Stores choices only, never prices:
 * the itinerary builder prices the cab and activities from current rates.
 */
const DayPlanSchema = new Schema(
  {
    destinationId: { type: Schema.Types.ObjectId, ref: "Destination", required: true, index: true },
    title: { type: String, required: true, trim: true },
    /** Client-facing text for the itinerary PDF */
    description: { type: String, default: "" },
    cityId: { type: Schema.Types.ObjectId, ref: "City", required: true },
    /** Where the guest sleeps that night (drives hotel choice). null = no overnight (departure day). */
    overnightCityId: { type: Schema.Types.ObjectId, ref: "City", default: null },
    cab: { type: String, enum: ["none", "day", "route"], default: "day" },
    cabRouteId: { type: Schema.Types.ObjectId, ref: "CabRoute", default: null },
    activityIds: { type: [Schema.Types.ObjectId], ref: "Activity", default: [] },
    notes: { type: String, default: "" },
    active: { type: Boolean, default: true, index: true },
  },
  { timestamps: true },
);
DayPlanSchema.index({ destinationId: 1, title: 1 }, { unique: true });

export const DayPlan: Model<InferSchemaType<typeof DayPlanSchema>> = mongoose.models.DayPlan ?? mongoose.model("DayPlan", DayPlanSchema);
