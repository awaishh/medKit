"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowUp, Mic, Square, MapPin, Volume2, VolumeX, Loader2, Pill } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { getSocket, joinRoom } from "@/lib/socket";
import { listenOnce, speak, stopSpeaking, speechSupported } from "@/lib/voice";
import { getChat, saveChat, newChatId } from "@/lib/chats";
import MedicineCard from "@/components/MedicineCard";
import OrderCard from "@/components/OrderCard";
import { EmergencyCard, AmbulanceCard, FamilyCard, AppointmentCard, OffPrescriptionCard, CallScreen, familyCallScript, openWhatsApp } from "@/components/EmergencyCards";
import { cn } from "@/lib/utils";

const SUGGESTIONS = [
  "I need my thyroid medicine",
  "What medicines do I take?",
  "Which tablet is for blood pressure?",
  "Where is my order?",
  "I have a headache, what can I take?",
  "Book an appointment with my doctor",
  "Tell my son about my order",
];

// delivery steps that show in the tracker as they are (the order itself is just "CONFIRMED" then)
const LIVE = ["OFFERED", "WAITING_RIDER", "ASSIGNED", "PICKED_UP", "ON_THE_WAY"];
const CATCH_UP = {
  CONFIRMED: (o) => `${o.confirmedShopName} has your medicine.`,
  OFFERED: () => "A delivery partner nearby is being asked.",
  WAITING_RIDER: () => "Finding a delivery partner.",
  ASSIGNED: (o) => `${o.delivery?.riderName || "A rider"} accepted and will pick up from ${o.confirmedShopName}.`,
  PICKED_UP: (o) => `${o.delivery?.riderName || "The rider"} has picked up your medicine.`,
  ON_THE_WAY: (o) => `${o.delivery?.riderName || "The rider"} is on the way.`,
  DELIVERED: () => "Your medicine has been delivered.",
  FAILED: () => "No shop could deliver this order.",
};

