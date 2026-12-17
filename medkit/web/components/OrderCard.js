"use client";
import dynamic from "next/dynamic";
import { Search, Clock, Store, XCircle, UserCheck, Package, Bike, CheckCircle2, AlertTriangle, Pill } from "lucide-react";
import { riderPosition } from "@/lib/rider";
import { cn } from "@/lib/utils";

const MapView = dynamic(() => import("@/components/MapView"), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-xs text-white/30">Loading map…</div>,
});

const ICON = { SEARCHING: Search, WAITING_SHOP: Clock, CONFIRMED: Store, FAILED: AlertTriangle, WAITING_RIDER: Clock, OFFERED: Clock, ASSIGNED: UserCheck, PICKED_UP: Package, ON_THE_WAY: Bike, DELIVERED: CheckCircle2 };
const TITLE = {
  SEARCHING: "Finding a pharmacy", WAITING_SHOP: "Finding a pharmacy", CONFIRMED: "Pharmacy confirmed", WAITING_RIDER: "Pharmacy confirmed", OFFERED: "Pharmacy confirmed",
  ASSIGNED: "Rider assigned", PICKED_UP: "Picked up", ON_THE_WAY: "On the way", DELIVERED: "Delivered", FAILED: "Could not place the order",
};
const STAGES = ["SEARCHING", "CONFIRMED", "ASSIGNED", "PICKED_UP", "ON_THE_WAY", "DELIVERED"];
const stageOf = (s) => STAGES.indexOf({ WAITING_SHOP: "SEARCHING", WAITING_RIDER: "CONFIRMED", OFFERED: "CONFIRMED" }[s] || s);

export default function OrderCard({ order, now }) {
  if (!order) return null;
  const stage = stageOf(order.status);
  const failed = order.status === "FAILED";
  const done = order.status === "DELIVERED";
  const Icon = ICON[order.status] || Package;

  return (
    <div data-testid="tracker" data-status={order.status} className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#111]">
      <div className="flex items-center gap-3 px-4 py-3">
        <span className={cn("flex size-8 items-center justify-center rounded-lg", done ? "bg-success/15 text-success" : failed ? "bg-destructive/15 text-destructive" : "bg-coral/10 text-coral")}>
          <Icon className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-white">{TITLE[order.status] || "Your order"}</div>
          <div className="truncate text-xs text-white/45">
            {order.shopName ? `${order.shopName}${order.riderName ? ` · rider ${order.riderName}` : ""}` : `Order ${order.orderId.replace("ord_", "#").toUpperCase()}`}
          </div>
        </div>
        {order.status === "ON_THE_WAY" && order.etaMins ? <span className="rounded-md bg-success/15 px-2 py-1 font-mono text-xs font-semibold text-success">{order.etaMins} min</span> : null}
      </div>
      {!failed && (
        <div className="flex gap-1 px-4 pb-3">
          {STAGES.map((s, i) => <div key={s} className={cn("h-1 flex-1 rounded-full", i <= stage ? "bg-coral" : "bg-white/10")} />)}
        </div>
      )}

      {order.items?.length > 0 && (
        <div className="border-t border-white/[0.06]">
          {order.items.map((it) => (
            <div key={it.medicineId} className="flex items-center gap-3 px-4 py-2.5">
              {it.imageUrl ? <img src={it.imageUrl} alt="" className="size-10 rounded-md bg-white/90 object-contain" /> : <span className="flex size-10 items-center justify-center rounded-md bg-white/5"><Pill className="size-4 text-white/40" /></span>}
              <div className="flex-1 text-sm text-white/90">{it.name} {it.strength ?? ""} <span className="text-white/40">× {it.quantity}</span></div>
              {it.price != null && <div className="font-mono text-sm text-white">₹{it.price * it.quantity}</div>}
            </div>
          ))}
          {order.total > 0 && (
            <div className="flex justify-between border-t border-white/[0.06] px-4 py-2.5 text-sm">
              <span className="text-white/45">Total · pay on delivery</span><span className="font-mono font-semibold text-white">₹{order.total}</span>
            </div>
          )}
        </div>
      )}

      {order.shopLocation && order.homeLocation && (
        <div className="map-dark h-52 border-t border-white/[0.06]">
          <MapView
            pickup={{ ...order.shopLocation, label: order.shopName }}
            drop={{ ...order.homeLocation, label: "Home" }}
            rider={riderPosition({ pickup: order.shopLocation, drop: order.homeLocation, status: order.status, updatedAt: order.statusAt }, now)}
          />
        </div>
      )}

      <ol className="space-y-2.5 border-t border-white/[0.06] px-4 py-3">
        {order.steps.map((s, i) => {
          const StepIcon = s.outcome ? XCircle : ICON[s.status] || Clock;
          const last = i === order.steps.length - 1;
          return (
            <li key={i} className="flex items-start gap-2.5 text-sm">
              <StepIcon className={cn("mt-0.5 size-3.5 shrink-0", s.outcome ? "text-destructive" : last ? "text-coral" : "text-white/30")} />
              <span className={last ? "text-white" : "text-white/50"}>{s.message}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
