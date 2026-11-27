import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const ActivityLogSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", index: true },
  userName: { type: String, default: "" },
  module: { type: String, required: true, index: true },
  action: { type: String, required: true },
  entityId: { type: String, default: "" },
  summary: { type: String, default: "" },
  before: { type: Schema.Types.Mixed, default: null },
  after: { type: Schema.Types.Mixed, default: null },
  at: { type: Date, default: Date.now, index: true },
});

export type ActivityLogDoc = InferSchemaType<typeof ActivityLogSchema> & { _id: mongoose.Types.ObjectId };
export const ActivityLog: Model<InferSchemaType<typeof ActivityLogSchema>> =
  mongoose.models.ActivityLog ?? mongoose.model("ActivityLog", ActivityLogSchema);
