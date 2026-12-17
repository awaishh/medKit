"use client";
import { useEffect, useMemo, useState } from "react";
import { api, getSocket, joinRoom } from "@/lib/api";

const STATE = {
  ACCEPTED: { label: "Accepted · waiting for confirmation", tone: "ok" },
  CONFIRMED: { label: "Confirmed · pack it, rider is on the way", tone: "ok" },
  DECLINED: { label: "Declined · sent to next store", tone: "muted" },
  EXPIRED: { label: "Missed · sent to next store", tone: "muted" },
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

  return (
    <div className="store">
      <header className="sbar">
        <a href="/" className="slogo"><img src="/logo.svg" alt="" /><span>med<b>Shop</b></span></a>
        <div className="sloc">
          <div className="seta">Delivery in {shop.prepMins + 10} minutes</div>
          <div className="saddr">{shop.name} · {shop.address}</div>
        </div>
        <div className="ssearch">
          <span>⌕</span>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder='Search "paracetamol", "thyroid", "cough syrup"…' />
        </div>
        <label className="sauto" title="Reply automatically from stock">
          <input type="checkbox" checked={!!shop.autoMode} onChange={toggleAuto} />
          <span className="track"><span /></span> Auto-accept
        </label>
        <span className={`slive ${online ? "on" : ""}`}>{online ? "● Store online" : "○ Offline"}</span>
      </header>

      <div className="sbody">
        <main className="scatalog">
          <div className="sstats">
            <div><b>{catalog.length}</b> products</div>
            <div><b>{catalog.length - outCount}</b> in stock</div>
            <div className={outCount ? "warn" : ""}><b>{outCount}</b> out of stock</div>
          </div>
          <div className="scats">
            {cats.map((c) => <button key={c} className={c === cat ? "on" : ""} onClick={() => setCat(c)}>{c}</button>)}
          </div>
          <div className="sgrid">
            {items.map((c) => {
              const qty = inv[c.id] ?? 0;
              return (
                <div key={c.id} className={`pcard ${qty ? "" : "oos"}`}>
                  <div className="pimg">
                    <img src={c.imageUrl} alt={`${c.brand} ${c.strength}`} />
                    {!qty && <span className="oosbadge">Out of stock</span>}
                  </div>
                  <div className="ptime">⏱ {shop.prepMins + 10} MINS</div>
                  <div className="pname">{c.brand} {c.strength}</div>
                  <div className="ppack">{c.pack}</div>
                  <div className="prow">
                    <div className="pprice">₹{c.price}</div>
                    {qty ? (
                      <div className="stepper">
                        <button onClick={() => setStock(c.id, qty - 1)}>−</button>
                        <span>{qty}</span>
                        <button onClick={() => setStock(c.id, qty + 1)}>+</button>
                      </div>
                    ) : (
                      <button className="addbtn" onClick={() => setStock(c.id, 10)}>RESTOCK</button>
                    )}
                  </div>
                </div>
              );
            })}
            {items.length === 0 && <div className="sempty">No products match “{query}”.</div>}
          </div>
        </main>

        <aside className="sorders">
          <div className="sohead">
            <h2>Live orders</h2>
            {pending.length > 0 && <span className="sobadge">{pending.length} new</span>}
          </div>
          {error && <div className="serr">{error}</div>}
          {reqs.length === 0 && (
            <div className="soempty">
              <div className="bag">🛍️</div>
              No orders yet.<br />New orders from medKit appear here instantly.
            </div>
          )}
          {reqs.map((r) => {
            const left = Math.max(0, (r.expiresAt || 0) - now);
            const live = r.state === "PENDING" && left > 0;
            const pct = Math.min(100, (left / ((r.timeoutSec || 60) * 1000)) * 100);
            const st = STATE[r.state] || STATE.EXPIRED;
            return (
              <div key={r.requestId} className={`ocard ${live ? "live" : ""}`}>
                <div className="otop">
                  <span className="oid">#{r.orderId.replace("ord_", "").toUpperCase()}</span>
                  {live ? <span className="otimer">{Math.ceil(left / 1000)}s</span> : <span className={`ostate ${st.tone}`}>{st.label}</span>}
                </div>
                {live && <div className="obar"><div style={{ width: `${pct}%` }} /></div>}
                <div className="ocust">
                  {r.patientName} · {r.distanceKm != null ? `${r.distanceKm} km away` : r.address}
                  {r.customerLocation && <> · <a href={mapsLink(shop, r.customerLocation)} target="_blank" rel="noreferrer">Route</a></>}
                </div>
                {r.items.map((it) => (
                  <div key={it.medicineId} className="oitem">
                    {it.imageUrl ? <img src={it.imageUrl} alt="" /> : <div className="noimg">💊</div>}
                    <div className="grow">
                      <div className="oname">{it.name} {it.strength}</div>
                      <div className={`ostock ${inv[it.catalogId] ? "" : "zero"}`}>
                        {it.catalogId ? (inv[it.catalogId] ? `${inv[it.catalogId]} in stock` : "Out of stock") : "Not in catalogue"} · qty {it.quantity}
                      </div>
                    </div>
                    {it.price != null && <b>₹{it.price * it.quantity}</b>}
                  </div>
                ))}
                {r.total > 0 && <div className="ototal"><span>Bill total · Cash on delivery</span><b>₹{r.total}</b></div>}
                {live && (
                  <div className="oactions">
                    <button className="accept" disabled={busy === r.requestId} onClick={() => respond(r, true, true)}>Accept order</button>
                    <div className="decline">
                      <button disabled={busy === r.requestId} onClick={() => respond(r, false, true)}>Out of stock</button>
                      <button disabled={busy === r.requestId} onClick={() => respond(r, true, false)}>Can't deliver</button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </aside>
      </div>
    </div>
  );
}
