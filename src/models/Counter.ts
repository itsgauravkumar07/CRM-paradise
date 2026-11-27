import mongoose, { Schema, type Model } from "mongoose";

/** Atomic sequence numbers, e.g. _id "itinerary-2026" → next quote number. */
const CounterSchema = new Schema({ _id: { type: String, required: true }, seq: { type: Number, default: 0 } }, { versionKey: false });

export const Counter: Model<{ _id: string; seq: number }> = mongoose.models.Counter ?? mongoose.model("Counter", CounterSchema);

export async function nextSeq(id: string) {
  const c = await Counter.findOneAndUpdate({ _id: id }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: "after" }).lean();
  return c!.seq;
}
