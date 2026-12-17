"use client";
import { useEffect, useMemo, useState } from "react";
import { api, getSocket, joinRoom } from "@/lib/api";

const STATE_LABEL = {
  ACCEPTED: "✅ You accepted. Waiting for medKit to confirm…",
  CONFIRMED: "✅ Confirmed! Pack it: a medBook rider is coming",
  DECLINED: "❌ Declined. Passed to the next shop",
  EXPIRED: "⌛ Time over. Passed to the next shop",
};

const mapsLink = (from, to) =>
  `https://www.google.com/maps/dir/?api=1&origin=${from.lat},${from.lng}&destination=${to.lat},${to.lng}`;

export default function ShopPanel({ initialShop, catalog = [], showCatalog = false }) {
  const [shop, setShop] = useState(initialShop);
  const [reqs, setReqs] = useState([]);
  const [now, setNow] = useState(Date.now());
  const [online, setOnline] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [tab, setTab] = useState("orders");
  const [query, setQuery] = useState("");

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    api(`/api/shops/${shop.shopId}/requests`).then(setReqs).catch(() => {});
    const s = getSocket();
    joinRoom(`shop:${shop.shopId}`);
    const mine = (r) => r?.shopId === shop.shopId;
    const upsert = (r) => {
      if (!mine(r)) return;
      setReqs((list) => [r, ...list.filter((x) => x.requestId !== r.requestId)].slice(0, 8));
      if (r.state === "PENDING") setTab("orders");
    };
    const onShop = (sh) => sh?.shopId === shop.shopId && setShop(sh);
    const onConn = () => setOnline(true);
    const onDisc = () => setOnline(false);
    setOnline(s.connected);
    s.on("request:new", upsert);
    s.on("request:update", upsert);
    s.on("shop:update", onShop);
    s.on("connect", onConn);
    s.on("disconnect", onDisc);
    return () => {
      s.off("request:new", upsert);
      s.off("request:update", upsert);
      s.off("shop:update", onShop);
      s.off("connect", onConn);
      s.off("disconnect", onDisc);
    };
  }, [shop.shopId]);

  async function respond(r, inStock, canDeliver) {
    setBusy(r.requestId);
    setError("");
    try {
      const updated = await api(`/api/requests/${r.requestId}/respond`, { method: "POST", body: JSON.stringify({ inStock, canDeliver }) });
      setReqs((list) => list.map((x) => (x.requestId === updated.requestId ? updated : x)));
    } catch (e) {
      setError(e.message);
    }
    setBusy("");
  }

  async function toggleAuto() {
    const updated = await api(`/api/shops/${shop.shopId}`, { method: "PATCH", body: JSON.stringify({ autoMode: !shop.autoMode }) }).catch((e) => setError(e.message));
    if (updated) setShop(updated);
  }

  async function setStock(catalogId, qty) {
    const updated = await api(`/api/shops/${shop.shopId}/stock`, { method: "PATCH", body: JSON.stringify({ catalogId, qty }) }).catch((e) => setError(e.message));
    if (updated) setShop(updated);
  }

  const pendingCount = reqs.filter((r) => r.state === "PENDING" && r.expiresAt > now).length;
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? catalog.filter((c) => `${c.brand} ${c.generic} ${c.category}`.toLowerCase().includes(q)) : catalog;
  }, [catalog, query]);
  const inv = shop.inventory || {};

  return (
    <div className={`panel ${showCatalog ? "wide" : ""}`}>
      <div className="panel-head">
        <div className="rank">#{shop.priority}</div>
        <div className="grow">
          <div className="title">{shop.name}</div>
          <div className="muted">📍 {shop.address}</div>
        </div>
        <span className={`dot ${online ? "on" : ""}`} title={online ? "Online" : "Offline"} />
      </div>

      <div className="toolbar">
        <div className="tabs">
          <button className={tab === "orders" ? "on" : ""} onClick={() => setTab("orders")}>
            Orders {pendingCount > 0 && <span className="count">{pendingCount}</span>}
          </button>
          <button className={tab === "stock" ? "on" : ""} onClick={() => setTab("stock")}>Medicines ({catalog.length})</button>
        </div>
        <label className="toggle">
          <input type="checkbox" checked={!!shop.autoMode} onChange={toggleAuto} /> Auto-reply
        </label>
      </div>

      {error && <div className="error">⚠️ {error}</div>}

      {tab === "orders" && (
        <>
          {reqs.length === 0 && <div className="empty">Waiting for orders…</div>}
          {reqs.map((r) => {
            const left = Math.max(0, (r.expiresAt || 0) - now);
            const pending = r.state === "PENDING" && left > 0;
            const pct = Math.min(100, (left / ((r.timeoutSec || 60) * 1000)) * 100);
            return (
              <div key={r.requestId} className={`req ${pending ? "pending" : r.state === "PENDING" ? "EXPIRED" : r.state}`}>
                <div className="req-top">
                  <b>{pending ? "🔔 New order request" : "Order request"}</b>
                  <span className="muted">{r.orderId}</span>
                </div>
                <div className="muted">
                  👵 {r.patientName} · {r.distanceKm != null ? `${r.distanceKm} km away` : r.address}
                  {r.customerLocation && (
                    <> · <a href={mapsLink(shop, r.customerLocation)} target="_blank" rel="noreferrer">route</a></>
                  )}
                </div>
                <div className="items">
                  {r.items.map((it) => (
                    <div key={it.medicineId} className="item">
                      {it.imageUrl ? <img src={it.imageUrl} alt={it.name} /> : <div className="noimg">💊</div>}
                      <div className="grow">
                        <b>{it.name} {it.strength}</b>
                        <div className="muted">× {it.quantity} {it.pack ? `(${it.pack})` : ""}</div>
                        <div className={`stockline ${inv[it.catalogId] ? "" : "zero"}`}>
                          {it.catalogId ? `In your stock: ${inv[it.catalogId] ?? 0}` : "Not in catalogue"}
                        </div>
                      </div>
                      {it.price != null && <div className="price">₹{it.price * it.quantity}</div>}
                    </div>
                  ))}
                  {r.total > 0 && <div className="total">Total ₹{r.total} · cash on delivery</div>}
                </div>
                {pending ? (
                  <>
                    <div className="timer"><div className="fill" style={{ width: `${pct}%` }} /></div>
                    <div className="timer-text">{Math.ceil(left / 1000)} s left to respond</div>
                    <div className="actions">
                      <button className="btn ok" disabled={busy === r.requestId} onClick={() => respond(r, true, true)}>✅ In stock & can deliver</button>
                      <button className="btn" disabled={busy === r.requestId} onClick={() => respond(r, false, true)}>❌ Out of stock</button>
                      <button className="btn" disabled={busy === r.requestId} onClick={() => respond(r, true, false)}>🚫 Can't deliver now</button>
                    </div>
                  </>
                ) : (
                  <div className="state">{STATE_LABEL[r.state] || STATE_LABEL.EXPIRED}{r.answer?.auto ? " (auto)" : ""}</div>
                )}
              </div>
            );
          })}
        </>
      )}

      {tab === "stock" && (
        <>
          <input className="search" placeholder="Search medicines, e.g. thyroid, cough, Dolo…" value={query} onChange={(e) => setQuery(e.target.value)} />
          <div className="catalog">
            {filtered.map((c) => {
              const qty = inv[c.id] ?? 0;
              return (
                <div key={c.id} className={`med ${qty ? "" : "out"}`}>
                  <img src={c.imageUrl} alt={`${c.brand} ${c.strength}`} />
                  <div className="med-name">{c.brand} <span>{c.strength}</span></div>
                  <div className="muted small">{c.generic}</div>
                  <div className="med-row">
                    <span className="tag">{c.category}</span>
                    <b>₹{c.price}</b>
                  </div>
                  <div className="qty">
                    <button onClick={() => setStock(c.id, qty - 1)} disabled={qty === 0}>−</button>
                    <span>{qty ? `${qty} in stock` : "Out of stock"}</span>
                    <button onClick={() => setStock(c.id, qty + 1)}>+</button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
