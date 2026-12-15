import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectCleanerDB } from "../_lib/cleanerDb";
import { getCleanerDayStatusModel } from "../_models/CleanerDayStatus";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const date = String(body?.date ?? "").trim();
    const staffId = String(body?.staffId ?? "").trim();
    const action = body?.action === "unmark_absent" ? "unmark_absent" : "mark_absent";

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Types.ObjectId.isValid(staffId)) {
      return NextResponse.json(
        { error: "Ngày hoặc nhân viên không hợp lệ." },
        { status: 400 }
      );
    }

    const conn = await connectCleanerDB();
    const CleanerDayStatus = getCleanerDayStatusModel(conn);
    const objectId = new Types.ObjectId(staffId);

    if (action === "mark_absent") {
      await CleanerDayStatus.findOneAndUpdate(
        { date },
        { $addToSet: { absentStaffIds: objectId } },
        { upsert: true, returnDocument: "after" }
      );
    } else {
      await CleanerDayStatus.findOneAndUpdate(
        { date },
        { $pull: { absentStaffIds: objectId } },
        { returnDocument: "after" }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("POST /api/staff-cleaner/absence error:", error);
    return NextResponse.json(
      { error: "Không thể cập nhật trạng thái nghỉ." },
      { status: 500 }
    );
  }
}
