"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Siren, PhoneCall, Ambulance, Hospital, Navigation, Send, Loader2, MessageCircle, Settings2 } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { getSocket, joinRoom } from "@/lib/socket";
import { useLocation } from "@/lib/location";
import { AmbulanceCard, FamilyCard, FamilyLog, CallScreen, familyCallScript, openWhatsApp, openBlank } from "@/components/EmergencyCards";
import { cn } from "@/lib/utils";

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
  const who = (contact?.name || user.emergencyContactName || "Family").split(" ")[0];

  // reload when a fresh location comes in, so the hospitals are the ones around the patient now
  const here = useLocation();
  const hereKey = here?.location ? `${here.location.lat},${here.location.lng}` : "";
  useEffect(() => {
    api("/api/emergency").then((d) => { setData(d); setAmbulance(d.ambulance); }).catch((e) => setError(e.message));
  }, [hereKey]);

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

      <div className="mt-8 grid gap-3 sm:grid-cols-3">
        <a href="tel:108" className="flex flex-col items-center justify-center gap-2 rounded-xl border border-destructive/50 bg-destructive/[0.07] px-4 py-6 text-white transition hover:bg-destructive/15">
          <PhoneCall className="size-7" /><span className="text-lg font-bold">Call 108</span><span className="text-xs text-white/80">Ambulance helpline</span>
        </a>
        <button onClick={book} disabled={booking} data-testid="book-ambulance"
          className="flex flex-col items-center justify-center gap-2 rounded-xl bg-destructive px-4 py-6 text-white transition hover:brightness-110 disabled:opacity-70">
          {booking ? <Loader2 className="size-7 animate-spin" /> : <Ambulance className="size-7" />}
          <span className="text-lg font-bold">Book ambulance</span>
          <span className="text-xs text-white/80">Opens WhatsApp with your details</span>
        </button>
        {callTo ? (
          <a href={`tel:${callTo}`} className="flex flex-col items-center justify-center gap-2 rounded-xl border border-white/10 px-4 py-6 text-white transition hover:bg-white/[0.03]">
            <PhoneCall className="size-7 text-coral" /><span className="text-lg font-bold">Call {who}</span><span className="font-mono text-xs text-white/50">{callTo}</span>
          </a>
        ) : (
          <Link href="/profile" className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/15 px-4 py-6 text-white/60">
            <Settings2 className="size-6" /> Add an emergency contact
          </Link>
        )}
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
