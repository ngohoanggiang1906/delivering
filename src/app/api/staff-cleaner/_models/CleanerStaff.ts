import { Connection, Model, Schema, Types } from "mongoose";

export interface ICleanerStaff {
  _id: Types.ObjectId;
  name: string;
  order: number;
  createdAt: Date;
  updatedAt: Date;
}

const CleanerStaffSchema = new Schema<ICleanerStaff>(
  {
    name: { type: String, required: true, trim: true },
    order: { type: Number, required: true, default: 0 },
  },
  { timestamps: true }
);

export function getCleanerStaffModel(conn: Connection): Model<ICleanerStaff> {
  return (
    (conn.models.CleanerStaff as Model<ICleanerStaff>) ||
    conn.model<ICleanerStaff>("CleanerStaff", CleanerStaffSchema)
  );
}
