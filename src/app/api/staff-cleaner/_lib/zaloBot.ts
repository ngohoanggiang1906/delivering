import { Connection } from "mongoose";
import { getCleanerStaffModel } from "../_models/CleanerStaff";
import { getCleanerDayStatusModel } from "../_models/CleanerDayStatus";
import {
  addDays,
  buildEmptyDaySchedule,
  computeScheduleMap,
  ensureCleanerSeeded,
  getTodayVN,
  isCleaningDay,
  StaffDTO,
} from "./schedule";

const ZALO_API_BASE = "https://bot-api.zaloplatforms.com";
const DEFAULT_STICKER_ID = "6a7a792d4568ac36f579";

function getBotToken(): string {
  const token = process.env.BOT_CLEANER_TOKEN?.trim();
  if (!token) {
    throw new Error("Thiếu biến môi trường BOT_CLEANER_TOKEN.");
  }
  return token;
}

export async function sendZaloSticker(chatId: string, sticker: string) {
  const token = getBotToken();
  const res = await fetch(`${ZALO_API_BASE}/bot${token}/sendSticker`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, sticker }),
  });
  return res.json().catch(() => null);
}

export async function sendZaloMessage(
  chatId: string,
  text: string,
  options?: { sendSticker?: boolean }
) {
  const token = getBotToken();
  const res = await fetch(`${ZALO_API_BASE}/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text }),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok || data?.ok === false) {
    throw new Error(
      `Zalo sendMessage failed (${res.status}): ${JSON.stringify(data)}`
    );
  }

  if (options?.sendSticker !== false) {
    try {
      await sendZaloSticker(chatId, DEFAULT_STICKER_ID);
    } catch (err) {
      console.error("Zalo sendSticker failed:", err);
    }
  }

  return data;
}

export async function setZaloWebhook(webhookUrl: string, secretToken?: string) {
  const token = getBotToken();
  const payload: Record<string, string> = { url: webhookUrl };
  if (secretToken) {
    payload.secret_token = secretToken;
  }

  const res = await fetch(`${ZALO_API_BASE}/bot${token}/setWebhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return res.json();
}

export async function getZaloWebhookInfo() {
  const token = getBotToken();
  const res = await fetch(`${ZALO_API_BASE}/bot${token}/getWebhookInfo`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  return res.json();
}

export async function getTodayCleanerMessage(conn: Connection): Promise<{
  isCleaningDay: boolean;
  date: string;
  message: string;
}> {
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
  const toDate = addDays(today, 7);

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

  if (!todaySchedule.isCleaningDay) {
    let nextText = "";
    for (let i = 1; i <= 7; i++) {
      const candidate = addDays(today, i);
      if (isCleaningDay(candidate) && scheduleMap[candidate]?.assignedStaff) {
        const nextDay = scheduleMap[candidate];
        nextText = `\nLịch kế tiếp (${nextDay.dayLabel}, ${nextDay.dateLabel}): ${nextDay.assignedStaff!.name}`;
        break;
      }
    }
    return {
      isCleaningDay: false,
      date: today,
      message: `Hôm nay (${todaySchedule.dayLabel}, ${todaySchedule.dateLabel}) không có lịch dọn dẹp (chỉ dọn từ Thứ 2 – Thứ 5).${nextText}`,
    };
  }

  if (todaySchedule.isBeforeAnchor) {
    return {
      isCleaningDay: true,
      date: today,
      message: `Lịch dọn dẹp áp dụng từ ngày ${anchorDate}.`,
    };
  }

  if (!todaySchedule.assignedStaff) {
    return {
      isCleaningDay: true,
      date: today,
      message: `Hôm nay (${todaySchedule.dayLabel}, ${todaySchedule.dateLabel}) tất cả nhân viên đều đang báo nghỉ.`,
    };
  }

  const shiftedNote =
    todaySchedule.skippedStaff.length > 0
      ? `\n🌸 Lịch được điều chỉnh một chút vì ${todaySchedule.skippedStaff
          .map((s) => s.name)
          .join(", ")} đang nghỉ nhé!`
      : "";

  return {
    isCleaningDay: true,
    date: today,
    message: `🧸 Ting ting! Hôm nay (${todaySchedule.dayLabel}, ${todaySchedule.dateLabel}) đến lượt ${todaySchedule.assignedStaff.name} trở thành "chiến thần vệ sinh" của văn phòng rồi! 🧹✨${shiftedNote}\n💖 Cùng nhau giữ văn phòng sạch xinh, thơm tho nhé!`,
  };
}
