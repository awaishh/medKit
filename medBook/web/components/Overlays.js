"use client";
import { useEffect, useRef, useState } from "react";
import {
  Phone as PhoneIcon, Navigation, CornerUpRight, CornerUpLeft, ArrowUp, RotateCw, Undo2, MapPin, Check, Package,
  Store, Snowflake, Radar, Home, ReceiptText, Wallet, User, FastForward, Pause, Play, ArrowRight, Circle, CheckCircle2,
} from "lucide-react";
import Swipe from "@/components/Swipe";
import { fmtDist } from "@/lib/geo";
import { cn } from "@/lib/utils";

export const rs = (n) => `₹${Math.round(n || 0)}`;
export const plural = (n, w) => `${n} ${n === 1 ? w : w.endsWith("y") ? `${w.slice(0, -1)}ies` : `${w}s`}`;
export const initials = (name = "") => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
const street = (addr = "") => addr.split(",")[0].trim() || addr;
const packs = (items = []) => items.reduce((s, i) => s + (Number(i.quantity ?? i.qty) || 1), 0) || 1;
const itemName = (i) => [i.name || i.brand || "Medicine", i.strength].filter(Boolean).join(" ");
const mapsUrl = (p) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
const TURN = { left: CornerUpLeft, right: CornerUpRight, straight: ArrowUp, uturn: Undo2, roundabout: RotateCw, arrive: MapPin };

export function Label({ children, className }) {
  return <p className={cn("text-[11px] font-bold tracking-[0.12em] text-[#6b6a63]", className)}>{children}</p>;
}

export function Toast({ text }) {
  if (!text) return null;
  return <div className="drop-in absolute inset-x-5 top-3 z-[60] rounded-2xl bg-[#141414] px-4 py-3 text-center text-sm font-medium text-white shadow-xl">{text}</div>;
}

/* ---------- top card: who, today's money, duty switch ---------- */
export function TopCard({ me, today, onDuty, busy, onProfile }) {
  const on = !!me.online;
  return (
    <div className="drop-in absolute inset-x-3 top-3 z-20 flex items-center gap-3 rounded-[22px] bg-white p-2.5 pr-3 shadow-[0_8px_28px_rgba(0,0,0,0.14)]">
      <button onClick={onProfile} className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand-yellow text-sm font-black" aria-label="Profile">{initials(me.name)}</button>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-bold">{me.name}</p>
        <p className="text-xs text-[#55534c]">Today: <span className="font-semibold text-[#141414]">{rs(today.earnings)}</span> · {plural(today.trips, "trip")}</p>
      </div>
      <button
        onClick={() => onDuty(!on)} disabled={busy} data-testid="duty" role="switch" aria-checked={on}
        className={cn("flex items-center gap-2 rounded-full py-1.5 pl-3 pr-1.5 text-[11px] font-black tracking-wide transition-colors", on ? "bg-[#e6f4ec] text-success" : "bg-[#f1f1ef] text-[#6b6a63]")}
      >
        {on ? "ON DUTY" : "OFF DUTY"}
        <span className={cn("relative h-6 w-10 rounded-full transition-colors", on ? "bg-success" : "bg-[#c9c7bf]")}>
          <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-all", on ? "left-[18px]" : "left-0.5")} />
        </span>
      </button>
    </div>
  );
}

/* ---------- bottom tab bar ---------- */
export function TabBar({ tab, setTab }) {
  const tabs = [["home", "Home", Home], ["orders", "Orders", ReceiptText], ["earnings", "Earnings", Wallet], ["profile", "Profile", User]];
  return (
    <nav className="relative z-30 grid shrink-0 grid-cols-4 border-t border-[#ecebe7] bg-white px-2 pb-5 pt-2">
      {tabs.map(([k, l, I]) => (
        <button key={k} onClick={() => setTab(k)} data-testid={`tab-${k}`} className={cn("flex flex-col items-center gap-0.5 py-1 text-[11px] font-semibold", tab === k ? "text-[#141414]" : "text-[#9a988f]")}>
          <span className={cn("flex h-7 w-12 items-center justify-center rounded-full transition-colors", tab === k && "bg-brand-yellow")}><I className="size-[18px]" /></span>
          {l}
        </button>
      ))}
    </nav>
  );
}

