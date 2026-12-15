import { NextRequest, NextResponse } from "next/server";
import { connectCleanerDB } from "../_lib/cleanerDb";
import { getCleanerBotGroupModel } from "../_models/CleanerBotGroup";
import { getTodayCleanerMessage, sendZaloMessage } from "../_lib/zaloBot";

async function handleCron(req: NextRequest) {
  try {
    const cronSecret = process.env.CRON_SECRET?.trim();
    if (cronSecret) {
      const authHeader = req.headers.get("authorization");
      if (authHeader !== `Bearer ${cronSecret}`) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
    }

    const conn = await connectCleanerDB();
    const { isCleaningDay, date, message } = await getTodayCleanerMessage(conn);

    if (!isCleaningDay) {
      return NextResponse.json({
        ok: true,
        skipped: true,
        date,
        reason: "Không phải ngày dọn dẹp (Thứ 2 – Thứ 5).",
      });
    }

    const CleanerBotGroup = getCleanerBotGroupModel(conn);
    const groups = await CleanerBotGroup.find({ isActive: true }).lean();

    const chatIds = new Set<string>(groups.map((g) => g.chatId));
    const envChatId = process.env.ZALO_CLEANER_CHAT_ID?.trim();
    if (envChatId) {
      chatIds.add(envChatId);
    }

    const results: { chatId: string; ok: boolean; error?: string }[] = [];
    for (const chatId of chatIds) {
      try {
        await sendZaloMessage(chatId, message);
        results.push({ chatId, ok: true });
      } catch (err) {
        results.push({
          chatId,
          ok: false,
          error: err instanceof Error ? err.message : "Send failed",
        });
      }
    }

    return NextResponse.json({
      ok: true,
      date,
      sentCount: results.filter((r) => r.ok).length,
      totalGroups: chatIds.size,
      results,
    });
  } catch (error) {
    console.error("Cron /api/staff-cleaner/cron error:", error);
    return NextResponse.json(
      { error: "Không thể chạy cron nhắc nhở." },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  return handleCron(req);
}

export async function POST(req: NextRequest) {
  return handleCron(req);
}
