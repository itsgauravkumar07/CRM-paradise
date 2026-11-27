import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/**
 * A sellable trip template. Stores CHOICES ONLY, never prices: ordered day plans, hotel tiers
 * (Standard / Deluxe…) with a hotel + room type + meal plan per night per tier, and optional add-ons.
 * The itinerary builder prices it from current rates. Destination can't change after creation.
 */
const StaySchema = new Schema(
  {
    tierKey: { type: String, required: true },
    hotelId: { type: Schema.Types.ObjectId, ref: "Hotel", required: true },
    roomType: { type: String, required: true },
    mealPlan: { type: String, enum: ["EP", "CP", "MAP", "AP"], required: true },
  },
  { _id: false },
);

const PackageSchema = new Schema(
  {
    destinationId: { type: Schema.Types.ObjectId, ref: "Destination", required: true, index: true },
    name: { type: String, required: true, trim: true },
    /** Client-facing overview for the PDF */
    description: { type: String, default: "" },
    coverImage: { type: String, default: "" },
    inclusions: { type: [String], default: [] },
    exclusions: { type: [String], default: [] },
    tiers: { type: [new Schema({ key: { type: String, required: true }, name: { type: String, required: true } }, { _id: false })], default: [] },
    days: {
      type: [new Schema({ dayPlanId: { type: Schema.Types.ObjectId, ref: "DayPlan", required: true }, stays: { type: [StaySchema], default: [] } }, { _id: false })],
      default: [],
    },
    addOnIds: { type: [Schema.Types.ObjectId], ref: "AddOn", default: [] },
    notes: { type: String, default: "" },
    active: { type: Boolean, default: true, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);
PackageSchema.index({ destinationId: 1, name: 1 }, { unique: true });
PackageSchema.index({ "days.dayPlanId": 1 });
PackageSchema.index({ "days.stays.hotelId": 1 });

export const Package: Model<InferSchemaType<typeof PackageSchema>> = mongoose.models.Package ?? mongoose.model("Package", PackageSchema);