/* ---------- idle sheet ---------- */
export function IdleSheet({ online, onDuty, busy, waitingSince }) {
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    if (!online) return;
    const t = setInterval(() => setSecs(Math.floor((Date.now() - waitingSince) / 1000)), 1000);
    return () => clearInterval(t);
  }, [online, waitingSince]);
  return (
    <div className="sheet-in rounded-t-[26px] bg-white px-5 pb-4 pt-3 shadow-[0_-10px_30px_rgba(0,0,0,0.12)]">
      <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-[#e4e4e0]" />
      {online ? (
        <div className="flex items-center gap-4">
          <span className="ping-soft flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-yellow"><Radar className="size-6 animate-spin [animation-duration:3s]" /></span>
          <div className="flex-1">
            <p className="text-[17px] font-bold">Finding orders near you</p>
            <p className="text-[13px] text-[#55534c]">Keep the app open. Online for {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}</p>
          </div>
        </div>
      ) : (
        <>
          <p className="text-[19px] font-black">You&apos;re off duty</p>
          <p className="mt-0.5 text-[13px] text-[#55534c]">Go on duty to start getting medicine orders from pharmacies nearby.</p>
          <div className="mt-4">
            <Swipe label="Swipe to go on duty" tone="black" busy={busy} onConfirm={() => onDuty(true)} testId="go-online" />
          </div>
        </>
      )}
    </div>
  );
}

