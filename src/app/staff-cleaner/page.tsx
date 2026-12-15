import type { Metadata } from "next";
import StaffCleanerClient from "./_components/StaffCleanerClient";

export const metadata: Metadata = {
  title: "Lịch Dọn Dẹp Văn Phòng | Staff Cleaner",
  description:
    "Xem lịch phụ trách dọn dẹp văn phòng từ Thứ 2 đến Thứ 5 và tự động dồn lịch khi có người nghỉ.",
};

export default function StaffCleanerPage() {
  return <StaffCleanerClient />;
}
