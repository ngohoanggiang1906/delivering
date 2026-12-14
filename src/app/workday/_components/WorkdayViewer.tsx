"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Camera, ChevronLeft, ChevronRight, Clock, FileDown, Loader2, X } from "lucide-react";
import { toPng } from "html-to-image";
import { jsPDF } from "jspdf";

type EmployeeRole = "cashier" | "shipper";
type BranchName = "Sala" | "Diamond";
type AssignmentStatusType =
  | "SHIFT"
  | "ABSENT"
  | "ANNUAL_LEAVE"
  | "PERSONAL_MATTER";

const SPECIAL_STATUS_MAP: Record<
  Exclude<AssignmentStatusType, "SHIFT">,
  { label: string; badgeClass: string }
> = {
  ABSENT: {
    label: "Vắng",
    badgeClass:
      "bg-rose-50 text-rose-700 border-2 border-dashed border-rose-300",
  },
  ANNUAL_LEAVE: {
    label: "Phép năm",
    badgeClass:
      "bg-amber-50 text-amber-700 border-2 border-dashed border-amber-300",
  },
  PERSONAL_MATTER: {
    label: "Việc riêng",
    badgeClass:
      "bg-violet-50 text-violet-700 border-2 border-dashed border-violet-300",
  },
};

interface Employee {
  _id: string;
  name: string;
  role: EmployeeRole;
}

interface Shift {
  _id: string;
  startTime: string;
  endTime: string;
  color: string;
}

interface WorkAssignment {
  _id: string;
  weekStart: string;
  date: string;
  branch: BranchName;
  statusType?: AssignmentStatusType;
  shiftId?: string;
  employeeId: string;
}

