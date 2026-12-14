"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUp,
  Barcode,
  CheckCircle2,
  Clock,
  CloudDownload,
  Copy,
  Download,
  FileText,
  FolderOpen,
  ImageOff,
  Loader2,
  Lock,
  RefreshCw,
  Square,
  X,
} from "lucide-react";
import { generateBarcodeBatchPdf } from "@/lib/barcodePdf";

interface BarcodeImage {
  url: string;
  fileName: string;
  storedFileName: string;
  downloadName: string;
  proxyUrl: string;
}

interface BarcodeItem {
  index: number;
  barcode: string;
  rowInSheet: number;
  status: "pending" | "loading" | "done" | "error";
  nameVn: string;
  nameKr: string;
  price: number;
  images: BarcodeImage[];
  totalImages: number;
  isCached: boolean;
  error?: string;
}

type FilterMode = "all" | "done" | "pending";

const BATCH_SIZE = 24;
const FETCH_CHUNK = 12;
const SHEET_VIEW_URL =
  "https://docs.google.com/spreadsheets/d/1wNOu_f6JGJomiTa3WbbR9psc-Tza2dUShyNncIeROlQ/edit?gid=1226121113#gid=1226121113";

export default function GenerateImgByBarcode() {
  const [items, setItems] = useState<BarcodeItem[]>([]);
  const [loadingSheet, setLoadingSheet] = useState(true);
  const [isFetching, setIsFetching] = useState(false);
  const [isFetchingAll, setIsFetchingAll] = useState(false);
  const [filter, setFilter] = useState<FilterMode>("all");
  const [notice, setNotice] = useState<string | null>(null);
  const [pdfProgress, setPdfProgress] = useState<Record<number, string>>({});
  const [modalImage, setModalImage] = useState<{
    src: string;
    title: string;
    downloadHref: string;
    downloadName: string;
  } | null>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);

  const stopFetchAllRef = useRef(false);
  const itemsRef = useRef<BarcodeItem[]>([]);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const fetchSheetData = useCallback(async () => {
    const res = await fetch("/api/barcode/sheet", { cache: "no-store" });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Không thể tải dữ liệu Sheet");
    }
    return (data.items || []) as BarcodeItem[];
  }, []);

  const loadSheet = useCallback(async () => {
    setLoadingSheet(true);
    try {
      const loaded = await fetchSheetData();
      setItems(loaded);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Lỗi tải Google Sheet");
    } finally {
      setLoadingSheet(false);
    }
  }, [fetchSheetData]);

  useEffect(() => {
    let active = true;
    fetchSheetData()
      .then((loaded) => {
        if (active) setItems(loaded);
      })
      .catch((err) => {
        if (active) {
          setNotice(err instanceof Error ? err.message : "Lỗi tải Google Sheet");
        }
      })
      .finally(() => {
        if (active) setLoadingSheet(false);
      });
    return () => {
      active = false;
    };
  }, [fetchSheetData]);

  useEffect(() => {
    const onScroll = () => setShowScrollTop(window.scrollY > 300);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const stats = useMemo(() => {
    let completed = 0;
    for (const it of items) {
      if (it.status === "done") completed++;
    }
    return {
      total: items.length,
      completed,
      pending: items.length - completed,
    };
  }, [items]);

  const fetchNextBatch = useCallback(async (count = FETCH_CHUNK): Promise<number> => {
    const pendingBarcodes = itemsRef.current
      .filter((it) => it.status === "pending")
      .slice(0, count)
      .map((it) => it.barcode);

    if (pendingBarcodes.length === 0) return 0;

    setIsFetching(true);
    const pendingSet = new Set(pendingBarcodes);
    setItems((prev) =>
      prev.map((it) => (pendingSet.has(it.barcode) ? { ...it, status: "loading" } : it))
    );

    try {
      const res = await fetch("/api/barcode/fetch-batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ barcodes: pendingBarcodes }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Lỗi gọi API fetch-batch");
      }

      const updatedMap = new Map<string, Partial<BarcodeItem>>(
        (data.items || []).map((u: BarcodeItem) => [u.barcode, u])
      );

      setItems((prev) =>
        prev.map((it) => {
          const upd = updatedMap.get(it.barcode);
          return upd ? { ...it, ...upd } : it;
        })
      );
      return pendingBarcodes.length;
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Lỗi lấy ảnh barcode");
      setItems((prev) =>
        prev.map((it) => (pendingSet.has(it.barcode) ? { ...it, status: "pending" } : it))
      );
      return 0;
    } finally {
      setIsFetching(false);
    }
  }, []);

  const handleFetchAll = async () => {
    if (isFetchingAll) {
      stopFetchAllRef.current = true;
      return;
    }
    stopFetchAllRef.current = false;
    setIsFetchingAll(true);
    setNotice("Đang lấy toàn bộ barcode chưa có ảnh (12 mã/lượt)...");

    try {
      while (!stopFetchAllRef.current) {
        const fetchedCount = await fetchNextBatch(FETCH_CHUNK);
        if (fetchedCount === 0) break;
      }
      setNotice(
        stopFetchAllRef.current ? "Đã tạm dừng lấy ảnh." : "Đã hoàn tất lấy tất cả ảnh!"
      );
    } finally {
      setIsFetchingAll(false);
    }
  };

  const handleGeneratePdf = async (batchItems: BarcodeItem[], batchNum: number) => {
    const proxyUrls = batchItems
      .map((it) => it.images[0]?.proxyUrl)
      .filter((u): u is string => Boolean(u));

    if (proxyUrls.length === 0) return;

    setPdfProgress((prev) => ({ ...prev, [batchNum]: `0/${proxyUrls.length}` }));
    setNotice(`Đang ghép background & tạo PDF Nhóm ${batchNum} (${proxyUrls.length} ảnh)...`);

    try {
      await generateBarcodeBatchPdf(proxyUrls, batchNum, (done, total) => {
        setPdfProgress((prev) => ({ ...prev, [batchNum]: `${done}/${total}` }));
      });
      setNotice(`Đã tạo và tải xuống file PDF Nhóm ${batchNum} thành công!`);
    } catch (err) {
      setNotice(err instanceof Error ? `Lỗi tạo PDF: ${err.message}` : "Lỗi tạo PDF");
    } finally {
      setPdfProgress((prev) => {
        const next = { ...prev };
        delete next[batchNum];
        return next;
      });
    }
  };

  const copyBarcode = async (barcode: string) => {
    try {
      await navigator.clipboard.writeText(barcode);
      setNotice(`Đã copy mã: ${barcode}`);
    } catch {
      setNotice(`Mã barcode: ${barcode}`);
    }
  };

  const batches = useMemo(() => {
    const result: { batchNum: number; items: BarcodeItem[]; visibleItems: BarcodeItem[] }[] = [];
    for (let i = 0; i < items.length; i += BATCH_SIZE) {
      const slice = items.slice(i, i + BATCH_SIZE);
      const visible = slice.filter((it) => {
        if (filter === "done") return it.status === "done";
        if (filter === "pending") return it.status !== "done";
        return true;
      });
      if (visible.length > 0) {
        result.push({
          batchNum: Math.floor(i / BATCH_SIZE) + 1,
          items: slice,
          visibleItems: visible,
        });
      }
    }
    return result;
  }, [items, filter]);

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-800">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-[96%] mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="p-1.5 rounded-sm border border-slate-200 text-slate-600 hover:bg-slate-100 transition"
              title="Trang chủ"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="p-1.5 bg-[#47BEF6] text-white rounded-sm">
              <Barcode className="w-4 h-4" />
            </div>
            <div className="flex items-baseline gap-2.5">
              <h1 className="text-sm font-semibold text-slate-900">
                Tạo ảnh &amp; PDF theo Barcode
              </h1>
              <a
                href={SHEET_VIEW_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-slate-500 hover:text-slate-800 underline"
              >
                Google Sheet (Tab NEW)
              </a>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Filter / Stats */}
            <div className="flex items-center gap-1 text-xs">
              <button
                onClick={() => setFilter("all")}
                className={`px-2.5 py-1.5 rounded-sm border transition cursor-pointer ${
                  filter === "all"
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                }`}
              >
                Tổng <span className="font-semibold ml-0.5">{stats.total}</span>
              </button>
              <button
                onClick={() => setFilter("done")}
                className={`px-2.5 py-1.5 rounded-sm border transition cursor-pointer ${
                  filter === "done"
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                }`}
              >
                Đã lấy <span className="font-semibold ml-0.5">{stats.completed}</span>
              </button>
              <button
                onClick={() => setFilter("pending")}
                className={`px-2.5 py-1.5 rounded-sm border transition cursor-pointer ${
                  filter === "pending"
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                }`}
              >
                Chưa lấy <span className="font-semibold ml-0.5">{stats.pending}</span>
              </button>
            </div>

            <button
              onClick={loadSheet}
              disabled={loadingSheet || isFetching}
              className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-sm text-xs font-medium flex items-center gap-1.5 transition disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingSheet ? "animate-spin" : ""}`} />
              Đồng bộ Sheet
            </button>

            <button
              onClick={() => fetchNextBatch(FETCH_CHUNK)}
              disabled={isFetching || isFetchingAll || stats.pending === 0}
              className="px-3.5 py-1.5 bg-[#47BEF6] hover:bg-[#35afe8] text-white rounded-sm text-xs font-medium flex items-center gap-1.5 transition disabled:opacity-50 cursor-pointer"
            >
              {isFetching && !isFetchingAll ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CloudDownload className="w-3.5 h-3.5" />
              )}
              Lấy 12 ảnh tiếp theo
            </button>

            <button
              onClick={handleFetchAll}
              disabled={(!isFetchingAll && stats.pending === 0) || loadingSheet}
              className={`px-3.5 py-1.5 rounded-sm text-xs font-medium flex items-center gap-1.5 border transition disabled:opacity-50 cursor-pointer ${
                isFetchingAll
                  ? "bg-slate-900 hover:bg-slate-800 text-white border-slate-900"
                  : "bg-white hover:bg-slate-50 text-slate-700 border-slate-300"
              }`}
            >
              {isFetchingAll ? (
                <>
                  <Square className="w-3 h-3 fill-current" />
                  Dừng lấy
                </>
              ) : (
                <>
                  <CloudDownload className="w-3.5 h-3.5" />
                  Lấy tất cả
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Notice Banner */}
      {notice && (
        <div className="max-w-[96%] mx-auto px-4 w-full mt-3">
          <div className="bg-white border border-slate-300 text-slate-700 px-3.5 py-2 rounded-sm text-xs flex items-center justify-between">
            <span>{notice}</span>
            <button
              onClick={() => setNotice(null)}
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-[96%] mx-auto px-4 py-4 w-full">
        {loadingSheet ? (
          <div className="py-16 text-center text-slate-500">
            <Loader2 className="w-6 h-6 animate-spin text-slate-500 mx-auto mb-2.5" />
            <p className="text-xs font-medium">Đang tải danh sách barcode từ Google Sheet...</p>
          </div>
        ) : batches.length === 0 ? (
          <div className="py-16 text-center text-slate-400 bg-white rounded-sm border border-slate-200">
            <FolderOpen className="w-8 h-8 mx-auto mb-2.5 text-slate-300" />
            <p className="text-xs font-medium text-slate-600">
              Không có mã vạch nào ở mục này.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {batches.map(({ batchNum, items: batchItems, visibleItems }) => {
              const withImageCount = batchItems.filter((it) => it.images.length > 0).length;
              const isAllReady = withImageCount === batchItems.length && batchItems.length > 0;
              const pdfProg = pdfProgress[batchNum];

              return (
                <section
                  key={batchNum}
                  className="bg-white border border-slate-200 rounded-sm p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-4 border-b border-slate-100">
                    <div className="flex items-center gap-2.5">
                      <span className="text-sm font-semibold text-slate-900">
                        Nhóm {batchNum}
                      </span>
                      <span className="text-xs px-2 py-0.5 rounded-sm bg-slate-100 text-slate-600 border border-slate-200">
                        {withImageCount}/{batchItems.length} đã có ảnh
                      </span>
                    </div>

                    <div>
                      {isAllReady ? (
                        <button
                          onClick={() => handleGeneratePdf(batchItems, batchNum)}
                          disabled={Boolean(pdfProg)}
                          className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-sm text-xs font-medium flex items-center gap-2 transition disabled:opacity-60 cursor-pointer"
                        >
                          {pdfProg ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Đang ghép ảnh ({pdfProg})...</span>
                            </>
                          ) : (
                            <>
                              <FileText className="w-3.5 h-3.5" />
                              <span>
                                Tạo file PDF (1 slide - {batchItems.length} ảnh)
                              </span>
                            </>
                          )}
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400 flex items-center gap-1.5 bg-slate-50 px-3 py-1.5 rounded-sm border border-slate-200">
                          <Lock className="w-3 h-3" />
                          Cần đủ {batchItems.length} ảnh để tạo PDF (hiện có {withImageCount})
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
                    {visibleItems.map((item) => {
                      const img = item.images[0];
                      const downloadHref = img
                        ? `${img.proxyUrl}&download=${encodeURIComponent(img.downloadName)}`
                        : "";

                      return (
                        <div
                          key={item.barcode}
                          className="bg-white border border-slate-200 rounded-sm overflow-hidden hover:border-slate-300 transition flex flex-col"
                        >
                          <div className="px-2.5 py-2 border-b border-slate-100 bg-slate-50 flex items-center justify-between gap-1">
                            <div className="flex items-center gap-1 min-w-0">
                              <span className="text-xs font-mono font-semibold text-slate-800 select-all truncate">
                                {item.barcode}
                              </span>
                              <button
                                onClick={() => copyBarcode(item.barcode)}
                                className="text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
                                title="Copy mã"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                            </div>

                            {item.status === "loading" ? (
                              <span className="inline-flex items-center gap-1 text-[11px] bg-sky-50 text-sky-700 px-1.5 py-0.5 rounded-sm border border-sky-200 shrink-0">
                                <Loader2 className="w-3 h-3 animate-spin" />
                                Đang lấy
                              </span>
                            ) : item.status === "error" ? (
                              <span className="text-[11px] bg-rose-50 text-rose-700 px-1.5 py-0.5 rounded-sm border border-rose-200 shrink-0">
                                Lỗi
                              </span>
                            ) : img ? (
                              <span className="inline-flex items-center gap-1 text-[11px] bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded-sm border border-slate-200 shrink-0">
                                <CheckCircle2 className="w-3 h-3 text-slate-600" />
                                Có ảnh
                              </span>
                            ) : item.status === "done" ? (
                              <span className="text-[11px] bg-slate-50 text-slate-400 px-1.5 py-0.5 rounded-sm border border-slate-200 shrink-0">
                                Không ảnh
                              </span>
                            ) : (
                              <span className="text-[11px] bg-slate-50 text-slate-500 px-1.5 py-0.5 rounded-sm border border-slate-200 shrink-0">
                                Chưa lấy
                              </span>
                            )}
                          </div>

                          <div className="px-2.5 pt-2 pb-1 min-h-[38px]">
                            {item.nameVn && (
                              <div
                                className="text-xs font-medium text-slate-900 line-clamp-1 mb-0.5"
                                title={item.nameVn}
                              >
                                {item.nameVn}
                              </div>
                            )}
                            {item.nameKr && (
                              <div
                                className="text-[11px] text-slate-500 line-clamp-1"
                                title={item.nameKr}
                              >
                                {item.nameKr}
                              </div>
                            )}
                          </div>

                          {img ? (
                            <div className="p-2 flex-1 flex flex-col">
                              <div className="border border-slate-200 rounded-sm p-2 flex flex-col items-center flex-1 bg-white">
                                <div
                                  className="w-full h-40 flex items-center justify-center overflow-hidden rounded-sm bg-slate-50 cursor-pointer"
                                  onClick={() =>
                                    setModalImage({
                                      src: img.proxyUrl,
                                      title: `${item.barcode}${item.nameVn ? ` - ${item.nameVn}` : ""}`,
                                      downloadHref,
                                      downloadName: img.downloadName,
                                    })
                                  }
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={img.proxyUrl}
                                    alt={item.barcode}
                                    loading="lazy"
                                    className="max-h-full max-w-full object-contain"
                                  />
                                </div>
                                <div className="mt-2 w-full flex items-center justify-between gap-1.5">
                                  <span
                                    className="text-[10px] text-slate-400 font-mono truncate max-w-[90px]"
                                    title={img.fileName}
                                  >
                                    {img.fileName || img.downloadName}
                                  </span>
                                  <a
                                    href={downloadHref}
                                    download={img.downloadName}
                                    className="px-2 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-sm text-xs font-medium flex items-center gap-1 transition"
                                  >
                                    <Download className="w-3 h-3" />
                                    Tải về
                                  </a>
                                </div>
                              </div>
                            </div>
                          ) : item.status === "loading" ? (
                            <div className="p-8 flex-1 flex flex-col items-center justify-center text-slate-400 bg-slate-50/50">
                              <Loader2 className="w-5 h-5 animate-spin text-slate-500 mb-1.5" />
                              <span className="text-xs">Đang lấy dữ liệu...</span>
                            </div>
                          ) : item.status === "done" ? (
                            <div className="p-8 flex-1 flex flex-col items-center justify-center text-slate-400 bg-slate-50/40">
                              <ImageOff className="w-5 h-5 mb-1 text-slate-300" />
                              <span className="text-xs">Không có ảnh</span>
                            </div>
                          ) : (
                            <div className="p-8 flex-1 flex flex-col items-center justify-center text-slate-400 bg-slate-50/30">
                              <Clock className="w-5 h-5 mb-1 text-slate-300" />
                              <span className="text-xs text-slate-500">Chưa lấy ảnh</span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </main>

      {/* Lightbox Modal */}
      {modalImage && (
        <div
          className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4"
          onClick={() => setModalImage(null)}
        >
          <div
            className="relative max-w-3xl w-full max-h-[90vh] bg-white rounded-sm overflow-hidden border border-slate-300 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="text-sm font-semibold text-slate-900 truncate max-w-md">
                {modalImage.title}
              </h3>
              <button
                onClick={() => setModalImage(null)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-sm cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 flex items-center justify-center bg-slate-100 flex-1 overflow-auto min-h-[300px]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={modalImage.src}
                alt={modalImage.title}
                className="max-h-[70vh] object-contain rounded-sm"
              />
            </div>
            <div className="p-3 border-t border-slate-200 flex justify-end gap-2 bg-white">
              <a
                href={modalImage.downloadHref}
                download={modalImage.downloadName}
                className="px-3.5 py-1.5 bg-[#47BEF6] hover:bg-[#35afe8] text-white rounded-sm text-xs font-medium flex items-center gap-1.5 transition"
              >
                <Download className="w-3.5 h-3.5" />
                Tải ảnh này về máy
              </a>
              <button
                onClick={() => setModalImage(null)}
                className="px-3.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-sm text-xs font-medium cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Scroll to Top */}
      <button
        onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        title="Cuộn về đầu trang"
        className={`fixed bottom-6 right-6 z-40 w-10 h-10 bg-slate-800 hover:bg-slate-900 text-white rounded-sm shadow-md flex items-center justify-center transition-all duration-200 cursor-pointer ${
          showScrollTop
            ? "opacity-100 translate-y-0"
            : "opacity-0 pointer-events-none translate-y-3"
        }`}
      >
        <ArrowUp className="w-4 h-4" />
      </button>
    </div>
  );
}
