import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/**
 * A client quote. Holds its own copy of every choice (days are copied from day plans / packages and can then be
 * edited or typed in as custom days) and the price the salesperson typed in (priceItems), with a snapshot of the
 * total saved in `pricing` (lib/pricing-types.ts QuotePrice).
 * status: draft (work in progress) | quoted (has a price; sent to the client)
 *         | confirmed (client booked) | lost (client said no; lostReason). Confirmed / lost quotes are locked until reopened.
 * version: how many times it was saved as quoted; each of those saves is kept in ItineraryVersion.
 * ops: operations work on a confirmed trip (who handles it, booking checklist, notes). Kept if the quote is reopened.
 */
const DaySchema = new Schema(
  {
    dayPlanId: { type: Schema.Types.ObjectId, ref: "DayPlan", default: null }, // null = custom day
    title: { type: String, default: "" },
    description: { type: String, default: "" },
    cityId: { type: Schema.Types.ObjectId, ref: "City", default: null },
    overnightCityId: { type: Schema.Types.ObjectId, ref: "City", default: null },
    cab: { type: String, enum: ["none", "day", "route"], default: "day" },
    cabRouteId: { type: Schema.Types.ObjectId, ref: "CabRoute", default: null },
    /** Cab mode "day" only: this day's own vehicle (null = the quote's vehicle) and count (0 = the quote's count). */
    vehicleId: { type: Schema.Types.ObjectId, ref: "Vehicle", default: null },
    vehicleCount: { type: Number, default: 0 },
    /** hotelId = saved hotel; hotelId null + hotelName = hotel typed in for this quote. */
    stay: { type: new Schema({ hotelId: { type: Schema.Types.ObjectId, default: null }, hotelName: { type: String, default: "" }, roomType: String, mealPlan: String }, { _id: false }), default: null },
    activityIds: { type: [Schema.Types.ObjectId], default: [] },
    /** Activities typed in for this quote (names only). */
    customActivities: { type: [String], default: [] },
  },
  { _id: false },
);

const ItinerarySchema = new Schema(
  {
    number: { type: String, required: true, unique: true }, // PY-2026-0001
    title: { type: String, default: "", trim: true },
    client: {
      type: new Schema(
        {
          name: { type: String, required: true, trim: true },
          phone: { type: String, default: "", trim: true },
          email: { type: String, default: "", trim: true, lowercase: true },
        },
        { _id: false },
      ),
      required: true,
    },
    destinationId: { type: Schema.Types.ObjectId, ref: "Destination", required: true, index: true },
    packageId: { type: Schema.Types.ObjectId, ref: "Package", default: null },
    tierKey: { type: String, default: "" },
    startDate: { type: Date, required: true },
    rooms: {
      type: [new Schema({ adults: Number, childrenWithBed: Number, childrenNoBed: Number }, { _id: false })],
      default: [],
    },
    /** "trip" = one vehicle for every cab day; "day" = days may have their own vehicle (DaySchema.vehicleId). */
    cabMode: { type: String, enum: ["trip", "day"], default: "trip" },
    vehicleId: { type: Schema.Types.ObjectId, ref: "Vehicle", default: null },
    vehicleCount: { type: Number, default: 1 },
    days: { type: [DaySchema], default: [] },
    addOnIds: { type: [Schema.Types.ObjectId], default: [] },
    /** Price lines typed in by the salesperson: [{key, label, amount (INR, whole group)}]. Internal (not on the PDF). */
    priceItems: { type: [Schema.Types.Mixed], default: [] },
    /** Margin on top of the price lines: {mode: "percent" | "amount", value}. Internal. null = none (older quotes). */
    margin: { type: Schema.Types.Mixed, default: null },
    overview: { type: String, default: "" },
    inclusions: { type: [String], default: [] },
    exclusions: { type: [String], default: [] },
    status: { type: String, enum: ["draft", "quoted", "confirmed", "lost"], default: "draft", index: true },
    /** When it was marked confirmed / lost, and why it was lost. */
    outcomeAt: { type: Date, default: null },
    lostReason: { type: String, default: "" },
    version: { type: Number, default: 0 },
    /** QuotePrice at save time: {lines, pax, total, rounded (= total), perPerson}. Old quotes hold the removed
     *  engine's PricingResult; both keep the final price in `rounded`. */
    pricing: { type: Schema.Types.Mixed, default: null },
    pricedAt: { type: Date, default: null },
    /** Public share link /q/<token>; only while shareEnabled. */
    // No default: a sparse unique index still indexes explicit nulls, so `default: null` made the 2nd quote fail (E11000).
    shareToken: { type: String, index: { unique: true, sparse: true } },
    shareEnabled: { type: Boolean, default: false },
    notes: { type: String, default: "" },
    /** Operations (confirmed trips): assignee, ticked checklist keys (lib/operations.ts OPS_CHECKS), internal notes. */
    ops: {
      type: new Schema(
        {
          assignedTo: { type: Schema.Types.ObjectId, ref: "User", default: null },
          checks: { type: [String], default: [] },
          notes: { type: String, default: "" },
          updatedAt: { type: Date, default: null },
          updatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
        },
        { _id: false },
      ),
      default: null,
    },
    /** PDF / share-page design (lib/quote-styles.ts); "" = company default. */
    pdfStyle: { type: String, default: "" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, minimize: false },
);
ItinerarySchema.index({ createdAt: -1 });
ItinerarySchema.index({ status: 1, startDate: 1 });

export const Itinerary: Model<InferSchemaType<typeof ItinerarySchema>> = mongoose.models.Itinerary ?? mongoose.model("Itinerary", ItinerarySchema);
