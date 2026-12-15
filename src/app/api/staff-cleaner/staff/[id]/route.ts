import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectCleanerDB } from "../../_lib/cleanerDb";
import { getCleanerStaffModel } from "../../_models/CleanerStaff";
import { getCleanerDayStatusModel } from "../../_models/CleanerDayStatus";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { error: "ID nhân viên không hợp lệ." },
        { status: 400 }
      );
    }

    const body = await req.json();
    const name = String(body?.name ?? "").trim();
    if (!name) {
      return NextResponse.json(
        { error: "Tên nhân viên không được để trống." },
        { status: 400 }
      );
    }

    const conn = await connectCleanerDB();
    const CleanerStaff = getCleanerStaffModel(conn);
    const updated = await CleanerStaff.findByIdAndUpdate(
      id,
      { $set: { name } },
      { returnDocument: "after" }
    ).lean();

    if (!updated) {
      return NextResponse.json(
        { error: "Không tìm thấy nhân viên." },
        { status: 404 }
      );
    }

    return NextResponse.json(updated);
  } catch (error) {
    console.error("PATCH /api/staff-cleaner/staff/[id] error:", error);
    return NextResponse.json(
      { error: "Không thể cập nhật nhân viên." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { error: "ID nhân viên không hợp lệ." },
        { status: 400 }
      );
    }

    const conn = await connectCleanerDB();
    const CleanerStaff = getCleanerStaffModel(conn);
    const CleanerDayStatus = getCleanerDayStatusModel(conn);

    const deleted = await CleanerStaff.findByIdAndDelete(id);
    if (!deleted) {
      return NextResponse.json(
        { error: "Không tìm thấy nhân viên." },
        { status: 404 }
      );
    }

    // Clean up absence references for deleted staff
    await CleanerDayStatus.updateMany(
      {},
      { $pull: { absentStaffIds: new Types.ObjectId(id) } }
    );

    // Re-normalize remaining staff order
    const remaining = await CleanerStaff.find()
      .sort({ order: 1, createdAt: 1 })
      .lean();

    if (remaining.length > 0) {
      await CleanerStaff.bulkWrite(
        remaining.map((doc, idx) => ({
          updateOne: {
            filter: { _id: doc._id },
            update: { $set: { order: idx } },
          },
        }))
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/staff-cleaner/staff/[id] error:", error);
    return NextResponse.json(
      { error: "Không thể xoá nhân viên." },
      { status: 500 }
    );
  }
}
