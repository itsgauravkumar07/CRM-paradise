import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/**
 * An uploaded master-data photo (hotel, activity, destination, package, vehicle). Records keep only its link
 * `/files/photo/<id>` in their usual images / coverImage / image fields, so links and uploads mix freely.
 * Served PUBLICLY by /files/photo/[id] (quote PDFs and the client share page show them). JPEG / PNG / WebP only,
 * checked by file signature (lib/photos.ts). The browser shrinks photos before upload (longest side 1600 px).
 * Bytes never change: a new upload is a new document (so the route can cache forever).
 */
const PhotoSchema = new Schema(
  {
    filename: { type: String, default: "" },
    contentType: { type: String, required: true },
    size: { type: Number, required: true },
    data: { type: Buffer, required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

export const Photo: Model<InferSchemaType<typeof PhotoSchema>> = mongoose.models.Photo ?? mongoose.model("Photo", PhotoSchema);
