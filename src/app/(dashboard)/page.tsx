"use client";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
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
  BarChart,
  Bar,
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
  { value: "this_week", label: "This week" },
  { value: "this_month", label: "This month" },
  { value: "last_month", label: "Last month" },
  { value: "this_year", label: "This year" },
];

function formatCompactRupees(value: number): string {
  if (value >= 100000) return `₹${(value / 100000).toFixed(1).replace(/\.0$/, "")}L`;
  if (value >= 1000) return `₹${Math.round(value / 1000)}k`;
  return `₹${value}`;
}

export default function DashboardPage() {
  const { admin } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [chartLoading, setChartLoading] = useState(false);
  const [period, setPeriod] = useState<ReportPeriod>("this_month");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [spotlightIndex, setSpotlightIndex] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const { istShortDate, istDayKey, greeting } = useMemo(() => {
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
    const hour = Number(hourStr) % 24;
    const greet =
      hour < 12 ? "Good Morning" : hour < 17 ? "Good Afternoon" : "Good Evening";
    return {
      istShortDate: shortDate,
      istDayKey: istDay.toLowerCase(),
      greeting: greet,
    };
  }, [now]);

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
    const q = debouncedSearch.trim().toLowerCase();
    if (!q) return list.slice(0, 6);
    return list
      .filter(
        (o) =>
          o.orderNumber.toLowerCase().includes(q) ||
          (o.customer?.name || "").toLowerCase().includes(q) ||
          o.items?.some((i) => i.productName.toLowerCase().includes(q))
      )
      .slice(0, 6);
  }, [data?.recentOrders, debouncedSearch]);

  const topProducts = data?.topProducts || [];
  const safeSpotlightIdx = topProducts.length > 0 ? spotlightIndex % topProducts.length : 0;
  const featuredProduct = topProducts[safeSpotlightIdx] || null;

  const bestDay = useMemo(() => {
    const pts = data?.timeline || [];
    if (pts.length === 0) return null;
    return pts.reduce(
      (best, cur) => (cur.revenue > best.revenue ? cur : best),
      pts[0]!
    );
  }, [data?.timeline]);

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
          <div className="h-9 inline-flex items-center gap-2 rounded-xl border border-[#EAECEF] bg-[#F7F8FA] px-3.5 text-xs font-medium text-neutral-800">
            <Calendar className="h-3.5 w-3.5 text-neutral-500" />
            <span>{istShortDate}</span>
          </div>

          {data?.isTodayWeeklyOff ? (
            <div className="h-9 inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 text-xs font-semibold text-amber-800">
              <CalendarOff className="h-3.5 w-3.5 text-amber-700" />
              <span>Weekly Off</span>
            </div>
          ) : (
            <div className="h-9 inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-semibold text-emerald-800">
              <span className="relative flex h-2 w-2">
                {isConnected && (
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75" />
                )}
                <span
                  className={`relative inline-flex h-2 w-2 rounded-full ${
                    isConnected ? "bg-emerald-600" : "bg-amber-500"
                  }`}
                />
              </span>
              <span>{isConnected ? "Kitchen Live" : "Syncing..."}</span>
            </div>
          )}

          <Link href="/orders">
            <Button size="sm" className="h-9 rounded-xl px-4 text-xs font-semibold gap-2">
              <ShoppingBag className="h-3.5 w-3.5" />
              Orders board
            </Button>
          </Link>
        </div>
      </div>

      {/* ─── 4 Rectangular KPI Cards ────────────────────────────────── */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link href="/orders" className="group">
          <div className="h-full rounded-xl bg-[#F7F8FA] border border-[#EAECEF] p-4 flex flex-col justify-between gap-3 transition-all hover:border-neutral-300 hover:bg-[#F3F4F7]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-neutral-600">Active orders</span>
              <div className="h-8 w-8 rounded-lg bg-white border border-[#EAECEF] flex items-center justify-center shrink-0">
                <ShoppingBag className="h-4 w-4 text-neutral-800" />
              </div>
            </div>
            {loading ? (
              <Skeleton className="h-10 w-32" />
            ) : (
              <div className="space-y-1">
                <div className="text-2xl font-bold text-neutral-900 tabular-nums">
                  {data?.activeOrdersCount ?? 0}
                </div>
                <p className="text-xs text-neutral-600 tabular-nums">
                  {data?.placedCount ?? 0} new · {data?.preparingCount ?? 0} cooking · {data?.readyCount ?? 0} ready
                </p>
              </div>
            )}
          </div>
        </Link>

        <Link href="/reports" className="group">
          <div className="h-full rounded-xl bg-[#F7F8FA] border border-[#EAECEF] p-4 flex flex-col justify-between gap-3 transition-all hover:border-neutral-300 hover:bg-[#F3F4F7]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-neutral-600">Paid orders</span>
              <div className="h-8 w-8 rounded-lg bg-white border border-[#EAECEF] flex items-center justify-center shrink-0">
                <PackageCheck className="h-4 w-4 text-neutral-800" />
              </div>
            </div>
            {loading ? (
              <Skeleton className="h-10 w-32" />
            ) : (
              <div className="space-y-1">
                <div className="text-2xl font-bold text-neutral-900 tabular-nums">
                  {data?.paidOrdersCount ?? 0}
                </div>
                <p className="text-xs text-neutral-600 tabular-nums">
                  Average order value ₹{(data?.avgOrderValue ?? 0).toLocaleString("en-IN")}
                </p>
              </div>
            )}
          </div>
        </Link>

        <Link href="/orders/cancelled" className="group">
          <div className="h-full rounded-xl bg-[#F7F8FA] border border-[#EAECEF] p-4 flex flex-col justify-between gap-3 transition-all hover:border-neutral-300 hover:bg-[#F3F4F7]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-neutral-600">Cancelled orders</span>
              <div className="h-8 w-8 rounded-lg bg-white border border-[#EAECEF] flex items-center justify-center shrink-0">
                <Ban className="h-4 w-4 text-neutral-800" />
              </div>
            </div>
            {loading ? (
              <Skeleton className="h-10 w-32" />
            ) : (
              <div className="space-y-1">
                <div className="text-2xl font-bold text-neutral-900 tabular-nums">
                  {data?.cancelledOrdersCount ?? 0}
                </div>
                <p className="text-xs text-neutral-600">
                  Total cancelled in selected period
                </p>
              </div>
            )}
          </div>
        </Link>

        <Link href="/products" className="group">
          <div className="h-full rounded-xl bg-[#F7F8FA] border border-[#EAECEF] p-4 flex flex-col justify-between gap-3 transition-all hover:border-neutral-300 hover:bg-[#F3F4F7]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-neutral-600">Menu products</span>
              <div className="h-8 w-8 rounded-lg bg-white border border-[#EAECEF] flex items-center justify-center shrink-0">
                <UtensilsCrossed className="h-4 w-4 text-neutral-800" />
              </div>
            </div>
            {loading ? (
              <Skeleton className="h-10 w-32" />
            ) : (
              <div className="space-y-1">
                <div className="text-2xl font-bold text-neutral-900 tabular-nums">
                  {data?.productsCount ?? 0}
                </div>
                <p className="text-xs text-neutral-600 tabular-nums">
                  Active across {data?.categoriesCount ?? 0} menu categories
                </p>
              </div>
            )}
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
              <p className="text-xs text-neutral-500">
                {period === "this_year" ? "Monthly sales totals" : "Daily sales totals"}
              </p>
            </div>

            <div className="space-y-2">
              {loading || chartLoading ? (
                <Skeleton className="h-10 w-40" />
              ) : (
                <div className="text-4xl font-bold tracking-tight text-neutral-900 tabular-nums">
                  ₹{(data?.monthlyRevenue ?? 0).toLocaleString("en-IN")}
                </div>
              )}
              <div className="space-y-1">
                <p className="text-xs font-medium text-emerald-700">
                  Avg ₹{(data?.avgOrderValue ?? 0).toLocaleString("en-IN")} per order ({data?.paidOrdersCount ?? 0} orders)
                </p>
                {bestDay && bestDay.revenue > 0 && (
                  <p className="text-xs text-neutral-500">
                    Best day:{" "}
                    <span className="font-semibold text-neutral-800">
                      {bestDay.label} (₹{bestDay.revenue.toLocaleString("en-IN")})
                    </span>
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-1">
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

          {/* Right clean bar chart */}
          <div className="lg:col-span-8">
            <div className="flex items-center justify-between mb-3 text-xs text-neutral-500">
              <span>Hover any bar to see sales &amp; orders</span>
              <Link
                href="/reports"
                className="inline-flex items-center gap-1 text-neutral-700 hover:text-neutral-900 font-medium"
              >
                Full report <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="h-56 w-full">
              {loading || chartLoading ? (
                <Skeleton className="h-full w-full rounded-xl" />
              ) : !data?.timeline || data.timeline.length === 0 ? (
                <div className="h-full flex items-center justify-center rounded-xl bg-[#F7F8FA] text-xs text-neutral-500">
                  No sales recorded for this period yet
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.timeline}
                    margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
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
                      dy={6}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: "#6B7280" }}
                      tickFormatter={formatCompactRupees}
                      width={52}
                    />
                    <Tooltip
                      cursor={{ fill: "#F3F4F6" }}
                      content={({ active, payload, label }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        const point = payload[0]?.payload as ReportTimelinePoint;
                        return (
                          <div className="rounded-xl bg-[#111827] text-white px-3.5 py-2.5 shadow-lg text-xs space-y-1">
                            <div className="font-semibold text-neutral-300">{label}</div>
                            <div className="text-sm font-bold font-mono text-white">
                              ₹{(point?.revenue ?? 0).toLocaleString("en-IN")}
                            </div>
                            <div className="text-neutral-300">
                              {point?.orders ?? 0} {point?.orders === 1 ? "order" : "orders"}
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Bar
                      dataKey="revenue"
                      fill="#1F2937"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={28}
                    />
                  </BarChart>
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

          <div className="rounded-2xl border border-[#EAECEF] bg-white overflow-hidden min-h-[388px]">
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
          <div className="rounded-2xl bg-[#F7F8FA] border border-[#EAECEF] p-5 h-full flex flex-col space-y-4">
            <div className="flex items-start justify-between gap-2 h-10">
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
                <div className="flex items-center gap-1 shrink-0">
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
              <div className="space-y-4 flex-1">
                <Skeleton className="h-[116px] w-full rounded-xl" />
                <Skeleton className="h-[204px] w-full rounded-xl" />
              </div>
            ) : !featuredProduct ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center space-y-2 text-neutral-500 min-h-[336px]">
                <UtensilsCrossed className="h-8 w-8 text-neutral-300" />
                <p className="text-sm font-medium text-neutral-800">No sales recorded yet</p>
              </div>
            ) : (
              <div className="space-y-4 flex-1">
                {/* Featured Spotlight Tile (Fixed Height) */}
                <div className="h-[116px] rounded-xl bg-white border border-[#EAECEF] p-4 shadow-2xs flex flex-col justify-between">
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

                {/* Compact Ranked List (Fixed Row & Container Height for Top 5) */}
                <div className="space-y-1.5 h-[204px]">
                  {topProducts.slice(0, 5).map((p, idx) => (
                    <button
                      key={p.productId}
                      type="button"
                      onClick={() => setSpotlightIndex(idx)}
                      className={`w-full h-9 flex items-center justify-between px-3 rounded-xl text-xs border transition-colors cursor-pointer ${
                        idx === safeSpotlightIdx
                          ? "bg-white border-[#EAECEF] font-semibold text-neutral-900 shadow-2xs"
                          : "border-transparent text-neutral-600 hover:bg-white/70"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono text-[11px] text-neutral-400 w-4 text-left shrink-0">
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
              </div>
            )}

            {/* Quick Kitchen Footer */}
            <div className="pt-2.5 border-t border-[#EAECEF] flex items-center justify-between text-[11px] text-neutral-500 h-7">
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
