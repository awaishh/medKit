"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  Mic, MicOff, Volume2, VolumeX, RotateCcw, Send, MapPin, Navigation, Home, Search, Clock, Store,
  XCircle, UserCheck, Package, Bike, CheckCircle2, AlertTriangle, Activity, Sparkles, Loader2, Pill, UserRound,
} from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { getSocket, joinRoom } from "@/lib/socket";
import { listenOnce, speak, stopSpeaking, speechSupported } from "@/lib/voice";
import { riderPosition } from "@/lib/rider";
import MedicineCard from "@/components/MedicineCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

const MapView = dynamic(() => import("@/components/MapView"), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center bg-muted text-sm text-muted-foreground">Loading map…</div>,
});

const STATUS_TEXT = {
  idle: "Tap to speak",
  listening: "Listening…",
  thinking: "Thinking…",
  speaking: "Speaking · tap to stop",
};

const STEP_ICON = {
  SEARCHING: Search, WAITING_SHOP: Clock, CONFIRMED: Store, FAILED: AlertTriangle,
  WAITING_RIDER: Clock, ASSIGNED: UserCheck, PICKED_UP: Package, ON_THE_WAY: Bike, DELIVERED: CheckCircle2,
};
const TRACKER_TITLE = {
  SEARCHING: "Finding a pharmacy",
  WAITING_SHOP: "Finding a pharmacy",
  CONFIRMED: "Pharmacy confirmed",
  WAITING_RIDER: "Pharmacy confirmed",
  ASSIGNED: "Rider assigned",
  PICKED_UP: "Picked up from pharmacy",
  ON_THE_WAY: "On the way to you",
  DELIVERED: "Delivered",
  FAILED: "Could not place order",
};
const STAGES = ["SEARCHING", "CONFIRMED", "ASSIGNED", "PICKED_UP", "ON_THE_WAY", "DELIVERED"];
const stageIndex = (s) => STAGES.indexOf({ WAITING_SHOP: "SEARCHING", WAITING_RIDER: "CONFIRMED" }[s] || s);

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


  const stage = order ? stageIndex(order.status) : -1;
  const failed = order?.status === "FAILED";
  const delivered = order?.status === "DELIVERED";

  return (
    <div className="mx-auto max-w-7xl px-6 py-8">
      {/* greeting + controls */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{greeting()}{firstName ? `, ${firstName}` : ""}</h1>
          <p className="mt-1.5 text-lg text-muted-foreground">Ask about your medicines or order a refill. We'll deliver it to your door.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Tabs value={lang} onValueChange={setLang}>
            <TabsList>
              <TabsTrigger value="en-IN">English</TabsTrigger>
              <TabsTrigger value="hi-IN">हिन्दी</TabsTrigger>
            </TabsList>
          </Tabs>
          <label className="flex items-center gap-2 rounded-lg border bg-card px-3 py-1.5 text-sm font-medium">
            {voiceOn ? <Volume2 className="size-4 text-primary" /> : <VolumeX className="size-4 text-muted-foreground" />}
            Voice
            <Switch checked={voiceOn} onCheckedChange={(v) => { if (!v) stopSpeaking(); setVoiceOn(v); }} />
          </label>
          <Button variant="outline" onClick={newChat}><RotateCcw className="size-4" /> New chat</Button>
        </div>
      </div>

      {/* location */}
      <div className="mt-5 inline-flex flex-wrap items-center gap-2 rounded-full border bg-card py-1.5 pl-3 pr-1.5 text-sm shadow-sm">
        <MapPin className="size-4 text-primary" />
        <span className="text-muted-foreground">
          {loc ? (loc.location.source === "browser" ? `Current location (±${loc.location.accuracy} m)` : `Home · ${user?.address || "Lajpat Nagar, New Delhi"}`) : locMsg}
        </span>
        {nearest && (
          <span>· nearest <b>{nearest.name}</b> <span className="text-muted-foreground">{nearest.distanceKm} km</span></span>
        )}
        {nearest && nearest.distanceKm > 25 && <Badge variant="outline" className="border-warning text-warning">Demo shops are in South Delhi</Badge>}
        <Button size="sm" variant="ghost" className="h-7 rounded-full" onClick={locateMe}><Navigation className="size-3.5" /> My location</Button>
        <Button size="sm" variant="secondary" className="h-7 rounded-full" onClick={() => saveLocation({ source: "demo" })}><Home className="size-3.5" /> Home</Button>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.25fr_1fr]">
        {/* assistant */}
        <Card className="overflow-hidden rounded-3xl">
          <CardContent className="flex flex-col items-center px-6 pb-6 pt-8 sm:px-8">
            <button
              onClick={onMic}
              disabled={status === "thinking" || !canListen}
              aria-label={STATUS_TEXT[status]}
              className={cn(
                "flex size-44 items-center justify-center rounded-full text-white shadow-2xl transition-transform hover:scale-[1.03] disabled:cursor-not-allowed disabled:opacity-70",
                status === "listening" ? "mic-pulse bg-gradient-to-br from-rose-500 to-red-600" :
                status === "thinking" ? "animate-pulse bg-gradient-to-br from-amber-400 to-orange-500" :
                status === "speaking" ? "bg-gradient-to-br from-emerald-500 to-green-600" :
                "bg-gradient-to-br from-violet-500 to-indigo-600 shadow-violet-500/40"
              )}
            >
              {status === "thinking" ? <Loader2 className="size-16 animate-spin" /> :
               status === "speaking" ? <Volume2 className="size-16" /> :
               canListen ? <Mic className="size-16" /> : <MicOff className="size-16" />}
            </button>
            <div className="mt-5 text-xl font-semibold">{canListen ? STATUS_TEXT[status] : "Voice needs Chrome or Edge · type below"}</div>

            <div className="mt-6 max-h-[26rem] w-full space-y-3 overflow-y-auto">
              {recent.length === 0 && (
                <div className="rounded-2xl bg-muted/70 p-5 text-center text-muted-foreground">
                  <Sparkles className="mx-auto mb-2 size-5 text-primary" />
                  Try saying <b className="text-foreground">“I need my thyroid medicine”</b> or <b className="text-foreground">“What medicines do I take?”</b>
                </div>
              )}
              {recent.map((m, i) => (
                <div key={i} data-role={m.role} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
                  <div className={cn(
                    "max-w-[88%] rounded-2xl px-4 py-3 text-lg leading-relaxed",
                    m.role === "user" ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md border bg-card shadow-sm"
                  )}>
                    {m.role === "assistant" && <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-primary"><Sparkles className="size-3" /> medKit</div>}
                    {m.text}
                  </div>
                </div>
              ))}
              <div ref={bottomRef} />
            </div>

            <form className="mt-5 flex w-full gap-2" onSubmit={(e) => { e.preventDefault(); send(input); }}>
              <Input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Or type your question…" disabled={status === "thinking"} className="h-12 rounded-xl text-base" />
              <Button type="submit" size="icon" className="size-12 rounded-xl" disabled={status === "thinking" || !input.trim()}><Send className="size-5" /></Button>
            </form>
            {error && <Alert variant="destructive" className="mt-4"><AlertTriangle className="size-4" /><AlertDescription>{error}</AlertDescription></Alert>}

            <div className="mt-5 flex w-full flex-wrap gap-3">
              <Button asChild variant="outline" className="h-11 flex-1 rounded-xl border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 hover:text-rose-800">
                <Link href="/body"><Activity className="size-4" /> Feeling pain? Show where it hurts</Link>
              </Button>
              {!user.profileComplete && (
                <Button asChild variant="outline" className="h-11 flex-1 rounded-xl">
                  <Link href="/profile"><UserRound className="size-4" /> Complete your profile</Link>
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* tracker + medicines */}
        <div className="space-y-6">
          {order && (
            <Card data-testid="tracker" data-status={order.status} className={cn("overflow-hidden rounded-3xl", delivered && "ring-2 ring-success/40", failed && "ring-2 ring-destructive/40")}>
              <CardHeader className="pb-3">
                <div className="flex items-center gap-3">
                  <span className={cn("flex size-11 items-center justify-center rounded-2xl",
                    delivered ? "bg-success/15 text-success" : failed ? "bg-destructive/15 text-destructive" : "bg-secondary text-primary")}>
                    {(() => { const I = STEP_ICON[order.status] || Package; return <I className="size-5" />; })()}
                  </span>
                  <div className="flex-1">
                    <CardTitle className="text-xl">{TRACKER_TITLE[order.status] || "Your order"}</CardTitle>
                    <CardDescription>
                      {order.shopName ? `From ${order.shopName}${order.riderName ? ` · rider ${order.riderName}` : ""}` : `Order #${order.orderId.replace("ord_", "").toUpperCase()}`}
                    </CardDescription>
                  </div>
                  {order.status === "ON_THE_WAY" && order.etaMins && <Badge className="bg-success text-white">{order.etaMins} min</Badge>}
                </div>
                {!failed && <Progress value={((stage + 1) / STAGES.length) * 100} className="mt-4 h-2" />}
              </CardHeader>
              <CardContent className="space-y-4">
                {order.items && (
                  <div className="divide-y rounded-2xl border">
                    {order.items.map((it) => (
                      <div key={it.medicineId} className="flex items-center gap-3 p-3">
                        {it.imageUrl ? <img src={it.imageUrl} alt="" className="size-12 rounded-lg bg-muted object-contain" /> : <span className="flex size-12 items-center justify-center rounded-lg bg-muted"><Pill className="size-5 text-muted-foreground" /></span>}
                        <div className="flex-1 font-semibold">{it.name} {it.strength ?? ""} <span className="font-normal text-muted-foreground">× {it.quantity}</span></div>
                        {it.price != null && <div className="font-semibold">₹{it.price * it.quantity}</div>}
                      </div>
                    ))}
                    {order.total > 0 && <div className="flex justify-between bg-muted/50 p-3 text-sm"><span className="text-muted-foreground">Total · pay on delivery</span><b>₹{order.total}</b></div>}
                  </div>
                )}

                {order.shopLocation && order.homeLocation && (
                  <div className="h-60 overflow-hidden rounded-2xl border">
                    <MapView
                      pickup={{ ...order.shopLocation, label: order.shopName }}
                      drop={{ ...order.homeLocation, label: "Home" }}
                      rider={riderPosition({ pickup: order.shopLocation, drop: order.homeLocation, status: order.status, updatedAt: order.statusAt }, now)}
                    />
                  </div>
                )}

                <ol className="relative space-y-4 border-l-2 border-dashed border-border pl-6">
                  {order.steps.map((s, i) => {
                    const Icon = s.outcome ? XCircle : STEP_ICON[s.status] || Clock;
                    const last = i === order.steps.length - 1;
                    return (
                      <li key={i} className="relative">
                        <span className={cn("absolute -left-[35px] flex size-6 items-center justify-center rounded-full border-2 bg-card",
                          s.outcome ? "border-destructive text-destructive" : last ? "border-primary text-primary" : "border-border text-muted-foreground")}>
                          <Icon className="size-3.5" />
                        </span>
                        <p className={cn("text-[15px] leading-snug", last ? "font-semibold" : "text-muted-foreground")}>{s.message}</p>
                      </li>
                    );
                  })}
                </ol>
              </CardContent>
            </Card>
          )}

          {cards.length > 0 && (
            <div className="space-y-3">
              <h2 className="flex items-center gap-2 text-lg font-semibold"><Pill className="size-5 text-primary" /> From your prescriptions</h2>
              {cards.map((m) => <MedicineCard key={m.medicineId} m={m} />)}
            </div>
          )}

          {!order && cards.length === 0 && (
            <Card className="rounded-3xl border-dashed">
              <CardContent className="flex flex-col items-center py-12 text-center">
                <span className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-secondary text-primary"><Pill className="size-7" /></span>
                <div className="text-lg font-semibold">Your medicines will appear here</div>
                <p className="mt-1 max-w-xs text-muted-foreground">Ask about any medicine. medKit finds it in your prescriptions and orders it from a nearby pharmacy.</p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
