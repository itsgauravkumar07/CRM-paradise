import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/** A named cab trip in a destination, e.g. "Srinagar Airport → Houseboat" or "Srinagar → Gulmarg day trip". */
const CabRouteSchema = new Schema(
  {
    destinationId: { type: Schema.Types.ObjectId, ref: "Destination", required: true, index: true },
    name: { type: String, required: true, trim: true },
    kind: { type: String, enum: ["transfer", "sightseeing", "intercity"], default: "transfer" },
    fromCityId: { type: Schema.Types.ObjectId, ref: "City", default: null },
    toCityId: { type: Schema.Types.ObjectId, ref: "City", default: null },
    /** Approximate distance, used by per-km rates */
    km: { type: Number, min: 0, default: null },
    hours: { type: Number, min: 0, default: null },
    active: { type: Boolean, default: true, index: true },
  },
  { timestamps: true },
);
CabRouteSchema.index({ destinationId: 1, name: 1 }, { unique: true });

export const CabRoute: Model<InferSchemaType<typeof CabRouteSchema>> = mongoose.models.CabRoute ?? mongoose.model("CabRoute", CabRouteSchema);
