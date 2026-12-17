"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Search, Clock, CheckCircle2, XCircle, TimerOff, Bike, Store, MapPin, Loader2, Inbox, Check } from "lucide-react";
import RxHeader from "@/components/RxHeader";
import { api, getToken, clearToken, getSocket, joinRoom } from "@/lib/api";
import { rupees } from "@/lib/catalog";
import { cn } from "@/lib/utils";

const AVAILABLE = ["ACCEPTED", "CONFIRMED", "READY"];
const statusOf = (r) => (r.state === "PENDING" ? "pending" : AVAILABLE.includes(r.state) ? "available" : r.state === "DECLINED" ? "declined" : "missed");
const isToday = (iso) => new Date(iso).toDateString() === new Date().toDateString();
const when = (iso) => `${isToday(iso) ? "Today" : new Date(iso).toLocaleDateString([], { day: "numeric", month: "short" })}, ${new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;

// two-note chime when a new order arrives
function chime() {
  try {
    const C = new (window.AudioContext || window.webkitAudioContext)();
    [660, 990].forEach((f, i) => {
      const o = C.createOscillator(), g = C.createGain(), t = C.currentTime + i * 0.18;
      o.frequency.value = f; o.connect(g); g.connect(C.destination);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      o.start(t); o.stop(t + 0.3);
    });
  } catch {}
}

export default function OwnerOrders() {
  const { shopId } = useParams();
  const router = useRouter();
  const [token, setTok] = useState("");
  const [shop, setShop] = useState(null);
  const [orders, setOrders] = useState(null);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState({});
  const [fresh, setFresh] = useState({});
  const [toast, setToast] = useState("");
  const [now, setNow] = useState(Date.now());
  const toastT = useRef();

  const flash = useCallback((t) => { setToast(t); clearTimeout(toastT.current); toastT.current = setTimeout(() => setToast(""), 3500); }, []);
  const signOut = useCallback(() => { clearToken(shopId); router.replace(`/${shopId}/login`); }, [shopId, router]);

  const load = useCallback(async (t) => {
    try {
      const [s, list] = await Promise.all([api("/api/owner/me", { token: t }), api("/api/owner/requests", { token: t })]);
      setShop(s);
      setOrders(list);
    } catch (e) {
      if (e.status === 401) signOut();
      else flash(e.message);
    }
  }, [signOut, flash]);

  useEffect(() => {
    const t = getToken(shopId);
    if (!t) { router.replace(`/${shopId}/login`); return; }
    setTok(t);
    load(t);
    const s = getSocket();
    joinRoom(`shop:${shopId}`, t);
    const upsert = (r) => setOrders((list) => (list ? [r, ...list.filter((x) => x.requestId !== r.requestId)].sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)) : list));
    const onNew = (r) => {
      upsert(r);
      setFresh((f) => ({ ...f, [r.requestId]: true }));
      chime();
      flash(`New ${r.source === "counter" ? "counter" : "medKit delivery"} order ${r.code || ""} from ${r.patientName}`);
    };
    const onUpdate = (r) => upsert(r);
    const onShop = (x) => setShop((cur) => (x.shopId === shopId ? { ...cur, ...x } : cur));
    s.on("request:new", onNew);
    s.on("request:update", onUpdate);
    s.on("shop:update", onShop);
    s.on("connect", () => load(t));
    const poll = setInterval(() => load(t), 15000);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => { s.off("request:new", onNew); s.off("request:update", onUpdate); s.off("shop:update", onShop); clearInterval(poll); clearInterval(tick); };
  }, [shopId, router, load, flash]);

  async function answer(r, action) {
    setBusy((b) => ({ ...b, [r.requestId]: action }));
    try {
      const out = await api(`/api/owner/requests/${r.requestId}/answer`, { method: "POST", token, body: JSON.stringify({ action }) });
      setOrders((list) => list.map((x) => (x.requestId === out.requestId ? out : x)));
      if (action === "available") flash(r.source === "counter" ? `${r.code} is ready for pickup` : `${r.code} accepted. medKit is booking a rider.`);
      if (action === "unavailable") flash(r.source === "counter" ? `${r.code} marked not available` : `${r.code} passed to the next pharmacy`);
    } catch (e) {
      flash(e.message);
      load(token);
    }
    setBusy((b) => { const n = { ...b }; delete n[r.requestId]; return n; });
  }

  const today = (orders || []).filter((r) => isToday(r.receivedAt));
  const counts = {
    total: today.length,
    pending: today.filter((r) => statusOf(r) === "pending").length,
    available: today.filter((r) => statusOf(r) === "available").length,
  };
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (orders || []).filter((r) => (filter === "all" || statusOf(r) === filter) && (!q || `${r.patientName} ${r.code}`.toLowerCase().includes(q)));
  }, [orders, filter, query]);

  const chip = (active) => cn("rounded-full px-4 py-2 text-xs font-medium transition-colors", active ? "bg-rx-primary text-white" : "border border-rx-line bg-rx-card text-rx-muted hover:bg-rx-low");

  return (
    <div className="flex min-h-screen flex-col">
      <RxHeader shop={shop} shopId={shopId} variant="owner" active="orders" onSignOut={signOut} />

      {toast && <div role="status" className="rx-fade fixed left-1/2 top-20 z-50 -translate-x-1/2 rounded-md bg-rx-ink px-4 py-2.5 text-sm text-white shadow-lg">{toast}</div>}

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-6 py-12">
        <div className="flex flex-col gap-1">
          <h1 className="text-[28px] font-bold leading-9 tracking-[-0.25px]">Customer Orders &amp; Availability Checklist</h1>
          <p className="text-sm text-rx-muted">Review incoming medicine orders and tick each item once confirmed available for the customer.</p>
        </div>

        <section aria-label="Order summary metrics" className="grid grid-cols-1 items-stretch gap-6 md:grid-cols-3">
          <Metric label="Total Orders Today" value={counts.total} />
          <Metric label="Pending Availability Check" value={counts.pending} cls="text-rx-warning" testId="metric-pending" />
          <Metric label="Available to Customer" value={counts.available} cls="text-rx-success" testId="metric-available" />
        </section>

        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div role="group" aria-label="Filter orders by status" className="flex flex-wrap items-center gap-2">
            <button onClick={() => setFilter("all")} className={chip(filter === "all")}>All Orders ({orders?.length ?? 0})</button>
            <button onClick={() => setFilter("pending")} className={chip(filter === "pending")}>Pending Check</button>
            <button onClick={() => setFilter("available")} className={chip(filter === "available")}>Available to Customer</button>
          </div>
          <div className="relative w-full md:w-80">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-rx-muted" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} type="search" aria-label="Search orders" placeholder="Search customer or order ID..."
              className="w-full rounded-md border border-rx-line bg-rx-card py-2 pl-10 pr-4 text-sm outline-none focus:border-rx-primary focus:ring-2 focus:ring-rx-primary/20" />
          </div>
        </div>

        <section aria-label="Customer order list" className="flex flex-col gap-4" data-testid="orders">
          {orders === null ? (
            <div className="flex justify-center py-16"><Loader2 className="size-6 animate-spin text-rx-muted" /></div>
          ) : shown.length ? (
            shown.map((r) => <OrderCard key={r.requestId} r={r} shop={shop} now={now} busy={busy[r.requestId]} fresh={fresh[r.requestId]} onAnswer={answer} />)
          ) : (
            <div className="flex flex-col items-center gap-3 rounded-md border border-rx-line bg-rx-card p-12 text-center">
              <Inbox className="size-9 text-rx-muted" />
              <h2 className="text-lg font-semibold">{orders.length ? "No orders match" : "No orders yet"}</h2>
              <p className="max-w-md text-sm text-rx-muted">{orders.length ? "Try another filter or search." : "New medKit delivery orders and counter requests from your catalogue appear here instantly, with a sound."}</p>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

function Metric({ label, value, cls, testId }) {
  return (
    <article className="flex h-full flex-col justify-between gap-2 rounded-md border border-rx-line bg-rx-card p-6">
      <p className="text-sm font-medium text-rx-muted">{label}</p>
      <p className={cn("text-[40px] font-bold leading-[48px] tabular-nums", cls)} data-testid={testId}>{value}</p>
    </article>
  );
}

const BADGE = {
  pending: { cls: "bg-rx-warning-bg text-rx-warning-ink", Icon: Clock, text: "Pending Check" },
  available: { cls: "bg-rx-success-bg text-rx-success-ink", Icon: CheckCircle2, text: "Available to Customer" },
  declined: { cls: "bg-rx-error-bg text-rx-error-ink", Icon: XCircle, text: "Not Available" },
  missed: { cls: "bg-rx-high text-rx-muted", Icon: TimerOff, text: "Missed" },
};

function OrderCard({ r, shop, now, busy, fresh, onAnswer }) {
  const st = statusOf(r);
  const b = BADGE[st];
  const medkit = r.source !== "counter";
  const left = medkit && st === "pending" && r.expiresAt ? Math.max(0, Math.ceil((r.expiresAt - now) / 1000)) : null;
  const short = (it) => (shop?.inventory?.[it.catalogId] ?? 0) < (it.quantity || 1);
  const missing = st === "pending" ? r.items.filter((it) => !it.catalogId || short(it)) : [];
  const checked = st === "available";
  // medKit orders can't be unticked once the customer has been told
  const canToggle = !busy && ((st === "pending" && !missing.length && left !== 0) || (st === "available" && !medkit));

  return (
    <article data-testid="order-card" data-code={r.code} data-status={st} className={cn("flex flex-col gap-4 rounded-md border border-rx-line bg-rx-card p-6", fresh && st === "pending" && "rx-new")}>
      <div className="flex flex-col justify-between gap-3 border-b border-rx-container pb-4 md:flex-row md:items-center">
        <div className="flex flex-wrap items-center gap-3">
          <span className="rounded bg-rx-variant px-2.5 py-1 font-mono text-[13px] font-medium text-rx-primary tabular-nums">{r.code || "ORD"}</span>
          <h2 className="text-lg font-semibold">{r.patientName || "Customer"}</h2>
          <span className="text-xs text-rx-muted tabular-nums">{r.phone ? `${r.phone} • ` : ""}{when(r.receivedAt)}</span>
          <span className="inline-flex items-center gap-1 rounded-full border border-rx-line px-2 py-0.5 text-[11px] font-medium text-rx-muted">
            {medkit ? <><Bike className="size-3" /> medKit delivery</> : <><Store className="size-3" /> Counter pickup</>}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {left !== null && left > 0 && (
            <span className={cn("rounded-full px-2.5 py-1 font-mono text-xs font-medium tabular-nums", left <= 15 ? "bg-rx-error-bg text-rx-error-ink" : "bg-rx-low text-rx-muted")} title="Answer before the timer ends, or medKit asks the next pharmacy">
              0:{String(left).padStart(2, "0")}
            </span>
          )}
          <span role="status" className={cn("inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium", b.cls)}>
            <b.Icon className="size-3.5" /> {st === "available" && medkit ? "Accepted · rider booking" : st === "missed" && medkit ? "Missed · sent to next pharmacy" : b.text}
          </span>
        </div>
      </div>

      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div className="flex flex-col gap-2">
          <ul className="flex flex-col gap-1.5">
            {r.items.map((it, i) => (
              <li key={i} className="text-sm">
                • {it.name} {it.strength || ""} <span className="text-rx-muted tabular-nums">(Qty: {it.quantity || 1}{it.pack ? ` × ${it.pack}` : ""})</span>
                {st === "pending" && (!it.catalogId ? <span className="ml-2 text-xs font-medium text-rx-error">Not in catalogue</span>
                  : short(it) ? <span className="ml-2 text-xs font-medium text-rx-error">{(shop?.inventory?.[it.catalogId] ?? 0) === 0 ? "Out of stock" : `Only ${shop.inventory[it.catalogId]} in stock`}</span> : null)}
              </li>
            ))}
          </ul>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-rx-muted">
            {r.total > 0 && <span className="font-medium text-rx-ink">Total {rupees(r.total)}</span>}
            {medkit && r.address && <span className="inline-flex items-center gap-1"><MapPin className="size-3" /> Deliver to {r.address}{r.distanceKm != null ? ` · ${r.distanceKm} km` : ""}</span>}
          </p>
        </div>

        <div className="flex shrink-0 flex-col items-stretch gap-1.5 md:items-end">
          <label data-testid="tick" className={cn("inline-flex items-center gap-3 rounded-md border px-4 py-2.5 transition-colors",
            checked ? "border-rx-success bg-rx-success-bg" : "border-rx-line bg-rx-low", canToggle ? "cursor-pointer hover:bg-rx-container" : "cursor-not-allowed opacity-70", checked && canToggle && "hover:bg-rx-success-bg")}>
            <span className={cn("flex size-5 items-center justify-center rounded-sm border-2", checked ? "border-rx-success bg-rx-success text-white" : "border-[#707974] bg-white")}>
              {busy === "available" || busy === "undo" ? <Loader2 className="size-3 animate-spin text-rx-muted" /> : checked ? <Check className="size-3.5" strokeWidth={3} /> : null}
            </span>
            <input type="checkbox" className="sr-only" checked={checked} disabled={!canToggle} onChange={() => onAnswer(r, checked ? "undo" : "available")} aria-label={`Med available to customer for ${r.code}`} />
            <span className={cn("text-sm font-medium", checked ? "text-rx-success-ink" : "text-rx-ink")}>Med available to customer</span>
          </label>
          {st === "pending" && (
            <button onClick={() => onAnswer(r, "unavailable")} disabled={!!busy} data-testid="not-available" className="text-xs font-medium text-rx-error hover:underline disabled:opacity-50">
              {busy === "unavailable" ? "Sending…" : missing.length ? "Not available · tell the customer" : "Not available"}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
