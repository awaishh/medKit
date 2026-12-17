"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Search, Timer, Store, Package, PackageX, Boxes, Minus, Plus, ShoppingBag, MapPin, Route, Check, X, Truck, Wifi, WifiOff, Pill } from "lucide-react";
import { api, getSocket, joinRoom } from "@/lib/api";
import Logo from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

const STATE = {
  ACCEPTED: { label: "Accepted · waiting for confirmation", tone: "text-primary" },
  CONFIRMED: { label: "Confirmed · pack it, rider is coming", tone: "text-primary" },
  DECLINED: { label: "Declined · sent to next store", tone: "text-muted-foreground" },
  EXPIRED: { label: "Missed · sent to next store", tone: "text-muted-foreground" },
};
const mapsLink = (from, to) => `https://www.google.com/maps/dir/?api=1&origin=${from.lat},${from.lng}&destination=${to.lat},${to.lng}`;

export default function ShopApp({ initialShop, catalog }) {
  const [shop, setShop] = useState(initialShop);
  const [reqs, setReqs] = useState([]);
  const [now, setNow] = useState(Date.now());
  const [online, setOnline] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("All");

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    api(`/api/shops/${shop.shopId}/requests`).then(setReqs).catch(() => {});
    const s = getSocket();
    joinRoom(`shop:${shop.shopId}`);
    const mine = (r) => r?.shopId === shop.shopId;
    const upsert = (r) => mine(r) && setReqs((l) => [r, ...l.filter((x) => x.requestId !== r.requestId)].slice(0, 8));
    const onShop = (sh) => sh?.shopId === shop.shopId && setShop(sh);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    setOnline(s.connected);
    s.on("request:new", upsert);
    s.on("request:update", upsert);
    s.on("shop:update", onShop);
    s.on("connect", on);
    s.on("disconnect", off);
    return () => {
      s.off("request:new", upsert);
      s.off("request:update", upsert);
      s.off("shop:update", onShop);
      s.off("connect", on);
      s.off("disconnect", off);
    };
  }, [shop.shopId]);

  async function respond(r, inStock, canDeliver) {
    setBusy(r.requestId);
    setError("");
    try {
      const u = await api(`/api/requests/${r.requestId}/respond`, { method: "POST", body: JSON.stringify({ inStock, canDeliver }) });
      setReqs((l) => l.map((x) => (x.requestId === u.requestId ? u : x)));
    } catch (e) {
      setError(e.message);
    }
    setBusy("");
  }
  const toggleAuto = async () => {
    const u = await api(`/api/shops/${shop.shopId}`, { method: "PATCH", body: JSON.stringify({ autoMode: !shop.autoMode }) }).catch((e) => setError(e.message));
    if (u) setShop(u);
  };
  const setStock = async (catalogId, qty) => {
    const u = await api(`/api/shops/${shop.shopId}/stock`, { method: "PATCH", body: JSON.stringify({ catalogId, qty }) }).catch((e) => setError(e.message));
    if (u) setShop(u);
  };

  const inv = shop.inventory || {};
  const cats = useMemo(() => ["All", ...new Set(catalog.map((c) => c.category))], [catalog]);
  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog.filter((c) => (cat === "All" || c.category === cat) && (!q || `${c.brand} ${c.generic} ${c.category}`.toLowerCase().includes(q)));
  }, [catalog, query, cat]);
  const pending = reqs.filter((r) => r.state === "PENDING" && r.expiresAt > now);
  const outCount = catalog.filter((c) => !(inv[c.id] > 0)).length;
  const eta = shop.prepMins + 10;

  return (
    <div className="min-h-screen">
      {/* header */}
      <header className="sticky top-0 z-30 border-b bg-brand-yellow">
        <div className="flex flex-wrap items-center gap-4 px-6 py-3">
          <Link href="/"><Logo /></Link>
          <div className="hidden min-w-0 border-l border-black/10 pl-4 md:block">
            <div className="flex items-center gap-1.5 font-bold"><Timer className="size-4" /> Delivery in {eta} minutes</div>
            <div className="max-w-72 truncate text-sm text-black/60">{shop.name} · {shop.address}</div>
          </div>
          <div className="relative min-w-64 flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder='Search "paracetamol", "thyroid", "cough syrup"…' className="h-11 rounded-xl border-black/10 bg-white pl-10" />
          </div>
          <label className="flex items-center gap-2 rounded-xl bg-white/60 px-3 py-2 text-sm font-semibold">
            <Switch checked={!!shop.autoMode} onCheckedChange={toggleAuto} /> Auto-accept
          </label>
          <Badge className={cn("h-8 gap-1.5 rounded-full px-3", online ? "bg-primary text-white" : "bg-black/20 text-black")}>
            {online ? <Wifi className="size-3.5" /> : <WifiOff className="size-3.5" />} {online ? "Store online" : "Offline"}
          </Badge>
        </div>
      </header>

      <div className="grid gap-6 p-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        {/* catalogue */}
        <main className="min-w-0">
          <div className="mb-4 grid gap-3 sm:grid-cols-3">
            <Stat icon={Boxes} label="Products" value={catalog.length} />
            <Stat icon={Package} label="In stock" value={catalog.length - outCount} tone="text-primary" />
            <Stat icon={PackageX} label="Out of stock" value={outCount} tone={outCount ? "text-destructive" : ""} />
          </div>
          <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
            {cats.map((c) => (
              <button key={c} onClick={() => setCat(c)}
                className={cn("whitespace-nowrap rounded-full border px-4 py-1.5 text-sm font-semibold transition",
                  c === cat ? "border-primary bg-secondary text-secondary-foreground" : "bg-card text-muted-foreground hover:text-foreground")}>
                {c}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-4">
            {items.map((c) => {
              const qty = inv[c.id] ?? 0;
              return (
                <Card key={c.id} className="group gap-0 rounded-2xl p-3 transition hover:-translate-y-0.5 hover:shadow-lg">
                  <div className="relative overflow-hidden rounded-xl bg-muted">
                    <img src={c.imageUrl} alt={`${c.brand} ${c.strength}`} className={cn("aspect-[300/280] w-full object-contain transition group-hover:scale-105", !qty && "opacity-40 grayscale")} />
                    {!qty && <Badge className="absolute left-2 top-2 bg-destructive text-white shadow">Out of stock</Badge>}
                  </div>
                  <Badge variant="secondary" className="mt-3 w-fit gap-1 rounded-md px-1.5 text-[10px] font-bold uppercase"><Timer className="size-3" /> {eta} mins</Badge>
                  <div className="mt-1.5 line-clamp-2 min-h-10 text-sm font-bold leading-tight">{c.brand} {c.strength}</div>
                  <div className="text-xs text-muted-foreground">{c.pack}</div>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="font-bold">₹{c.price}</span>
                    {qty ? (
                      <div className="flex items-center overflow-hidden rounded-lg bg-primary text-white">
                        <button className="px-2 py-1.5 hover:bg-black/10" onClick={() => setStock(c.id, qty - 1)}><Minus className="size-3.5" /></button>
                        <span className="min-w-6 text-center text-sm font-bold">{qty}</span>
                        <button className="px-2 py-1.5 hover:bg-black/10" onClick={() => setStock(c.id, qty + 1)}><Plus className="size-3.5" /></button>
                      </div>
                    ) : (
                      <Button size="sm" variant="outline" className="h-8 border-primary font-bold text-primary hover:bg-secondary" onClick={() => setStock(c.id, 10)}>Restock</Button>
                    )}
                  </div>
                </Card>
              );
            })}
            {items.length === 0 && <p className="text-muted-foreground">No products match “{query}”.</p>}
          </div>
        </main>

        {/* live orders */}
        <aside className="xl:sticky xl:top-24 xl:max-h-[calc(100vh-7rem)] xl:overflow-y-auto">
          <Card className="gap-0 rounded-3xl py-0">
            <div className="flex items-center justify-between border-b px-5 py-4">
              <h2 className="flex items-center gap-2 text-lg font-bold"><ShoppingBag className="size-5 text-primary" /> Live orders</h2>
              {pending.length > 0 && <Badge variant="destructive" className="animate-pulse">{pending.length} new</Badge>}
            </div>
            <CardContent className="space-y-4 p-4">
              {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
              {reqs.length === 0 && (
                <div className="flex flex-col items-center py-12 text-center text-muted-foreground">
                  <span className="mb-3 flex size-14 items-center justify-center rounded-2xl bg-secondary text-primary"><Store className="size-7" /></span>
                  <div className="font-semibold text-foreground">No orders yet</div>
                  New orders from medKit appear here instantly.
                </div>
              )}
              {reqs.map((r) => {
                const left = Math.max(0, (r.expiresAt || 0) - now);
                const live = r.state === "PENDING" && left > 0;
                const pct = Math.min(100, (left / ((r.timeoutSec || 60) * 1000)) * 100);
                const st = STATE[r.state] || STATE.EXPIRED;
                return (
                  <div key={r.requestId} data-live={live ? "1" : undefined} data-state={r.state} className={cn("rounded-2xl border p-4 transition", live ? "live-ring border-primary bg-secondary/30" : "bg-card")}>
                    <div className="flex items-center justify-between">
                      <span className="font-bold tracking-wide">#{r.orderId.replace("ord_", "").toUpperCase()}</span>
                      {live ? <Badge className="bg-foreground text-brand-yellow">{Math.ceil(left / 1000)}s</Badge> : <span className={cn("text-xs font-semibold", st.tone)}>{st.label}</span>}
                    </div>
                    {live && <Progress value={pct} className="mt-3 h-1.5" />}
                    <div className="mt-2 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
                      <MapPin className="size-3.5" /> {r.patientName} · {r.distanceKm != null ? `${r.distanceKm} km away` : r.address}
                      {r.customerLocation && <a href={mapsLink(shop, r.customerLocation)} target="_blank" rel="noreferrer" className="flex items-center gap-1 font-semibold text-primary hover:underline"><Route className="size-3.5" />Route</a>}
                    </div>
                    <div className="mt-3 divide-y rounded-xl border bg-card">
                      {r.items.map((it) => (
                        <div key={it.medicineId} className="flex items-center gap-3 p-2.5">
                          {it.imageUrl ? <img src={it.imageUrl} alt="" className="size-11 rounded-lg bg-muted object-contain" /> : <span className="flex size-11 items-center justify-center rounded-lg bg-muted"><Pill className="size-4" /></span>}
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-semibold">{it.name} {it.strength}</div>
                            <div className={cn("text-xs font-semibold", inv[it.catalogId] ? "text-primary" : "text-destructive")}>
                              {it.catalogId ? (inv[it.catalogId] ? `${inv[it.catalogId]} in stock` : "Out of stock") : "Not in catalogue"} · qty {it.quantity}
                            </div>
                          </div>
                          {it.price != null && <b>₹{it.price * it.quantity}</b>}
                        </div>
                      ))}
                      {r.total > 0 && <div className="flex justify-between bg-muted/50 p-2.5 text-sm"><span className="text-muted-foreground">Bill · cash on delivery</span><b>₹{r.total}</b></div>}
                    </div>
                    {live && (
                      <div className="mt-3 space-y-2">
                        <Button className="h-11 w-full rounded-xl text-base font-bold" disabled={busy === r.requestId} onClick={() => respond(r, true, true)}>
                          <Check className="size-4" /> Accept order
                        </Button>
                        <div className="grid grid-cols-2 gap-2">
                          <Button variant="outline" className="rounded-xl" disabled={busy === r.requestId} onClick={() => respond(r, false, true)}><X className="size-4" /> Out of stock</Button>
                          <Button variant="outline" className="rounded-xl" disabled={busy === r.requestId} onClick={() => respond(r, true, false)}><Truck className="size-4" /> Can't deliver</Button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value, tone }) {
  return (
    <Card className="flex-row items-center gap-3 rounded-2xl px-4 py-3">
      <span className="flex size-10 items-center justify-center rounded-xl bg-muted"><Icon className="size-5 text-muted-foreground" /></span>
      <div>
        <div className={cn("text-xl font-bold", tone)}>{value}</div>
        <div className="text-xs text-muted-foreground">{label}</div>
      </div>
    </Card>
  );
}
