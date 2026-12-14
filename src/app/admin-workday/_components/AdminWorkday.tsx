"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit2,
  ExternalLink,
  Loader2,
  LogOut,
  Plus,
  Trash2,
  Users,
} from "lucide-react";

type EmployeeRole = "cashier" | "shipper";
type BranchName = "Sala" | "Diamond";
type AdminTab = "schedule" | "employees" | "shifts";
type AssignmentStatusType =
  | "SHIFT"
  | "ABSENT"
  | "ANNUAL_LEAVE"
  | "PERSONAL_MATTER";

const SPECIAL_STATUS_OPTIONS: {
  type: Exclude<AssignmentStatusType, "SHIFT">;
  label: string;
  badgeClass: string;
}[] = [
  {
    type: "ABSENT",
    label: "Vắng",
    badgeClass:
      "bg-rose-50 text-rose-700 border-2 border-dashed border-rose-300",
  },
  {
    type: "ANNUAL_LEAVE",
    label: "Phép năm",
    badgeClass:
      "bg-amber-50 text-amber-700 border-2 border-dashed border-amber-300",
  },
  {
    type: "PERSONAL_MATTER",
    label: "Việc riêng",
    badgeClass:
      "bg-violet-50 text-violet-700 border-2 border-dashed border-violet-300",
  },
];

interface Employee {
  _id: string;
  name: string;
  role: EmployeeRole;
  phone?: string;
  isActive: boolean;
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

const AUTH_KEY = "admin_workday_auth";
const DAY_LABELS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

function getMondayVN(date = new Date()): string {
  const vn = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const day = vn.getUTCDay(); // 0=Sun, 1=Mon...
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

export default function AdminWorkday() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);

