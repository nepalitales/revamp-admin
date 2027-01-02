import { Badge } from "@/components/ui/badge";
import type { OrderStatus } from "@/lib/api";

const STATUS_CONFIG: Record<
  OrderStatus,
  { label: string; variant: "default" | "secondary" | "destructive" | "outline"; className?: string }
> = {
  pending_payment: {
    label: "Payment Pending",
    variant: "outline",
    className: "border-yellow-300 text-yellow-800 bg-yellow-50",
  },
  placed: {
    label: "Order Placed",
    variant: "default",
    className: "bg-blue-600 hover:bg-blue-700 text-white border-transparent",
  },
  preparing: {
    label: "Preparing",
    variant: "secondary",
    className: "bg-amber-50 text-amber-800 border border-amber-300",
  },
  ready: {
    label: "Ready & Packed",
    variant: "default",
    className: "bg-indigo-600 hover:bg-indigo-700 text-white border-transparent font-medium",
  },
  porter_booked: {
    label: "Dispatched",
    variant: "default",
    className: "bg-emerald-600 hover:bg-emerald-700 text-white border-transparent font-medium",
  },
  porter_failed: {
    label: "Dispatch Pending",
    variant: "secondary",
    className: "bg-amber-50 text-amber-800 border border-amber-300",
  },
  out_for_delivery: {
    label: "Out for Delivery",
    variant: "secondary",
    className: "bg-sky-50 text-sky-800 border border-sky-300",
  },
  delivered: {
    label: "Completed",
    variant: "outline",
    className: "border-emerald-300 text-emerald-800 bg-emerald-50",
  },
  cancelled_by_customer: {
    label: "Cancelled by Customer",
    variant: "outline",
    className: "border-zinc-300 text-zinc-700 bg-zinc-100",
  },
  cancelled_by_admin: {
    label: "Cancelled by Kitchen",
    variant: "destructive",
    className: "bg-rose-50 border border-rose-300 text-rose-800",
  },
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const config = STATUS_CONFIG[status] || {
    label: status,
    variant: "outline" as const,
  };

  return (
    <Badge variant={config.variant} className={config.className}>
      {config.label}
    </Badge>
  );
}
