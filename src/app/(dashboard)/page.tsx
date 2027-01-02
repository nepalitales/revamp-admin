"use client";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getProducts,
  getCategories,
  getOrders,
  getMonthlyReports,
  getWeeklyOff,
  getOrderWindows,
  getDispatchWindows,
  getCancelledOrders,
  type Order,
  type ReportTimelinePoint,
} from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useOrderEvents } from "@/hooks/use-order-events";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { OrderDetailsModal } from "@/components/orders/order-details-modal";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import {
  ShoppingBag,
  UtensilsCrossed,
  CalendarOff,
  Calendar,
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Search,
  TrendingUp,
  ArrowUpRight,
  Flame,
  ChefHat,
  PackageCheck,
} from "lucide-react";

type ReportPeriod = "this_week" | "this_month" | "last_month" | "this_year";

interface DashboardData {
  productsCount: number;
  categoriesCount: number;
  activeOrdersCount: number;
  placedCount: number;
  preparingCount: number;
  readyCount: number;
  monthlyRevenue: number;
  avgOrderValue: number;
  paidOrdersCount: number;
  cancelledOrdersCount: number;
  recentOrders: Order[];
  timeline: ReportTimelinePoint[];
  topProducts: Array<{
    productId: string;
    productName: string;
    quantitySold: number;
    revenueGenerated: number;
  }>;
  isTodayWeeklyOff: boolean;
  todayOrderWindowSummary: string;
  todayDispatchSlotCount: number;
  todayDispatchSpan: string;
}

const PERIOD_OPTIONS: Array<{ value: ReportPeriod; label: string }> = [
  { value: "this_week", label: "7d" },
  { value: "this_month", label: "30d" },
  { value: "last_month", label: "Last mo" },
  { value: "this_year", label: "1y" },
];

