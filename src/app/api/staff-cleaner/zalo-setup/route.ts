import { NextResponse } from "next/server";
import { getZaloWebhookInfo, setZaloWebhook } from "../_lib/zaloBot";

export async function GET() {
  try {
    const info = await getZaloWebhookInfo();
    return NextResponse.json(info);
  } catch (error) {
    console.error("GET /api/staff-cleaner/zalo-setup error:", error);
    return NextResponse.json(
      { error: "Không thể lấy thông tin webhook." },
      { status: 500 }
    );
  }
}

export async function POST() {
  try {
    const deployUrl = process.env.URL_DEPLOY?.trim().replace(/\/$/, "");
    if (!deployUrl) {
      return NextResponse.json(
        { error: "Thiếu biến môi trường URL_DEPLOY." },
        { status: 400 }
      );
    }

    const webhookUrl = `${deployUrl}/api/staff-cleaner/zalo-webhook`;
    const secret =
      process.env.ZALO_WEBHOOK_SECRET?.trim() ||
      "cleaner-zalo-webhook-secret-2026";
    const result = await setZaloWebhook(webhookUrl, secret);

    return NextResponse.json({
      webhookUrl,
      zaloResponse: result,
    });
  } catch (error) {
    console.error("POST /api/staff-cleaner/zalo-setup error:", error);
    return NextResponse.json(
      { error: "Không thể cấu hình webhook Zalo." },
      { status: 500 }
    );
  }
}