  // Login form
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);

  // Data
  const [activeTab, setActiveTab] = useState<AdminTab>("schedule");
  const [weekStart, setWeekStart] = useState<string>("");
  const [activeBranch, setActiveBranch] = useState<BranchName>("Sala");
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [assignments, setAssignments] = useState<WorkAssignment[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Employee form
  const [empModalOpen, setEmpModalOpen] = useState(false);
  const [editingEmp, setEditingEmp] = useState<Employee | null>(null);
  const [empName, setEmpName] = useState("");
  const [empRole, setEmpRole] = useState<EmployeeRole>("cashier");
  const [empPhone, setEmpPhone] = useState("");

  // Shift form
  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [editingShift, setEditingShift] = useState<Shift | null>(null);
  const [shiftStart, setShiftStart] = useState("07:00");
  const [shiftEnd, setShiftEnd] = useState("12:00");
  const [shiftColor, setShiftColor] = useState("#0284c7");
  const [timePickerOpen, setTimePickerOpen] = useState<"start" | "end" | null>(
    null
  );

  // Cell assignment modal
  const [cellTarget, setCellTarget] = useState<{
    employee: Employee;
    date: string;
  } | null>(null);
  const [assignError, setAssignError] = useState("");

  useEffect(() => {
    const saved = sessionStorage.getItem(AUTH_KEY);
    setIsAuthenticated(saved === "1");
    setWeekStart(getMondayVN());
    setAuthChecked(true);
  }, []);

  const weekDates = useMemo(
    () =>
      weekStart
        ? Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
        : [],
    [weekStart]
  );

  const fetchAll = useCallback(async () => {
    if (!isAuthenticated || !weekStart) return;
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
  }, [isAuthenticated, weekStart]);

  useEffect(() => {
    if (isAuthenticated) {
      fetchAll();
    }
  }, [isAuthenticated, fetchAll]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");
    setLoginLoading(true);
    try {
      const res = await fetch("/api/common/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          type: "admin-workday",
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        sessionStorage.setItem(AUTH_KEY, "1");
        setIsAuthenticated(true);
      } else {
        setLoginError(data.error || "Email hoặc mật khẩu không đúng.");
      }
    } catch {
      setLoginError("Không thể kết nối đến server.");
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem(AUTH_KEY);
    setIsAuthenticated(false);
  };

  const authHeaders = useMemo(
    () => ({
      "Content-Type": "application/json",
    }),
    []
  );

  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!empName.trim() || submitting) return;
    setSubmitting(true);
    try {
      const url = editingEmp
        ? `/api/workday/employees/${editingEmp._id}`
        : "/api/workday/employees";
      const method = editingEmp ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: authHeaders,
        body: JSON.stringify({
          name: empName.trim(),
          role: empRole,
          phone: empPhone.trim(),
        }),
      });
      if (res.ok) {
        setEmpModalOpen(false);
        setEditingEmp(null);
        setEmpName("");
        setEmpPhone("");
        fetchAll();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteEmployee = async (id: string) => {
    if (!confirm("Xóa nhân viên này và toàn bộ lịch của họ?") || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/workday/employees/${id}`, {
        method: "DELETE",
        headers: authHeaders,
      });
      if (res.ok) fetchAll();
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shiftStart || !shiftEnd || submitting) return;
    setSubmitting(true);
    try {
      const url = editingShift
        ? `/api/workday/shifts/${editingShift._id}`
        : "/api/workday/shifts";
      const method = editingShift ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: authHeaders,
        body: JSON.stringify({
          startTime: shiftStart,
          endTime: shiftEnd,
          color: shiftColor,
        }),
      });
      if (res.ok) {
        setShiftModalOpen(false);
        setEditingShift(null);
        setTimePickerOpen(null);
        fetchAll();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteShift = async (id: string) => {
    if (!confirm("Xóa ca làm việc này?") || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/workday/shifts/${id}`, {
        method: "DELETE",
        headers: authHeaders,
      });
      if (res.ok) fetchAll();
    } finally {
      setSubmitting(false);
    }
  };

  const toggleAssignment = async (
    employeeId: string,
    date: string,
    shiftId: string,
    branch: BranchName,
    statusType: AssignmentStatusType = "SHIFT"
  ) => {
    if (submitting) return;
    setAssignError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/workday/assignments", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          weekStart,
          date,
          branch,
          shiftId,
          employeeId,
          statusType,
        }),
      });
      if (res.ok) {
        fetchAll();
      } else {
        const data = await res.json().catch(() => ({}));
        setAssignError(data.error || "Không thể xếp ca làm việc.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!authChecked) return null;

  if (!isAuthenticated) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm bg-white rounded-sm shadow-sm border border-slate-200 p-6 space-y-4"
        >
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Admin Workday
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Đăng nhập để quản lý lịch làm việc nhân viên
            </p>
          </div>

          {loginError && (
            <div className="p-3 rounded-lg bg-red-50 text-red-700 text-sm">
              {loginError}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Mật khẩu
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <button
            type="submit"
            disabled={loginLoading}
            className="w-full py-2.5 rounded-sm bg-[#47BEF6] hover:bg-[#32aee8] text-white text-sm font-semibold disabled:opacity-50 transition-colors"
          >
            {loginLoading ? "Đang đăng nhập..." : "Đăng nhập"}
          </button>
        </form>
      </main>
    );
  }

  const cashiers = employees.filter((e) => e.role === "cashier");
  const shippers = employees.filter((e) => e.role === "shipper");

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="w-full px-4 md:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h1 className="text-base md:text-lg font-bold text-slate-900">
              Quản lý lịch làm việc
            </h1>
            <Link
              href="/workday"
              target="_blank"
              className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-sm bg-sky-50 text-[#47BEF6] hover:bg-sky-100 transition-colors"
            >
              Xem trang dành cho nhân viên
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab("schedule")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-semibold transition-colors ${
                activeTab === "schedule"
                  ? "bg-[#47BEF6] text-white shadow-[0_1px_2px_rgba(71,190,246,0.25)]"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Calendar className="w-4 h-4" />
              Xếp lịch tuần
            </button>
            <button
              onClick={() => setActiveTab("employees")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-semibold transition-colors ${
                activeTab === "employees"
                  ? "bg-[#47BEF6] text-white shadow-[0_1px_2px_rgba(71,190,246,0.25)]"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Users className="w-4 h-4" />
              Nhân viên ({employees.length})
            </button>
            <button
              onClick={() => setActiveTab("shifts")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-semibold transition-colors ${
                activeTab === "shifts"
                  ? "bg-[#47BEF6] text-white shadow-[0_1px_2px_rgba(71,190,246,0.25)]"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Clock className="w-4 h-4" />
              Ca làm việc ({shifts.length})
            </button>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-sm text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Thoát
            </button>
          </div>
        </div>
      </header>

      <main className="w-full px-4 md:px-6 py-5 space-y-4">
        {activeTab === "schedule" && (
          <div className="space-y-4">
            {/* Controls */}
            <div className="bg-white p-3.5 rounded-sm border border-slate-200 flex flex-wrap items-center justify-between gap-3">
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

              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-500">Chi nhánh:</span>
                {(["Sala", "Diamond"] as BranchName[]).map((branch) => (
                  <button
                    key={branch}
                    onClick={() => setActiveBranch(branch)}
                    className={`px-3 py-1.5 rounded-sm text-xs font-semibold transition-colors ${
                      activeBranch === branch
                        ? "bg-[#47BEF6] text-white shadow-[0_1px_2px_rgba(71,190,246,0.25)]"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {branch}
                  </button>
                ))}
              </div>
            </div>

            {shifts.length === 0 && (
              <div className="bg-amber-50 border border-amber-200 text-amber-800 p-4 rounded-xl text-sm">
                Chưa có ca làm việc nào. Hãy vào tab{" "}
                <button
                  onClick={() => setActiveTab("shifts")}
                  className="underline font-semibold"
                >
                  Ca làm việc
                </button>{" "}
                để tạo ca trước khi xếp lịch.
              </div>
            )}

            {/* Schedule Matrix */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
              <table className="w-full text-sm border-collapse min-w-[800px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    <th className="text-left p-3 font-semibold w-48 sticky left-0 bg-slate-50 z-10">
                      Nhân viên
                    </th>
                    {weekDates.map((d, idx) => (
                      <th
                        key={d}
                        className="p-3 text-center font-semibold border-l border-slate-200"
                      >
                        <div>{DAY_LABELS[idx]}</div>
                        <div className="text-xs font-normal text-slate-500">
                          {formatShortDate(d)}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[
                    { title: "Thu ngân", list: cashiers },
                    { title: "Nhân viên giao hàng", list: shippers },
                  ].map((group) => (
                    <React.Fragment key={group.title}>
                      <tr className="bg-slate-100/70">
                        <td
                          colSpan={8}
                          className="px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-slate-600"
                        >
                          {group.title} ({group.list.length})
                        </td>
                      </tr>
                      {group.list.length === 0 ? (
                        <tr>
                          <td
                            colSpan={8}
                            className="p-4 text-center text-slate-400 text-xs"
                          >
                            Chưa có nhân viên trong nhóm này
                          </td>
                        </tr>
                      ) : (
                        group.list.map((emp) => (
                          <tr
                            key={emp._id}
                            className="border-t border-slate-100 hover:bg-slate-50/50"
                          >
                            <td className="p-3 font-medium sticky left-0 bg-white z-10 border-r border-slate-100">
                              <div>{emp.name}</div>
                              {emp.phone && (
                                <div className="text-xs text-slate-400">
                                  {emp.phone}
                                </div>
                              )}
                            </td>
                            {weekDates.map((d) => {
                              const dayItems = assignments.filter(
                                (a) =>
                                  a.employeeId === emp._id &&
                                  a.date === d &&
                                  (a.statusType && a.statusType !== "SHIFT"
                                    ? true
                                    : emp.role === "shipper" ||
                                      a.branch === activeBranch)
                              );
                              return (
                                <td
                                  key={d}
                                  onClick={() => {
                                    setAssignError("");
                                    setCellTarget({ employee: emp, date: d });
                                  }}
                                  className="p-2 border-l border-slate-100 align-top cursor-pointer hover:bg-sky-50/50 transition-colors min-w-[100px]"
                                >
                                  <div className="flex flex-col gap-1">
                                    {dayItems.map((item) => {
                                      const special = SPECIAL_STATUS_OPTIONS.find(
                                        (s) => s.type === item.statusType
                                      );
                                      if (special) {
                                        return (
                                          <span
                                            key={item._id}
                                            className={`text-xs px-2 py-1 rounded font-medium text-center ${special.badgeClass}`}
                                          >
                                            {special.label}
                                          </span>
                                        );
                                      }
                                      const sh = shifts.find(
                                        (s) => s._id === item.shiftId
                                      );
                                      if (!sh) return null;
                                      return (
                                        <span
                                          key={item._id}
                                          style={{ backgroundColor: sh.color }}
                                          className="text-white text-xs px-2 py-1 rounded font-medium text-center"
                                        >
                                          {sh.startTime} - {sh.endTime}
                                        </span>
                                      );
                                    })}
                                    {dayItems.length === 0 && (
                                      <span className="text-xs text-slate-300 text-center py-1">
                                        + Xếp ca
                                      </span>
                                    )}
                                  </div>
                                </td>
                              );
                            })}
                          </tr>
                        ))
                      )}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
            {(loading || submitting) && (
              <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2 px-3 py-2 bg-slate-900 text-white text-xs font-medium rounded-sm shadow-md">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                {submitting ? "Đang lưu thay đổi..." : "Đang đồng bộ dữ liệu..."}
              </div>
            )}
          </div>
        )}

        {activeTab === "employees" && (
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-base">Danh sách nhân viên</h2>
              <button
                onClick={() => {
                  setEditingEmp(null);
                  setEmpName("");
                  setEmpRole("cashier");
                  setEmpPhone("");
                  setEmpModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-sm bg-[#47BEF6] hover:bg-[#32aee8] text-white text-xs font-semibold transition-colors"
              >
                <Plus className="w-4 h-4" />
                Thêm nhân viên
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {employees.map((emp) => (
                <div
                  key={emp._id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-medium text-slate-900">{emp.name}</div>
                    <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                      <span
                        className={`px-2 py-0.5 rounded-full font-medium ${
                          emp.role === "cashier"
                            ? "bg-purple-50 text-purple-700"
                            : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {emp.role === "cashier"
                          ? "Thu ngân"
                          : "Nhân viên giao hàng"}
                      </span>
                      {emp.phone && <span>{emp.phone}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => {
                        setEditingEmp(emp);
                        setEmpName(emp.name);
                        setEmpRole(emp.role);
                        setEmpPhone(emp.phone || "");
                        setEmpModalOpen(true);
                      }}
                      className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteEmployee(emp._id)}
                      className="p-2 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
              {employees.length === 0 && (
                <p className="py-6 text-center text-sm text-slate-400">
                  Chưa có nhân viên nào.
                </p>
              )}
            </div>
          </div>
        )}

        {activeTab === "shifts" && (
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-base">Các loại ca làm việc</h2>
              <button
                onClick={() => {
                  setEditingShift(null);
                  setShiftStart("07:00");
                  setShiftEnd("12:00");
                  setShiftColor("#0284c7");
                  setShiftModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-sm bg-[#47BEF6] hover:bg-[#32aee8] text-white text-xs font-semibold transition-colors"
              >
                <Plus className="w-4 h-4" />
                Thêm ca làm việc
              </button>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {shifts.map((sh) => (
                <div
                  key={sh._id}
                  className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="w-4 h-4 rounded-full shrink-0"
                      style={{ backgroundColor: sh.color }}
                    />
                    <div>
                      <div className="font-medium text-sm">
                        {sh.startTime} - {sh.endTime}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => {
                        setEditingShift(sh);
                        setShiftStart(sh.startTime);
                        setShiftEnd(sh.endTime);
                        setShiftColor(sh.color || "#0284c7");
                        setShiftModalOpen(true);
                      }}
                      className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteShift(sh._id)}
                      className="p-1.5 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
              {shifts.length === 0 && (
                <p className="col-span-full py-6 text-center text-sm text-slate-400">
                  Chưa có ca làm việc nào.
                </p>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Modal: Assign shifts for cell */}
      {cellTarget && (
        <div
          className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"
          onClick={() => setCellTarget(null)}
        >
          <div
            className="bg-white rounded-sm max-w-2xl w-full p-5 sm:p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="font-bold text-base">
                {cellTarget.employee.name} —{" "}
                {cellTarget.employee.role === "shipper"
                  ? "Sala & Diamond"
                  : activeBranch}
              </h3>
              <p className="text-xs text-slate-500">
                Ngày {formatShortDate(cellTarget.date)} (chọn/bỏ chọn nhiều ca)
              </p>
            </div>
            {assignError && (
              <div className="p-2.5 rounded-sm bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                {assignError}
              </div>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[50vh] overflow-y-auto pr-1">
              {shifts.map((sh) => {
                const checked = assignments.some(
                  (a) =>
                    a.employeeId === cellTarget.employee._id &&
                    a.date === cellTarget.date &&
                    (cellTarget.employee.role === "shipper" ||
                      a.branch === activeBranch) &&
                    a.shiftId === sh._id
                );
                return (
                  <button
                    key={sh._id}
                    onClick={() =>
                      toggleAssignment(
                        cellTarget.employee._id,
                        cellTarget.date,
                        sh._id,
                        activeBranch
                      )
                    }
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg border text-sm font-medium transition-colors ${
                      checked
                        ? "border-[#47BEF6] bg-[#47BEF6] text-white"
                        : "border-slate-200 hover:bg-slate-50 text-slate-700"
                    }`}
                  >
                    <span>
                      {sh.startTime} - {sh.endTime}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-2">
              <div className="grid grid-cols-3 gap-2">
                {SPECIAL_STATUS_OPTIONS.map((opt) => {
                  const checked = assignments.some(
                    (a) =>
                      a.employeeId === cellTarget.employee._id &&
                      a.date === cellTarget.date &&
                      a.statusType === opt.type
                  );
                  return (
                    <button
                      key={opt.type}
                      onClick={() =>
                        toggleAssignment(
                          cellTarget.employee._id,
                          cellTarget.date,
                          "",
                          activeBranch,
                          opt.type
                        )
                      }
                      className={`py-2 px-2 rounded-sm text-xs font-semibold transition-colors ${
                        checked
                          ? opt.badgeClass
                          : "border border-slate-200 hover:bg-slate-50 text-slate-700"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              onClick={() => setCellTarget(null)}
              className="w-full py-2 rounded-lg bg-slate-100 text-slate-700 text-sm font-medium hover:bg-slate-200"
            >
              Đóng
            </button>
          </div>
        </div>
      )}

      {/* Modal: Employee */}
      {empModalOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"
          onClick={() => setEmpModalOpen(false)}
        >
          <form
            onSubmit={handleSaveEmployee}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-xl max-w-sm w-full p-5 space-y-4"
          >
            <h3 className="font-bold text-base">
              {editingEmp ? "Sửa nhân viên" : "Thêm nhân viên"}
            </h3>
            <div>
              <label className="block text-sm font-medium mb-1">Họ tên</label>
              <input
                type="text"
                required
                value={empName}
                onChange={(e) => setEmpName(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">
                Loại nhân viên
              </label>
              <select
                value={empRole}
                onChange={(e) => setEmpRole(e.target.value as EmployeeRole)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              >
                <option value="cashier">Thu ngân</option>
                <option value="shipper">Nhân viên giao hàng</option>
              </select>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setEmpModalOpen(false)}
                className="flex-1 py-2 rounded-lg bg-slate-100 text-sm font-medium"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="flex-1 py-2 rounded-sm bg-[#47BEF6] hover:bg-[#32aee8] text-white text-xs font-semibold transition-colors"
              >
                Lưu
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Shift */}
      {shiftModalOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"
          onClick={() => setShiftModalOpen(false)}
        >
          <form
            onSubmit={handleSaveShift}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-sm max-w-md w-full p-6 space-y-4"
          >
            <h3 className="font-bold text-base">
              {editingShift ? "Sửa ca làm việc" : "Thêm ca làm việc"}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  {
                    key: "start",
                    label: "Giờ bắt đầu (24h)",
                    value: shiftStart,
                    onChange: setShiftStart,
                  },
                  {
                    key: "end",
                    label: "Giờ kết thúc (24h)",
                    value: shiftEnd,
                    onChange: setShiftEnd,
                  },
                ] as const
              ).map((field) => {
                const [hh = "07", mm = "00"] = field.value.split(":");
                const isOpen = timePickerOpen === field.key;
                return (
                  <div key={field.key} className="relative">
                    <label className="block text-sm font-medium mb-1">
                      {field.label}
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setTimePickerOpen(isOpen ? null : field.key)
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-sm text-sm bg-white text-left font-medium flex items-center justify-between hover:border-[#47BEF6] focus:border-[#47BEF6] focus:outline-none"
                    >
                      <span>{field.value}</span>
                      <Clock className="w-4 h-4 text-slate-400" />
                    </button>

                    {isOpen && (
                      <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-sm shadow-lg z-20 p-2 grid grid-cols-2 gap-2">
                        <div className="max-h-44 overflow-y-auto space-y-0.5 pr-1 border-r border-slate-100">
                          <div className="text-[10px] font-bold text-slate-400 px-1.5 pb-1">
                            GIỜ
                          </div>
                          {Array.from({ length: 24 }, (_, i) =>
                            String(i).padStart(2, "0")
                          ).map((h) => (
                            <button
                              key={h}
                              type="button"
                              onClick={() => field.onChange(`${h}:${mm}`)}
                              className={`w-full text-left px-2 py-1 rounded-sm text-xs font-medium ${
                                h === hh
                                  ? "bg-[#47BEF6] text-white"
                                  : "hover:bg-slate-100 text-slate-700"
                              }`}
                            >
                              {h}
                            </button>
                          ))}
                        </div>
                        <div className="max-h-44 overflow-y-auto space-y-0.5">
                          <div className="text-[10px] font-bold text-slate-400 px-1.5 pb-1">
                            PHÚT
                          </div>
                          {Array.from({ length: 12 }, (_, i) =>
                            String(i * 5).padStart(2, "0")
                          ).map((m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => {
                                field.onChange(`${hh}:${m}`);
                                setTimePickerOpen(null);
                              }}
                              className={`w-full text-left px-2 py-1 rounded-sm text-xs font-medium ${
                                m === mm
                                  ? "bg-[#47BEF6] text-white"
                                  : "hover:bg-slate-100 text-slate-700"
                              }`}
                            >
                              {m}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Màu hiển thị</label>
              <input
                type="color"
                value={shiftColor}
                onChange={(e) => setShiftColor(e.target.value)}
                className="w-12 h-9 p-0.5 border border-slate-300 rounded cursor-pointer"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShiftModalOpen(false)}
                className="flex-1 py-2 rounded-lg bg-slate-100 text-sm font-medium"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="flex-1 py-2 rounded-sm bg-[#47BEF6] hover:bg-[#32aee8] text-white text-xs font-semibold transition-colors"
              >
                Lưu
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
