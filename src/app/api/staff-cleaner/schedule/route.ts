import { NextRequest, NextResponse } from "next/server";
import { connectCleanerDB } from "../_lib/cleanerDb";
import { getCleanerStaffModel } from "../_models/CleanerStaff";
import { getCleanerDayStatusModel } from "../_models/CleanerDayStatus";
import {
  addDays,
  buildEmptyDaySchedule,
  computeScheduleMap,
  ensureCleanerSeeded,
  getMondayOfWeek,
  getTodayVN,
  isCleaningDay,
  StaffDTO,
} from "../_lib/schedule";

export async function GET(req: NextRequest) {
  try {
    const conn = await connectCleanerDB();
    const { anchorDate } = await ensureCleanerSeeded(conn);

    const CleanerStaff = getCleanerStaffModel(conn);
    const CleanerDayStatus = getCleanerDayStatusModel(conn);

    const staffDocs = await CleanerStaff.find()
      .sort({ order: 1, createdAt: 1 })
      .lean();

    const staff: StaffDTO[] = staffDocs.map((doc) => ({
      _id: String(doc._id),
      name: doc.name,
      order: doc.order,
    }));

    const today = getTodayVN();
    const weekStartParam = req.nextUrl.searchParams.get("weekStart");
    const weekStart =
      weekStartParam && /^\d{4}-\d{2}-\d{2}$/.test(weekStartParam)
        ? getMondayOfWeek(weekStartParam)
        : getMondayOfWeek(today);

    const weekEnd = addDays(weekStart, 6);
    const nextCleaningEnd = addDays(today, 7);
    const toDate = weekEnd > nextCleaningEnd ? weekEnd : nextCleaningEnd;

    const dayStatuses = await CleanerDayStatus.find({
      date: { $gte: anchorDate, $lte: toDate },
    }).lean();

    const absencesByDate: Record<string, string[]> = {};
    for (const status of dayStatuses) {
      absencesByDate[status.date] = (status.absentStaffIds ?? []).map((id) =>
        String(id)
      );
    }

    const scheduleMap = computeScheduleMap({
      staff,
      absencesByDate,
      anchorDate,
      toDate,
    });

    const todaySchedule =
      scheduleMap[today] ?? buildEmptyDaySchedule(today, today < anchorDate);

    // Find next upcoming cleaning day (useful when today is Fri/Sat/Sun or after hours)
    let nextCleaningDay = null;
    for (let i = 1; i <= 7; i++) {
      const candidateDate = addDays(today, i);
      if (isCleaningDay(candidateDate) && scheduleMap[candidateDate]) {
        nextCleaningDay = scheduleMap[candidateDate];
        break;
      }
    }

    const weekDays = [];
    for (let i = 0; i < 7; i++) {
      const d = addDays(weekStart, i);
      weekDays.push(
        scheduleMap[d] ?? buildEmptyDaySchedule(d, d < anchorDate)
      );
    }

    return NextResponse.json({
      today,
      todaySchedule,
      nextCleaningDay,
      weekStart,
      weekDays,
      staff,
      anchorDate,
    });
  } catch (error) {
    console.error("GET /api/staff-cleaner/schedule error:", error);
    return NextResponse.json(
      { error: "Không thể tải lịch dọn dẹp." },
      { status: 500 }
    );
  }
}
