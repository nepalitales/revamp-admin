"use client";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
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
} from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useOrderEvents } from "@/hooks/use-order-events";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { OrderDetailsModal } from "@/components/orders/order-details-modal";
import {
  ShoppingBag,
  IndianRupee,
  UtensilsCrossed,
  FolderOpen,
  ArrowRight,
  Truck,
  BarChart3,
  Clock,
  CalendarOff,
  CalendarDays,
  HelpCircle,
  Ban,
  Activity,
  ArrowUpRight,
  CheckCircle2,
  Flame,
  ChefHat,
  Compass,
  Users,
  PlusCircle,
  Store,
} from "lucide-react";

interface DashboardData {
  productsCount: number;
  categoriesCount: number;
  totalOrdersCount: number;
  activeOrdersCount: number;
  placedCount: number;
  preparingCount: number;
  readyCount: number;
  monthlyRevenue: number;
  avgOrderValue: number;
  paidOrdersCount: number;
  cancelledOrdersCount: number;
  recentOrders: Order[];
  topProducts: Array<{
    productId: string;
    productName: string;
    quantitySold: number;
    revenueGenerated: number;
  }>;
  weeklyOffDays: string[];
  todayOrderWindowSummary: string;
  isTodayWeeklyOff: boolean;
  todayDispatchSlotCount: number;
  todayDispatchSpan: string;
}