/* ---------- incoming order ---------- */
export function OfferSheet({ job, toPickupKm, dropKm, onAccept, onDecline, busy }) {
  const total = Math.max(1, (job.offerExpiresAt - (job.offeredAt || job.offerExpiresAt - 30000)) / 1000);
  const [left, setLeft] = useState(() => Math.max(0, (job.offerExpiresAt - Date.now()) / 1000));
  useEffect(() => {
    const t = setInterval(() => setLeft(Math.max(0, (job.offerExpiresAt - Date.now()) / 1000)), 200);
    return () => clearInterval(t);
  }, [job.offerExpiresAt]);
  const p = job.payout || {};
  const cold = (job.items || []).some((i) => /insulin|vaccine/i.test(JSON.stringify(i)));
  const pk = toPickupKm ?? job.toPickupKm ?? 0;
  const dk = dropKm ?? job.distanceKm ?? 0;
  const C = 2 * Math.PI * 20;

  return (
    <div className="sheet-in rounded-t-[26px] bg-white px-5 pb-4 pt-3 shadow-[0_-10px_30px_rgba(0,0,0,0.18)]" data-testid="offer">
      <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-[#e4e4e0]" />
      <div className="flex items-center gap-3">
        <div className="relative size-12 shrink-0">
          <svg viewBox="0 0 48 48" className="size-12 -rotate-90">
            <circle cx="24" cy="24" r="20" fill="none" stroke="#f1f1ef" strokeWidth="5" />
            <circle cx="24" cy="24" r="20" fill="none" stroke={left <= 10 ? "#dc2626" : "#141414"} strokeWidth="5" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - left / total)} style={{ transition: "stroke-dashoffset .2s linear" }} />
          </svg>
          <span className={cn("absolute inset-0 flex items-center justify-center font-mono text-sm font-bold", left <= 10 && "text-red-600")}>{Math.ceil(left)}</span>
        </div>
        <div className="flex-1">
          <p className="text-[17px] font-black leading-tight">New Medicine Order</p>
          <p className="text-xs text-[#55534c]">#{job.code} · {plural(packs(job.items), "sealed pack")}</p>
        </div>
        <span className="flex items-center gap-1 rounded-full bg-[#141414] px-2.5 py-1 text-[11px] font-bold text-white">
          {cold ? <Snowflake className="size-3" /> : <Package className="size-3" />} {cold ? "Cold-Chain Rx" : "Rx"}
        </span>
      </div>

      <div className="mt-3 flex items-end justify-between rounded-2xl bg-[#fff7dc] px-4 py-3">
        <div>
          <Label className="text-[#7a6400]">YOU EARN</Label>
          <p className="text-[32px] font-black leading-none">{rs(p.total)}</p>
          <p className="mt-1 text-xs font-semibold text-[#7a6400]">Incl. {rs(p.bonus)} priority</p>
        </div>
        <div className="text-right text-xs font-semibold text-[#55534c]">
          <p className="text-base font-black text-[#141414]">{(pk + dk).toFixed(1)} km</p>
          <p>about {Math.round((pk + dk) / 22 * 60) + 3} mins</p>
        </div>
      </div>

      <div className="relative mt-3 space-y-3 pl-7">
        <span className="absolute bottom-7 left-[9px] top-5 border-l-2 border-dashed border-[#d6d4cc]" />
        <div className="relative">
          <span className="absolute -left-7 top-0.5 flex size-5 items-center justify-center rounded-full bg-brand-yellow ring-2 ring-white"><Store className="size-2.5" /></span>
          <Label>PICKUP · {pk.toFixed(1)} km away</Label>
          <p className="font-bold leading-tight">{job.pickup.shopName}</p>
          <p className="truncate text-[13px] text-[#55534c]">{job.pickup.address}</p>
        </div>
        <div className="relative">
          <span className="absolute -left-7 top-0.5 flex size-5 items-center justify-center rounded-full bg-success ring-2 ring-white"><MapPin className="size-2.5 text-white" /></span>
          <Label>DROP-OFF · {dk.toFixed(1)} km trip</Label>
          <p className="font-bold leading-tight">{street(job.drop.address)}</p>
          <p className="truncate text-[13px] text-[#55534c]">{job.drop.name} · Prepaid · Gate handover</p>
        </div>
      </div>

      <div className="mt-4 space-y-2">
        <Swipe label={`Swipe to accept · ${rs(p.total)}`} busy={busy} onConfirm={onAccept} testId="accept" />
        <button onClick={onDecline} disabled={busy} className="w-full py-2 text-sm font-bold text-[#6b6a63]" data-testid="decline">Decline</button>
      </div>
    </div>
  );
}

