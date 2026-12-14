import { NextResponse } from "next/server";
import { connectBarcodesDB } from "../_lib/barcodeDb";
import { getBarcodeRecordModel, IBarcodeImageInfo } from "../_models/BarcodeItem";

const SHEET_CSV_URL =
  "https://docs.google.com/spreadsheets/d/1wNOu_f6JGJomiTa3WbbR9psc-Tza2dUShyNncIeROlQ/export?format=csv&gid=1226121113";

export interface SheetBarcodeItem {
  index: number;
  barcode: string;
  rowInSheet: number;
  status: "pending" | "loading" | "done" | "error";
  nameVn: string;
  nameKr: string;
  price: number;
  images: (IBarcodeImageInfo & { proxyUrl: string })[];
  totalImages: number;
  isCached: boolean;
  error?: string;
}

/** Parse RFC-4180 CSV text into rows of strings. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r") {
      if (text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function toProxyUrl(url: string): string {
  return `/api/barcode/image-proxy?url=${encodeURIComponent(url)}`;
}

export async function GET() {
  try {
    const res = await fetch(SHEET_CSV_URL, {
      headers: { "User-Agent": "Mozilla/5.0" },
      cache: "no-store",
    });
    if (!res.ok) {
      return NextResponse.json(
        { error: `Không thể tải Google Sheet (${res.status})` },
        { status: 502 }
      );
    }

    const csvText = await res.text();
    const rows = parseCsv(csvText);
    if (rows.length === 0) {
      return NextResponse.json({
        items: [],
        stats: { total: 0, completed: 0, pending: 0, withImages: 0, noImages: 0 },
      });
    }

    let barcodeCol = -1;
    let skuCol = -1;
    let printCol = -1;

    rows[0].forEach((colName, idx) => {
      const upper = colName.trim().toUpperCase();
      if (upper === "BARCODE") barcodeCol = idx;
      else if (upper === "SKU") skuCol = idx;
      else if (upper === "PRINT") printCol = idx;
    });

    if (barcodeCol === -1) {
      barcodeCol = skuCol !== -1 && rows[0].length > 1 ? 1 : 0;
    }
    if (printCol === -1) {
      printCol = rows[0].length > 2 ? 2 : 1;
    }

    const rawItems: { index: number; barcode: string; rowInSheet: number }[] = [];
    let idx = 1;
    for (let r = 1; r < rows.length; r++) {
      const row = rows[r];
      let barcode = barcodeCol >= 0 && row[barcodeCol] ? row[barcodeCol].trim() : "";
      if ((barcode === "" || barcode === ".") && skuCol >= 0 && row[skuCol]) {
        barcode = row[skuCol].trim();
      }
      if (barcode === ".") barcode = "";

      const printVal = printCol >= 0 && row[printCol] ? row[printCol].trim().toUpperCase() : "";
      if (barcode !== "" && printVal === "FALSE") {
        rawItems.push({ index: idx++, barcode, rowInSheet: r + 1 });
      }
    }

    const conn = await connectBarcodesDB();
    const BarcodeRecord = getBarcodeRecordModel(conn);
    const cachedDocs = await BarcodeRecord.find({
      barcode: { $in: rawItems.map((it) => it.barcode) },
    }).lean();

    const cacheMap = new Map(cachedDocs.map((doc) => [doc.barcode, doc]));

    let completed = 0;
    let withImages = 0;
    let noImages = 0;

    const items: SheetBarcodeItem[] = rawItems.map((raw) => {
      const cached = cacheMap.get(raw.barcode);
      if (cached && cached.status === "done") {
        completed++;
        if (cached.images.length > 0) withImages++;
        else noImages++;

        return {
          index: raw.index,
          barcode: raw.barcode,
          rowInSheet: raw.rowInSheet,
          status: "done",
          nameVn: cached.nameVn || "",
          nameKr: cached.nameKr || "",
          price: cached.price || 0,
          images: cached.images.map((img) => ({
            url: img.url,
            fileName: img.fileName,
            storedFileName: img.storedFileName,
            downloadName: img.downloadName,
            proxyUrl: toProxyUrl(img.url),
          })),
          totalImages: cached.images.length,
          isCached: true,
        };
      }

      return {
        index: raw.index,
        barcode: raw.barcode,
        rowInSheet: raw.rowInSheet,
        status: "pending",
        nameVn: "",
        nameKr: "",
        price: 0,
        images: [],
        totalImages: 0,
        isCached: false,
      };
    });

    return NextResponse.json({
      items,
      stats: {
        total: items.length,
        completed,
        pending: items.length - completed,
        withImages,
        noImages,
      },
    });
  } catch (err) {
    console.error("GET /api/barcode/sheet error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi đồng bộ Google Sheet" },
      { status: 500 }
    );
  }
}
