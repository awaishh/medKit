"use client";
import { useMemo, useState } from "react";
import { ChevronDown, Store, MapPin, LogOut, Bike, Mail, Clock, Package, Wallet, Timer, Route } from "lucide-react";
import { Label, rs, plural, initials } from "@/components/Overlays";
import { cn } from "@/lib/utils";

const time = (iso) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const day = (iso) => {
  const d = new Date(iso), t = new Date();
  const y = new Date(t); y.setDate(t.getDate() - 1);
  if (d.toDateString() === t.toDateString()) return "Today";
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { day: "numeric", month: "short" });
};

function Panel({ title, children }) {
  return (
    <div className="absolute inset-0 z-20 flex flex-col bg-[#f7f7f5]">
      <div className="shrink-0 bg-white px-5 pb-3 pt-3"><h2 className="text-[22px] font-black">{title}</h2></div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-3">{children}</div>
    </div>
  );
}

/* ---------- order history ---------- */
export function OrdersTab({ history }) {
  const [open, setOpen] = useState(null);
  const groups = useMemo(() => {
    const g = [];
    for (const j of history) {
      const d = day(j.deliveredAt);
      if (!g.length || g[g.length - 1].d !== d) g.push({ d, jobs: [] });
      g[g.length - 1].jobs.push(j);
    }
    return g;
  }, [history]);

  return (
    <Panel title="Orders">
      {!history.length && <Empty icon={Package} text="No deliveries yet. Go on duty from Home to get your first order." />}
      {groups.map((g) => (
        <div key={g.d} className="mb-4">
          <Label className="mb-2 px-1">{g.d.toUpperCase()}</Label>
          <div className="space-y-2">
            {g.jobs.map((j) => (
              <div key={j.jobId} className="overflow-hidden rounded-2xl bg-white shadow-sm">
                <button onClick={() => setOpen(open === j.jobId ? null : j.jobId)} className="flex w-full items-center gap-3 p-3.5 text-left">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-[#e6f4ec] text-success"><Package className="size-[18px]" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{j.pickup.shopName} → {j.drop.name}</p>
                    <p className="text-xs text-[#6b6a63]">#{j.code} · {time(j.deliveredAt)} · Delivered</p>
                  </div>
                  <span className="font-black">{rs(j.payout?.total)}</span>
                  <ChevronDown className={cn("size-4 text-[#9a988f] transition-transform", open === j.jobId && "rotate-180")} />
                </button>
                {open === j.jobId && (
                  <div className="slide-up space-y-2.5 border-t border-[#efeeea] px-4 py-3 text-[13px]">
                    <p className="flex gap-2"><Store className="mt-0.5 size-4 shrink-0 text-[#b08a00]" /><span><b>{j.pickup.shopName}</b><br /><span className="text-[#6b6a63]">{j.pickup.address}</span></span></p>
                    <p className="flex gap-2"><MapPin className="mt-0.5 size-4 shrink-0 text-success" /><span><b>{j.drop.name}</b><br /><span className="text-[#6b6a63]">{j.drop.address}</span></span></p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {(j.items || []).map((it, i) => <span key={i} className="rounded-full bg-[#f1f1ef] px-2.5 py-1 text-xs font-semibold">{it.name}{it.strength ? ` ${it.strength}` : ""} × {it.quantity ?? 1}</span>)}
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                      <Mini icon={Route} v={`${(j.payout?.km ?? 0).toFixed(1)} km`} k="Distance" />
                      <Mini icon={Timer} v={plural(j.tripMins ?? 1, "min")} k="Trip time" />
                      <Mini icon={Wallet} v={`${rs(j.payout?.base)} + ${rs(j.payout?.bonus)}`} k="Fare + bonus" />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
    </Panel>
  );
}

function Mini({ icon: Icon, k, v }) {
  return (
    <div className="rounded-xl bg-[#f7f7f5] p-2">
      <Icon className="mx-auto size-4 text-[#6b6a63]" />
      <p className="mt-1 text-[13px] font-bold">{v}</p>
      <p className="text-[10px] text-[#6b6a63]">{k}</p>
    </div>
  );
}

function Empty({ icon: Icon, text }) {
  return (
    <div className="mt-10 flex flex-col items-center px-8 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-white shadow-sm"><Icon className="size-6 text-[#9a988f]" /></span>
      <p className="mt-3 text-sm text-[#6b6a63]">{text}</p>
    </div>
  );
}

/* ---------- earnings: today + last 7 days ---------- */
export function EarningsTab({ today, history }) {
  const week = useMemo(() => {
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const jobs = history.filter((j) => j.deliveredAt?.slice(0, 10) === key);
      days.push({ key, label: d.toLocaleDateString([], { weekday: "narrow" }), amount: jobs.reduce((s, j) => s + (j.payout?.total || 0), 0), today: i === 0 });
    }
    return days;
  }, [history]);
  const max = Math.max(100, ...week.map((d) => d.amount));
  const weekTotal = week.reduce((s, d) => s + d.amount, 0);
  const base = today.jobs.reduce((s, j) => s + (j.payout?.base || 0), 0);
  const bonus = today.jobs.reduce((s, j) => s + (j.payout?.bonus || 0), 0);
  const km = today.jobs.reduce((s, j) => s + (j.payout?.km || 0), 0);

  return (
    <Panel title="Earnings">
      <div className="rounded-3xl bg-[#141414] p-5 text-white">
        <Label className="text-white/55">TODAY</Label>
        <p className="mt-1 text-[40px] font-black leading-none text-brand-yellow" data-testid="today-earnings">{rs(today.earnings)}</p>
        <p className="mt-1 text-xs text-white/60">{plural(today.trips, "delivery")} · {km.toFixed(1)} km · {today.onTime}% on time</p>
        <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-2xl bg-white/10 p-3"><p className="text-white/55 text-xs">Trip fares</p><p className="font-black">{rs(base)}</p></div>
          <div className="rounded-2xl bg-white/10 p-3"><p className="text-white/55 text-xs">Priority bonus</p><p className="font-black">{rs(bonus)}</p></div>
        </div>
      </div>

      <div className="mt-3 rounded-3xl bg-white p-5 shadow-sm">
        <div className="flex items-baseline justify-between">
          <Label>LAST 7 DAYS</Label>
          <p className="text-sm font-black">{rs(weekTotal)}</p>
        </div>
        <div className="mt-4 flex h-32 items-end gap-2">
          {week.map((d) => (
            <div key={d.key} className="flex flex-1 flex-col items-center gap-1.5">
              <span className="text-[10px] font-bold text-[#6b6a63]">{d.amount ? rs(d.amount) : ""}</span>
              <div className={cn("w-full rounded-lg transition-all", d.today ? "bg-brand-yellow" : "bg-[#e9e8e3]")} style={{ height: `${Math.max(4, (d.amount / max) * 88)}px` }} />
              <span className={cn("text-[11px] font-semibold", d.today ? "text-[#141414]" : "text-[#9a988f]")}>{d.label}</span>
            </div>
          ))}
        </div>
      </div>

      <Label className="mb-2 mt-5 px-1">TODAY&apos;S TRIPS</Label>
      {today.jobs.length ? (
        <div className="space-y-2">
          {today.jobs.map((j) => (
            <div key={j.jobId} className="flex items-center gap-3 rounded-2xl bg-white p-3.5 shadow-sm">
              <span className="flex size-10 items-center justify-center rounded-xl bg-[#fff7dc]"><Clock className="size-4" /></span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold">{j.pickup.shopName} → {j.drop.name}</p>
                <p className="text-xs text-[#6b6a63]">{time(j.deliveredAt)} · {plural(j.tripMins ?? 1, "min")}</p>
              </div>
              <span className="font-black">{rs(j.payout?.total)}</span>
            </div>
          ))}
        </div>
      ) : <p className="rounded-2xl bg-white p-4 text-center text-sm text-[#6b6a63]">No trips yet today.</p>}
    </Panel>
  );
}

/* ---------- profile ---------- */
export function ProfileTab({ me, lifetime, onLogout }) {
  return (
    <Panel title="Profile">
      <div className="flex flex-col items-center rounded-3xl bg-white p-6 shadow-sm">
        <span className="flex size-20 items-center justify-center rounded-full bg-brand-yellow text-2xl font-black">{initials(me.name)}</span>
        <p className="mt-3 text-xl font-black">{me.name}</p>
        <p className="text-sm text-[#6b6a63]">medBook Captain · Rx Partner</p>
        <span className={cn("mt-2 rounded-full px-3 py-1 text-xs font-bold", me.online ? "bg-[#e6f4ec] text-success" : "bg-[#f1f1ef] text-[#6b6a63]")}>{me.online ? "On duty" : "Off duty"}</span>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-white p-4 shadow-sm"><p className="text-xs text-[#6b6a63]">Deliveries</p><p className="text-2xl font-black">{lifetime.trips}</p></div>
        <div className="rounded-2xl bg-white p-4 shadow-sm"><p className="text-xs text-[#6b6a63]">Total earned</p><p className="text-2xl font-black">{rs(lifetime.earnings)}</p></div>
      </div>
      <div className="mt-3 divide-y divide-[#efeeea] rounded-2xl bg-white shadow-sm">
        <Line icon={Mail} k="Email" v={me.email} />
        <Line icon={Bike} k="Vehicle" v={me.vehicle} />
      </div>
      <button onClick={onLogout} className="mt-4 flex h-13 w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#e4e4e0] bg-white py-3.5 text-sm font-bold text-red-600" data-testid="logout">
        <LogOut className="size-4" /> Log out
      </button>
    </Panel>
  );
}

function Line({ icon: Icon, k, v }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3.5">
      <Icon className="size-4 text-[#6b6a63]" />
      <span className="text-sm text-[#6b6a63]">{k}</span>
      <span className="ml-auto truncate text-sm font-semibold">{v}</span>
    </div>
  );
}