/* ---------- navigation header during a trip ---------- */
export function NavHeader({ leg, job, trip }) {
  const pickup = leg === "pickup";
  const Turn = TURN[trip?.next?.icon] || ArrowUp;
  return (
    <div className="absolute inset-x-0 top-0 z-20">
      <div className={cn("px-4 pb-3 pt-2", pickup ? "bg-brand-yellow" : "bg-[#141414] text-white")}>
        <div className="flex items-center gap-3">
          <span className={cn("flex size-9 items-center justify-center rounded-full", pickup ? "bg-[#141414]" : "bg-brand-yellow")}><img src="/scooter.png" alt="" className="size-6 object-contain" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-[16px] font-black leading-tight">{pickup ? "Head to Pharmacy" : "Deliver to Customer"}</p>
            <p className={cn("text-xs", pickup ? "font-semibold text-[#3d3a2e]" : "text-white/65")}>Order #{job.code}{pickup ? "" : " • Prepaid"}</p>
          </div>
          {trip?.ready && (
            <span className={cn("rounded-full px-3 py-1.5 font-mono text-xs font-bold", pickup ? "bg-[#141414] text-white" : "bg-success text-white")} data-testid="eta">
              {trip.arrived ? "Arrived" : `${trip.eta} min • ${fmtDist(trip.remaining)}`}
            </span>
          )}
        </div>
        {/* progress along the leg */}
        <div className={cn("mt-2.5 h-1 overflow-hidden rounded-full", pickup ? "bg-black/10" : "bg-white/15")}>
          <div className={cn("h-full rounded-full transition-[width] duration-200", pickup ? "bg-[#141414]" : "bg-success")} style={{ width: `${Math.round((trip?.progress || 0) * 100)}%` }} />
        </div>
      </div>
      {trip?.ready && !trip.arrived && (
        <div className="mx-3 mt-2 flex items-center gap-3 rounded-2xl bg-[#141414] p-3 text-white shadow-xl" data-testid="instruction">
          <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-xl text-[#141414]", pickup ? "bg-brand-yellow" : "bg-success text-white")}><Turn className="size-6" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-lg font-black leading-tight">{fmtDist(trip.toStep)}</p>
            <p className="truncate text-[13px] text-white/75">{trip.next.text}</p>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- bottom sheet during a trip ---------- */
export function TripSheet({ leg, job, trip, busy, onCall, onPickedUp, onDelivered }) {
  const pickup = leg === "pickup";
  const place = pickup ? job.pickup : job.drop;
  const items = job.items || [];
  const [checked, setChecked] = useState({});
  const [pin, setPin] = useState(["", "", "", ""]);
  const boxes = useRef([]);
  const allChecked = items.length === 0 || items.every((_, i) => checked[i]);
  const arrived = trip?.arrived;

  function setDigit(i, v) {
    const d = v.replace(/\D/g, "").slice(-1);
    const next = [...pin];
    next[i] = d;
    setPin(next);
    if (d && i < 3) boxes.current[i + 1]?.focus();
  }

  return (
    <div className="sheet-in absolute inset-x-0 bottom-0 z-20 rounded-t-[26px] bg-white px-5 pb-6 pt-3 shadow-[0_-10px_30px_rgba(0,0,0,0.14)]">
      <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-[#e4e4e0]" />
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <Label>{pickup ? "PICKUP PHARMACY" : "CUSTOMER DROP-OFF"}</Label>
          <p className="text-[18px] font-black leading-tight">{pickup ? place.shopName : place.name}</p>
          <p className="truncate text-[13px] text-[#55534c]">{place.address}</p>
        </div>
        <button onClick={onCall} aria-label="Call" className={cn("flex size-11 shrink-0 items-center justify-center rounded-full border", pickup ? "border-[#e4e4e0]" : "border-brand-yellow bg-brand-yellow")}><PhoneIcon className="size-[18px]" /></button>
        <a href={mapsUrl(place)} target="_blank" rel="noreferrer" aria-label="Open in Google Maps" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#141414] text-white"><Navigation className="size-[18px]" /></a>
      </div>

      {!arrived ? (
        <div className="mt-3 flex items-center gap-3 rounded-2xl bg-[#f7f7f5] px-3.5 py-3">
          <span className="relative flex size-2.5"><span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-60" /><span className="relative inline-flex size-2.5 rounded-full bg-success" /></span>
          <p className="flex-1 text-[13px]">
            {trip?.ready ? <>Riding · <b>{fmtDist(trip.remaining)}</b> to go · arriving in <b>{trip.eta} min</b></> : "Finding the best route…"}
          </p>
          {trip?.ready && (
            <>
              <button onClick={() => trip.setPaused(!trip.paused)} className="flex size-8 items-center justify-center rounded-full bg-white shadow-sm" aria-label={trip.paused ? "Resume" : "Pause"}>{trip.paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}</button>
              <button onClick={trip.skip} className="flex h-8 items-center gap-1 rounded-full bg-white px-2.5 text-[11px] font-bold shadow-sm" data-testid="skip" title="Demo: jump to arrival"><FastForward className="size-3.5" /> Skip</button>
            </>
          )}
        </div>
      ) : pickup ? (
        <div className="slide-up mt-3">
          <div className="flex items-center gap-2 text-sm font-bold text-success"><CheckCircle2 className="size-4" /> You&apos;ve arrived. Collect and check:</div>
          <div className="mt-2 space-y-1.5" data-testid="checklist">
            {items.map((it, i) => (
              <button key={i} onClick={() => setChecked((c) => ({ ...c, [i]: !c[i] }))} className={cn("flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors", checked[i] ? "border-success bg-[#e6f4ec]" : "border-[#e4e4e0]")}>
                {checked[i] ? <CheckCircle2 className="size-5 text-success" /> : <Circle className="size-5 text-[#c9c7bf]" />}
                <span className="flex-1 font-semibold">{itemName(it)}</span>
                <span className="text-[#6b6a63]">× {it.quantity ?? it.qty ?? 1}</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="slide-up mt-3">
          <div className="flex items-center gap-2 text-sm font-bold text-success"><CheckCircle2 className="size-4" /> You&apos;ve arrived. Ask for the delivery PIN:</div>
          <div className="mt-2 flex gap-2.5" data-testid="pin">
            {pin.map((d, i) => (
              <input key={i} ref={(el) => (boxes.current[i] = el)} value={d} inputMode="numeric" maxLength={1} aria-label={`PIN digit ${i + 1}`}
                onChange={(e) => setDigit(i, e.target.value)}
                onKeyDown={(e) => { if (e.key === "Backspace" && !pin[i] && i > 0) boxes.current[i - 1]?.focus(); }}
                className="h-14 w-full rounded-2xl border-2 border-[#e4e4e0] bg-[#f7f7f5] text-center text-2xl font-bold outline-none focus:border-[#141414] focus:bg-white" />
            ))}
          </div>
          <p className="mt-1.5 text-xs text-[#6b6a63]">The customer sees this PIN in their medKit app.</p>
        </div>
      )}

      <div className="mt-4">
        {pickup ? (
          <Swipe label={arrived ? (allChecked ? "Swipe to confirm pickup" : "Tick every item first") : "Reach the pharmacy to pick up"} disabled={!arrived || !allChecked} busy={busy} onConfirm={onPickedUp} testId="pickup" />
        ) : (
          <Swipe tone="green" label={arrived ? (pin.every(Boolean) ? "Swipe to complete delivery" : "Enter the 4-digit PIN") : "Reach the customer to deliver"} disabled={!arrived || !pin.every(Boolean)} busy={busy} onConfirm={() => onDelivered(pin.join(""))} testId="deliver" />
        )}
      </div>
    </div>
  );
}

/* ---------- delivered ---------- */
export function DeliveredView({ job, today, onBack, onEarnings }) {
  const p = job.payout || {};
  return (
    <div className="absolute inset-0 z-40 flex flex-col overflow-y-auto bg-[#f7f7f5]">
      <div className="rounded-b-[28px] bg-brand-yellow px-5 pb-7 pt-6 text-center">
        <span className="slide-up mx-auto flex size-16 items-center justify-center rounded-full bg-[#141414] text-brand-yellow"><Check className="size-8" strokeWidth={3} /></span>
        <h1 className="mt-3 text-[28px] font-black">Order Delivered!</h1>
        <p className="mt-0.5 text-sm font-medium text-[#3d3a2e]">#{job.code} • {job.pickup.shopName} to {job.drop.name}</p>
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
      <div className="mt-auto space-y-3 px-5 pb-7 pt-6">
        <button onClick={onBack} className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#141414] text-[15px] font-bold text-white" data-testid="back-to-duty">
          Back to Duty • Find Next Order <ArrowRight className="size-4" />
        </button>
        <button onClick={onEarnings} className="h-14 w-full rounded-2xl border-2 border-[#141414] bg-white text-[15px] font-bold">View Daily Earnings</button>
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