/** Bring a saved tracker up to date with the order as the server has it now. */
function catchUp(all, o) {
  const status = ["DELIVERED", "FAILED"].includes(o.status) ? o.status
    : LIVE.includes(o.delivery?.status) ? o.delivery.status
    : o.status === "OUT_FOR_DELIVERY" ? "ON_THE_WAY" : o.status;
  const base = all[o.orderId] || { orderId: o.orderId, steps: [] };
  if (base.status === status) return all;
  const at = new Date().toISOString();
  return {
    ...all,
    [o.orderId]: {
      ...base,
      status,
      items: o.items || base.items,
      total: o.total ?? base.total,
      shopName: o.confirmedShopName || base.shopName,
      riderName: o.delivery?.riderName ?? base.riderName,
      etaMins: o.delivery?.etaMins ?? base.etaMins,
      pin: o.delivery?.pin ?? base.pin,
      shopLocation: o.shopLocation ?? base.shopLocation,
      homeLocation: o.location ? { lat: o.location.lat, lng: o.location.lng } : base.homeLocation,
      statusAt: at,
      live: status === "DELIVERED" ? null : base.live,
      steps: [...base.steps, { orderId: o.orderId, status, message: (CATCH_UP[status] || (() => "Order updated."))(o), at }],
    },
  };
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default function ChatPage() {
  return <Suspense fallback={null}><Chat /></Suspense>;
}

function Chat() {
  const { user } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const chatId = params.get("c");

  const [messages, setMessages] = useState([]); // {role: user|assistant|order, text?, cards?, orderId?}
  const [orders, setOrders] = useState({});     // orderId -> tracker state
  const [input, setInput] = useState("");
  const [status, setStatus] = useState("idle"); // idle | listening | thinking | speaking
  const [lang, setLang] = useState(user.language === "hi-IN" ? "hi-IN" : "en-IN");
  const [voiceOn, setVoiceOn] = useState(true);
  const [canListen, setCanListen] = useState(false);
  const [error, setError] = useState("");
  const [loc, setLoc] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [ambulance, setAmbulance] = useState(null); // latest ambulance request
  const [call, setCall] = useState(null);           // simulated call to the family
  const [informed, setInformed] = useState(false);
  const voiceRef = useRef(voiceOn);
  const langRef = useRef(lang);
  const bottomRef = useRef(null);
  const taRef = useRef(null);
  voiceRef.current = voiceOn;
  langRef.current = lang;

  // make sure every chat has an id in the URL; load it from history
  useEffect(() => {
    if (!chatId) { router.replace(`/chat?c=${newChatId()}`); return; }
    const saved = getChat(user.userId, chatId);
    setMessages(saved?.messages || []);
    setOrders(saved?.orders || {});
    setError("");
    stopSpeaking();
    setStatus("idle");
    // orders may have moved on while this chat was closed (rider accepted, delivered...): catch up
    Object.values(saved?.orders || {})
      .filter((o) => !["DELIVERED", "FAILED"].includes(o.status))
      .forEach((o) => api(`/api/orders/${o.orderId}`).then((srv) => srv && setOrders((all) => catchUp(all, srv))).catch(() => {}));
    const prefill = sessionStorage.getItem("medkit_prefill"); // e.g. "Order" from the body check
    if (prefill) { setInput(prefill); sessionStorage.removeItem("medkit_prefill"); }
  }, [chatId, user.userId, router]);

  // persist chat history
  useEffect(() => {
    if (!chatId || messages.length === 0) return;
    const first = messages.find((m) => m.role === "user");
    saveChat(user.userId, { id: chatId, title: first?.text?.slice(0, 48) || "New chat", messages, orders });
  }, [messages, orders, chatId, user.userId]);

  useEffect(() => {
    setCanListen(speechSupported());
    // location: browser, falling back to the saved home address
    const save = (body) => api("/api/me/location", { method: "POST", body: JSON.stringify(body) }).then(setLoc).catch(() => {});
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (p) => save({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
        () => save({ source: "demo" }),
        { timeout: 8000, maximumAge: 120000 }
      );
    } else save({ source: "demo" });
  }, []);

  // live order updates
  useEffect(() => {
    const s = getSocket();
    joinRoom(`user:${user.userId}`);
    const onUpdate = (u) => {
      setOrders((all) => {
        const base = all[u.orderId] || { orderId: u.orderId, steps: [], items: u.items };
        return {
          ...all,
          [u.orderId]: {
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
            pin: u.pin ?? base.pin,
            live: u.status === "DELIVERED" ? null : base.live,
            steps: [...base.steps, u],
          },
        };
      });
      if (voiceRef.current && u.status !== "WAITING_SHOP") speak(u.message, langRef.current);
    };
    // the rider's live GPS position from medBook
    const onRider = (p) => setOrders((all) => (all[p.orderId] && all[p.orderId].status !== "DELIVERED"
      ? { ...all, [p.orderId]: { ...all[p.orderId], live: p, etaMins: p.leg === "drop" ? p.etaMins : all[p.orderId].etaMins } }
      : all));
    const onAmbulance = (a) => setAmbulance(a);
    api("/api/emergency/ambulance").then((a) => a && setAmbulance(a)).catch(() => {});
    s.on("order:update", onUpdate);
    s.on("order:rider", onRider);
    s.on("ambulance:update", onAmbulance);
    return () => { s.off("order:update", onUpdate); s.off("order:rider", onRider); s.off("ambulance:update", onAmbulance); };
  }, [user.userId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); // returns a Promise in newer browsers
  }, [messages, status]);

  const moving = Object.values(orders).some((o) => ["ASSIGNED", "ON_THE_WAY"].includes(o.status));
  useEffect(() => {
    if (!moving) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [moving]);

  // auto-grow the composer
  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "0px";
    ta.style.height = `${Math.min(ta.scrollHeight, 200)}px`;
  }, [input]);

  async function send(text) {
    text = text.trim();
    if (!text || status === "thinking") return;
    setError("");
    setInput("");
    setMessages((m) => [...m, { role: "user", text }]);
    setStatus("thinking");
    try {
      const r = await api("/api/chat", { method: "POST", body: JSON.stringify({ sessionId: chatId, text, lang }) });
      setMessages((m) => [
        ...m,
        { role: "assistant", text: r.reply, cards: r.cards?.length && !r.orderId ? r.cards : undefined, offer: r.offPrescription },
        ...(r.orderId ? [{ role: "order", orderId: r.orderId }] : []),
        ...(r.ambulance ? [{ role: "ambulance" }] : r.emergency ? [{ role: "emergency" }] : []),
        ...(r.family ? [{ role: "family", family: r.family }] : []),
        ...(r.appointment ? [{ role: "appointment", appointment: r.appointment }] : []),
      ]);
      if (r.ambulance) {
        const a = await api("/api/emergency/ambulance").catch(() => null);
        if (a) {
          setAmbulance(a);
          openWhatsApp(a.waLink); // may be blocked as a pop-up: the card has the button
          if (a.family) startCall(a);
        }
      }
      if (r.family?.whatsapp) openWhatsApp(r.family.whatsapp);
      if (r.appointment?.waLink) openWhatsApp(r.appointment.waLink); // may be blocked as a pop-up: the card has the button
      if (voiceRef.current) {
        setStatus("speaking");
        await speak(r.reply, lang);
      }
    } catch (e) {
      setError(e.message);
    }
    setStatus("idle");
  }

  function startCall(a) {
    setInformed(false);
    setCall({ name: a.family.name, phone: a.family.phone, text: familyCallScript(user, a.family), label: "Informing family" });
  }

  async function onMic() {
    if (status === "speaking") { stopSpeaking(); setStatus("idle"); return; }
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

  const empty = messages.length === 0;
  const first = user.name.split(" ")[0];
  const nearest = loc?.nearestShops?.[0];

  const composer = (
    <div className="rounded-2xl border border-white/10 bg-[#141414] shadow-2xl shadow-black/50 focus-within:border-white/20">
      <textarea
        ref={taRef}
        value={input}
        rows={1}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }}
        placeholder={status === "listening" ? "Listening…" : "Ask about your medicines…"}
        className="block max-h-[200px] w-full resize-none bg-transparent px-4 pt-4 text-[15px] text-white placeholder:text-white/35 focus:outline-none"
      />
      <div className="flex items-center gap-2 px-3 pb-3 pt-2">
        <div className="flex rounded-md border border-white/10 p-0.5 font-mono text-[11px]">
          {[["en-IN", "EN"], ["hi-IN", "हि"]].map(([v, l]) => (
            <button key={v} onClick={() => setLang(v)} className={cn("rounded px-2 py-1 transition", lang === v ? "bg-white/10 text-white" : "text-white/40 hover:text-white")}>{l}</button>
          ))}
        </div>
        {nearest && (
          <span className="hidden items-center gap-1 truncate font-mono text-[11px] text-white/35 sm:flex" title="Nearest pharmacy">
            <MapPin className="size-3" /> {nearest.name} · {nearest.distanceKm} km
          </span>
        )}
        <button onClick={() => { if (voiceOn) stopSpeaking(); setVoiceOn(!voiceOn); }} title={voiceOn ? "Voice replies on" : "Voice replies off"}
          className="ml-auto rounded-full p-2 text-white/40 transition hover:bg-white/5 hover:text-white">
          {voiceOn ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
        </button>
        <button onClick={onMic} disabled={!canListen || status === "thinking"} title={canListen ? "Speak" : "Voice input needs Chrome or Edge"}
          className={cn("rounded-full p-2 transition disabled:opacity-30",
            status === "listening" ? "mic-pulse bg-coral text-black" : status === "speaking" ? "bg-white/10 text-white" : "text-white/60 hover:bg-white/5 hover:text-white")}>
          {status === "speaking" ? <Square className="size-4" /> : <Mic className="size-4" />}
        </button>
        <button onClick={() => send(input)} disabled={!input.trim() || status === "thinking"} title="Send"
          className="flex size-8 items-center justify-center rounded-full bg-coral text-black transition hover:bg-[#ff7a5c] disabled:bg-white/10 disabled:text-white/30">
          {status === "thinking" ? <Loader2 className="size-4 animate-spin" /> : <ArrowUp className="size-4" strokeWidth={2.5} />}
        </button>
      </div>
    </div>
  );

  if (empty) {
    return (
      <div className="dot-grid flex min-h-full flex-col items-center justify-center px-6 py-16">
        <div className="w-full max-w-2xl">
          <img src="/mark.svg" alt="" className="mx-auto size-11" />
          <h1 className="mt-5 text-center text-4xl font-bold tracking-tight text-white">
            {greeting()}, {first}. <span className="font-serif font-normal italic text-coral">How</span> can I help?
          </h1>
          <p className="mt-3 text-center text-white/50">I remember your prescriptions and get medicines delivered to your door.</p>
          <div className="mt-8">{composer}</div>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {SUGGESTIONS.map((s) => (
              <button key={s} onClick={() => send(s)}
                className="rounded-full border border-white/10 px-3.5 py-1.5 text-sm text-white/60 transition hover:border-white/25 hover:text-white">{s}</button>
            ))}
          </div>
          {error && <p className="mt-4 text-center text-sm text-destructive">{error}</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-full flex-col">
      <div className="mx-auto w-full max-w-3xl flex-1 px-6 pb-8 pt-10">
        <div className="space-y-8">
          {messages.map((m, i) => {
            if (m.role === "user") {
              return (
                <div key={i} data-role="user" className="flex justify-end">
                  <div className="max-w-[80%] rounded-2xl bg-[#1d1d1d] px-4 py-2.5 text-[15px] leading-relaxed text-white">{m.text}</div>
                </div>
              );
            }
            if (m.role === "order") {
              return <div key={i} className="pl-10"><OrderCard order={orders[m.orderId]} now={now} /></div>;
            }
            if (m.role === "emergency") {
              return (
                <div key={i} className="pl-10">
                  <EmergencyCard user={user} onBooked={(a) => { setAmbulance(a); setMessages((ms) => [...ms, { role: "ambulance" }]); if (a.family) startCall(a); }} />
                </div>
              );
            }
            if (m.role === "ambulance") {
              return <div key={i} className="pl-10"><AmbulanceCard a={ambulance} informed={informed} /></div>;
            }
            if (m.role === "appointment") {
              return <div key={i} className="pl-10"><AppointmentCard a={m.appointment} /></div>;
            }
            if (m.role === "family") {
              return <div key={i} className="pl-10"><FamilyCard f={m.family} /></div>;
            }
            return (
              <div key={i} data-role="assistant" className="flex gap-4">
                <img src="/mark.svg" alt="" className="mt-0.5 size-6 shrink-0" />
                <div className="min-w-0 flex-1 space-y-4">
                  <p className="text-[15px] leading-7 text-white/85">{m.text}</p>
                  {m.offer && <OffPrescriptionCard m={m.offer} open={i === messages.length - 1 && status === "idle"} onAnswer={send} />}
                  {m.cards && (
                    <div>
                      <div className="mb-2 flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-white/35"><Pill className="size-3" /> Sources · your prescriptions</div>
                      <div className="grid gap-2 sm:grid-cols-2">{m.cards.map((c) => <MedicineCard key={c.medicineId} m={c} />)}</div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          {status === "thinking" && (
            <div className="flex gap-4">
              <img src="/mark.svg" alt="" className="mt-0.5 size-6 shrink-0 animate-pulse" />
              <p className="caret text-[15px] text-white/45">Checking your prescriptions</p>
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      </div>
      {call && <CallScreen call={call} onClose={() => { setCall(null); setInformed(true); }} />}
      <div className="sticky bottom-0 bg-gradient-to-t from-background via-background to-transparent px-6 pb-5 pt-6">
        <div className="mx-auto max-w-3xl">
          {error && <p className="mb-2 text-sm text-destructive">{error}</p>}
          {composer}
          <p className="mt-2 text-center text-[11px] text-white/30">medKit is not a doctor. Please consult your doctor before taking any new medicine.</p>
        </div>
      </div>
    </div>
  );
}
