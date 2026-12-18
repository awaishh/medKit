"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Siren, PhoneCall, Phone, Ambulance, Hospital, Navigation, Send, Loader2, MessageCircle, Settings2, ChevronRight } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { getSocket, joinRoom } from "@/lib/socket";
import { useLocation } from "@/lib/location";
import { AmbulanceCard, FamilyCard, FamilyLog, CallScreen, familyCallScript, openWhatsApp, openBlank } from "@/components/EmergencyCards";
import { cn } from "@/lib/utils";

const initials = (n = "") => n.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
const prettyPhone = (p = "") => {
  const d = String(p).replace(/\D/g, "").slice(-10);
  return d.length === 10 ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : p;
};

const QUICK = ["I am not feeling well. Please call me.", "Please come home as soon as you can.", "I have taken my medicines today."];

export default function EmergencyPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [ambulance, setAmbulance] = useState(null);
  const [booking, setBooking] = useState(false);
  const [call, setCall] = useState(null);
  const [informed, setInformed] = useState(false);
  const [msg, setMsg] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(null);
  const [error, setError] = useState("");

  const contact = data?.family?.contact;
  const callTo = user.emergencyContactPhone || user.caregiverPhone;
  const contactName = contact?.name || user.emergencyContactName || "Family";
  const who = contactName.split(" ")[0];
  const relation = contactName.match(/\(([^)]+)\)/)?.[1] || ""; // "Amit (son)" -> "son"

  // reload when a fresh location comes in, so the hospitals are the ones around the patient now
  const here = useLocation();
  const hereKey = here?.location ? `${here.location.lat},${here.location.lng}` : "";
  useEffect(() => {
    api("/api/emergency").then((d) => { setData(d); setAmbulance(d.ambulance); }).catch((e) => setError(e.message));
  }, [hereKey]);
  const place = data?.location?.address || here?.location?.address || "";

  useEffect(() => {
    const s = getSocket();
    joinRoom(`user:${user.userId}`);
    const onAmb = (a) => setAmbulance(a);
    const onFamily = (f) => setData((d) => (d ? { ...d, family: { ...d.family, log: [f, ...(d.family?.log || [])] } } : d));
    s.on("ambulance:update", onAmb);
    s.on("family:update", onFamily);
    return () => { s.off("ambulance:update", onAmb); s.off("family:update", onFamily); };
  }, [user.userId]);

  async function book() {
    const win = openBlank(); // opened during the click so the browser allows WhatsApp to open
    setBooking(true);
    setError("");
    try {
      const a = await api("/api/emergency/ambulance", { method: "POST", body: JSON.stringify({ reason: "Booked from the Emergency page" }) });
      setAmbulance(a);
      openWhatsApp(a.waLink, win);
      if (a.family) {
        setInformed(false);
        setCall({ name: a.family.name, phone: a.family.phone, text: familyCallScript(user, a.family), label: "Informing family" });
      }
    } catch (e) {
      win?.close();
      setError(e.message);
    }
    setBooking(false);
  }
  async function sendMessage(text) {
    const win = openBlank();
    setSending(true);
    setError("");
    try {
      const r = await api("/api/family/message", { method: "POST", body: JSON.stringify({ text }) });
      setSent(r);
      setMsg("");
      if (r.whatsapp) openWhatsApp(r.whatsapp, win); else win?.close();
    } catch (e) {
      win?.close();
      setError(e.message);
    }
    setSending(false);
  }

  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      <div className="eyebrow text-destructive">Emergency</div>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-white">Get help fast</h1>
      <p className="mt-2 text-white/55">For a real emergency, call 108 first. medKit tells {who} and shows the nearest hospitals.</p>

      <div className="mt-8 grid gap-4 lg:grid-cols-[1.45fr_1fr]">
        {/* the one big action: an ambulance to where the patient is */}
        <section className="relative overflow-hidden rounded-2xl border border-destructive/30 bg-[#140d0c]">
          <div className="absolute inset-y-0 left-0 w-1 bg-destructive" />
          <div className="p-6 pl-7">
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-destructive">Ambulance</span>
              <span className={cn("flex items-center gap-1.5 text-xs", place ? "text-white/55" : "text-warning")}>
                <span className={cn("size-1.5 rounded-full", place ? "bg-success" : "bg-warning")} />
                {place ? "Location on" : "Location off"}
              </span>
            </div>
            <p className="mt-4 text-sm text-white/50">Send an ambulance to</p>
            <p className="mt-0.5 text-2xl font-semibold leading-snug tracking-tight text-white" data-testid="ambulance-place">
              {place || "your home address"}
            </p>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-white/50">
              Your name, age, blood group, allergies and a map link go to the ambulance service on WhatsApp. You only press Send.
            </p>
            <button onClick={book} disabled={booking} data-testid="book-ambulance"
              className="mt-6 flex w-full items-center justify-between rounded-xl border border-destructive/70 bg-transparent px-5 py-3.5 text-left font-semibold text-white transition hover:border-destructive hover:bg-destructive/10 disabled:opacity-60 sm:w-auto sm:min-w-[300px]">
              <span className="flex items-center gap-3">
                {booking ? <Loader2 className="size-5 animate-spin text-destructive" /> : <Ambulance className="size-5 text-destructive" />}
                {booking ? "Preparing request…" : "Book ambulance"}
              </span>
              <ChevronRight className="size-5 opacity-80" />
            </button>
          </div>
        </section>

        {/* numbers to call, like a phone's emergency list */}
        <section className="flex flex-col">
          <h2 className="mb-2 px-1 text-xs font-medium uppercase tracking-[0.14em] text-white/40">Call now</h2>
          <div className="flex-1 divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111]">
            <a href="tel:108" className="group flex items-center gap-4 px-5 py-4 transition hover:bg-white/[0.03]">
              <span className="w-14 font-mono text-2xl font-bold tracking-tight text-white">108</span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-white">National ambulance</span>
                <span className="block text-xs text-white/45">Free, any time</span>
              </span>
              <span className="flex size-10 items-center justify-center rounded-full bg-destructive/15 text-destructive transition group-hover:bg-destructive group-hover:text-white"><Phone className="size-4" /></span>
            </a>
            {callTo ? (
              <a href={`tel:${callTo}`} className="group flex items-center gap-4 px-5 py-4 transition hover:bg-white/[0.03]">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-coral/15 text-sm font-semibold text-coral">{initials(who)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-white">{who}{relation ? <span className="font-normal text-white/45"> · {relation}</span> : null}</span>
                  <span className="block font-mono text-xs text-white/45">{prettyPhone(callTo)}</span>
                </span>
                <span className="flex size-10 items-center justify-center rounded-full bg-white/[0.06] text-white transition group-hover:bg-success group-hover:text-black"><Phone className="size-4" /></span>
              </a>
            ) : (
              <Link href="/profile" className="flex items-center gap-4 px-5 py-4 text-sm text-white/60 hover:bg-white/[0.03]">
                <Settings2 className="size-4" /> Add someone to call in an emergency
              </Link>
            )}
            <a href="tel:14416" className="group flex items-center gap-4 px-5 py-4 transition hover:bg-white/[0.03]">
              <span className="w-14 font-mono text-lg font-bold tracking-tight text-white/80">14416</span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-white">Tele-MANAS</span>
                <span className="block text-xs text-white/45">Someone to talk to</span>
              </span>
              <span className="flex size-10 items-center justify-center rounded-full bg-white/[0.06] text-white transition group-hover:bg-white group-hover:text-black"><Phone className="size-4" /></span>
            </a>
          </div>
        </section>
      </div>

      {error && <p className="mt-4 text-sm text-destructive">{error}</p>}

      {ambulance && <div className="mt-6"><AmbulanceCard a={ambulance} informed={informed || !call} /></div>}
      {call && <CallScreen call={call} onClose={() => { setCall(null); setInformed(true); }} />}

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-white/[0.08] bg-[#111] p-5">
          <h2 className="flex items-center gap-2 font-semibold text-white"><MessageCircle className="size-4 text-coral" /> Message {who}</h2>
          <p className="mt-1 text-sm text-white/45">
            WhatsApp opens with your message ready. Just press Send.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {QUICK.map((q) => (
              <button key={q} onClick={() => sendMessage(q)} disabled={sending || !contact} className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-white/70 hover:border-white/25 hover:text-white disabled:opacity-40">{q}</button>
            ))}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); if (msg.trim()) sendMessage(msg); }} className="mt-3 flex gap-2">
            <input value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={`Write to ${who}…`} disabled={!contact}
              className="h-10 flex-1 rounded-md border border-white/10 bg-[#141414] px-3 text-sm text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none" />
            <button disabled={sending || !msg.trim() || !contact} data-testid="send-family" className="flex items-center gap-1.5 rounded-md bg-coral px-4 text-sm font-semibold text-black disabled:bg-white/10 disabled:text-white/30">
              {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />} Send
            </button>
          </form>
          {sent && <div className="mt-3"><FamilyCard f={sent} /></div>}
          <h3 className="mb-3 mt-6 font-mono text-[11px] uppercase tracking-[0.14em] text-white/35">Sent to {who}</h3>
          <FamilyLog log={data?.family?.log} />
        </section>

        <section className="rounded-xl border border-white/[0.08] bg-[#111] p-5">
          <h2 className="flex items-center gap-2 font-semibold text-white"><Hospital className="size-4 text-coral" /> Nearest hospitals</h2>
          <p className="mt-1 text-sm text-white/45">From OpenStreetMap, around {data?.location?.address || "your location"}.</p>
          <ul className="mt-4 divide-y divide-white/[0.06]" data-testid="hospitals">
            {!data && <li className="py-6 text-center"><Loader2 className="mx-auto size-5 animate-spin text-white/40" /></li>}
            {data && !data.location && <li className="py-4 text-sm text-white/45">Location is off. Allow location in the browser, or add your home address in <Link href="/profile" className="text-coral">Profile</Link>, to see hospitals near you.</li>}
            {data?.location && !data.hospitals.length && <li className="py-4 text-sm text-white/45">Could not load hospitals right now. Call 108.</li>}
            {data?.hospitals.map((h) => (
              <li key={`${h.name}${h.lat}`} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-white">{h.name}</p>
                  <p className="text-xs text-white/45">{h.distanceKm} km{h.emergency ? " · emergency department" : ""}{h.address ? ` · ${h.address}` : ""}</p>
                </div>
                {h.phone && <a href={`tel:${h.phone}`} className="rounded-md border border-white/15 p-2 text-white/70 hover:text-white" title={`Call ${h.phone}`}><PhoneCall className="size-4" /></a>}
                <a href={`https://www.google.com/maps/dir/?api=1&destination=${h.lat},${h.lng}`} target="_blank" rel="noreferrer" className="rounded-md border border-white/15 p-2 text-white/70 hover:text-white" title="Directions"><Navigation className="size-4" /></a>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <p className="mt-8 flex items-center gap-2 text-xs text-white/35"><Siren className="size-3.5" /> The ambulance request goes by WhatsApp to the ambulance service. In a very serious emergency, call 108 as well.</p>
    </div>
  );
}
