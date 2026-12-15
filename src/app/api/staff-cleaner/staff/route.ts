import { NextRequest, NextResponse } from "next/server";
import { connectCleanerDB } from "../_lib/cleanerDb";
import { getCleanerStaffModel } from "../_models/CleanerStaff";
import { ensureCleanerSeeded } from "../_lib/schedule";

export async function GET() {
  try {
    const conn = await connectCleanerDB();
    await ensureCleanerSeeded(conn);
    const CleanerStaff = getCleanerStaffModel(conn);
    const staff = await CleanerStaff.find()
      .sort({ order: 1, createdAt: 1 })
      .lean();
    return NextResponse.json(staff);
  } catch (error) {
    console.error("GET /api/staff-cleaner/staff error:", error);
    return NextResponse.json(
      { error: "Không thể tải danh sách nhân viên." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const name = String(body?.name ?? "").trim();

    if (!name) {
      return NextResponse.json(
        { error: "Vui lòng nhập tên nhân viên." },
        { status: 400 }
      );
    }

    const conn = await connectCleanerDB();
    await ensureCleanerSeeded(conn);
    const CleanerStaff = getCleanerStaffModel(conn);

    const lastStaff = await CleanerStaff.findOne().sort({ order: -1 }).lean();
    const nextOrder = lastStaff ? lastStaff.order + 1 : 0;

    const created = await CleanerStaff.create({ name, order: nextOrder });
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("POST /api/staff-cleaner/staff error:", error);
    return NextResponse.json(
      { error: "Không thể thêm nhân viên." },
      { status: 500 }
    );
  }
}
