import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { PRICING_VISIBILITY } from "@/lib/permissions";

const RoleSchema = new Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    description: { type: String, default: "" },
    // { itineraries: ["view","create"], ... }
    permissions: { type: Schema.Types.Mixed, default: {} },
    flags: {
      pricingVisibility: { type: String, enum: PRICING_VISIBILITY.map((p) => p.key), default: "final" },
      editOthers: { type: Boolean, default: false },
      approveLowMargin: { type: Boolean, default: false },
    },
    // System roles (Admin) cannot be deleted or lose user management.
    isSystem: { type: Boolean, default: false },
  },
  { timestamps: true, minimize: false },
);

export type RoleDoc = InferSchemaType<typeof RoleSchema> & { _id: mongoose.Types.ObjectId };
export const Role: Model<InferSchemaType<typeof RoleSchema>> =
  mongoose.models.Role ?? mongoose.model("Role", RoleSchema);
