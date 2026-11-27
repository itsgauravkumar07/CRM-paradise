import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const HotelSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    destinationId: { type: Schema.Types.ObjectId, ref: "Destination", required: true, index: true },
    cityId: { type: Schema.Types.ObjectId, ref: "City", required: true, index: true },
    category: { type: String, required: true, index: true },
    stars: { type: Number, min: 0, max: 7, default: 3 },
    address: { type: String, default: "" },
    phone: { type: String, default: "" },
    email: { type: String, default: "" },
    checkIn: { type: String, default: "12:00" },
    checkOut: { type: String, default: "11:00" },
    roomTypes: { type: [String], default: [] },
    amenities: { type: [String], default: [] },
    images: { type: [String], default: [] },
    notes: { type: String, default: "" },
    active: { type: Boolean, default: true, index: true },
  },
  { timestamps: true },
);
HotelSchema.index({ cityId: 1, name: 1 }, { unique: true });

export const Hotel: Model<InferSchemaType<typeof HotelSchema>> = mongoose.models.Hotel ?? mongoose.model("Hotel", HotelSchema);
