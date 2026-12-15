import { Connection } from "mongoose";
import { getCleanerStaffModel } from "../_models/CleanerStaff";
import { getCleanerConfigModel } from "../_models/CleanerConfig";

export const DEFAULT_CLEANER_NAMES = [
  "Nhi",
  "Thảo",
  "Hoa",
  "Linh",
  "Thuỷ",
  "Hùng",
  "Giang",
];

export interface StaffDTO {
  _id: string;
  name: string;
  order: number;
}

export interface DayScheduleDTO {
  date: string;
  dayOfWeek: number; // 0=CN, 1=T2, ... 6=T7
  dayLabel: string;
  dateLabel: string;
  isCleaningDay: boolean;
  isBeforeAnchor: boolean;
  assignedStaff: StaffDTO | null;
  defaultStaff: StaffDTO | null;
  skippedStaff: StaffDTO[];
  absentStaff: StaffDTO[];
}

const WEEKDAY_LABELS = [
  "Chủ nhật",
  "Thứ 2",
  "Thứ 3",
  "Thứ 4",
  "Thứ 5",
  "Thứ 6",
  "Thứ 7",
];

export function getTodayVN(): string {
  const vn = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return vn.toISOString().slice(0, 10);
}

export function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function getDayOfWeek(dateStr: string): number {
  const d = new Date(`${dateStr}T00:00:00Z`);
  return d.getUTCDay();
}

export function getMondayOfWeek(dateStr: string): string {
  const dow = getDayOfWeek(dateStr);
  const diff = dow === 0 ? -6 : 1 - dow;
  return addDays(dateStr, diff);
}

export function isCleaningDay(dateStr: string): boolean {
  const dow = getDayOfWeek(dateStr);
  return dow >= 1 && dow <= 4; // Thứ 2 -> Thứ 5
}

export function formatDateVN(dateStr: string): {
  dayOfWeek: number;
  dayLabel: string;
  dateLabel: string;
} {
  const [y, m, d] = dateStr.split("-");
  const dow = getDayOfWeek(dateStr);
  return {
    dayOfWeek: dow,
    dayLabel: WEEKDAY_LABELS[dow],
    dateLabel: `${d}/${m}/${y}`,
  };
}

export async function ensureCleanerSeeded(conn: Connection) {
  const CleanerStaff = getCleanerStaffModel(conn);
  const CleanerConfig = getCleanerConfigModel(conn);

  const staffCount = await CleanerStaff.countDocuments();
  if (staffCount === 0) {
    await CleanerStaff.insertMany(
      DEFAULT_CLEANER_NAMES.map((name, index) => ({
        name,
        order: index,
      }))
    );
  }

  let config = await CleanerConfig.findOne({ key: "default" });
  if (!config) {
    const monday = getMondayOfWeek(getTodayVN());
    config = await CleanerConfig.create({
      key: "default",
      anchorDate: monday,
    });
  }

  return { anchorDate: config.anchorDate };
}

export function computeScheduleMap(params: {
  staff: StaffDTO[];
  absencesByDate: Record<string, string[]>;
  anchorDate: string;
  toDate: string;
}): Record<string, DayScheduleDTO> {
  const { staff, absencesByDate, anchorDate, toDate } = params;
  const staffById = new Map(staff.map((s) => [s._id, s]));
  const result: Record<string, DayScheduleDTO> = {};

  if (toDate < anchorDate) {
    return result;
  }

  let ptr = 0;
  let cur = anchorDate;

  while (cur <= toDate) {
    const { dayOfWeek, dayLabel, dateLabel } = formatDateVN(cur);
    const cleaning = isCleaningDay(cur);
    const absentIds = absencesByDate[cur] ?? [];
    const absentStaff = absentIds
      .map((id) => staffById.get(id))
      .filter((s): s is StaffDTO => Boolean(s));

    if (!cleaning || staff.length === 0) {
      result[cur] = {
        date: cur,
        dayOfWeek,
        dayLabel,
        dateLabel,
        isCleaningDay: cleaning,
        isBeforeAnchor: false,
        assignedStaff: null,
        defaultStaff: null,
        skippedStaff: [],
        absentStaff,
      };
      cur = addDays(cur, 1);
      continue;
    }

    const absentSet = new Set(absentIds);
    const defaultStaff = staff[ptr % staff.length];
    const skippedStaff: StaffDTO[] = [];
    let assignedStaff: StaffDTO | null = null;

    for (let offset = 0; offset < staff.length; offset++) {
      const candidateIdx = (ptr + offset) % staff.length;
      const candidate = staff[candidateIdx];
      if (!absentSet.has(candidate._id)) {
        assignedStaff = candidate;
        ptr = (candidateIdx + 1) % staff.length;
        break;
      }
      skippedStaff.push(candidate);
    }

    result[cur] = {
      date: cur,
      dayOfWeek,
      dayLabel,
      dateLabel,
      isCleaningDay: true,
      isBeforeAnchor: false,
      assignedStaff,
      defaultStaff,
      skippedStaff,
      absentStaff,
    };

    cur = addDays(cur, 1);
  }

  return result;
}

export function buildEmptyDaySchedule(
  date: string,
  isBeforeAnchor: boolean
): DayScheduleDTO {
  const { dayOfWeek, dayLabel, dateLabel } = formatDateVN(date);
  return {
    date,
    dayOfWeek,
    dayLabel,
    dateLabel,
    isCleaningDay: isCleaningDay(date),
    isBeforeAnchor,
    assignedStaff: null,
    defaultStaff: null,
    skippedStaff: [],
    absentStaff: [],
  };
}
