import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/** A vehicle type offered by cab suppliers in a destination, e.g. "Innova Crysta". */
const VehicleSchema = new Schema(
  {
    destinationId: { type: Schema.Types.ObjectId, ref: "Destination", required: true, index: true },
    name: { type: String, required: true, trim: true },
    /** Passengers, excluding the driver */
    capacity: { type: Number, min: 1, max: 60, required: true },
    luggage: { type: Number, min: 0, max: 60, default: null },
    ac: { type: Boolean, default: true },
    notes: { type: String, default: "" },
    /** Photo (https link) shown in the quote PDF's cab section. */
    image: { type: String, default: "" },
    active: { type: Boolean, default: true, index: true },
  },
  { timestamps: true },
);
VehicleSchema.index({ destinationId: 1, name: 1 }, { unique: true });

export const Vehicle: Model<InferSchemaType<typeof VehicleSchema>> = mongoose.models.Vehicle ?? mongoose.model("Vehicle", VehicleSchema);
