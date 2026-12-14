import { NextRequest, NextResponse } from "next/server";
import path from "node:path";
import { connectBarcodesDB } from "../_lib/barcodeDb";
import { getBarcodeRecordModel, IBarcodeImageInfo } from "../_models/BarcodeItem";

const BASE_API_URL =
  "https://store.youthmarketvn.com/store/product?endDate&isManageStock&isOrderable&isShow&limit=1&managementSource=&page=1&productCategoryNo&regDate=&searchText=%s&startDate&storeNo&userNo=20168";
const CLOUDFRONT_BASE = "https://d244cq7778tjzx.cloudfront.net/origin/";
const MAX_BATCH_SIZE = 20;

interface YouthMarketAPIResponse {
  list?: Array<{
    nameKr?: string;
    nameVn?: string;
    price?: number;
    file?: {
      fileName?: string;
      storedFileName?: string;
    } | null;
  }>;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function toProxyUrl(url: string): string {
  return `/api/barcode/image-proxy?url=${encodeURIComponent(url)}`;
}

async function fetchFromRemote(barcode: string) {
  const apiUrl = BASE_API_URL.replace("%s", encodeURIComponent(barcode));
  const res = await fetch(apiUrl, {
    headers: { "User-Agent": "Mozilla/5.0" },
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`API trả về mã ${res.status}`);
  }

  const data = (await res.json()) as YouthMarketAPIResponse;
  let nameVn = "";
  let nameKr = "";
  let price = 0;
  const images: IBarcodeImageInfo[] = [];

  for (const prod of data.list ?? []) {
    if (!nameVn && prod.nameVn) nameVn = prod.nameVn;
    if (!nameKr && prod.nameKr) nameKr = prod.nameKr;
    if (!price && prod.price && prod.price > 0) price = prod.price;

    const stored = prod.file?.storedFileName?.trim();
    if (stored) {
      const fullUrl =
        stored.startsWith("http://") || stored.startsWith("https://")
          ? stored
          : `${CLOUDFRONT_BASE}${stored}`;
      const fileName = prod.file?.fileName || "";
      const ext = path.posix.extname(fileName) || path.posix.extname(stored) || ".jpg";
      const downloadName = `${barcode}_1${ext}`;

      images.push({
        url: fullUrl,
        fileName,
        storedFileName: stored,
        downloadName,
      });
      // Chỉ lấy ảnh đầu tiên theo rule gốc
      break;
    }
  }

  return { nameVn, nameKr, price, images };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { barcodes?: string[]; force?: boolean };
    const barcodes = Array.isArray(body.barcodes)
      ? body.barcodes.map((b) => String(b).trim()).filter(Boolean).slice(0, MAX_BATCH_SIZE)
      : [];

    if (barcodes.length === 0) {
      return NextResponse.json({ error: "Thiếu danh sách barcodes" }, { status: 400 });
    }

    const conn = await connectBarcodesDB();
    const BarcodeRecord = getBarcodeRecordModel(conn);

    const existingDocs = body.force
      ? []
      : await BarcodeRecord.find({ barcode: { $in: barcodes }, status: "done" }).lean();
    const existingMap = new Map(existingDocs.map((d) => [d.barcode, d]));

    const results = [];

    for (let i = 0; i < barcodes.length; i++) {
      const barcode = barcodes[i];
      const cached = existingMap.get(barcode);

      if (cached) {
        results.push({
          barcode,
          status: "done" as const,
          nameVn: cached.nameVn || "",
          nameKr: cached.nameKr || "",
          price: cached.price || 0,
          images: cached.images.map((img) => ({
            ...img,
            proxyUrl: toProxyUrl(img.url),
          })),
          totalImages: cached.images.length,
          isCached: true,
        });
        continue;
      }

      if (i > 0) {
        // Rate limit ~10 req/s như Go backend
        await sleep(100);
      }

      try {
        const fetched = await fetchFromRemote(barcode);
        await BarcodeRecord.findOneAndUpdate(
          { barcode },
          {
            $set: {
              barcode,
              nameVn: fetched.nameVn,
              nameKr: fetched.nameKr,
              price: fetched.price,
              images: fetched.images,
              totalImages: fetched.images.length,
              status: "done",
              error: "",
            },
          },
          { upsert: true, new: true }
        );

        results.push({
          barcode,
          status: "done" as const,
          nameVn: fetched.nameVn,
          nameKr: fetched.nameKr,
          price: fetched.price,
          images: fetched.images.map((img) => ({
            ...img,
            proxyUrl: toProxyUrl(img.url),
          })),
          totalImages: fetched.images.length,
          isCached: true,
        });
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : "Lỗi gọi API";
        results.push({
          barcode,
          status: "error" as const,
          nameVn: "",
          nameKr: "",
          price: 0,
          images: [],
          totalImages: 0,
          isCached: false,
          error: errMsg,
        });
      }
    }

    return NextResponse.json({ items: results });
  } catch (err) {
    console.error("POST /api/barcode/fetch-batch error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi xử lý fetch-batch" },
      { status: 500 }
    );
  }
}
