import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectCleanerDB } from "../../_lib/cleanerDb";
import { getCleanerStaffModel } from "../../_models/CleanerStaff";

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const orderedIds = Array.isArray(body?.orderedIds) ? body.orderedIds : [];

    if (
      orderedIds.length === 0 ||
      !orderedIds.every((id: unknown) => typeof id === "string" && Types.ObjectId.isValid(id))
    ) {
      return NextResponse.json(
        { error: "Danh sách thứ tự không hợp lệ." },
        { status: 400 }
      );
    }

    const conn = await connectCleanerDB();
    const CleanerStaff = getCleanerStaffModel(conn);

    await CleanerStaff.bulkWrite(
      orderedIds.map((id: string, index: number) => ({
        updateOne: {
          filter: { _id: new Types.ObjectId(id) },
          update: { $set: { order: index } },
        },
      }))
    );

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("PUT /api/staff-cleaner/staff/reorder error:", error);
    return NextResponse.json(
      { error: "Không thể cập nhật thứ tự mặc định." },
      { status: 500 }
    );
  }
}
