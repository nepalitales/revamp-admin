"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import {
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  format,
  addMonths,
  subMonths,
  subDays,
  isSameMonth,
  isToday,
} from "date-fns";
import { toast } from "sonner";
import {
  getHolidays,
  createHoliday,
  updateHoliday,
  deleteHoliday,
  getWeeklyOff,
  type Holiday,
  ApiError,
} from "@/lib/api";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Plus,
  Pencil,
  Trash2,
  Loader2,
  CalendarDays,
  CalendarOff,
  ChevronLeft,
  ChevronRight,
  Info,
  ShoppingBag,
} from "lucide-react";
import Link from "next/link";

const DAY_INDEX_MAP: Record<number, string> = {
  0: "sunday",
  1: "monday",
  2: "tuesday",
  3: "wednesday",
  4: "thursday",
  5: "friday",
  6: "saturday",
};

const WEEK_HEADERS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function HolidaysPage() {
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [weeklyOff, setWeeklyOff] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentMonth, setCurrentMonth] = useState<Date>(new Date());

  // Dialog & Form states
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [editHoliday, setEditHoliday] = useState<Holiday | null>(null);
  const [saving, setSaving] = useState(false);
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");

  const fetchData = useCallback(async () => {
    try {
      const [holidaysRes, weeklyOffRes] = await Promise.all([
        getHolidays(),
        getWeeklyOff(),
      ]);
      setHolidays(holidaysRes.holidays);
      setWeeklyOff(weeklyOffRes.weeklyOff);
    } catch {
      toast.error("Failed to load schedule and holidays data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchData();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchData]);

  const holidayMap = useMemo(() => {
    const map = new Map<string, Holiday>();
    for (const h of holidays) {
      map.set(h.date, h);
    }
    return map;
  }, [holidays]);

  const eveOfHolidayMap = useMemo(() => {
    const map = new Map<string, Holiday>();
    for (const h of holidays) {
      try {
        const holidayDate = new Date(h.date + "T12:00:00");
        const eveDateStr = format(subDays(holidayDate, 1), "yyyy-MM-dd");
        map.set(eveDateStr, h);
      } catch {}
    }
    return map;
  }, [holidays]);

  const sortedHolidays = useMemo(() => {
    return [...holidays].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );
  }, [holidays]);

  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(monthStart);
    const calendarStart = startOfWeek(monthStart, { weekStartsOn: 0 });
    const calendarEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });
    return eachDayOfInterval({ start: calendarStart, end: calendarEnd });
  }, [currentMonth]);

  const resetForm = () => {
    setDate("");
    setReason("");
    setEditHoliday(null);
  };

  const openCreate = (prefillDate?: string) => {
    resetForm();
    if (prefillDate) setDate(prefillDate);
    setDialogOpen(true);
  };

  const openEdit = (holiday: Holiday) => {
    setEditHoliday(holiday);
    setDate(holiday.date);
    setReason(holiday.reason);
    setDialogOpen(true);
  };

  const handleCellClick = (day: Date, isOff: boolean, holiday?: Holiday) => {
    if (holiday) {
      openEdit(holiday);
      return;
    }

    if (isOff) {
      const dayName = format(day, "EEEE");
      toast.info(
        `${dayName} is a recurring Weekly Off. You can change weekly off days in Weekly Off settings.`
      );
      return;
    }

    openCreate(format(day, "yyyy-MM-dd"));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editHoliday) {
        await updateHoliday(editHoliday.id, { date, reason });
        toast.success("Holiday updated");
      } else {
        await createHoliday({ date, reason });
        toast.success("Holiday added");
      }
      setDialogOpen(false);
      resetForm();
      await fetchData();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to save holiday");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      await deleteHoliday(deleteId);
      toast.success("Holiday deleted");
      await fetchData();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to delete holiday");
    } finally {
      setDeleteId(null);
    }
  };

  const formatDate = (dateStr: string) => {
    try {
      return new Date(dateStr + "T12:00:00").toLocaleDateString("en-IN", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    } catch {
      return dateStr;
    }
  };

  const formPreview = useMemo(() => {
    if (!date) return null;
    try {
      const holDate = new Date(date + "T12:00:00");
      const eveDate = subDays(holDate, 1);
      return {
        holidayFormatted: format(holDate, "EEE, d MMM yyyy"),
        eveFormatted: format(eveDate, "EEE, d MMM yyyy"),
      };
    } catch {
      return null;
    }
  }, [date]);

  if (loading) {
    return (
      <div className="space-y-6 pb-8">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-12 w-full rounded-xl" />
        <div className="grid gap-6 lg:grid-cols-12">
          <Skeleton className="h-[460px] lg:col-span-7 rounded-2xl" />
          <Skeleton className="h-[460px] lg:col-span-5 rounded-2xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-8">
      {/* ─── Header ────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-0.5">
          <h2 className="text-2xl font-bold tracking-tight text-neutral-900">
            Holidays &amp; closures
          </h2>
          <p className="text-sm text-neutral-500">
            Click any date on the calendar to schedule a kitchen holiday
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <Link
            href="/weekly-off"
            className={buttonVariants({
              variant: "outline",
              size: "sm",
              className: "h-9 rounded-xl text-xs font-medium",
            })}
          >
            <CalendarOff className="h-3.5 w-3.5 mr-1.5 text-neutral-500" />
            Weekly off
          </Link>
          <Button
            size="sm"
            onClick={() => openCreate()}
            className="h-9 rounded-xl px-4 text-xs font-semibold gap-1.5 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Add holiday
          </Button>
        </div>
      </div>

      {/* ─── Compact 1-Line Rule Strip ─────────────────────────────── */}
      <div className="rounded-xl bg-[#F7F8FA] border border-[#EAECEF] px-4 py-2.5 flex items-center gap-2.5 text-xs text-neutral-600">
        <Info className="h-4 w-4 text-neutral-500 shrink-0" />
        <span>
          <strong className="text-neutral-900">Automatic pre-order cut-off:</strong>{" "}
          Marking a holiday closes customer ordering the day before, so your kitchen has zero orders on the holiday.
        </span>
      </div>

      {/* ─── 2-Column Workspace: Compact Calendar + Scheduled List ─── */}
      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* Left 7 cols: Compact Month Calendar */}
        <div className="lg:col-span-7 rounded-2xl border border-[#EAECEF] bg-white overflow-hidden">
          <div className="p-4 border-b border-[#EAECEF] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-lg bg-[#F7F8FA] border border-[#EAECEF] flex items-center justify-center text-neutral-800">
                <CalendarDays className="h-4 w-4" />
              </div>
              <h3 className="text-base font-bold text-neutral-900">
                {format(currentMonth, "MMMM yyyy")}
              </h3>
            </div>

            <div className="flex items-center gap-1 rounded-xl border border-[#EAECEF] bg-[#F7F8FA] p-0.5">
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 rounded-lg cursor-pointer"
                onClick={() => setCurrentMonth((prev) => subMonths(prev, 1))}
                title="Previous Month"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-2.5 text-xs font-medium rounded-lg cursor-pointer"
                onClick={() => setCurrentMonth(new Date())}
              >
                Today
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 rounded-lg cursor-pointer"
                onClick={() => setCurrentMonth((prev) => addMonths(prev, 1))}
                title="Next Month"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 border-b border-[#EAECEF] bg-[#F9FAFB] text-center py-2 text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">
            {WEEK_HEADERS.map((name) => (
              <div key={name}>{name}</div>
            ))}
          </div>

          {/* Compact Date Grid */}
          <div className="grid grid-cols-7 divide-x divide-y divide-[#F0F1F4]">
            {calendarDays.map((day, idx) => {
              const inCurrentMonth = isSameMonth(day, currentMonth);
              const isCurrentDay = isToday(day);
              const dayKey = DAY_INDEX_MAP[day.getDay()];
              const isOff = weeklyOff.includes(dayKey);
              const dateStr = format(day, "yyyy-MM-dd");
              const holiday = holidayMap.get(dateStr);
              const eveHoliday = eveOfHolidayMap.get(dateStr);

              if (!inCurrentMonth) {
                return (
                  <div
                    key={idx}
                    className="h-20 p-2 bg-[#FAFAFB] text-neutral-300 select-none text-xs"
                  >
                    {format(day, "d")}
                  </div>
                );
              }

              if (isOff) {
                return (
                  <div
                    key={idx}
                    onClick={() => handleCellClick(day, true, holiday)}
                    className="h-20 p-2 bg-[#F7F8FA] cursor-not-allowed flex flex-col justify-between select-none"
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={
                          isCurrentDay
                            ? "h-6 w-6 rounded-full bg-neutral-900 text-white font-bold text-[11px] flex items-center justify-center"
                            : "text-xs font-medium text-neutral-400"
                        }
                      >
                        {format(day, "d")}
                      </span>
                      <span className="text-[10px] font-semibold text-neutral-400">OFF</span>
                    </div>
                    {holiday ? (
                      <span className="rounded bg-rose-100 text-rose-800 px-1.5 py-0.5 text-[10px] font-semibold truncate">
                        {holiday.reason}
                      </span>
                    ) : (
                      <span className="text-[10px] text-neutral-400 truncate">Weekly off</span>
                    )}
                  </div>
                );
              }

              return (
                <div
                  key={idx}
                  onClick={() => handleCellClick(day, false, holiday)}
                  className={`h-20 p-2 cursor-pointer flex flex-col justify-between group transition-colors ${
                    holiday
                      ? "bg-rose-50/70 hover:bg-rose-50"
                      : eveHoliday
                      ? "bg-amber-50/70 hover:bg-amber-50"
                      : "bg-white hover:bg-[#F7F8FA]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={
                        isCurrentDay
                          ? "h-6 w-6 rounded-full bg-neutral-900 text-white font-bold text-[11px] flex items-center justify-center"
                          : "text-xs font-semibold text-neutral-800"
                      }
                    >
                      {format(day, "d")}
                    </span>

                    {!holiday && !eveHoliday && (
                      <Plus className="h-3.5 w-3.5 text-neutral-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                    )}
                  </div>

                  {holiday ? (
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        openEdit(holiday);
                      }}
                      className="rounded-md bg-rose-100 border border-rose-200 px-1.5 py-1 text-[10px] font-semibold text-rose-800 truncate"
                      title={`Holiday: ${holiday.reason}`}
                    >
                      {holiday.reason}
                    </div>
                  ) : eveHoliday ? (
                    <div
                      className="rounded-md bg-amber-100 border border-amber-200 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 truncate"
                      title={`Ordering closed today because tomorrow is ${eveHoliday.reason}`}
                    >
                      Intake closed
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>

          {/* Compact Legend Footer */}
          <div className="px-4 py-2.5 border-t border-[#EAECEF] bg-[#F9FAFB] flex flex-wrap items-center gap-4 text-[11px] text-neutral-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-rose-200 border border-rose-300" />
              Holiday (Kitchen Closed)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-amber-200 border border-amber-300" />
              Day Before (Ordering Closed)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-neutral-200 border border-neutral-300" />
              Weekly Off
            </span>
          </div>
        </div>

        {/* Right 5 cols: Scheduled Holidays List */}
        <div className="lg:col-span-5 rounded-2xl bg-[#F7F8FA] border border-[#EAECEF] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-neutral-900">
                Scheduled holidays ({sortedHolidays.length})
              </h3>
              <p className="text-xs text-neutral-500">
                Upcoming kitchen &amp; festival closures
              </p>
            </div>
          </div>

          {sortedHolidays.length === 0 ? (
            <div className="rounded-xl bg-white border border-[#EAECEF] py-12 px-4 flex flex-col items-center justify-center text-center space-y-2">
              <CalendarOff className="h-8 w-8 text-neutral-300" />
              <p className="text-sm font-medium text-neutral-800">
                No holidays scheduled
              </p>
              <p className="text-xs text-neutral-500 max-w-xs">
                Click any date on the calendar or press &ldquo;Add holiday&rdquo; to schedule a closure.
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => openCreate()}
                className="mt-2 h-8 text-xs rounded-xl cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 mr-1" />
                Add holiday
              </Button>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-0.5">
              {sortedHolidays.map((h) => {
                let eveDateStr = "";
                try {
                  const d = new Date(h.date + "T12:00:00");
                  eveDateStr = format(subDays(d, 1), "EEE, d MMM");
                } catch {}

                return (
                  <div
                    key={h.id}
                    className="rounded-xl bg-white border border-[#EAECEF] p-3.5 flex items-start justify-between gap-3 transition-colors hover:border-neutral-300"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-rose-500 shrink-0" />
                        <span className="text-sm font-semibold text-neutral-900 truncate">
                          {h.reason}
                        </span>
                      </div>
                      <div className="text-xs font-medium text-neutral-700 pl-4">
                        {formatDate(h.date)}
                      </div>
                      {eveDateStr && (
                        <div className="text-[11px] text-amber-700 pl-4">
                          Ordering closes {eveDateStr}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-neutral-500 hover:text-neutral-900 cursor-pointer"
                        onClick={() => openEdit(h)}
                        title="Edit holiday"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-neutral-500 hover:text-rose-700 cursor-pointer"
                        onClick={() => setDeleteId(h.id)}
                        title="Delete holiday"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ─── Add / Edit Holiday Dialog ─────────────────────────────── */}
      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          if (!open) resetForm();
          setDialogOpen(open);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-neutral-700" />
              <span>{editHoliday ? "Edit holiday" : "Add holiday"}</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              Pick the holiday date when your kitchen will be closed.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label htmlFor="hol-date" className="text-xs font-semibold">
                Holiday date
              </Label>
              <Input
                id="hol-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hol-reason" className="text-xs font-semibold">
                Occasion / reason
              </Label>
              <Input
                id="hol-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
                placeholder="e.g. Diwali, Dussehra, Kitchen Maintenance"
                autoFocus
              />
            </div>

            {formPreview && (
              <div className="rounded-xl border border-[#EAECEF] bg-[#F7F8FA] p-3 text-xs space-y-1.5">
                <div className="flex items-center gap-2 text-neutral-700">
                  <ShoppingBag className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                  <span>
                    <strong className="text-neutral-900">{formPreview.eveFormatted}:</strong>{" "}
                    Customer ordering closes automatically
                  </span>
                </div>
                <div className="flex items-center gap-2 text-neutral-700">
                  <CalendarOff className="h-3.5 w-3.5 text-rose-700 shrink-0" />
                  <span>
                    <strong className="text-neutral-900">{formPreview.holidayFormatted}:</strong>{" "}
                    Kitchen &amp; deliveries closed all day
                  </span>
                </div>
              </div>
            )}

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editHoliday ? "Save changes" : "Save holiday"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ─── Delete Confirmation Dialog ────────────────────────────── */}
      <AlertDialog
        open={!!deleteId}
        onOpenChange={(open) => {
          if (!open) setDeleteId(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this holiday?</AlertDialogTitle>
            <AlertDialogDescription className="text-xs leading-relaxed">
              Customer ordering on the day before and kitchen operations on this date will return to normal hours.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className={buttonVariants({ variant: "destructive" })}
            >
              Remove holiday
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
