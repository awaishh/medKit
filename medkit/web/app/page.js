"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import Link from "next/link";
import { getSocket, joinRoom } from "@/lib/socket";
import { listenOnce, speak, stopSpeaking, speechSupported } from "@/lib/voice";
import MedicineCard from "@/components/MedicineCard";
import dynamic from "next/dynamic";
import { riderPosition } from "@/lib/rider";

const MapView = dynamic(() => import("@/components/MapView"), { ssr: false, loading: () => <div className="maploading">Loading map…</div> });

const STATUS_TEXT = {
  idle: "Tap to speak",
  listening: "Listening…",
  thinking: "Thinking…",
  speaking: "Speaking… (tap to stop)",
};

const STEP_ICON = {
  SEARCHING: "🔎", WAITING_SHOP: "⏳", CONFIRMED: "🏪", FAILED: "⚠️",
  WAITING_RIDER: "⏳", ASSIGNED: "🧑", PICKED_UP: "📦", ON_THE_WAY: "🛵", DELIVERED: "✅",
};
const TRACKER_TITLE = {
  SEARCHING: "🔎 Finding a shop…",
  WAITING_SHOP: "🔎 Finding a shop…",
  CONFIRMED: "🏪 Shop confirmed",
  WAITING_RIDER: "🏪 Shop confirmed",
  ASSIGNED: "🧑 Delivery partner assigned",
  PICKED_UP: "📦 Picked up from shop",
  ON_THE_WAY: "🛵 On the way to you",
  DELIVERED: "✅ Delivered",
  FAILED: "⚠️ Could not place order",
};
const DONE = new Set(["DELIVERED"]);

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default function PatientPage() {
  const { user } = useAuth();
  const [lang, setLang] = useState("en-IN");
  const [status, setStatus] = useState("idle");
  const [messages, setMessages] = useState([]);
  const [cards, setCards] = useState([]);
  const [order, setOrder] = useState(null);
  const [input, setInput] = useState("");
  const [voiceOn, setVoiceOn] = useState(true);
  const [error, setError] = useState("");
  const [canListen, setCanListen] = useState(true);
  const [now, setNow] = useState(Date.now());
  const [loc, setLoc] = useState(null); // { location, nearestShops }
  const [locMsg, setLocMsg] = useState("Finding your location…");
  const sessionRef = useRef("");
  const voiceRef = useRef(voiceOn);
  const langRef = useRef(lang);
  const bottomRef = useRef(null);
  voiceRef.current = voiceOn;
  langRef.current = lang;

  async function saveLocation(body) {
    try {
      const r = await api("/api/me/location", { method: "POST", body: JSON.stringify(body) });
      setLoc(r);
    } catch (e) {
      setLocMsg(e.message);
    }
  }

  // Shops have fixed locations; the patient's location comes from the browser.
  function locateMe() {
    if (!navigator.geolocation) {
      setLocMsg("This browser can't share location. Using home address.");
      return saveLocation({ source: "demo" });
    }
    setLoc(null);
    setLocMsg("Finding your location…");
    navigator.geolocation.getCurrentPosition(
      (p) => saveLocation({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      () => {
        setLocMsg("Location not allowed. Using home address.");
        saveLocation({ source: "demo" });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }

  useEffect(() => {
    sessionRef.current = `web_${Date.now()}`;
    setCanListen(speechSupported());
    locateMe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const s = getSocket();
    joinRoom(`user:${user.userId}`);
    const onUpdate = (u) => {
      setOrder((prev) => {
        const base = prev && prev.orderId === u.orderId ? prev : { orderId: u.orderId, steps: [], items: u.items };
        return {
          ...base,
          items: u.items || base.items,
          total: u.total ?? base.total,
          status: u.status,
          shopName: u.status === "CONFIRMED" ? u.shopName : base.shopName,
          riderName: u.riderName ?? base.riderName,
          shopLocation: u.shopLocation ?? base.shopLocation,
          homeLocation: u.homeLocation ?? base.homeLocation,
          statusAt: u.at,
          etaMins: u.etaMins ?? base.etaMins,
          timeoutSec: u.timeoutSec ?? base.timeoutSec,
          steps: [...base.steps, u],
        };
      });
      if (voiceRef.current && u.status !== "WAITING_SHOP") speak(u.message, langRef.current);
    };
    s.on("order:update", onUpdate);
    return () => s.off("order:update", onUpdate);
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); // newer browsers return a Promise here
  }, [messages]);

  // tick only while a delivery is moving, to animate the rider on the map
  const moving = order && ["ASSIGNED", "ON_THE_WAY"].includes(order.status);
  useEffect(() => {
    if (!moving) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [moving]);

  async function send(text) {
    text = text.trim();
    if (!text) return;
    setError("");
    setInput("");
    setMessages((m) => [...m, { role: "user", text }]);
    setStatus("thinking");
    try {
      const r = await api("/api/chat", {
        method: "POST",
        body: JSON.stringify({ sessionId: sessionRef.current, text, lang }),
      });
      setMessages((m) => [...m, { role: "assistant", text: r.reply }]);
      if (r.cards?.length) setCards(r.cards);
      if (voiceRef.current) {
        setStatus("speaking");
        await speak(r.reply, lang);
      }
    } catch (e) {
      setError(e.message);
    }
    setStatus("idle");
  }

  async function onMic() {
    if (status === "speaking") {
      stopSpeaking();
      setStatus("idle");
      return;
    }
    if (status !== "idle") return;
    setError("");
    setStatus("listening");
    try {
      const heard = await listenOnce(lang);
      setStatus("idle");
      await send(heard);
    } catch (e) {
      setStatus("idle");
      setError(e.message);
    }
  }

  async function newChat() {
    stopSpeaking();
    await api("/api/chat/reset", { method: "POST", body: JSON.stringify({ sessionId: sessionRef.current }) }).catch(() => {});
    sessionRef.current = `web_${Date.now()}`;
    setMessages([]);
    setCards([]);
    setStatus("idle");
  }

  const firstName = user?.name?.split(" ")[0];
  const recent = messages.slice(-6);
  const nearest = loc?.nearestShops?.[0];

  return (
    <div className="patient">
      <section className="hello">
        <div>
          <h1>{greeting()}{firstName ? `, ${firstName}` : ""}</h1>
          <p className="sub">Ask about your medicines or order a refill. We'll deliver it to your door.</p>
          <div className="locbar">
            📍{" "}
            {loc
              ? loc.location.source === "browser"
                ? `Using your current location (±${loc.location.accuracy} m)`
                : `Home: ${user?.address || "Lajpat Nagar, New Delhi"}`
              : locMsg}
            {nearest && <> · nearest shop <b>{nearest.name}</b>, {nearest.distanceKm} km</>}
            {nearest && nearest.distanceKm > 25 && <span className="far"> (demo shops are in South Delhi)</span>}
            <span className="locbtns">
              <button className="linkbtn" onClick={locateMe}>Use my location</button>
              <button className="linkbtn" onClick={() => saveLocation({ source: "demo" })}>Use home</button>
            </span>
          </div>
        </div>
        <div className="controls">
          <div className="seg">
            <button className={lang === "en-IN" ? "on" : ""} onClick={() => setLang("en-IN")}>English</button>
            <button className={lang === "hi-IN" ? "on" : ""} onClick={() => setLang("hi-IN")}>हिन्दी</button>
          </div>
          <button className="ghost" onClick={() => { if (voiceOn) stopSpeaking(); setVoiceOn(!voiceOn); }}>
            {voiceOn ? "🔊 Voice on" : "🔇 Voice off"}
          </button>
          <button className="ghost" onClick={newChat}>↺ New chat</button>
        </div>
      </section>

      <div className="patient-grid">
        <section className="talk">
          <button className={`mic mic-${status}`} onClick={onMic} disabled={status === "thinking" || !canListen} aria-label={STATUS_TEXT[status]}>
            <span className="mic-icon">{status === "speaking" ? "🔊" : status === "thinking" ? "💭" : "🎤"}</span>
          </button>
          <div className="mic-label">{canListen ? STATUS_TEXT[status] : "Voice needs Chrome or Edge. Please type below."}</div>

          <div className="chat">
            {recent.length === 0 && (
              <div className="hint">
                Try saying: <b>"I need my thyroid medicine"</b> or <b>"What medicines do I take?"</b>
              </div>
            )}
            {recent.map((m, i) => (
              <div key={i} className={`bubble ${m.role}`}>
                <span className="who">{m.role === "user" ? "You" : "medKit"}</span>
                {m.text}
              </div>
            ))}
            <div ref={bottomRef} />
          </div>

          <form className="typebox" onSubmit={(e) => { e.preventDefault(); send(input); }}>
            <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Or type here…" disabled={status === "thinking"} />
            <button type="submit" disabled={status === "thinking" || !input.trim()}>Send</button>
          </form>
          {error && <div className="error">⚠️ {error}</div>}
          <Link href="/body" className="hurt-btn">🦴 Feeling pain? Show me where it hurts</Link>
          {!user.profileComplete && (
            <div className="hint" style={{ marginTop: 12 }}>
              👤 Your profile is not complete. <Link href="/profile">Add your age, address and emergency contact</Link>.
            </div>
          )}
        </section>

        <aside className="side">
          {order && (
            <div className={`tracker ${DONE.has(order.status) ? "tracker-DELIVERED" : order.status === "FAILED" ? "tracker-FAILED" : ""}`}>
              <h2>{TRACKER_TITLE[order.status] || "🛵 Your order"}</h2>
              {order.items && (
                <div className="tracker-items">
                  {order.items.map((it) => (
                    <div key={it.medicineId} className="titem">
                      {it.imageUrl && <img src={it.imageUrl} alt={it.name} />}
                      <span>{it.name} {it.strength ?? ""} × {it.quantity}</span>
                      {it.price != null && <b>₹{it.price * it.quantity}</b>}
                    </div>
                  ))}
                  {order.total > 0 && <div className="ttotal">Total ₹{order.total} · pay on delivery</div>}
                </div>
              )}
              {order.shopName && <div className="eta-sub">From {order.shopName}{order.riderName ? ` · rider ${order.riderName}` : ""}</div>}
              {order.shopLocation && order.homeLocation && (
                <div className="trackmap">
                  <MapView
                    pickup={{ ...order.shopLocation, label: order.shopName }}
                    drop={{ ...order.homeLocation, label: "Home" }}
                    rider={riderPosition({ pickup: order.shopLocation, drop: order.homeLocation, status: order.status, updatedAt: order.statusAt }, now)}
                  />
                </div>
              )}
              {order.status === "ON_THE_WAY" && order.etaMins && <div className="eta">Arriving in ~{order.etaMins} min</div>}
              <ol className="steps">
                {order.steps.map((s, i) => (
                  <li key={i}>
                    <span>{s.outcome ? "❌" : STEP_ICON[s.status] || "•"}</span> {s.message}
                  </li>
                ))}
              </ol>
            </div>
          )}

          {cards.length > 0 && (
            <div className="cards">
              <h2>From your prescriptions</h2>
              {cards.map((m) => <MedicineCard key={m.medicineId} m={m} />)}
            </div>
          )}

          {!order && cards.length === 0 && (
            <div className="empty-side">
              <div className="big-emoji">💊🏠</div>
              Ask about any medicine. I'll find it in your prescriptions and order it from a nearby shop.
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
