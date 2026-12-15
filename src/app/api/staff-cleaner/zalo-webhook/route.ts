import { NextRequest, NextResponse } from "next/server";
import { connectCleanerDB } from "../_lib/cleanerDb";
import { getCleanerBotGroupModel } from "../_models/CleanerBotGroup";
import { getTodayCleanerMessage, sendZaloMessage } from "../_lib/zaloBot";

function normalizeCommand(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export async function POST(req: NextRequest) {
  try {
    const expectedSecret =
      process.env.ZALO_WEBHOOK_SECRET?.trim() ||
      "cleaner-zalo-webhook-secret-2026";
    const headerSecret = req.headers.get("x-bot-api-secret-token");
    if (headerSecret !== expectedSecret) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    const payload = await req.json().catch(() => null);
    if (!payload) {
      return NextResponse.json({ ok: true });
    }

    const chatId: string | undefined = payload?.message?.chat?.id;
    const rawText: string = String(payload?.message?.text ?? "").trim();

    if (!chatId) {
      return NextResponse.json({ ok: true });
    }

    const conn = await connectCleanerDB();
    const CleanerBotGroup = getCleanerBotGroupModel(conn);

    // Auto-register group/chatId for 8:00 AM Mon-Thu reminders
    await CleanerBotGroup.findOneAndUpdate(
      { chatId },
      { $set: { isActive: true, lastMessageAt: new Date() } },
      { upsert: true, returnDocument: "after" }
    );

    if (!rawText) {
      return NextResponse.json({ ok: true });
    }

    const cmd = normalizeCommand(rawText);

    if (
      cmd.includes("/hom nay ai truc") ||
      cmd.includes("/aitruc")
    ) {
      const { message } = await getTodayCleanerMessage(conn);
      await sendZaloMessage(chatId, message);
    } else if (cmd.includes("/dangky") || cmd.includes("/dang ky")) {
      await sendZaloMessage(
        chatId,
        "✅ Đã đăng ký nhóm này nhận nhắc nhở lịch dọn dẹp lúc 8:00 sáng (Thứ 2 – Thứ 5).",
        { sendSticker: false }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("POST /api/staff-cleaner/zalo-webhook error:", error);
    // Return 200 so Zalo does not endlessly retry on transient errors
    return NextResponse.json({ ok: false });
  }
}
