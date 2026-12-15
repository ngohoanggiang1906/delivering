import { NextRequest, NextResponse } from "next/server";
import { connectCleanerDB } from "../_lib/cleanerDb";
import { getCleanerConfigModel } from "../_models/CleanerConfig";
import { getMondayOfWeek } from "../_lib/schedule";

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const rawDate = String(body?.anchorDate ?? "").trim();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
      return NextResponse.json(
        { error: "Ngày bắt đầu chu kỳ không hợp lệ." },
        { status: 400 }
      );
    }

    const anchorDate = getMondayOfWeek(rawDate);
    const conn = await connectCleanerDB();
    const CleanerConfig = getCleanerConfigModel(conn);

    await CleanerConfig.findOneAndUpdate(
      { key: "default" },
      { $set: { anchorDate } },
      { upsert: true, returnDocument: "after" }
    );

    return NextResponse.json({ ok: true, anchorDate });
  } catch (error) {
    console.error("PUT /api/staff-cleaner/config error:", error);
    return NextResponse.json(
      { error: "Không thể cập nhật cấu hình." },
      { status: 500 }
    );
  }
}
