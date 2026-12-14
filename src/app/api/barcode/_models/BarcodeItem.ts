import { Connection, Model, Schema } from "mongoose";

export interface IBarcodeImageInfo {
  url: string;
  fileName: string;
  storedFileName: string;
  downloadName: string;
}

export interface IBarcodeRecord {
  barcode: string;
  nameVn: string;
  nameKr: string;
  price: number;
  images: IBarcodeImageInfo[];
  totalImages: number;
  status: "done" | "error";
  error?: string;
  createdAt: Date;
  updatedAt: Date;
}

const BarcodeImageSchema = new Schema<IBarcodeImageInfo>(
  {
    url: { type: String, required: true },
    fileName: { type: String, default: "" },
    storedFileName: { type: String, default: "" },
    downloadName: { type: String, required: true },
  },
  { _id: false }
);

const BarcodeRecordSchema = new Schema<IBarcodeRecord>(
  {
    barcode: { type: String, required: true, unique: true, trim: true, index: true },
    nameVn: { type: String, default: "" },
    nameKr: { type: String, default: "" },
    price: { type: Number, default: 0 },
    images: { type: [BarcodeImageSchema], default: [] },
    totalImages: { type: Number, default: 0 },
    status: { type: String, enum: ["done", "error"], default: "done" },
    error: { type: String, default: "" },
  },
  { timestamps: true }
);

export function getBarcodeRecordModel(conn: Connection): Model<IBarcodeRecord> {
  return (
    (conn.models.BarcodeRecord as Model<IBarcodeRecord>) ||
    conn.model<IBarcodeRecord>("BarcodeRecord", BarcodeRecordSchema)
  );
}
