import { jsPDF } from "jspdf";

const BACKGROUND_URL = "/images/barcode-background.jpg";

// 300 DPI print standard
const DPI = 300.0;
const CM_TO_PX = DPI / 2.54;
const ITEM_SIZE_CM = 4.0;
const ITEM_PX = Math.round(ITEM_SIZE_CM * CM_TO_PX); // 472 px

// A4 Landscape (29.7 cm x 21.0 cm) - 4 rows x 6 cols = 24 items
const A4_WIDTH_CM = 29.7;
const A4_HEIGHT_CM = 21.0;
const COLS = 6;
const ROWS = 4;
const GAP_X_CM = 0.85;
const GAP_Y_CM = 1.0;
const MARGIN_X_CM = (A4_WIDTH_CM - (COLS * ITEM_SIZE_CM + (COLS - 1) * GAP_X_CM)) / 2;
const MARGIN_Y_CM = (A4_HEIGHT_CM - (ROWS * ITEM_SIZE_CM + (ROWS - 1) * GAP_Y_CM)) / 2;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Không thể tải ảnh: ${src}`));
    img.src = src;
  });
}

function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/**
 * Strip white/transparent padding around the product object (matching merge_pdf.py).
 */
function autocropProduct(
  img: HTMLImageElement,
  paddingRatio = 0.01,
  threshold = 20
): HTMLCanvasElement {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;

  // Composite onto white background to compute grayscale bounding box
  const whiteCanvas = createCanvas(w, h);
  const wCtx = whiteCanvas.getContext("2d")!;
  wCtx.fillStyle = "#ffffff";
  wCtx.fillRect(0, 0, w, h);
  wCtx.drawImage(img, 0, 0, w, h);

  const { data } = wCtx.getImageData(0, 0, w, h);
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const gray = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      if (255 - gray > threshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  // Keep original transparency when cropping
  const origCanvas = createCanvas(w, h);
  const origCtx = origCanvas.getContext("2d")!;
  origCtx.drawImage(img, 0, 0, w, h);

  if (maxX < minX || maxY < minY) {
    return origCanvas;
  }

  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  const pad = Math.floor(Math.max(bw, bh) * paddingRatio);

  const x1 = Math.max(0, minX - pad);
  const y1 = Math.max(0, minY - pad);
  const x2 = Math.min(w, maxX + 1 + pad);
  const y2 = Math.min(h, maxY + 1 + pad);

  const cropW = x2 - x1;
  const cropH = y2 - y1;
  const cropped = createCanvas(cropW, cropH);
  cropped.getContext("2d")!.drawImage(origCanvas, x1, y1, cropW, cropH, 0, 0, cropW, cropH);
  return cropped;
}

/**
 * Extract Youth Market logo from top-left of background.jpg (35, 75 -> 275, 225).
 */
function extractLogoOverlay(bg: HTMLImageElement): HTMLCanvasElement {
  const logoX = 35;
  const logoY = 75;
  const logoW = 240; // 275 - 35
  const logoH = 150; // 225 - 75

  const logoCanvas = createCanvas(logoW, logoH);
  const ctx = logoCanvas.getContext("2d")!;
  ctx.drawImage(bg, logoX, logoY, logoW, logoH, 0, 0, logoW, logoH);

  const imgData = ctx.getImageData(0, 0, logoW, logoH);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    if (gray < 185) {
      d[i] = 25;
      d[i + 1] = 25;
      d[i + 2] = 25;
      d[i + 3] = 255;
    } else {
      d[i + 3] = 0;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return logoCanvas;
}

/**
 * Optical Area Normalization + background compositing, resized to 4cm x 4cm (472x472 px).
 */
function mergeProductWithBackground(
  prodImg: HTMLImageElement,
  bgImg: HTMLImageElement,
  logoOverlay: HTMLCanvasElement
): string {
  const bw = bgImg.naturalWidth || bgImg.width;
  const bh = bgImg.naturalHeight || bgImg.height;

  const croppedProd = autocropProduct(prodImg);
  const pw = croppedProd.width;
  const ph = croppedProd.height;

  const TARGET_SIDE = 1060.0;
  const TARGET_AREA = TARGET_SIDE * TARGET_SIDE;
  const MAX_DIM = 1220.0;

  const idealScale = Math.sqrt(TARGET_AREA / (pw * ph));
  const scale = Math.min(idealScale, MAX_DIM / pw, MAX_DIM / ph);

  const newW = Math.round(pw * scale);
  const newH = Math.round(ph * scale);

  const x = Math.floor((bw - newW) / 2);
  const y = Math.floor((bh - newH) / 2) + 10;

  const stage = createCanvas(bw, bh);
  const sCtx = stage.getContext("2d")!;
  sCtx.imageSmoothingEnabled = true;
  sCtx.imageSmoothingQuality = "high";
  sCtx.drawImage(bgImg, 0, 0, bw, bh);
  sCtx.drawImage(croppedProd, x, y, newW, newH);
  sCtx.drawImage(logoOverlay, 35, 75);

  // Resize to exact 4cm x 4cm at 300 DPI (472 x 472 px)
  const out = createCanvas(ITEM_PX, ITEM_PX);
  const oCtx = out.getContext("2d")!;
  oCtx.fillStyle = "#ffffff";
  oCtx.fillRect(0, 0, ITEM_PX, ITEM_PX);
  oCtx.imageSmoothingEnabled = true;
  oCtx.imageSmoothingQuality = "high";
  oCtx.drawImage(stage, 0, 0, ITEM_PX, ITEM_PX);

  return out.toDataURL("image/jpeg", 0.95);
}

/**
 * Generate a 1-page A4 Landscape PDF (up to 24 items, 4x6 grid, 4cm x 4cm each) and trigger download.
 */
export async function generateBarcodeBatchPdf(
  proxyImageUrls: string[],
  batchNum: number,
  onProgress?: (done: number, total: number) => void
): Promise<void> {
  const urls = proxyImageUrls.slice(0, COLS * ROWS);
  if (urls.length === 0) {
    throw new Error("Không có ảnh hợp lệ để tạo PDF");
  }

  const bgImg = await loadImage(BACKGROUND_URL);
  const logoOverlay = extractLogoOverlay(bgImg);

  const pdf = new jsPDF({
    orientation: "landscape",
    unit: "cm",
    format: "a4",
  });

  for (let idx = 0; idx < urls.length; idx++) {
    const prodImg = await loadImage(urls[idx]);
    const cellDataUrl = mergeProductWithBackground(prodImg, bgImg, logoOverlay);

    const row = Math.floor(idx / COLS);
    const col = idx % COLS;
    const xCm = MARGIN_X_CM + col * (ITEM_SIZE_CM + GAP_X_CM);
    const yCm = MARGIN_Y_CM + row * (ITEM_SIZE_CM + GAP_Y_CM);

    pdf.addImage(cellDataUrl, "JPEG", xCm, yCm, ITEM_SIZE_CM, ITEM_SIZE_CM);
    onProgress?.(idx + 1, urls.length);
  }

  pdf.save(`youthmarket_batch_${batchNum}.pdf`);
}
