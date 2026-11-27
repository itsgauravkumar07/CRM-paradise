import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/**
 * A reminder to contact the client about a quote. Belongs to the quote's owner (ownerId = itinerary.createdBy),
 * so it shows on their dashboard. dueAt is a day (UTC midnight). Done follow-ups are kept as a contact history.
 */
const FollowUpSchema = new Schema(
  {
    itineraryId: { type: Schema.Types.ObjectId, ref: "Itinerary", required: true, index: true },
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    dueAt: { type: Date, required: true },
    note: { type: String, default: "", trim: true },
    done: { type: Boolean, default: false },
    doneAt: { type: Date, default: null },
    doneBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    /** What happened when it was done (e.g. "Client wants a cheaper hotel"). */
    result: { type: String, default: "", trim: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);
FollowUpSchema.index({ done: 1, ownerId: 1, dueAt: 1 });

export const FollowUp: Model<InferSchemaType<typeof FollowUpSchema>> = mongoose.models.FollowUp ?? mongoose.model("FollowUp", FollowUpSchema);
