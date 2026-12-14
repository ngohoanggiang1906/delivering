import type { Metadata } from "next";
import GenerateImgByBarcode from "./_components/GenerateImgByBarcode";

export const metadata: Metadata = {
  title: "Tạo ảnh & PDF theo Barcode | Youth Market",
  description: "Đồng bộ Google Sheet, tải ảnh sản phẩm theo barcode và xuất PDF A4 4x4cm",
};

export default function GenerateImgByBarcodePage() {
  return <GenerateImgByBarcode />;
}
