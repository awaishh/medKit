"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import {
  Phone as PhoneIcon, Navigation, CornerUpRight, Check, Package, MapPin, Store, Snowflake,
  ArrowLeft, ArrowRight, Loader2, Power, IndianRupee, Clock, LogOut, Wallet, BadgeCheck, Radar,
} from "lucide-react";
import { cn } from "@/lib/utils";

const TripMap = dynamic(() => import("@/components/TripMap"), { ssr: false });

// where an idle captain waits (Lajpat Nagar, near both demo pharmacies)
export const IDLE_SPOT = { lat: 28.5705, lng: 77.2352 };
// the demo captain starts about 1.2 km from the pharmacy
export const riderStart = (p) => ({ lat: p.lat + 0.0078, lng: p.lng - 0.0062 });

const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const rs = (n) => `₹${Math.round(n || 0)}`;
const mins = (km) => Math.max(2, Math.round(1 + (km ?? 3) * 3));
const street = (addr = "") => addr.split(",")[0].trim() || addr;
const initials = (name = "") => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
const packs = (items = []) => items.reduce((s, i) => s + (Number(i.qty ?? i.quantity) || 1), 0) || items.length || 1;
const coldChain = (items = []) => items.some((i) => /insulin|vaccine|cold/i.test(JSON.stringify(i)));
const mapsUrl = (p) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
const itemName = (i) => i.name || i.brand || i.medicine || "Medicine";

function Toast({ text }) {
  if (!text) return null;
  return <div className="slide-up absolute inset-x-6 top-6 z-50 rounded-xl bg-[#141414] px-4 py-3 text-center text-sm font-medium text-white shadow-lg">{text}</div>;
}

function Label({ children, className }) {
  return <p className={cn("text-[11px] font-bold tracking-[0.12em] text-[#6b6a63]", className)}>{children}</p>;
}

function CallBtn({ onClick, yellow }) {
  return (
    <button onClick={onClick} aria-label="Call"
      className={cn("flex size-12 shrink-0 items-center justify-center rounded-full border", yellow ? "border-brand-yellow bg-brand-yellow" : "border-[#e4e4e0] bg-white")}>
      <PhoneIcon className="size-5" />
    </button>
  );
}

function BigButton({ children, onClick, busy, className, ...rest }) {
  return (
    <button onClick={onClick} disabled={busy} {...rest}
      className={cn("flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-[15px] font-bold transition active:scale-[0.99] disabled:opacity-60", className)}>
      {busy ? <Loader2 className="size-5 animate-spin" /> : children}
    </button>
  );
}