export default function DashboardPage() {
  const { admin } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [chartLoading, setChartLoading] = useState(false);
  const [period, setPeriod] = useState<ReportPeriod>("this_month");
  const [searchQuery, setSearchQuery] = useState("");
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [orderModalOpen, setOrderModalOpen] = useState(false);

  const { istShortDate, istDayKey, greeting } = useMemo(() => {
    const now = new Date();
    const istDay = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      weekday: "long",
    }).format(now);
    const shortDate = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(now);
    const hourStr = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      hour: "numeric",
      hour12: false,
    }).format(now);
    const hour = Number(hourStr);
    const greet =
      hour < 12 ? "Good Morning" : hour < 17 ? "Good Afternoon" : "Good Evening";
    return {
      istShortDate: shortDate,
      istDayKey: istDay.toLowerCase(),
      greeting: greet,
    };
  }, []);

  const firstName = admin?.name?.split(" ")[0] || "Admin";

  const fetchDashboardData = useCallback(
    async (selectedPeriod: ReportPeriod) => {
      try {
        const [
          productsRes,
          categoriesRes,
          ordersRes,
          reportsRes,
          weeklyOffRes,
          orderWindowsRes,
          dispatchWindowsRes,
          cancelledRes,
        ] = await Promise.allSettled([
          getProducts({ limit: 1 }),
          getCategories(),
          getOrders({ limit: 12 }),
          getMonthlyReports({ period: selectedPeriod }),
          getWeeklyOff(),
          getOrderWindows(),
          getDispatchWindows(),
          getCancelledOrders(undefined, { forceRefresh: false, ttlMs: 30 * 1000 }),
        ]);

        const products = productsRes.status === "fulfilled" ? productsRes.value : null;
        const categories = categoriesRes.status === "fulfilled" ? categoriesRes.value : null;
        const orders = ordersRes.status === "fulfilled" ? ordersRes.value : null;
        const reports = reportsRes.status === "fulfilled" ? reportsRes.value : null;
        const weeklyOff = weeklyOffRes.status === "fulfilled" ? weeklyOffRes.value : null;
        const orderWindows = orderWindowsRes.status === "fulfilled" ? orderWindowsRes.value : null;
        const dispatchWindows = dispatchWindowsRes.status === "fulfilled" ? dispatchWindowsRes.value : null;
        const cancelled = cancelledRes.status === "fulfilled" ? cancelledRes.value : null;

        const weeklyOffDays = weeklyOff?.weeklyOff || [];
        const isTodayWeeklyOff = weeklyOffDays.includes(istDayKey);

        const todayOrderWin = orderWindows?.orderWindows?.find((w) => w.day === istDayKey);
        let todayOrderWindowSummary = "Closed today";
        if (todayOrderWin?.enabled && todayOrderWin.windows.length > 0) {
          const first = todayOrderWin.windows[0];
          const last = todayOrderWin.windows[todayOrderWin.windows.length - 1];
          todayOrderWindowSummary = `${first?.start || ""} - ${last?.end || ""}`;
        } else if (todayOrderWin && !todayOrderWin.enabled) {
          todayOrderWindowSummary = "Intake disabled";
        }

        const todayDispatchWin = dispatchWindows?.dispatchWindows?.find((w) => w.day === istDayKey);
        const activeSlots = todayDispatchWin?.slots?.filter((s) => s.isActive !== false) || [];
        const todayDispatchSlotCount = activeSlots.length;
        let todayDispatchSpan = "Not set";
        if (activeSlots.length > 0) {
          const sorted = [...activeSlots].sort((a, b) => a.start.localeCompare(b.start));
          todayDispatchSpan = `${sorted[0]?.start} - ${sorted[sorted.length - 1]?.end}`;
        }

        const placed = orders?.counts?.placed || 0;
        const preparing = orders?.counts?.preparing || 0;
        const ready = orders?.counts?.ready || 0;

        setData({
          productsCount: products?.pagination?.total || 0,
          categoriesCount: categories?.categories?.length || 0,
          activeOrdersCount: placed + preparing + ready,
          placedCount: placed,
          preparingCount: preparing,
          readyCount: ready,
          monthlyRevenue: reports?.summary?.totalRevenue || 0,
          avgOrderValue: reports?.summary?.avgOrderValue || 0,
          paidOrdersCount: reports?.summary?.paidOrdersCount || 0,
          cancelledOrdersCount:
            cancelled?.cancelledOrders?.length || reports?.summary?.cancelledOrdersCount || 0,
          recentOrders: orders?.orders || [],
          timeline: reports?.timeline || [],
          topProducts: reports?.topProducts?.slice(0, 5) || [],
          isTodayWeeklyOff,
          todayOrderWindowSummary,
          todayDispatchSlotCount,
          todayDispatchSpan,
        });
      } catch (err) {
        console.error("Dashboard data load error:", err);
      } finally {
        setLoading(false);
        setChartLoading(false);
      }
    },
    [istDayKey]
  );

  const handlePeriodChange = async (nextPeriod: ReportPeriod) => {
    setPeriod(nextPeriod);
    setChartLoading(true);
    setSpotlightIndex(0);
    await fetchDashboardData(nextPeriod);
  };

  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { isConnected } = useOrderEvents({
    onOrderChange: () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = setTimeout(() => {
        fetchDashboardData(period);
      }, 1200);
    },
    enableToasts: false,
  });

  useEffect(() => {
    return () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchDashboardData(period);
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchDashboardData, period]);

  const formatOrderTime = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      return d.toLocaleTimeString("en-IN", {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
        timeZone: "Asia/Kolkata",
      });
    } catch {
      return dateStr;
    }
  };

  const getOrderItemsSummary = (order: Order) => {
    if (!order.items || order.items.length === 0) return "No items";
    const first = order.items[0];
    const totalQty = order.items.reduce((acc, i) => acc + i.quantity, 0);
    if (order.items.length === 1) {
      return `${first?.productName} (x${first?.quantity})`;
    }
    return `${first?.productName} (x${first?.quantity}) +${order.items.length - 1} more (${totalQty} items)`;
  };

  const filteredOrders = useMemo(() => {
    const list = data?.recentOrders || [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list.slice(0, 6);
    return list
      .filter(
        (o) =>
          o.orderNumber.toLowerCase().includes(q) ||
          (o.customer?.name || "").toLowerCase().includes(q) ||
          o.items?.some((i) => i.productName.toLowerCase().includes(q))
      )
      .slice(0, 6);
  }, [data?.recentOrders, searchQuery]);

  const topProducts = data?.topProducts || [];
  const safeSpotlightIdx = topProducts.length > 0 ? spotlightIndex % topProducts.length : 0;
  const featuredProduct = topProducts[safeSpotlightIdx] || null;

  const handlePrevSpotlight = () => {
    if (topProducts.length === 0) return;
    setSpotlightIndex((prev) => (prev - 1 + topProducts.length) % topProducts.length);
  };

  const handleNextSpotlight = () => {
    if (topProducts.length === 0) return;
    setSpotlightIndex((prev) => (prev + 1) % topProducts.length);
  };

  return (
    <div className="space-y-6 pb-8">
      {/* ─── Greeting & Status Header ──────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-0.5">
          <h2 className="text-2xl font-bold tracking-tight text-neutral-900">
            {greeting}, {firstName}!
          </h2>
          <p className="text-sm text-neutral-500">
            Here&apos;s what&apos;s happening with your kitchen today
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-2 rounded-full border border-neutral-200 bg-neutral-50 px-3.5 py-1.5 text-xs font-medium text-neutral-700">
            <Calendar className="h-3.5 w-3.5 text-neutral-500" />
            <span>{istShortDate}</span>
          </div>

          {data?.isTodayWeeklyOff ? (
            <Badge
              variant="outline"
              className="rounded-full border-amber-300 text-amber-800 bg-amber-50 text-xs py-1.5 px-3 gap-1.5 font-medium"
            >
              <CalendarOff className="h-3.5 w-3.5 text-amber-700" />
              Weekly off
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className="rounded-full border-emerald-300 text-emerald-800 bg-emerald-50 text-xs py-1.5 px-3 gap-1.5 font-medium"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  isConnected ? "bg-emerald-600" : "bg-amber-500"
                }`}
              />
              {isConnected ? "Kitchen Live" : "Syncing"}
            </Badge>
          )}

          <Link href="/orders">
            <Button size="sm" className="rounded-full h-8 px-4 text-xs font-medium gap-1.5">
              <ShoppingBag className="h-3.5 w-3.5" />
              Orders board
            </Button>
          </Link>
        </div>
      </div>

      {/* ─── 4 Compact Soft-Grey KPI Cards ─────────────────────────── */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link href="/orders" className="group">
          <div className="rounded-2xl bg-[#F7F8FA] border border-[#EAECEF] p-4 flex items-center gap-3.5 transition-all hover:border-neutral-300 hover:bg-[#F3F4F7]">
            <div className="h-11 w-11 rounded-xl bg-white border border-[#EAECEF] shadow-2xs flex items-center justify-center shrink-0">
              <ShoppingBag className="h-5 w-5 text-neutral-800" />
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="text-xs font-medium text-neutral-500">Active orders</p>
              {loading ? (
                <Skeleton className="h-7 w-16" />
              ) : (
                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="text-2xl font-bold text-neutral-900 tabular-nums">
                    {data?.activeOrdersCount ?? 0}
                  </span>
                  <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-1.5 py-0.5 tabular-nums">
                    {data?.placedCount ?? 0} placed
                  </span>
                </div>
              )}
            </div>
          </div>
        </Link>

        <Link href="/reports" className="group">
          <div className="rounded-2xl bg-[#F7F8FA] border border-[#EAECEF] p-4 flex items-center gap-3.5 transition-all hover:border-neutral-300 hover:bg-[#F3F4F7]">
            <div className="h-11 w-11 rounded-xl bg-white border border-[#EAECEF] shadow-2xs flex items-center justify-center shrink-0">
              <PackageCheck className="h-5 w-5 text-neutral-800" />
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="text-xs font-medium text-neutral-500">Paid orders</p>
              {loading ? (
                <Skeleton className="h-7 w-16" />
              ) : (
                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="text-2xl font-bold text-neutral-900 tabular-nums">
                    {data?.paidOrdersCount ?? 0}
                  </span>
                  <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-1.5 py-0.5 tabular-nums">
                    Avg ₹{(data?.avgOrderValue ?? 0).toLocaleString("en-IN")}
                  </span>
                </div>
              )}
            </div>
          </div>
        </Link>

        <Link href="/orders/cancelled" className="group">
          <div className="rounded-2xl bg-[#F7F8FA] border border-[#EAECEF] p-4 flex items-center gap-3.5 transition-all hover:border-neutral-300 hover:bg-[#F3F4F7]">
            <div className="h-11 w-11 rounded-xl bg-white border border-[#EAECEF] shadow-2xs flex items-center justify-center shrink-0">
              <Ban className="h-5 w-5 text-neutral-800" />
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="text-xs font-medium text-neutral-500">Cancelled orders</p>
              {loading ? (
                <Skeleton className="h-7 w-16" />
              ) : (
                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="text-2xl font-bold text-neutral-900 tabular-nums">
                    {data?.cancelledOrdersCount ?? 0}
                  </span>
                  <span className="text-[11px] font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-full px-1.5 py-0.5">
                    this period
                  </span>
                </div>
              )}
            </div>
          </div>
        </Link>

        <Link href="/products" className="group">
          <div className="rounded-2xl bg-[#F7F8FA] border border-[#EAECEF] p-4 flex items-center gap-3.5 transition-all hover:border-neutral-300 hover:bg-[#F3F4F7]">
            <div className="h-11 w-11 rounded-xl bg-white border border-[#EAECEF] shadow-2xs flex items-center justify-center shrink-0">
              <UtensilsCrossed className="h-5 w-5 text-neutral-800" />
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="text-xs font-medium text-neutral-500">Menu products</p>
              {loading ? (
                <Skeleton className="h-7 w-16" />
              ) : (
                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="text-2xl font-bold text-neutral-900 tabular-nums">
                    {data?.productsCount ?? 0}
                  </span>
                  <span className="text-[11px] font-medium text-neutral-700 bg-white border border-neutral-200 rounded-full px-1.5 py-0.5 tabular-nums">
                    {data?.categoriesCount ?? 0} categories
                  </span>
                </div>
              )}
            </div>
          </div>
        </Link>
      </div>

      {/* ─── Hero Sales Report + Smooth Dual-Line Chart ────────────── */}
      <div className="rounded-2xl border border-[#EAECEF] bg-white p-6">
        <div className="grid gap-6 lg:grid-cols-12 items-center">
          {/* Left summary + period switcher */}
          <div className="lg:col-span-4 space-y-5">
            <div className="space-y-1">
              <h3 className="text-lg font-semibold text-neutral-900">Your sales report</h3>
              <p className="text-xs text-neutral-500">Revenue and order volume overview</p>
            </div>

            <div className="space-y-2">
              {loading || chartLoading ? (
                <Skeleton className="h-10 w-40" />
              ) : (
                <div className="text-4xl font-bold tracking-tight text-neutral-900 tabular-nums">
                  ₹{(data?.monthlyRevenue ?? 0).toLocaleString("en-IN")}
                </div>
              )}
              <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                  <TrendingUp className="h-2.5 w-2.5" />
                </span>
                <span>
                  Avg ₹{(data?.avgOrderValue ?? 0).toLocaleString("en-IN")} per order ({data?.paidOrdersCount ?? 0} paid)
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 pt-1">
              {PERIOD_OPTIONS.map((opt) => {
                const active = period === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => void handlePeriodChange(opt.value)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? "bg-neutral-900 text-white"
                        : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200 hover:text-neutral-900"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right smooth dual-line chart */}
          <div className="lg:col-span-8">
            <div className="flex items-center justify-end gap-4 mb-2 text-xs text-neutral-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#4F709C]" />
                Revenue (₹)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#D99B52]" />
                Orders
              </span>
              <Link
                href="/reports"
                className="inline-flex items-center gap-1 text-neutral-700 hover:text-neutral-900 font-medium ml-2"
              >
                Full report <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="h-56 w-full">
              {loading || chartLoading ? (
                <Skeleton className="h-full w-full rounded-xl" />
              ) : !data?.timeline || data.timeline.length === 0 ? (
                <div className="h-full flex items-center justify-center rounded-xl bg-[#F7F8FA] text-xs text-neutral-500">
                  No timeline data for this period yet
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={data.timeline}
                    margin={{ top: 12, right: 12, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#ECEEF2"
                    />
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: "#6B7280" }}
                      dy={8}
                    />
                    <YAxis yAxisId="rev" hide />
                    <YAxis yAxisId="ord" orientation="right" hide />
                    <Tooltip
                      cursor={{ stroke: "#CBD5E1", strokeDasharray: "3 3" }}
                      content={({ active, payload, label }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        const point = payload[0]?.payload as ReportTimelinePoint;
                        return (
                          <div className="rounded-xl bg-[#111827] text-white px-3.5 py-2.5 shadow-lg text-xs space-y-1">
                            <div className="font-semibold text-neutral-200">{label}</div>
                            <div className="flex items-center gap-2">
                              <span className="h-2 w-2 rounded-full bg-[#60A5FA]" />
                              <span className="font-mono font-semibold">
                                ₹{(point?.revenue ?? 0).toLocaleString("en-IN")}
                              </span>
                              <span className="text-neutral-400">Revenue</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="h-2 w-2 rounded-full bg-[#FBBF24]" />
                              <span className="font-mono font-semibold">
                                {point?.orders ?? 0}
                              </span>
                              <span className="text-neutral-400">Orders</span>
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Line
                      yAxisId="rev"
                      type="monotone"
                      dataKey="revenue"
                      stroke="#4F709C"
                      strokeWidth={2.5}
                      dot={false}
                      activeDot={{ r: 5, fill: "#4F709C", stroke: "#fff", strokeWidth: 2 }}
                    />
                    <Line
                      yAxisId="ord"
                      type="monotone"
                      dataKey="orders"
                      stroke="#D99B52"
                      strokeWidth={2}
                      dot={false}
                      activeDot={{ r: 4, fill: "#D99B52", stroke: "#fff", strokeWidth: 2 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ─── Bottom Split: Recent Orders Table & Top Sellers Spotlight ─ */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left 7 cols: Recent Orders Table */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="text-base font-semibold text-neutral-900">Recent orders</h3>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search orders..."
                  className="h-8 pl-8 pr-3 text-xs w-48 rounded-full bg-[#F7F8FA] border-[#EAECEF]"
                />
              </div>
              <Link href="/orders">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 rounded-full text-xs gap-1 border-[#EAECEF]"
                >
                  View all <ArrowUpRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>
          </div>

          <div className="rounded-2xl border border-[#EAECEF] bg-white overflow-hidden">
            {loading ? (
              <div className="p-4 space-y-2.5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-11 w-full rounded-lg" />
                ))}
              </div>
            ) : filteredOrders.length === 0 ? (
              <div className="py-12 flex flex-col items-center justify-center text-center space-y-2 text-neutral-500">
                <ShoppingBag className="h-8 w-8 text-neutral-300" />
                <p className="text-sm font-medium text-neutral-800">No matching orders</p>
                <p className="text-xs text-neutral-500">
                  New orders will appear here in real time.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#EAECEF] bg-[#F9FAFB] text-neutral-500">
                      <th className="py-2.5 px-4 font-medium">Order ID</th>
                      <th className="py-2.5 px-3 font-medium">Customer &amp; Items</th>
                      <th className="py-2.5 px-3 font-medium">Time</th>
                      <th className="py-2.5 px-3 font-medium text-right">Amount</th>
                      <th className="py-2.5 px-4 font-medium text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0F1F4]">
                    {filteredOrders.map((order) => (
                      <tr
                        key={order.id}
                        onClick={() => {
                          setSelectedOrder(order);
                          setOrderModalOpen(true);
                        }}
                        className="hover:bg-[#F7F8FA] cursor-pointer transition-colors"
                      >
                        <td className="py-3 px-4 font-mono font-semibold text-neutral-900 whitespace-nowrap">
                          {order.orderNumber}
                        </td>
                        <td className="py-3 px-3 max-w-[230px]">
                          <div className="font-medium text-neutral-900 truncate">
                            {order.customer?.name || "Customer"}
                          </div>
                          <div className="text-[11px] text-neutral-500 truncate">
                            {getOrderItemsSummary(order)}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-neutral-500 whitespace-nowrap tabular-nums">
                          {formatOrderTime(order.createdAt)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-semibold text-neutral-900 whitespace-nowrap tabular-nums">
                          ₹{order.totalAmount.toLocaleString("en-IN")}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <OrderStatusBadge status={order.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Right 5 cols: Top Sellers Spotlight Card */}
        <div className="lg:col-span-5">
          <div className="rounded-2xl bg-[#F7F8FA] border border-[#EAECEF] p-5 h-full flex flex-col justify-between space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-neutral-900 flex items-center gap-1.5">
                  Top sellers
                  <Flame className="h-4 w-4 text-amber-600" />
                </h3>
                <p className="text-xs text-neutral-500">
                  Highest grossing items for selected period
                </p>
              </div>
              {topProducts.length > 1 && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handlePrevSpotlight}
                    aria-label="Previous top seller"
                    className="h-7 w-7 rounded-full bg-white border border-[#EAECEF] flex items-center justify-center text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNextSpotlight}
                    aria-label="Next top seller"
                    className="h-7 w-7 rounded-full bg-white border border-[#EAECEF] flex items-center justify-center text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>

            {loading || chartLoading ? (
              <Skeleton className="h-44 w-full rounded-xl" />
            ) : !featuredProduct ? (
              <div className="py-12 flex flex-col items-center justify-center text-center space-y-2 text-neutral-500">
                <UtensilsCrossed className="h-8 w-8 text-neutral-300" />
                <p className="text-sm font-medium text-neutral-800">No sales recorded yet</p>
              </div>
            ) : (
              <>
                {/* Featured Spotlight Tile */}
                <div className="rounded-xl bg-white border border-[#EAECEF] p-4 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 rounded-full bg-neutral-900 text-white text-[11px] font-semibold px-2.5 py-0.5">
                      #{safeSpotlightIdx + 1} Best Seller
                    </span>
                    <span className="text-xs font-mono font-medium text-neutral-500 tabular-nums">
                      {featuredProduct.quantitySold} sold
                    </span>
                  </div>
                  <div className="space-y-0.5">
                    <div className="text-base font-bold text-neutral-900 truncate">
                      {featuredProduct.productName}
                    </div>
                    <div className="text-xl font-bold font-mono text-emerald-700 tabular-nums">
                      ₹{featuredProduct.revenueGenerated.toLocaleString("en-IN")}
                    </div>
                  </div>
                </div>

                {/* Compact Ranked List */}
                <div className="space-y-2">
                  {topProducts.slice(0, 4).map((p, idx) => (
                    <button
                      key={p.productId}
                      type="button"
                      onClick={() => setSpotlightIndex(idx)}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-colors cursor-pointer ${
                        idx === safeSpotlightIdx
                          ? "bg-white border border-[#EAECEF] font-semibold text-neutral-900 shadow-2xs"
                          : "text-neutral-600 hover:bg-white/70"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono text-[11px] text-neutral-400 w-4 text-left">
                          #{idx + 1}
                        </span>
                        <span className="truncate">{p.productName}</span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
                        <span className="text-neutral-500">{p.quantitySold}x</span>
                        <span className="text-neutral-900 font-semibold">
                          ₹{p.revenueGenerated.toLocaleString("en-IN")}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </>
            )}

            {/* Quick Kitchen Footer */}
            <div className="pt-2 border-t border-[#EAECEF] flex items-center justify-between text-[11px] text-neutral-500">
              <span className="inline-flex items-center gap-1.5">
                <ChefHat className="h-3.5 w-3.5 text-neutral-600" />
                {data?.preparingCount ?? 0} cooking · {data?.readyCount ?? 0} ready
              </span>
              <Link
                href="/inventory-prep"
                className="font-medium text-neutral-800 hover:underline inline-flex items-center gap-1"
              >
                <CheckCircle2 className="h-3 w-3 text-emerald-700" />
                Prep sheet
              </Link>
            </div>
          </div>
        </div>
      </div>

      <OrderDetailsModal
        order={selectedOrder}
        open={orderModalOpen}
        onOpenChange={setOrderModalOpen}
      />
    </div>
  );
}