export default function DashboardPage() {
  useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [orderModalOpen, setOrderModalOpen] = useState(false);

  // IST Date & Day
  const { istDateFormatted, istDayKey } = useMemo(() => {
    const now = new Date();
    const istDay = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      weekday: "long",
    }).format(now);
    const istDate = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      dateStyle: "full",
    }).format(now);
    return {
      istDateFormatted: istDate,
      istDayKey: istDay.toLowerCase(),
    };
  }, []);

  const fetchDashboardData = useCallback(async () => {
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
        getOrders({ limit: 6 }),
        getMonthlyReports({ period: "this_month" }),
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

      // Find today's order intake window
      const todayOrderWin = orderWindows?.orderWindows?.find((w) => w.day === istDayKey);
      let todayOrderWindowSummary = "Closed today";
      if (todayOrderWin?.enabled && todayOrderWin.windows.length > 0) {
        const first = todayOrderWin.windows[0];
        const last = todayOrderWin.windows[todayOrderWin.windows.length - 1];
        todayOrderWindowSummary = `${first?.start || ""} – ${last?.end || ""}`;
      } else if (todayOrderWin && !todayOrderWin.enabled) {
        todayOrderWindowSummary = "Intake disabled";
      }

      // Find today's dispatch windows
      const todayDispatchWin = dispatchWindows?.dispatchWindows?.find((w) => w.day === istDayKey);
      const activeSlots = todayDispatchWin?.slots?.filter((s) => s.isActive !== false) || [];
      const todayDispatchSlotCount = activeSlots.length;
      let todayDispatchSpan = "Not set";
      if (activeSlots.length > 0) {
        const sorted = [...activeSlots].sort((a, b) => a.start.localeCompare(b.start));
        todayDispatchSpan = `${sorted[0]?.start} – ${sorted[sorted.length - 1]?.end}`;
      }

      const placed = orders?.counts?.placed || 0;
      const preparing = orders?.counts?.preparing || 0;
      const ready = orders?.counts?.ready || 0;
      const activeOrdersCount = placed + preparing + ready;

      setData({
        productsCount: products?.pagination?.total || 0,
        categoriesCount: categories?.categories?.length || 0,
        totalOrdersCount: orders?.pagination?.total || 0,
        activeOrdersCount,
        placedCount: placed,
        preparingCount: preparing,
        readyCount: ready,
        monthlyRevenue: reports?.summary?.totalRevenue || 0,
        avgOrderValue: reports?.summary?.avgOrderValue || 0,
        paidOrdersCount: reports?.summary?.paidOrdersCount || 0,
        cancelledOrdersCount: cancelled?.cancelledOrders?.length || reports?.summary?.cancelledOrdersCount || 0,
        recentOrders: orders?.orders || [],
        topProducts: reports?.topProducts?.slice(0, 4) || [],
        weeklyOffDays,
        todayOrderWindowSummary,
        isTodayWeeklyOff,
        todayDispatchSlotCount,
        todayDispatchSpan,
      });
    } catch (err) {
      console.error("Dashboard data load error:", err);
    } finally {
      setLoading(false);
    }
  }, [istDayKey]);

  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { isConnected } = useOrderEvents({
    onOrderChange: () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = setTimeout(() => {
        fetchDashboardData();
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
      void fetchDashboardData();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchDashboardData]);

  // Format order created time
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
      return `${first?.productName} (×${first?.quantity})`;
    }
    return `${first?.productName} (×${first?.quantity}) +${order.items.length - 1} more (${totalQty} items)`;
  };

  const handleOpenOrderModal = (order: Order) => {
    setSelectedOrder(order);
    setOrderModalOpen(true);
  };

  // Quick navigation modules grouped logically for the admin
  const quickNavGroups = [
    {
      group: "Kitchen & Orders",
      items: [
        {
          title: "Live Orders Board",
          subtitle: "Cooking timers & dispatch",
          href: "/orders",
          icon: ShoppingBag,
          color: "text-blue-700 bg-blue-50 border-blue-200",
          statBadge: data ? `${data.activeOrdersCount} active` : undefined,
          badgeVariant: "default" as const,
        },
        {
          title: "Cancelled Orders",
          subtitle: "Reasons & refunds",
          href: "/orders/cancelled",
          icon: Ban,
          color: "text-rose-700 bg-rose-50 border-rose-200",
          statBadge: data ? `${data.cancelledOrdersCount} cancelled` : undefined,
          badgeVariant: "outline" as const,
        },
        {
          title: "Reports & Analytics",
          subtitle: "Revenue & item trends",
          href: "/reports",
          icon: BarChart3,
          color: "text-emerald-700 bg-emerald-50 border-emerald-200",
          statBadge: "Monthly",
          badgeVariant: "outline" as const,
        },
        {
          title: "Customers",
          subtitle: "Retention & order history",
          href: "/customers",
          icon: Users,
          color: "text-teal-700 bg-teal-50 border-teal-200",
          statBadge: "Directory",
          badgeVariant: "outline" as const,
        },
        {
          title: "Kitchen Prep",
          subtitle: "Plate counts & batch sheet",
          href: "/inventory-prep",
          icon: ChefHat,
          color: "text-orange-700 bg-orange-50 border-orange-200",
          statBadge: "Prep Sheet",
          badgeVariant: "outline" as const,
        },
      ],
    },
    {
      group: "Menu & Storefront",
      items: [
        {
          title: "Menu Products",
          subtitle: "Pricing, spice & stock",
          href: "/products",
          icon: UtensilsCrossed,
          color: "text-amber-700 bg-amber-50 border-amber-200",
          statBadge: data ? `${data.productsCount} items` : undefined,
          badgeVariant: "outline" as const,
        },
        {
          title: "Add-ons",
          subtitle: "Chutneys, dips & drinks",
          href: "/addons",
          icon: PlusCircle,
          color: "text-lime-700 bg-lime-50 border-lime-200",
          statBadge: "Extras",
          badgeVariant: "outline" as const,
        },
        {
          title: "Categories",
          subtitle: "Storefront menu groups",
          href: "/categories",
          icon: FolderOpen,
          color: "text-purple-700 bg-purple-50 border-purple-200",
          statBadge: data ? `${data.categoriesCount} groups` : undefined,
          badgeVariant: "outline" as const,
        },
        {
          title: "Customer FAQs",
          subtitle: "Delivery & food policies",
          href: "/faqs",
          icon: HelpCircle,
          color: "text-cyan-700 bg-cyan-50 border-cyan-200",
          statBadge: "Help",
          badgeVariant: "outline" as const,
        },
      ],
    },
    {
      group: "Hours & Logistics",
      items: [
        {
          title: "Order Intake Windows",
          subtitle: data?.todayOrderWindowSummary ? `Today: ${data.todayOrderWindowSummary}` : "Ordering hours",
          href: "/order-windows",
          icon: Clock,
          color: "text-sky-700 bg-sky-50 border-sky-200",
          statBadge: data?.isTodayWeeklyOff ? "Closed" : "Active",
          badgeVariant: "outline" as const,
        },
        {
          title: "Dispatch Windows",
          subtitle: "Delivery slots & caps",
          href: "/dispatch-windows",
          icon: Truck,
          color: "text-indigo-700 bg-indigo-50 border-indigo-200",
          statBadge: data ? `${data.todayDispatchSlotCount} today` : undefined,
          badgeVariant: "outline" as const,
        },
        {
          title: "Order Types",
          subtitle: "Pickup & delivery rules",
          href: "/order-settings",
          icon: Store,
          color: "text-violet-700 bg-violet-50 border-violet-200",
          statBadge: "Fulfillment",
          badgeVariant: "outline" as const,
        },
        {
          title: "Weekly Off Days",
          subtitle: "Scheduled closure days",
          href: "/weekly-off",
          icon: CalendarOff,
          color: "text-orange-700 bg-orange-50 border-orange-200",
          statBadge: data?.weeklyOffDays?.length ? `${data.weeklyOffDays.length} off` : "Open 7d",
          badgeVariant: "outline" as const,
        },
        {
          title: "Holiday Calendar",
          subtitle: "Festival & special closures",
          href: "/holidays",
          icon: CalendarDays,
          color: "text-pink-700 bg-pink-50 border-pink-200",
          statBadge: "Holidays",
          badgeVariant: "outline" as const,
        },
      ],
    },
  ];

  return (
    <div className="space-y-6 pb-8">
      {/* ─── Header ─────────────────────────────────────────────── */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold tracking-tight">
            {istDateFormatted}
          </h2>
          <p className="text-sm text-muted-foreground">
            Kitchen command center — live operations and administration
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {data?.isTodayWeeklyOff ? (
            <Badge
              variant="outline"
              className="border-amber-300 text-amber-800 bg-amber-50 text-xs py-1 px-2.5 gap-1.5 font-medium"
            >
              <CalendarOff className="h-3.5 w-3.5 text-amber-700" />
              Weekly off today
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className="border-emerald-300 text-emerald-800 bg-emerald-50 text-xs py-1 px-2.5 gap-1.5 font-medium"
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
              Kitchen active
            </Badge>
          )}

          {isConnected ? (
            <Badge
              variant="outline"
              className="border-emerald-300 text-emerald-800 bg-emerald-50 text-xs py-1 px-2.5 gap-1.5 font-medium"
            >
              <span className="h-2 w-2 rounded-full bg-emerald-600" />
              Live sync
            </Badge>
          ) : (
            <Badge variant="outline" className="text-muted-foreground bg-card text-xs py-1 px-2.5">
              Syncing...
            </Badge>
          )}

          <Link href="/orders">
            <Button size="sm" className="text-xs h-8 gap-1.5">
              <ShoppingBag className="h-3.5 w-3.5" />
              Open orders board
            </Button>
          </Link>
          <Link href="/inventory-prep">
            <Button variant="outline" size="sm" className="text-xs h-8 gap-1.5 bg-card">
              <ChefHat className="h-3.5 w-3.5" />
              Prep sheet
            </Button>
          </Link>
          <Link href="/reports">
            <Button variant="outline" size="sm" className="text-xs h-8 gap-1.5 bg-card">
              <BarChart3 className="h-3.5 w-3.5" />
              Reports
            </Button>
          </Link>
        </div>
      </div>

      {/* ─── KPI cards ─────────────────────────────────────────────── */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Active orders */}
        <Link href="/orders" className="group">
          <Card className="h-full border-border shadow-xs py-0 gap-0 transition-all hover:border-neutral-400 hover:shadow-sm">
            <CardContent className="p-5 space-y-3">
              <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span>Active orders</span>
                <div className="p-1.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                  <ShoppingBag className="h-3.5 w-3.5" />
                </div>
              </div>
              {loading ? (
                <Skeleton className="h-8 w-20" />
              ) : (
                <div className="text-2xl font-bold font-mono text-foreground tabular-nums">
                  {data?.activeOrdersCount ?? 0}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium tabular-nums">
                <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200">
                  {data?.placedCount ?? 0} placed
                </span>
                <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                  {data?.preparingCount ?? 0} cooking
                </span>
                <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200">
                  {data?.readyCount ?? 0} ready
                </span>
              </div>
            </CardContent>
          </Card>
        </Link>

        {/* This month's revenue */}
        <Link href="/reports" className="group">
          <Card className="h-full border-border shadow-xs py-0 gap-0 transition-all hover:border-neutral-400 hover:shadow-sm">
            <CardContent className="p-5 space-y-3">
              <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span>This month&apos;s revenue</span>
                <div className="p-1.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <IndianRupee className="h-3.5 w-3.5" />
                </div>
              </div>
              {loading ? (
                <Skeleton className="h-8 w-24" />
              ) : (
                <div className="text-2xl font-bold font-mono text-foreground tabular-nums">
                  ₹{(data?.monthlyRevenue ?? 0).toLocaleString("en-IN")}
                </div>
              )}
              <p className="text-xs text-muted-foreground tabular-nums">
                Avg <span className="font-semibold text-foreground">₹{(data?.avgOrderValue ?? 0).toLocaleString("en-IN")}</span> · {data?.paidOrdersCount ?? 0} paid orders
              </p>
            </CardContent>
          </Card>
        </Link>

        {/* Menu */}
        <Link href="/products" className="group">
          <Card className="h-full border-border shadow-xs py-0 gap-0 transition-all hover:border-neutral-400 hover:shadow-sm">
            <CardContent className="p-5 space-y-3">
              <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span>Menu items</span>
                <div className="p-1.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200">
                  <UtensilsCrossed className="h-3.5 w-3.5" />
                </div>
              </div>
              {loading ? (
                <Skeleton className="h-8 w-20" />
              ) : (
                <div className="text-2xl font-bold font-mono text-foreground tabular-nums">
                  {data?.productsCount ?? 0}
                </div>
              )}
              <p className="text-xs text-muted-foreground tabular-nums">
                Across <span className="font-semibold text-foreground">{data?.categoriesCount ?? 0}</span> active categories
              </p>
            </CardContent>
          </Card>
        </Link>

        {/* Dispatch */}
        <Link href="/dispatch-windows" className="group">
          <Card className="h-full border-border shadow-xs py-0 gap-0 transition-all hover:border-neutral-400 hover:shadow-sm">
            <CardContent className="p-5 space-y-3">
              <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span>Dispatch slots today</span>
                <div className="p-1.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200">
                  <Truck className="h-3.5 w-3.5" />
                </div>
              </div>
              {loading ? (
                <Skeleton className="h-8 w-20" />
              ) : (
                <div className="text-2xl font-bold font-mono text-foreground tabular-nums">
                  {data?.todayDispatchSlotCount ?? 0}
                </div>
              )}
              <p className="text-xs text-muted-foreground tabular-nums">
                {data?.todayDispatchSpan || "Not set"} · Intake {data?.todayOrderWindowSummary || "Closed"}
              </p>
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* ─── Middle Section: Live Orders Pipeline & Top Sellers ──────── */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left Column (7 cols): Recent Orders & Live Kitchen Pipeline */}
        <Card className="lg:col-span-7 border-border shadow-xs py-0 gap-0">
          <CardHeader className="p-5 pb-3.5 flex flex-row items-center justify-between space-y-0 border-b border-border">
            <div className="space-y-0.5">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Activity className="h-4 w-4 text-foreground" />
                <span>Recent orders</span>
              </CardTitle>
              <CardDescription className="text-xs">
                Click any order to inspect ticket details
              </CardDescription>
            </div>
            <Link href="/orders">
              <Button variant="outline" size="sm" className="text-xs gap-1 h-7">
                View all
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </CardHeader>

          <CardContent className="p-3">
            {loading ? (
              <div className="space-y-2 p-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-14 w-full rounded-lg" />
                ))}
              </div>
            ) : !data?.recentOrders || data.recentOrders.length === 0 ? (
              <div className="py-12 flex flex-col items-center justify-center text-center space-y-2 text-muted-foreground">
                <ShoppingBag className="h-8 w-8 opacity-40" />
                <p className="text-sm font-medium text-foreground">Kitchen queue is clear</p>
                <p className="text-xs max-w-xs text-muted-foreground">
                  New orders will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {data.recentOrders.slice(0, 5).map((order) => (
                  <div
                    key={order.id}
                    onClick={() => handleOpenOrderModal(order)}
                    className="py-3 px-2.5 flex items-center justify-between gap-3 hover:bg-muted/70 rounded-lg cursor-pointer transition-colors"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-foreground tabular-nums">
                          {order.orderNumber}
                        </span>
                        <span className="text-xs text-foreground font-medium truncate">
                          {order.customer?.name || "Customer"}
                        </span>
                        <span className="text-[11px] text-muted-foreground tabular-nums">
                          {formatOrderTime(order.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground truncate">
                        {getOrderItemsSummary(order)}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <div className="font-mono font-semibold text-xs text-foreground tabular-nums">
                          ₹{order.totalAmount.toLocaleString("en-IN")}
                        </div>
                      </div>
                      <OrderStatusBadge status={order.status} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right Column (5 cols): Top Products Leaderboard */}
        <Card className="lg:col-span-5 border-border shadow-xs py-0 gap-0">
          <CardHeader className="p-5 pb-3.5 flex flex-row items-center justify-between space-y-0 border-b border-border">
            <div className="space-y-0.5">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Flame className="h-4 w-4 text-amber-600" />
                <span>Top selling items</span>
              </CardTitle>
              <CardDescription className="text-xs">
                Highest grossing items this month
              </CardDescription>
            </div>
            <Link href="/reports">
              <Button variant="outline" size="sm" className="text-xs gap-1 h-7">
                Analytics
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </CardHeader>

          <CardContent className="p-5">
            {loading ? (
              <div className="space-y-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full rounded-lg" />
                ))}
              </div>
            ) : !data?.topProducts || data.topProducts.length === 0 ? (
              <div className="py-12 flex flex-col items-center justify-center text-center space-y-2 text-muted-foreground">
                <UtensilsCrossed className="h-8 w-8 opacity-40" />
                <p className="text-sm font-medium text-foreground">No sales recorded yet</p>
                <p className="text-xs text-muted-foreground">
                  Product sales will populate as orders are fulfilled.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {data.topProducts.map((p, idx) => {
                  const maxRevenue = data.topProducts[0]?.revenueGenerated || 1;
                  const percent = Math.min(100, Math.round((p.revenueGenerated / maxRevenue) * 100));

                  return (
                    <div key={p.productId} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-5 text-center font-mono font-semibold text-muted-foreground text-[11px] tabular-nums">
                            #{idx + 1}
                          </span>
                          <span className="font-medium text-foreground truncate">{p.productName}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                          <Badge variant="secondary" className="text-[10px] py-0 px-1.5 font-mono text-foreground">
                            {p.quantitySold} sold
                          </Badge>
                          <span className="font-semibold text-emerald-700">
                            ₹{p.revenueGenerated.toLocaleString("en-IN")}
                          </span>
                        </div>
                      </div>
                      <div className="h-2 w-full bg-neutral-200 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-neutral-800 rounded-full transition-[width] duration-500"
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ─── Quick Access Shortcuts ───────────────────────────────────── */}
      <div className="space-y-4 pt-1">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Compass className="h-4 w-4 text-muted-foreground" />
            <h3 className="text-sm font-semibold text-foreground">Quick access</h3>
          </div>
          <span className="text-xs text-muted-foreground">Jump to any module</span>
        </div>

        <div className="space-y-4">
          {quickNavGroups.map((group) => (
            <div key={group.group} className="space-y-2.5">
              <div className="flex items-center gap-3">
                <span className="text-xs font-medium text-muted-foreground">
                  {group.group}
                </span>
                <Separator className="flex-1" />
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                {group.items.map((item) => (
                  <Link key={item.href} href={item.href} className="group">
                    <Card className="h-full border-border shadow-xs py-0 gap-0 transition-all hover:border-neutral-400 hover:shadow-sm">
                      <CardContent className="p-3.5 flex items-center gap-3">
                        <div className={`p-2 rounded-lg border shrink-0 ${item.color}`}>
                          <item.icon className="h-4 w-4" />
                        </div>

                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center justify-between gap-1.5">
                            <h4 className="text-xs font-semibold text-foreground truncate">
                              {item.title}
                            </h4>
                            <ArrowRight className="h-3.5 w-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                          </div>
                          <div className="flex items-center justify-between gap-1.5">
                            <p className="text-[11px] text-muted-foreground truncate">
                              {item.subtitle}
                            </p>
                            {item.statBadge && (
                              <Badge
                                variant={item.badgeVariant}
                                className="text-[10px] shrink-0 font-medium px-1.5 py-0 h-4"
                              >
                                {item.statBadge}
                              </Badge>
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ─── Order Details Modal ─────────────────────────────────────── */}
      <OrderDetailsModal
        order={selectedOrder}
        open={orderModalOpen}
        onOpenChange={setOrderModalOpen}
      />
    </div>
  );
}