const DAY_LABELS = ["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "CN"];

function getTodayVN(): string {
  const vn = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return vn.toISOString().slice(0, 10);
}

function getMondayVN(date = new Date()): string {
  const vn = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const day = vn.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  vn.setUTCDate(vn.getUTCDate() + diff);
  return vn.toISOString().slice(0, 10);
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function formatShortDate(dateStr: string): string {
  const [, m, d] = dateStr.split("-");
  return `${d}/${m}`;
}

function calcShiftHours(startTime: string, endTime: string): number {
  const [sh, sm] = startTime.split(":").map(Number);
  const [eh, em] = endTime.split(":").map(Number);
  if (Number.isNaN(sh) || Number.isNaN(eh)) return 0;
  return Math.max(0, (eh * 60 + em - (sh * 60 + sm)) / 60);
}

export default function WorkdayViewer() {
  const [weekStart, setWeekStart] = useState<string>("");
  const [today, setToday] = useState<string>("");
  const [branchFilter, setBranchFilter] = useState<"ALL" | BranchName>("ALL");
  const [roleFilter, setRoleFilter] = useState<"ALL" | EmployeeRole>("ALL");

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [assignments, setAssignments] = useState<WorkAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [capturingModal, setCapturingModal] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(
    null
  );
  const scheduleRef = useRef<HTMLDivElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const modalBodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setWeekStart(getMondayVN());
    setToday(getTodayVN());
  }, []);

  const weekDates = useMemo(
    () =>
      weekStart
        ? Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
        : [],
    [weekStart]
  );

  const fetchSchedule = useCallback(async () => {
    if (!weekStart) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/workday/schedule?weekStart=${weekStart}`);
      if (res.ok) {
        const data = await res.json();
        setEmployees(data.employees || []);
        setShifts(data.shifts || []);
        setAssignments(data.assignments || []);
      }
    } finally {
      setLoading(false);
    }
  }, [weekStart]);

  useEffect(() => {
    fetchSchedule();
  }, [fetchSchedule]);

  const filteredEmployees = useMemo(() => {
    return employees.filter((e) => {
      if (roleFilter !== "ALL" && e.role !== roleFilter) return false;
      return true;
    });
  }, [employees, roleFilter]);

  const cashiers = filteredEmployees.filter((e) => e.role === "cashier");
  const shippers = filteredEmployees.filter((e) => e.role === "shipper");

  const handleExportPdf = useCallback(async () => {
    const el = scheduleRef.current;
    if (!el || exporting || loading) return;
    setExporting(true);
    const prevOverflow = el.style.overflow;
    const prevWidth = el.style.width;
    try {
      // Expand container temporarily so mobile/small screens capture full schedule without scrollbars
      el.style.overflow = "visible";
      const fullWidth = Math.max(el.scrollWidth, el.offsetWidth);
      el.style.width = `${fullWidth}px`;
      const fullHeight = Math.max(el.scrollHeight, el.offsetHeight);

      const dataUrl = await toPng(el, {
        backgroundColor: "#ffffff",
        pixelRatio: 2,
        width: fullWidth,
        height: fullHeight,
        style: {
          overflow: "visible",
          width: `${fullWidth}px`,
          height: `${fullHeight}px`,
        },
      });

      const pdf = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
      });

      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 10;
      const contentWidth = pageWidth - margin * 2;
      const contentHeight = pageHeight - margin * 2;

      const imgProps = pdf.getImageProperties(dataUrl);
      const imgHeight = (imgProps.height * contentWidth) / imgProps.width;

      let heightLeft = imgHeight;
      let position = margin;

      pdf.addImage(dataUrl, "PNG", margin, position, contentWidth, imgHeight);
      heightLeft -= contentHeight;

      while (heightLeft > 0) {
        position = margin - (imgHeight - heightLeft);
        pdf.addPage();
        pdf.addImage(dataUrl, "PNG", margin, position, contentWidth, imgHeight);
        heightLeft -= contentHeight;
      }

      const branchSlug =
        branchFilter === "ALL"
          ? "tat-ca-chi-nhanh"
          : branchFilter.toLowerCase();
      const roleSlug =
        roleFilter === "ALL"
          ? "tat-ca-vi-tri"
          : roleFilter === "cashier"
          ? "thu-ngan"
          : "shipper";

      pdf.save(`lich-lam-viec_${weekStart}_${branchSlug}_${roleSlug}.pdf`);
    } finally {
      el.style.overflow = prevOverflow;
      el.style.width = prevWidth;
      setExporting(false);
    }
  }, [branchFilter, exporting, loading, roleFilter, weekStart]);

  const handleCaptureModal = useCallback(async () => {
    if (!modalRef.current || !selectedEmployee || capturingModal) return;
    setCapturingModal(true);

    const modalEl = modalRef.current;
    const bodyEl = modalBodyRef.current;
    const prevModalMaxHeight = modalEl.style.maxHeight;
    const prevBodyOverflow = bodyEl?.style.overflow ?? "";

    try {
      modalEl.style.maxHeight = "none";
      if (bodyEl) bodyEl.style.overflow = "visible";

      const dataUrl = await toPng(modalEl, {
        backgroundColor: "#ffffff",
        pixelRatio: 2,
        filter: (node) =>
          !(node instanceof HTMLElement && node.dataset?.hideOnCapture === "true"),
      });

      const link = document.createElement("a");
      link.download = `lich-tuan_${selectedEmployee.name}_${weekStart}.png`;
      link.href = dataUrl;
      link.click();
    } finally {
      modalEl.style.maxHeight = prevModalMaxHeight;
      if (bodyEl) bodyEl.style.overflow = prevBodyOverflow;
      setCapturingModal(false);
    }
  }, [capturingModal, selectedEmployee, weekStart]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="w-full px-4 md:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-base md:text-lg font-bold text-slate-900">
              Lịch làm việc trong tuần
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Chi nhánh Sala & Diamond • Thu ngân & Nhân viên giao hàng
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setWeekStart((w) => addDays(w, -7))}
              className="p-2 rounded-sm border border-slate-200 hover:bg-slate-50"
              title="Tuần trước"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => setWeekStart(getMondayVN())}
              className="px-3 py-1.5 rounded-sm border border-slate-200 text-xs font-semibold hover:bg-slate-50"
            >
              Tuần này
            </button>
            <button
              onClick={() => setWeekStart((w) => addDays(w, 7))}
              className="p-2 rounded-sm border border-slate-200 hover:bg-slate-50"
              title="Tuần sau"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <span className="ml-2 text-sm font-semibold text-slate-700">
              {weekDates.length === 7
                ? `${formatShortDate(weekDates[0])} - ${formatShortDate(weekDates[6])}`
                : ""}
            </span>
          </div>
        </div>
      </header>

      <main className="w-full px-4 md:px-6 py-5 space-y-4">
        {/* Filters */}
        <div className="bg-white p-3.5 rounded-sm border border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(["ALL", "Sala", "Diamond"] as const).map((b) => (
              <button
                key={b}
                onClick={() => setBranchFilter(b)}
                className={`px-3 py-1.5 rounded-sm text-xs font-semibold transition-colors ${
                  branchFilter === b
                    ? "bg-[#47BEF6] text-white shadow-[0_1px_2px_rgba(71,190,246,0.25)]"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {b === "ALL" ? "Tất cả chi nhánh" : b}
              </button>
            ))}

            <span className="text-slate-300 mx-1">|</span>

            {(
              [
                { key: "ALL", label: "Tất cả vị trí" },
                { key: "cashier", label: "Thu ngân" },
                { key: "shipper", label: "Shipper" },
              ] as const
            ).map((r) => (
              <button
                key={r.key}
                onClick={() => setRoleFilter(r.key)}
                className={`px-3 py-1.5 rounded-sm text-xs font-semibold transition-colors ${
                  roleFilter === r.key
                    ? "bg-[#47BEF6] text-white shadow-[0_1px_2px_rgba(71,190,246,0.25)]"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={exporting || loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <FileDown className="w-4 h-4" />
            {exporting ? "Đang xuất PDF..." : "Xuất PDF"}
          </button>
        </div>

        {/* Schedule Table */}
        <div className="relative">
          {loading && (
            <div className="absolute inset-0 z-20 bg-white/70 backdrop-blur-[1px] flex items-center justify-center rounded-sm">
              <div className="flex items-center gap-2 px-3.5 py-2 bg-white border border-slate-200 rounded-sm shadow-xs text-xs font-medium text-slate-700">
                <Loader2 className="w-4 h-4 animate-spin text-slate-600" />
                Đang tải lịch làm việc...
              </div>
            </div>
          )}
          <div
            ref={scheduleRef}
            className="bg-white rounded-sm border border-slate-200 overflow-x-auto shadow-sm"
          >
          <table className="w-full text-sm border-collapse min-w-[820px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="text-left p-3 font-semibold w-48 sticky left-0 bg-slate-50 z-10">
                  Nhân viên
                </th>
                {weekDates.map((d, idx) => {
                  const isToday = d === today;
                  return (
                    <th
                      key={d}
                      className={`p-3 text-center font-semibold border-l border-slate-200 ${
                        isToday ? "bg-sky-50 text-sky-800" : ""
                      }`}
                    >
                      <div>{DAY_LABELS[idx]}</div>
                      <div className="text-xs font-normal opacity-75">
                        {formatShortDate(d)}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {[
                { title: "Thu ngân", list: cashiers },
                { title: "Nhân viên giao hàng", list: shippers },
              ]
                .filter((g) => g.list.length > 0)
                .map((group) => (
                  <React.Fragment key={group.title}>
                    <tr className="bg-slate-100/80">
                      <td
                        colSpan={8}
                        className="px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-slate-600"
                      >
                        {group.title} ({group.list.length})
                      </td>
                    </tr>
                    {group.list.map((emp) => (
                      <tr
                        key={emp._id}
                        className="border-t border-slate-100 hover:bg-slate-50/50"
                      >
                        <td
                          onClick={() => setSelectedEmployee(emp)}
                          title="Xem lịch cả tuần"
                          className="p-3 font-medium sticky left-0 bg-white z-10 border-r border-slate-100 cursor-pointer hover:text-[#47BEF6] hover:bg-sky-50/40 transition-colors"
                        >
                          {emp.name}
                        </td>
                        {weekDates.map((d) => {
                          const isToday = d === today;
                          const dayItems = assignments.filter(
                            (a) =>
                              a.employeeId === emp._id &&
                              a.date === d &&
                              (a.statusType && a.statusType !== "SHIFT"
                                ? true
                                : emp.role === "shipper" ||
                                  branchFilter === "ALL" ||
                                  a.branch === branchFilter)
                          );
                          return (
                            <td
                              key={d}
                              className={`p-2 border-l border-slate-100 align-top min-w-[110px] ${
                                isToday ? "bg-sky-50/40" : ""
                              }`}
                            >
                              <div className="flex flex-col gap-1.5">
                                {dayItems.map((item) => {
                                  if (
                                    item.statusType &&
                                    item.statusType !== "SHIFT" &&
                                    SPECIAL_STATUS_MAP[item.statusType]
                                  ) {
                                    const sp =
                                      SPECIAL_STATUS_MAP[item.statusType];
                                    return (
                                      <div
                                        key={item._id}
                                        className={`rounded-md px-2 py-1 text-xs font-semibold text-center shadow-xs ${sp.badgeClass}`}
                                      >
                                        {sp.label}
                                      </div>
                                    );
                                  }
                                  const sh = shifts.find(
                                    (s) => s._id === item.shiftId
                                  );
                                  if (!sh) return null;
                                  return (
                                    <div
                                      key={item._id}
                                      style={{ backgroundColor: sh.color }}
                                      className="text-white rounded-md px-2 py-1 text-xs leading-tight shadow-xs"
                                    >
                                      <div className="font-semibold flex items-center justify-between gap-1">
                                        <span>
                                          {sh.startTime} - {sh.endTime}
                                        </span>
                                        <span className="text-[10px] bg-black/20 px-1 rounded">
                                          {emp.role === "shipper"
                                            ? "Sala & Diamond"
                                            : item.branch}
                                        </span>
                                      </div>
                                    </div>
                                  );
                                })}
                                {dayItems.length === 0 && (
                                  <span className="text-xs text-slate-300 text-center py-1">
                                    —
                                  </span>
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </React.Fragment>
                ))}
              {!loading && filteredEmployees.length === 0 && (
                <tr>
                  <td
                    colSpan={8}
                    className="p-8 text-center text-slate-400 text-sm"
                  >
                    Không có dữ liệu nhân viên phù hợp.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          </div>
        </div>
      </main>

      {/* Modal: Employee Weekly Schedule */}
      {selectedEmployee && (() => {
        const empAssignments = assignments.filter(
          (a) => a.employeeId === selectedEmployee._id
        );
        const shiftMap = new Map(shifts.map((s) => [s._id, s]));
        const shiftAssignments = empAssignments.filter(
          (a) => !a.statusType || a.statusType === "SHIFT"
        );
        const workingDays = new Set(shiftAssignments.map((a) => a.date)).size;
        const totalHours = shiftAssignments.reduce((sum, a) => {
          const sh = a.shiftId ? shiftMap.get(a.shiftId) : undefined;
          return sh ? sum + calcShiftHours(sh.startTime, sh.endTime) : sum;
        }, 0);

        return (
          <div
            className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"
            onClick={() => setSelectedEmployee(null)}
          >
            <div
              ref={modalRef}
              className="bg-white rounded-sm max-w-lg w-full max-h-[90vh] flex flex-col shadow-lg border border-slate-200"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-slate-900">
                      {selectedEmployee.name}
                    </h2>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-sm ${
                        selectedEmployee.role === "cashier"
                          ? "bg-purple-50 text-purple-700"
                          : "bg-amber-50 text-amber-700"
                      }`}
                    >
                      {selectedEmployee.role === "cashier"
                        ? "Thu ngân"
                        : "Shipper"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Lịch tuần{" "}
                    {weekDates.length === 7
                      ? `${formatShortDate(weekDates[0])} - ${formatShortDate(weekDates[6])}`
                      : ""}
                  </p>
                </div>
                <div className="flex items-center gap-1.5" data-hide-on-capture="true">
                  <button
                    type="button"
                    onClick={handleCaptureModal}
                    disabled={capturingModal}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    title="Chụp ảnh lịch tuần"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    {capturingModal ? "Đang chụp..." : "Chụp ảnh"}
                  </button>
                  <button
                    onClick={() => setSelectedEmployee(null)}
                    className="p-1.5 rounded-sm text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Summary Stats */}
              <div className="grid grid-cols-3 gap-2 px-4 sm:px-5 py-3 bg-slate-50 border-b border-slate-200 text-center">
                <div className="bg-white p-2 rounded-sm border border-slate-200">
                  <div className="text-[11px] text-slate-500">Ngày làm</div>
                  <div className="text-sm font-bold text-slate-900">
                    {workingDays}/7 ngày
                  </div>
                </div>
                <div className="bg-white p-2 rounded-sm border border-slate-200">
                  <div className="text-[11px] text-slate-500">Tổng số ca</div>
                  <div className="text-sm font-bold text-slate-900">
                    {empAssignments.filter((a) => !a.statusType || a.statusType === "SHIFT").length} ca
                  </div>
                </div>
                <div className="bg-white p-2 rounded-sm border border-slate-200">
                  <div className="text-[11px] text-slate-500">Tổng giờ làm</div>
                  <div className="text-sm font-bold text-[#47BEF6]">
                    {Number.isInteger(totalHours)
                      ? totalHours
                      : totalHours.toFixed(1)}{" "}
                    giờ
                  </div>
                </div>
              </div>

              {/* 7-day Breakdown */}
              <div
                ref={modalBodyRef}
                className="p-3 sm:p-5 overflow-y-auto space-y-2.5"
              >
                {weekDates.map((d, idx) => {
                  const isToday = d === today;
                  const dayItems = empAssignments.filter((a) => a.date === d);
                  return (
                    <div
                      key={d}
                      className={`p-3 rounded-sm border flex flex-col sm:flex-row sm:items-start justify-between gap-2 sm:gap-3 ${
                        isToday
                          ? "border-[#47BEF6] bg-sky-50/40"
                          : "border-slate-200 bg-white"
                      }`}
                    >
                      <div className="w-full sm:w-28 shrink-0 flex items-center justify-between sm:block">
                        <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                          <span>{DAY_LABELS[idx]}</span>
                          {isToday && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-sm bg-[#47BEF6] text-white font-semibold">
                              Hôm nay
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500">
                          {formatShortDate(d)}
                        </div>
                      </div>

                      <div className="flex-1 flex flex-col gap-1.5">
                        {dayItems.length === 0 ? (
                          <span className="text-xs text-slate-400 italic py-0.5">
                            Nghỉ
                          </span>
                        ) : (
                          dayItems.map((item) => {
                            if (
                              item.statusType &&
                              item.statusType !== "SHIFT" &&
                              SPECIAL_STATUS_MAP[item.statusType]
                            ) {
                              const sp = SPECIAL_STATUS_MAP[item.statusType];
                              return (
                                <div
                                  key={item._id}
                                  className={`rounded-sm px-2.5 py-1.5 text-xs font-semibold ${sp.badgeClass}`}
                                >
                                  {sp.label}
                                </div>
                              );
                            }
                            const sh = item.shiftId
                              ? shiftMap.get(item.shiftId)
                              : undefined;
                            if (!sh) return null;
                            const hours = calcShiftHours(
                              sh.startTime,
                              sh.endTime
                            );
                            return (
                              <div
                                key={item._id}
                                style={{ backgroundColor: sh.color }}
                                className="text-white rounded-sm px-2.5 py-1.5 text-xs flex flex-wrap items-center justify-between gap-1.5"
                              >
                                <div className="flex items-center gap-1.5 font-semibold">
                                  <Clock className="w-3.5 h-3.5 opacity-90" />
                                  <span>
                                    {sh.startTime} - {sh.endTime}
                                  </span>
                                  <span className="text-[11px] opacity-85 font-normal">
                                    ({Number.isInteger(hours) ? hours : hours.toFixed(1)}h)
                                  </span>
                                </div>
                                <span className="text-[10px] bg-black/20 px-1.5 py-0.5 rounded-sm font-medium">
                                  {selectedEmployee.role === "shipper"
                                    ? "Sala & Diamond"
                                    : item.branch}
                                </span>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
