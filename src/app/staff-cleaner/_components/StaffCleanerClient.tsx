"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Undo2,
  UserX,
  X,
} from "lucide-react";

interface StaffDTO {
  _id: string;
  name: string;
  order: number;
}

interface DayScheduleDTO {
  date: string;
  dayOfWeek: number;
  dayLabel: string;
  dateLabel: string;
  isCleaningDay: boolean;
  isBeforeAnchor: boolean;
  assignedStaff: StaffDTO | null;
  defaultStaff: StaffDTO | null;
  skippedStaff: StaffDTO[];
  absentStaff: StaffDTO[];
}

interface ScheduleResponse {
  today: string;
  todaySchedule: DayScheduleDTO;
  nextCleaningDay: DayScheduleDTO | null;
  weekStart: string;
  weekDays: DayScheduleDTO[];
  staff: StaffDTO[];
  anchorDate: string;
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export default function StaffCleanerClient() {
  const [data, setData] = useState<ScheduleResponse | null>(null);
  const [weekStart, setWeekStart] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");

  const fetchSchedule = useCallback(async (targetWeekStart?: string) => {
    try {
      setError(null);
      const query = targetWeekStart
        ? `?weekStart=${encodeURIComponent(targetWeekStart)}`
        : "";
      const res = await fetch(`/api/staff-cleaner/schedule${query}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || "Không thể tải dữ liệu.");
      }
      setData(json);
      setWeekStart(json.weekStart);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đã xảy ra lỗi.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const res = await fetch("/api/staff-cleaner/schedule", {
          cache: "no-store",
        });
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json?.error || "Không thể tải dữ liệu.");
        }
        if (!cancelled) {
          setData(json);
          setWeekStart(json.weekStart);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Đã xảy ra lỗi.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleWeekChange = async (nextWeekStart: string) => {
    setBusy(true);
    setWeekStart(nextWeekStart);
    await fetchSchedule(nextWeekStart);
    setBusy(false);
  };

  const handleAbsence = async (
    date: string,
    staffId: string,
    action: "mark_absent" | "unmark_absent"
  ) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/staff-cleaner/absence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, staffId, action }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Lỗi cập nhật.");
      await fetchSchedule(weekStart);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đã xảy ra lỗi.");
    } finally {
      setBusy(false);
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/staff-cleaner/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Không thể thêm nhân viên.");
      setNewName("");
      await fetchSchedule(weekStart);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đã xảy ra lỗi.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async (id: string) => {
    const trimmed = editingName.trim();
    if (!trimmed) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/staff-cleaner/staff/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Không thể sửa nhân viên.");
      setEditingId(null);
      setEditingName("");
      await fetchSchedule(weekStart);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đã xảy ra lỗi.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteStaff = async (staff: StaffDTO) => {
    if (!window.confirm(`Xoá nhân viên "${staff.name}"?`)) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/staff-cleaner/staff/${staff._id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Không thể xoá nhân viên.");
      await fetchSchedule(weekStart);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đã xảy ra lỗi.");
    } finally {
      setBusy(false);
    }
  };

  const handleMoveStaff = async (index: number, direction: -1 | 1) => {
    if (!data) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= data.staff.length) return;

    const reordered = [...data.staff];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/staff-cleaner/staff/reorder", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderedIds: reordered.map((s) => s._id) }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Không thể đổi thứ tự.");
      await fetchSchedule(weekStart);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đã xảy ra lỗi.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600 text-sm">
        <Loader2 className="w-5 h-5 animate-spin mr-2 text-[#47BEF6]" />
        <span>Đang tải...</span>
      </div>
    );
  }

  const cleaningDays = data?.weekDays.filter((d) => d.isCleaningDay) ?? [];
  const todaySchedule = data?.todaySchedule;

  return (
    <div className="min-h-screen bg-slate-50 py-4 px-4 sm:px-6">
      <div className="w-full space-y-4">
        {/* Header */}
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold text-slate-900">
              Lịch Dọn Dẹp Văn Phòng
            </h1>
            {busy && (
              <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#47BEF6]" />
                <span>Đang xử lý...</span>
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={async () => {
              setBusy(true);
              await fetchSchedule("");
              setBusy(false);
            }}
            disabled={busy}
            className="px-3 py-1.5 rounded-sm bg-white border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Hôm nay
          </button>
        </header>

        {error && (
          <div className="rounded-sm bg-rose-50 border border-rose-200 px-3 py-2 text-sm text-rose-700 flex items-center justify-between">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-rose-500 hover:text-rose-700"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Today Card */}
        {todaySchedule && (
          <section className="rounded-sm bg-[#47BEF6] text-white p-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <div className="text-xs text-white/90">
                  Hôm nay • {todaySchedule.dayLabel}, {todaySchedule.dateLabel}
                </div>

                {todaySchedule.isCleaningDay ? (
                  todaySchedule.isBeforeAnchor ? (
                    <div className="text-lg font-semibold mt-1">
                      Lịch áp dụng từ {data?.anchorDate}
                    </div>
                  ) : todaySchedule.assignedStaff ? (
                    <>
                      <div className="text-2xl sm:text-3xl font-bold mt-1">
                        {todaySchedule.assignedStaff.name}
                      </div>
                      {todaySchedule.skippedStaff.length > 0 && (
                        <div className="text-xs text-white/90 mt-1">
                          Đã dồn lịch (nghỉ:{" "}
                          {todaySchedule.skippedStaff
                            .map((s) => s.name)
                            .join(", ")}
                          )
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="text-lg font-semibold mt-1">
                      Tất cả đều báo nghỉ hôm nay
                    </div>
                  )
                ) : (
                  <div className="mt-1">
                    <div className="text-lg font-semibold">
                      Hôm nay không có lịch dọn dẹp (Thứ 2 – Thứ 5)
                    </div>
                    {data?.nextCleaningDay?.assignedStaff && (
                      <div className="text-xs text-white/90 mt-0.5">
                        Kế tiếp ({data.nextCleaningDay.dayLabel},{" "}
                        {data.nextCleaningDay.dateLabel}):{" "}
                        <strong className="text-white">
                          {data.nextCleaningDay.assignedStaff.name}
                        </strong>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {todaySchedule.isCleaningDay &&
                !todaySchedule.isBeforeAnchor &&
                todaySchedule.assignedStaff && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      handleAbsence(
                        todaySchedule.date,
                        todaySchedule.assignedStaff!._id,
                        "mark_absent"
                      )
                    }
                    className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm bg-white text-sky-700 font-medium text-xs hover:bg-sky-50 disabled:opacity-50"
                  >
                    <UserX className="w-3.5 h-3.5" />
                    <span>{todaySchedule.assignedStaff.name} nghỉ (Dồn lịch)</span>
                  </button>
                )}
            </div>

            {todaySchedule.absentStaff.length > 0 && (
              <div className="mt-3 pt-2.5 border-t border-white/25 flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-white/90">Nghỉ hôm nay:</span>
                {todaySchedule.absentStaff.map((s) => (
                  <button
                    key={s._id}
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      handleAbsence(todaySchedule.date, s._id, "unmark_absent")
                    }
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-white/20 hover:bg-white/30 text-white"
                    title="Huỷ báo nghỉ"
                  >
                    <span>{s.name}</span>
                    <Undo2 className="w-3 h-3" />
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Weekly Schedule */}
          <section className="md:col-span-2 bg-white rounded-sm border border-slate-200 p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-900">
                Lịch tuần (Thứ 2 – Thứ 5)
              </h2>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={busy || !weekStart}
                  onClick={() => handleWeekChange(addDays(weekStart, -7))}
                  className="p-1.5 rounded-sm border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => fetchSchedule("")}
                  className="px-2.5 py-1 rounded-sm border border-slate-200 text-xs text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Tuần này
                </button>
                <button
                  type="button"
                  disabled={busy || !weekStart}
                  onClick={() => handleWeekChange(addDays(weekStart, 7))}
                  className="p-1.5 rounded-sm border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-sm">
              {cleaningDays.map((day) => {
                const isToday = day.date === data?.today;
                return (
                  <div
                    key={day.date}
                    className={`p-3 ${isToday ? "bg-[#47BEF6]/10" : "bg-white"}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-14 text-center py-1 rounded-sm text-xs font-medium shrink-0 ${
                            isToday
                              ? "bg-[#47BEF6] text-white"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {day.dayLabel}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-sm text-slate-900 truncate">
                              {day.isBeforeAnchor
                                ? "Chưa áp dụng"
                                : day.assignedStaff
                                ? day.assignedStaff.name
                                : "Không có người trực"}
                            </span>
                            {isToday && (
                              <span className="px-1.5 py-0.5 rounded-sm bg-[#47BEF6]/20 text-sky-700 text-[11px] font-medium">
                                Hôm nay
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500">
                            {day.dateLabel}
                            {day.skippedStaff.length > 0 &&
                              ` • Dồn lịch (thay ${day.skippedStaff
                                .map((s) => s.name)
                                .join(", ")})`}
                          </div>
                        </div>
                      </div>

                      {!day.isBeforeAnchor && day.assignedStaff && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            handleAbsence(
                              day.date,
                              day.assignedStaff!._id,
                              "mark_absent"
                            )
                          }
                          className="px-2.5 py-1 rounded-sm border border-slate-200 text-xs text-slate-600 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 shrink-0 disabled:opacity-50"
                        >
                          Báo nghỉ
                        </button>
                      )}
                    </div>

                    {day.absentStaff.length > 0 && (
                      <div className="mt-2 flex flex-wrap items-center gap-1 text-xs">
                        <span className="text-slate-400">Nghỉ:</span>
                        {day.absentStaff.map((s) => (
                          <button
                            key={s._id}
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              handleAbsence(day.date, s._id, "unmark_absent")
                            }
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100"
                            title="Huỷ báo nghỉ"
                          >
                            <span>{s.name}</span>
                            <X className="w-3 h-3" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Staff & Default Order */}
          <section className="bg-white rounded-sm border border-slate-200 p-4">
            <h2 className="text-sm font-semibold text-slate-900 mb-3">
              Thứ tự mặc định ({data?.staff.length ?? 0})
            </h2>

            <form onSubmit={handleAddStaff} className="flex gap-1.5 mb-3">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Thêm nhân viên..."
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-sm border border-slate-300 text-xs focus:outline-none focus:border-[#47BEF6]"
              />
              <button
                type="submit"
                disabled={busy || !newName.trim()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm bg-[#47BEF6] text-white text-xs font-medium hover:bg-[#38aee6] disabled:opacity-50"
              >
                {busy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                <span>Thêm</span>
              </button>
            </form>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-sm">
              {data?.staff.map((person, index) => {
                const isEditing = editingId === person._id;
                return (
                  <div
                    key={person._id}
                    className="flex items-center justify-between gap-2 px-2.5 py-2"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span className="text-xs text-slate-400 w-4 shrink-0">
                        {index + 1}.
                      </span>
                      {isEditing ? (
                        <input
                          type="text"
                          value={editingName}
                          onChange={(e) => setEditingName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleSaveEdit(person._id);
                            } else if (e.key === "Escape") {
                              setEditingId(null);
                            }
                          }}
                          autoFocus
                          className="flex-1 min-w-0 px-1.5 py-0.5 rounded-sm border border-blue-500 text-xs focus:outline-none"
                        />
                      ) : (
                        <span className="text-sm text-slate-800 truncate">
                          {person.name}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      {isEditing ? (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleSaveEdit(person._id)}
                            className="p-1 rounded-sm text-blue-600 hover:bg-blue-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="p-1 rounded-sm text-slate-500 hover:bg-slate-100"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={busy || index === 0}
                            onClick={() => handleMoveStaff(index, -1)}
                            className="p-1 rounded-sm text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={
                              busy || index === (data?.staff.length ?? 0) - 1
                            }
                            onClick={() => handleMoveStaff(index, 1)}
                            className="p-1 rounded-sm text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setEditingId(person._id);
                              setEditingName(person.name);
                            }}
                            className="p-1 rounded-sm text-slate-400 hover:text-blue-600 hover:bg-blue-50"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDeleteStaff(person)}
                            className="p-1 rounded-sm text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
