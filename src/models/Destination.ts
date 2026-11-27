import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { CURRENCIES } from "@/lib/master";

const DestinationSchema = new Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    type: { type: String, enum: ["domestic", "international"], required: true, index: true },
    country: { type: String, required: true, trim: true },
    currency: { type: String, enum: CURRENCIES, default: "INR" },
    description: { type: String, default: "" },
    coverImage: { type: String, default: "" },
    /** More photos (https links) for quote PDFs: gallery and day pictures. */
    images: { type: [String], default: [] },
    active: { type: Boolean, default: true, index: true },
  },
  { timestamps: true },
);

export const Destination: Model<InferSchemaType<typeof DestinationSchema>> =
  mongoose.models.Destination ?? mongoose.model("Destination", DestinationSchema);
