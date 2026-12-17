"use client";
import { useEffect, useState } from "react";
import { api, getSocket, joinRoom } from "@/lib/api";

const STATE_LABEL = {
  ACCEPTED: "✅ You accepted. Waiting for medKit to confirm…",
  CONFIRMED: "✅ Confirmed! Pack it: medBook rider is coming",
  DECLINED: "❌ Declined. Passed to the next shop",
  EXPIRED: "⌛ Time over. Passed to the next shop",
};

export default function ShopPanel({ initialShop }) {
  const [shop, setShop] = useState(initialShop);
  const [reqs, setReqs] = useState([]);
  const [now, setNow] = useState(Date.now());
  const [online, setOnline] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    api(`/api/shops/${shop.shopId}/requests`).then(setReqs).catch(() => {});
    const s = getSocket();
    joinRoom(`shop:${shop.shopId}`);
    const mine = (r) => r?.shopId === shop.shopId;
    const upsert = (r) => mine(r) && setReqs((list) => [r, ...list.filter((x) => x.requestId !== r.requestId)].slice(0, 8));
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

  const stock = Object.entries(shop.inventory || {});

  return (
    <div className="panel">
      <div className="panel-head">
        <div className="rank">#{shop.priority}</div>
        <div className="grow">
          <div className="title">{shop.name}</div>
          <div className="muted">{shop.address} · delivery ~{shop.etaMins} min</div>
        </div>
        <span className={`dot ${online ? "on" : ""}`} title={online ? "Online" : "Offline"} />
      </div>

      <label className="toggle">
        <input type="checkbox" checked={!!shop.autoMode} onChange={toggleAuto} /> Auto-reply from stock
      </label>

      <details className="stock">
        <summary>Stock ({stock.length} items)</summary>
        <ul>
          {stock.map(([k, v]) => <li key={k}><span>{k}</span><b className={v ? "" : "zero"}>{v}</b></li>)}
        </ul>
      </details>

      {error && <div className="error">⚠️ {error}</div>}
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
            <div className="muted">👵 {r.patientName} · {r.address}</div>
            <ul className="items">
              {r.items.map((it) => <li key={it.medicineId}>💊 {it.name} {it.strength} × {it.quantity} strip{it.quantity > 1 ? "s" : ""}</li>)}
            </ul>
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
    </div>
  );
}
