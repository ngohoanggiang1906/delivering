import { Connection, Model, Schema, Types } from "mongoose";

export interface ICleanerDayStatus {
  _id: Types.ObjectId;
  date: string; // YYYY-MM-DD
  absentStaffIds: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const CleanerDayStatusSchema = new Schema<ICleanerDayStatus>(
  {
    date: { type: String, required: true, unique: true, trim: true },
    absentStaffIds: [{ type: Schema.Types.ObjectId, ref: "CleanerStaff" }],
  },
  { timestamps: true }
);

export function getCleanerDayStatusModel(
  conn: Connection
): Model<ICleanerDayStatus> {
  return (
    (conn.models.CleanerDayStatus as Model<ICleanerDayStatus>) ||
    conn.model<ICleanerDayStatus>("CleanerDayStatus", CleanerDayStatusSchema)
  );
}
