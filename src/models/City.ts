import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const CitySchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    destinationId: { type: Schema.Types.ObjectId, ref: "Destination", required: true, index: true },
    /** Airport / railway codes, e.g. "SXR" */
    codes: { type: String, default: "", trim: true },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);
CitySchema.index({ destinationId: 1, name: 1 }, { unique: true });

export const City: Model<InferSchemaType<typeof CitySchema>> = mongoose.models.City ?? mongoose.model("City", CitySchema);