/* ---------- 1. on duty / off duty, with an incoming offer ---------- */
export function HomeScreen({ me, today, offer, onDuty, onAccept, onDecline, onMenu, busy, toast }) {
  const online = !!me.online;
  const start = offer ? riderStart(offer.pickup) : IDLE_SPOT;

  return (
    <div className="relative h-full">
      <TripMap a={start} via={offer?.pickup} b={offer?.drop} viaClass="pin-yellow" bClass="pin-green" dashed line="#141414" padTop={120} padBottom={470} />
      <Toast text={toast} />

      {/* top card */}
      <div className="absolute inset-x-4 top-4 z-10 flex items-center gap-3 rounded-2xl bg-white p-3 shadow-[0_6px_24px_rgba(0,0,0,0.12)]">
        <button onClick={onMenu} className="flex size-11 items-center justify-center rounded-full bg-brand-yellow text-sm font-black" aria-label="Open earnings and account">
          {initials(me.name)}
        </button>
        <button onClick={onMenu} className="min-w-0 flex-1 text-left">
          <p className="truncate text-[15px] font-bold">{me.name}</p>
          <p className="text-xs text-[#55534c]">Today: <span className="font-semibold text-[#141414]">{rs(today.earnings)}</span> · {plural(today.trips, "trip")}</p>
        </button>
        <button onClick={() => onDuty(!online)} data-testid="duty"
          className={cn("flex items-center gap-1.5 rounded-full px-3 py-2 text-[11px] font-black tracking-wide", online ? "bg-[#e6f4ec] text-success" : "bg-[#f1f1ef] text-[#6b6a63]")}>
          <span className={cn("size-2 rounded-full", online ? "bg-success" : "bg-[#9a988f]")} />
          {online ? "ON DUTY" : "OFF DUTY"}
        </button>
      </div>

      {/* bottom sheet */}
      <div className="absolute inset-x-0 bottom-0 z-10">
        {offer ? (
          <OfferSheet job={offer} onAccept={onAccept} onDecline={onDecline} busy={busy} />
        ) : online ? (
          <div className="slide-up rounded-t-[28px] bg-white px-5 pb-7 pt-5 shadow-[0_-8px_30px_rgba(0,0,0,0.12)]">
            <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-[#e4e4e0]" />
            <div className="flex items-center gap-4">
              <span className="ping-soft flex size-12 items-center justify-center rounded-full bg-brand-yellow"><Radar className="size-6" /></span>
              <div>
                <p className="text-lg font-bold">Looking for orders nearby</p>
                <p className="text-sm text-[#55534c]">Stay on this screen. New pharmacy orders pop up here.</p>
              </div>
            </div>
          </div>
        ) : (
          <div className="slide-up rounded-t-[28px] bg-white px-5 pb-7 pt-5 shadow-[0_-8px_30px_rgba(0,0,0,0.12)]">
            <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-[#e4e4e0]" />
            <p className="text-xl font-black">You are off duty</p>
            <p className="mt-1 text-sm text-[#55534c]">Go on duty to receive medicine delivery orders from pharmacies near you.</p>
            <BigButton onClick={() => onDuty(true)} busy={busy} className="mt-5 bg-brand-yellow" data-testid="go-online">
              <Power className="size-5" /> Go On Duty
            </BigButton>
          </div>
        )}
      </div>
    </div>
  );
}

function OfferSheet({ job, onAccept, onDecline, busy }) {
  const [left, setLeft] = useState(() => Math.max(0, Math.ceil((job.offerExpiresAt - Date.now()) / 1000)));
  useEffect(() => {
    const t = setInterval(() => setLeft(Math.max(0, Math.ceil((job.offerExpiresAt - Date.now()) / 1000))), 250);
    return () => clearInterval(t);
  }, [job.offerExpiresAt]);
  const p = job.payout || {};
  const cold = coldChain(job.items);
  const toPickup = job.toPickupKm ?? 1.2;

  return (
    <div className="slide-up rounded-t-[28px] bg-white px-5 pb-6 pt-4 shadow-[0_-8px_30px_rgba(0,0,0,0.15)]" data-testid="offer">
      <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-[#e4e4e0]" />
      <div className="flex items-center justify-between">
        <p className="text-lg font-black">New Medicine Order</p>
        <span className={cn("rounded-full px-3 py-1 font-mono text-sm font-bold", left <= 10 ? "bg-red-50 text-red-600" : "bg-[#141414] text-brand-yellow")}>
          00:{String(left).padStart(2, "0")}
        </span>
      </div>

      <div className="mt-3 rounded-2xl bg-[#fff7dc] p-4">
        <div className="flex items-end justify-between">
          <div>
            <Label className="text-[#7a6400]">ESTIMATED PAYOUT</Label>
            <p className="mt-0.5 text-[34px] font-black leading-none">{rs(p.total)}</p>
            <p className="mt-1 text-xs font-semibold text-[#7a6400]">Incl. {rs(p.bonus)} Priority</p>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <span className="flex items-center gap-1 rounded-full bg-[#141414] px-2.5 py-1 text-[11px] font-bold text-white">
              {cold ? <Snowflake className="size-3" /> : <Package className="size-3" />} {cold ? "Cold-Chain Rx" : "Sealed Rx"}
            </span>
            <span className="text-xs font-bold">{(p.km ?? toPickup + (job.distanceKm || 0)).toFixed(1)} km total</span>
          </div>
        </div>
      </div>

      <div className="relative mt-4 space-y-4 pl-7">
        <span className="absolute bottom-6 left-[9px] top-5 border-l-2 border-dashed border-[#d6d4cc]" />
        <div className="relative">
          <span className="absolute -left-7 top-0.5 flex size-5 items-center justify-center rounded-full bg-brand-yellow ring-2 ring-[#141414]"><Store className="size-2.5" /></span>
          <div className="flex items-center justify-between">
            <Label>PICKUP · {toPickup.toFixed(1)} km ({mins(toPickup)} mins)</Label>
            <span className="font-mono text-[11px] font-bold text-[#55534c]">#{job.code}</span>
          </div>
          <p className="mt-0.5 font-bold">{job.pickup.shopName}</p>
          <p className="text-[13px] text-[#55534c]">{job.pickup.address}</p>
          <p className="mt-0.5 text-xs font-semibold text-[#141414]">{packs(job.items)} sealed {packs(job.items) === 1 ? "pack" : "packs"}</p>
        </div>
        <div className="relative">
          <span className="absolute -left-7 top-0.5 flex size-5 items-center justify-center rounded-full bg-success ring-2 ring-white"><MapPin className="size-2.5 text-white" /></span>
          <Label>DROP-OFF · {(job.distanceKm ?? 0).toFixed(1)} km ({mins(job.distanceKm)} mins)</Label>
          <p className="mt-0.5 font-bold">{street(job.drop.address)}</p>
          <p className="text-[13px] text-[#55534c]">{job.drop.name} · Gate handover</p>
        </div>
      </div>

      <div className="mt-5 flex gap-3">
        <button onClick={onDecline} disabled={busy} className="h-14 w-[38%] rounded-2xl border-2 border-[#e4e4e0] text-[15px] font-bold disabled:opacity-60" data-testid="decline">Decline</button>
        <BigButton onClick={onAccept} busy={busy} className="flex-1 bg-brand-yellow" data-testid="accept">Accept Order • {rs(p.total)}</BigButton>
      </div>
    </div>
  );
}

/* ---------- 2. head to the pharmacy ---------- */
export function PickupScreen({ job, onPickedUp, busy, onCall, toast }) {
  const start = riderStart(job.pickup);
  const km = job.toPickupKm ?? 1.2;
  return (
    <div className="relative flex h-full flex-col">
      <div className="relative z-10 bg-brand-yellow px-5 pb-4 pt-5">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-full bg-[#141414]"><img src="/scooter.png" alt="" className="size-7 object-contain" /></span>
          <div className="flex-1">
            <p className="text-lg font-black leading-tight">Head to Pharmacy</p>
            <p className="text-xs font-semibold text-[#3d3a2e]">Order #{job.code}</p>
          </div>
          <span className="rounded-full bg-[#141414] px-3 py-1.5 text-xs font-bold text-white">{mins(km)} mins • {km.toFixed(1)} km</span>
        </div>
      </div>

      <div className="relative flex-1">
        <TripMap a={start} b={job.pickup} bClass="pin-yellow" line="#141414" padTop={130} padBottom={60} />
        <Toast text={toast} />
        <div className="absolute inset-x-4 top-4 z-10 flex items-center gap-3 rounded-2xl bg-[#141414] p-4 text-white shadow-lg">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-yellow text-[#141414]"><CornerUpRight className="size-6" /></span>
          <div className="min-w-0">
            <p className="truncate font-bold">Turn right onto {street(job.pickup.address)}</p>
            <p className="truncate text-xs text-white/70">In 350 m • {job.pickup.shopName} on left</p>
          </div>
        </div>
      </div>

      <div className="z-10 rounded-t-[28px] bg-white px-5 pb-6 pt-5 shadow-[0_-8px_30px_rgba(0,0,0,0.12)]">
        <Label>PICKUP PHARMACY</Label>
        <div className="mt-1 flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-lg font-black">{job.pickup.shopName}</p>
            <p className="text-[13px] text-[#55534c]">{job.pickup.address}</p>
          </div>
          <CallBtn onClick={onCall} />
          <a href={mapsUrl(job.pickup)} target="_blank" rel="noreferrer" className="flex h-12 items-center gap-1.5 rounded-full bg-[#141414] px-4 text-sm font-bold text-white">
            <Navigation className="size-4" /> Maps
          </a>
        </div>
        <div className="mt-3 rounded-xl bg-[#f7f7f5] px-3 py-2.5 text-[13px]">
          <span className="font-semibold">Collect:</span> {(job.items || []).map(itemName).join(", ") || "Sealed medicine pack"}
        </div>
        <BigButton onClick={onPickedUp} busy={busy} className="mt-4 bg-brand-yellow" data-testid="pickup">
          <Package className="size-5" /> Picked up · Start delivery
        </BigButton>
      </div>
    </div>
  );
}

/* ---------- 3. deliver to the customer ---------- */
export function DropScreen({ job, onDelivered, busy, onCall, toast }) {
  const km = job.distanceKm ?? 0;
  return (
    <div className="relative flex h-full flex-col">
      <div className="relative z-10 bg-[#141414] px-5 pb-4 pt-5 text-white">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-full bg-brand-yellow"><img src="/scooter.png" alt="" className="size-7 object-contain" /></span>
          <div className="flex-1">
            <p className="text-lg font-black leading-tight">Deliver to Customer</p>
            <p className="text-xs text-white/70">Order #{job.code} • Prepaid</p>
          </div>
          <span className="rounded-full bg-success px-3 py-1.5 text-xs font-bold">{job.etaMins ?? mins(km)} mins • {km.toFixed(1)} km</span>
        </div>
      </div>

      <div className="relative flex-1">
        <TripMap a={job.pickup} b={job.drop} aClass="pin-rider" bClass="pin-green" line="#1b7a3d" padTop={90} padBottom={60} />
        <Toast text={toast} />
        <div className="absolute left-1/2 top-4 z-10 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-white px-4 py-2 text-[13px] font-bold shadow-lg">
          <span className="size-2 rounded-full bg-success" /> Arriving at {street(job.drop.address)}
        </div>
      </div>

      <div className="z-10 rounded-t-[28px] bg-white px-5 pb-6 pt-5 shadow-[0_-8px_30px_rgba(0,0,0,0.12)]">
        <Label>CUSTOMER DROP-OFF</Label>
        <div className="mt-1 flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-lg font-black">{job.drop.name}</p>
            <p className="text-[13px] text-[#55534c]">{job.drop.address}</p>
          </div>
          <CallBtn onClick={onCall} yellow />
        </div>
        <div className="mt-3 flex items-center gap-2 rounded-xl bg-[#e6f4ec] px-3 py-2.5 text-[13px] text-[#14532d]">
          <BadgeCheck className="size-4 shrink-0" /> Prepaid order. Hand over the sealed pack, no cash to collect.
        </div>
        <BigButton onClick={onDelivered} busy={busy} className="mt-4 bg-success text-white" data-testid="deliver">
          <Check className="size-5" /> Mark as Delivered
        </BigButton>
      </div>
    </div>
  );
}

/* ---------- 4. order delivered ---------- */
export function DeliveredScreen({ job, today, onBack, onEarnings }) {
  const p = job.payout || {};
  return (
    <div className="flex h-full flex-col overflow-y-auto bg-[#f7f7f5]">
      <div className="rounded-b-[28px] bg-brand-yellow px-5 pb-8 pt-8 text-center">
        <span className="slide-up mx-auto flex size-16 items-center justify-center rounded-full bg-[#141414] text-brand-yellow"><Check className="size-8" strokeWidth={3} /></span>
        <h1 className="mt-4 text-[28px] font-black">Order Delivered!</h1>
        <p className="mt-1 text-sm font-medium text-[#3d3a2e]">#{job.code} • {job.pickup.shopName} to {job.drop.name}</p>
      </div>

      <div className="space-y-3 px-5 pt-5">
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <Label>TRIP EARNINGS</Label>
            <span className="rounded-full bg-[#e6f4ec] px-2.5 py-0.5 text-[11px] font-bold text-success">Credited</span>
          </div>
          <p className="mt-1 text-[34px] font-black leading-none">{rs(p.total)}</p>
          <div className="mt-4 space-y-2.5 border-t border-dashed border-[#e4e4e0] pt-3 text-sm">
            <Row k={`Base delivery fare (${(p.km ?? 0).toFixed(1)} km)`} v={rs(p.base)} />
            <Row k="Priority Rx bonus" v={`+${rs(p.bonus)}`} green />
            <Row k="Trip duration" v={plural(job.tripMins ?? 1, "min")} />
          </div>
        </div>

        <div className="flex items-center gap-4 rounded-2xl bg-[#141414] p-4 text-white">
          <div className="flex-1">
            <Label className="text-white/60">TODAY&apos;S TOTAL</Label>
            <p className="mt-0.5 text-2xl font-black text-brand-yellow">{rs(today.earnings)}</p>
            <p className="text-xs text-white/70">{today.trips} medicine {today.trips === 1 ? "delivery" : "deliveries"} completed</p>
          </div>
          <div className="text-right">
            <p className="text-2xl font-black">{today.onTime}%</p>
            <p className="text-xs text-white/70">On-Time Rx</p>
          </div>
        </div>
      </div>

      <div className="mt-auto space-y-3 px-5 pb-6 pt-6">
        <BigButton onClick={onBack} className="bg-[#141414] text-white" data-testid="back-to-duty">
          Back to Duty • Find Next Order <ArrowRight className="size-4" />
        </BigButton>
        <BigButton onClick={onEarnings} className="border-2 border-[#141414] bg-white">View Daily Earnings</BigButton>
      </div>
    </div>
  );
}

function Row({ k, v, green }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-[#55534c]">{k}</span>
      <span className={cn("font-bold", green && "text-success")}>{v}</span>
    </div>
  );
}

/* ---------- 5. daily earnings + account ---------- */
export function EarningsScreen({ me, today, onBack, onLogout }) {
  const time = (iso) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return (
    <div className="flex h-full flex-col bg-[#f7f7f5]">
      <div className="rounded-b-[28px] bg-[#141414] px-5 pb-6 pt-5 text-white">
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="flex size-10 items-center justify-center rounded-full bg-white/10" aria-label="Back"><ArrowLeft className="size-5" /></button>
          <p className="flex-1 text-lg font-bold">Daily Earnings</p>
          <button onClick={onLogout} className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-2 text-xs font-bold"><LogOut className="size-3.5" /> Log out</button>
        </div>
        <div className="mt-5 flex items-center gap-3">
          <span className="flex size-12 items-center justify-center rounded-full bg-brand-yellow text-base font-black text-[#141414]">{initials(me.name)}</span>
          <div>
            <p className="font-bold">{me.name}</p>
            <p className="text-xs text-white/60">{me.email} · {me.vehicle}</p>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2">
          <Stat icon={Wallet} k="Earned" v={rs(today.earnings)} />
          <Stat icon={Package} k="Trips" v={today.trips} />
          <Stat icon={Clock} k="On-time" v={`${today.onTime}%`} />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-5 pt-5">
        <Label>TODAY&apos;S TRIPS</Label>
        {today.jobs?.length ? (
          <div className="mt-2 space-y-2 pb-6">
            {today.jobs.map((j) => (
              <div key={j.jobId} className="flex items-center gap-3 rounded-2xl bg-white p-3.5 shadow-sm">
                <span className="flex size-10 items-center justify-center rounded-xl bg-[#fff7dc]"><IndianRupee className="size-4" /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">{j.pickup.shopName} → {j.drop.name}</p>
                  <p className="text-xs text-[#6b6a63]">#{j.code} · {time(j.deliveredAt)} · {plural(j.tripMins ?? 1, "min")}</p>
                </div>
                <span className="font-black">{rs(j.payout?.total)}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-3 rounded-2xl bg-white p-5 text-center text-sm text-[#6b6a63]">No deliveries yet today. Go on duty to get your first order.</p>
        )}
      </div>
    </div>
  );
}

function Stat({ icon: Icon, k, v }) {
  return (
    <div className="rounded-2xl bg-white/10 p-3">
      <Icon className="size-4 text-brand-yellow" />
      <p className="mt-1.5 text-lg font-black">{v}</p>
      <p className="text-[11px] text-white/60">{k}</p>
    </div>
  );
}
