import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/** Company-wide settings: one document per `key` (currently only "company"; an old "pricing" document may remain, unused). Read via lib/settings.ts. */
const SettingsSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    value: { type: Schema.Types.Mixed, default: {} },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, minimize: false },
);

export const Settings: Model<InferSchemaType<typeof SettingsSchema>> = mongoose.models.Settings ?? mongoose.model("Settings", SettingsSchema);
