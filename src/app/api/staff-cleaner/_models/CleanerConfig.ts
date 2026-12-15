import { Connection, Model, Schema, Types } from "mongoose";

export interface ICleanerConfig {
  _id: Types.ObjectId;
  key: string;
  anchorDate: string; // YYYY-MM-DD (Monday of initial rotation week)
  createdAt: Date;
  updatedAt: Date;
}

const CleanerConfigSchema = new Schema<ICleanerConfig>(
  {
    key: { type: String, required: true, unique: true },
    anchorDate: { type: String, required: true },
  },
  { timestamps: true }
);

export function getCleanerConfigModel(conn: Connection): Model<ICleanerConfig> {
  return (
    (conn.models.CleanerConfig as Model<ICleanerConfig>) ||
    conn.model<ICleanerConfig>("CleanerConfig", CleanerConfigSchema)
  );
}
