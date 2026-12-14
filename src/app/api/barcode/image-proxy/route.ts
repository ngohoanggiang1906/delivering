import { NextRequest, NextResponse } from "next/server";

const ALLOWED_HOSTS = new Set([
  "d244cq7778tjzx.cloudfront.net",
  "store.youthmarketvn.com",
]);

export async function GET(req: NextRequest) {
  const rawUrl = req.nextUrl.searchParams.get("url");
  const downloadName = req.nextUrl.searchParams.get("download");

  if (!rawUrl) {
    return NextResponse.json({ error: "Thiếu tham số url" }, { status: 400 });
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return NextResponse.json({ error: "URL không hợp lệ" }, { status: 400 });
  }

  if (parsed.protocol !== "https:" || !ALLOWED_HOSTS.has(parsed.hostname)) {
    return NextResponse.json({ error: "Host không được phép" }, { status: 403 });
  }

  try {
    const upstream = await fetch(parsed.toString(), {
      headers: { "User-Agent": "Mozilla/5.0" },
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { error: `Không thể tải ảnh (${upstream.status})` },
        { status: 502 }
      );
    }

    const contentType = upstream.headers.get("content-type") || "image/jpeg";
    const buffer = await upstream.arrayBuffer();

    const headers: Record<string, string> = {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=86400",
      "Access-Control-Allow-Origin": "*",
    };

    if (downloadName) {
      const safeName = downloadName.replace(/[^a-zA-Z0-9._-]/g, "_");
      headers["Content-Disposition"] = `attachment; filename="${safeName}"`;
    }

    return new NextResponse(buffer, { status: 200, headers });
  } catch (err) {
    console.error("GET /api/barcode/image-proxy error:", err);
    return NextResponse.json(
      { error: "Lỗi proxy tải ảnh" },
      { status: 502 }
    );
  }
}
