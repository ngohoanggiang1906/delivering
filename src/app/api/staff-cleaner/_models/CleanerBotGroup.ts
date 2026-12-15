import { Connection, Model, Schema, Types } from "mongoose";

export interface ICleanerBotGroup {
  _id: Types.ObjectId;
  chatId: string;
  isActive: boolean;
  lastMessageAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const CleanerBotGroupSchema = new Schema<ICleanerBotGroup>(
  {
    chatId: { type: String, required: true, unique: true, trim: true },
    isActive: { type: Boolean, default: true },
    lastMessageAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export function getCleanerBotGroupModel(
  conn: Connection
): Model<ICleanerBotGroup> {
  return (
    (conn.models.CleanerBotGroup as Model<ICleanerBotGroup>) ||
    conn.model<ICleanerBotGroup>("CleanerBotGroup", CleanerBotGroupSchema)
  );
}
