import Link from "next/link";

export default function Home() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
      <div className="flex flex-col sm:flex-row gap-4">
        <Link
          href="/delivery"
          className="px-6 py-3 rounded-lg bg-white text-slate-900 border border-slate-300 font-medium text-center hover:bg-slate-100 transition-colors"
        >
          Ghi chú lịch sử giao nhà hàng
        </Link>
        <Link
          href="/update-price-bulk"
          className="px-6 py-3 rounded-lg bg-white text-slate-900 border border-slate-300 font-medium text-center hover:bg-slate-100 transition-colors"
        >
          Đồng bộ giá sản phẩm trong Youth Delivery
        </Link>
        <Link
          href="/admin-workday"
          className="px-6 py-3 rounded-lg bg-white text-slate-900 border border-slate-300 font-medium text-center hover:bg-slate-100 transition-colors"
        >
          Lịch làm việc (admin)
        </Link>
        <Link
          href="/workday"
          className="px-6 py-3 rounded-lg bg-white text-slate-900 border border-slate-300 font-medium text-center hover:bg-slate-100 transition-colors"
        >
          Lịch làm việc
        </Link>
        <Link
          href="/generate-img-by-barcode"
          className="px-6 py-3 rounded-lg bg-white text-slate-900 border border-slate-300 font-medium text-center hover:bg-slate-100 transition-colors"
        >
          Tạo ảnh &amp; PDF theo Barcode
        </Link>
        <Link
          href="/staff-cleaner"
          className="px-6 py-3 rounded-lg bg-white text-slate-900 border border-slate-300 font-medium text-center hover:bg-slate-100 transition-colors"
        >
          Lịch dọn dẹp văn phòng
        </Link>
      </div>
    </main>
  );
}
