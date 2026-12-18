"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Siren, Ambulance, PhoneCall, PhoneOff, MessageCircle, Mail, CheckCircle2, Loader2, Hospital, Clock, Pill, AlertTriangle, ShieldAlert, Stethoscope, CalendarClock } from "lucide-react";
import { api } from "@/lib/api";
import { speak, stopSpeaking } from "@/lib/voice";
import { cn } from "@/lib/utils";

const WA_GREEN = "bg-[#25d366] text-black hover:brightness-105";
const prettyPhone = (p = "") => {
  const d = String(p).replace(/\D/g, "").slice(-10);
  return d.length === 10 ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : p;
};

/**
 * Open WhatsApp. Pass a window opened during the click (see openBlank) so pop-up blockers allow it;
 * otherwise we try a normal pop-up and the card's button is the fallback.
 */
export function openWhatsApp(link, win) {
  if (!link) return false;
  if (win && !win.closed) { win.location.href = link; return true; }
  return !!window.open(link, "_blank");
}
export const openBlank = () => window.open("about:blank", "_blank");

/** Script for the simulated call that tells the family about the ambulance. */
export function familyCallScript(user, family) {
  const first = (family?.name || "").split(" ")[0] || "there";
  const patient = user.name?.split(" ")[0] || "your family member";
  const them = user.sex === "Female" ? "her" : user.sex === "Male" ? "him" : "them";
  return `Hello ${first}, this is medKit calling for ${user.name}. ${patient} has asked for an ambulance just now. The request has been sent with ${user.sex === "Female" ? "her" : user.sex === "Male" ? "his" : "their"} location. Please call ${patient} or reach ${them} as soon as you can.`;
}

/** Simulated phone call screen (no real call is placed). */
export function CallScreen({ call, onClose }) {
  const [phase, setPhase] = useState("ringing"); // ringing | talking | ended
  const [secs, setSecs] = useState(0);
  const closed = useRef(false);

  useEffect(() => {
    closed.current = false;
    let tick;
    const ring = setTimeout(async () => {
      if (closed.current) return;
      setPhase("talking");
      tick = setInterval(() => setSecs((s) => s + 1), 1000);
      await speak(call.text, call.lang || "en-IN").catch(() => {});
      if (closed.current) return;
      setPhase("ended");
      clearInterval(tick);
      setTimeout(() => !closed.current && onClose(), 1800);
    }, 2600);
    return () => { closed.current = true; clearTimeout(ring); clearInterval(tick); stopSpeaking(); };
  }, [call, onClose]);

  const hang = () => { closed.current = true; stopSpeaking(); onClose(); };
  const initials = call.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm" role="dialog" aria-label={`Calling ${call.name}`} data-testid="call-screen">
      <div className="flex w-[320px] flex-col items-center rounded-[2rem] border border-white/10 bg-gradient-to-b from-[#1b1b1b] to-[#0b0b0b] px-6 pb-8 pt-10 text-center shadow-2xl">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-white/40">{call.label || "Informing family"}</p>
        <div className="relative mt-8 flex size-28 items-center justify-center">
          {phase === "ringing" && <><span className="absolute inset-0 animate-ping rounded-full bg-success/25" /><span className="absolute -inset-3 animate-pulse rounded-full border border-success/30" /></>}
          <span className="relative flex size-24 items-center justify-center rounded-full bg-coral/20 text-3xl font-bold text-coral">{initials}</span>
        </div>
        <h2 className="mt-6 text-2xl font-bold text-white">{call.name}</h2>
        {call.phone && <p className="font-mono text-sm text-white/45">{prettyPhone(call.phone)}</p>}
        <p className={cn("mt-3 text-sm", phase === "talking" ? "text-success" : "text-white/60")} data-testid="call-status">
          {phase === "ringing" ? "Calling…" : phase === "talking" ? `Connected · 0:${String(secs).padStart(2, "0")}` : "Call ended"}
        </p>
        {phase !== "ringing" && <p className="mt-4 rounded-xl bg-white/[0.04] px-3 py-2 text-left text-xs leading-relaxed text-white/65">“{call.text}”</p>}
        <button onClick={hang} aria-label="End call" className="mt-8 flex size-14 items-center justify-center rounded-full bg-destructive text-white shadow-lg transition hover:brightness-110">
          <PhoneOff className="size-6" />
        </button>
      </div>
    </div>
  );
}

/** Shown when the chat sounds like an emergency. */
export function EmergencyCard({ user, onBooked }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const callTo = user.emergencyContactPhone || user.caregiverPhone;
  const who = (user.emergencyContactName || user.caregiverName || "Family").split(" ")[0];

  async function book() {
    const win = openBlank(); // opened during the click so WhatsApp isn't blocked
    setBusy(true);
    setError("");
    try {
      const a = await api("/api/emergency/ambulance", { method: "POST", body: JSON.stringify({ reason: "Asked for help in the chat" }) });
      openWhatsApp(a.waLink, win);
      onBooked?.(a);
    } catch (e) {
      win?.close();
      setError(e.message);
    }
    setBusy(false);
  }

  return (
    <div data-testid="emergency-card" className="overflow-hidden rounded-xl border border-destructive/40 bg-destructive/[0.07]">
      <div className="flex items-center gap-3 px-4 py-3">
        <span className="flex size-8 items-center justify-center rounded-lg bg-destructive/20 text-destructive"><Siren className="size-4" /></span>
        <div className="flex-1">
          <div className="font-semibold text-white">Need help right now?</div>
          <div className="text-xs text-white/55">Book an ambulance on WhatsApp, or call 108.</div>
        </div>
      </div>
      <div className="grid gap-2 px-4 pb-4 sm:grid-cols-3">
        <button onClick={book} disabled={busy} data-testid="book-ambulance" className="flex items-center justify-center gap-1.5 rounded-md bg-destructive py-2.5 text-sm font-semibold text-white">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <><Ambulance className="size-4" /> Book ambulance</>}
        </button>
        <a href="tel:108" className="flex items-center justify-center gap-1.5 rounded-md border border-white/15 py-2.5 text-sm font-semibold text-white hover:bg-white/5"><PhoneCall className="size-4" /> Call 108</a>
        {callTo ? <a href={`tel:${callTo}`} className="flex items-center justify-center gap-1.5 rounded-md border border-white/15 py-2.5 text-sm text-white hover:bg-white/5"><PhoneCall className="size-4" /> Call {who}</a>
          : <Link href="/profile" className="flex items-center justify-center rounded-md border border-white/15 py-2.5 text-sm text-white/70">Add emergency contact</Link>}
      </div>
      {error && <p className="px-4 pb-3 text-xs text-destructive">{error}</p>}
    </div>
  );
}

/** The ambulance request: ready-to-send WhatsApp message, call buttons, family status. */
export function AmbulanceCard({ a, informed }) {
  if (!a) return null;
  return (
    <div data-testid="ambulance-card" className="overflow-hidden rounded-xl border border-destructive/40 bg-[#111]">
      <div className="flex items-center gap-3 px-4 py-3">
        <span className="flex size-8 items-center justify-center rounded-lg bg-destructive/15 text-destructive"><Ambulance className="size-4" /></span>
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-white">Ambulance request</div>
          <div className="text-xs text-white/45">To ambulance service · {prettyPhone(a.to)} · {new Date(a.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</div>
        </div>
      </div>
      <pre className="mx-4 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg bg-white/[0.04] p-3 font-sans text-xs leading-relaxed text-white/70">{a.message}</pre>
      <div className="flex flex-wrap items-center gap-2 px-4 py-3">
        <a href={a.waLink} target="_blank" rel="noreferrer" data-testid="ambulance-whatsapp" className={cn("flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-semibold", WA_GREEN)}>
          <MessageCircle className="size-4" /> Send on WhatsApp
        </a>
        <a href="tel:108" className="flex items-center gap-1.5 rounded-md bg-destructive px-3 py-2 text-sm font-semibold text-white"><PhoneCall className="size-4" /> Call 108</a>
        {a.nearestHospital?.phone && <a href={`tel:${a.nearestHospital.phone}`} className="flex items-center gap-1.5 rounded-md border border-white/15 px-3 py-2 text-sm text-white"><Hospital className="size-4" /> {a.nearestHospital.name}</a>}
      </div>
      {a.family && (
        <p className="flex items-center gap-1.5 border-t border-white/[0.06] px-4 py-2.5 text-xs text-white/60" data-testid="family-informed">
          {informed ? <CheckCircle2 className="size-3.5 text-success" /> : <Loader2 className="size-3.5 animate-spin" />}
          {informed ? `${a.family.name} was called and told.` : `Calling ${a.family.name} to tell them…`}
        </p>
      )}
      <p className="border-t border-white/[0.06] px-4 py-2 text-[11px] text-white/40">Press Send in WhatsApp to request the ambulance. If it is very serious, call 108 as well.</p>
    </div>
  );
}

/** A doctor appointment request: WhatsApp to the clinic with the details ready; the patient presses Send. */
export function AppointmentCard({ a }) {
  if (!a) return null;
  return (
    <div data-testid="appointment-card" className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#111]">
      <div className="flex items-center gap-3 px-4 py-3">
        <span className="flex size-8 items-center justify-center rounded-lg bg-coral/15 text-coral"><Stethoscope className="size-4" /></span>
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-white">Doctor appointment{a.doctor ? ` · ${/^dr/i.test(a.doctor) ? a.doctor : `Dr. ${a.doctor}`}` : ""}</div>
          <div className="flex items-center gap-1 text-xs text-white/45"><CalendarClock className="size-3" /> {a.when} · to clinic {prettyPhone(a.to)}</div>
        </div>
      </div>
      <pre className="mx-4 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg bg-white/[0.04] p-3 font-sans text-xs leading-relaxed text-white/70">{a.message}</pre>
      <div className="flex flex-wrap items-center gap-2 px-4 py-3">
        <a href={a.waLink} target="_blank" rel="noreferrer" data-testid="appointment-whatsapp" className={cn("flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-semibold", WA_GREEN)}>
          <MessageCircle className="size-4" /> Send on WhatsApp
        </a>
      </div>
      <p className="border-t border-white/[0.06] px-4 py-2 text-[11px] text-white/40">Press Send in WhatsApp. The clinic will reply with a time.</p>
    </div>
  );
}

/** A message for the family: opens WhatsApp with the text ready; the patient presses Send. */
export function FamilyCard({ f }) {
  if (!f) return null;
  return (
    <div data-testid="family-card" className="rounded-xl border border-white/[0.08] bg-[#111] px-4 py-3">
      <div className="flex items-start gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#25d366]/15 text-[#25d366]"><MessageCircle className="size-4" /></span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-white">Message for {f.to}</div>
          <p className="mt-0.5 text-sm text-white/60">{f.text}</p>
          <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs">
            {f.whatsapp && (
              <a href={f.whatsapp} target="_blank" rel="noreferrer" data-testid="family-whatsapp" className={cn("flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold", WA_GREEN)}>
                <MessageCircle className="size-4" /> Open WhatsApp &amp; send
              </a>
            )}
            {f.email?.ok && <span className="flex items-center gap-1 text-success"><Mail className="size-3.5" /> Also emailed</span>}
          </div>
        </div>
      </div>
    </div>
  );
}

/** A medicine that is not in the patient's prescriptions: what it is for, and yes / no. */
export function OffPrescriptionCard({ m, onAnswer, open }) {
  if (!m) return null;
  return (
    <div data-testid="offrx-card" className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#111]">
      <div className="flex gap-3 p-4">
        {m.imageUrl ? <img src={m.imageUrl} alt="" className="size-14 shrink-0 rounded-md bg-white/90 object-contain" /> : <span className="flex size-14 items-center justify-center rounded-md bg-white/5"><Pill className="size-5 text-white/40" /></span>}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-white">{m.name}</span>
            {m.allergy
              ? <span className="flex items-center gap-1 rounded-full bg-destructive/15 px-2 py-0.5 text-[11px] font-medium text-destructive"><ShieldAlert className="size-3" /> You are allergic to {m.allergy}</span>
              : m.rx
              ? <span className="flex items-center gap-1 rounded-full bg-destructive/15 px-2 py-0.5 text-[11px] font-medium text-destructive"><ShieldAlert className="size-3" /> Needs a prescription</span>
              : <span className="flex items-center gap-1 rounded-full bg-warning/15 px-2 py-0.5 text-[11px] font-medium text-warning"><AlertTriangle className="size-3" /> Not in your prescriptions</span>}
          </div>
          <p className="mt-1 text-sm text-white/60">Contains {m.generic}. Usually used for {m.use}.</p>
          <p className="mt-1 font-mono text-xs text-white/40">{m.pack} · ₹{m.price}</p>
        </div>
      </div>
      {!m.rx && !m.allergy && open && (
        <div className="flex gap-2 border-t border-white/[0.06] px-4 py-3">
          <button onClick={() => onAnswer("Yes, order it")} data-testid="offrx-yes" className="rounded-md bg-coral px-4 py-1.5 text-sm font-semibold text-black">Yes, order it</button>
          <button onClick={() => onAnswer("No")} data-testid="offrx-no" className="rounded-md border border-white/15 px-4 py-1.5 text-sm text-white">No</button>
        </div>
      )}
    </div>
  );
}

export function FamilyLog({ log }) {
  if (!log?.length) return <p className="text-sm text-white/40">Nothing yet. Order updates and ambulance requests are shared automatically.</p>;
  return (
    <ol className="space-y-3">
      {log.slice(0, 8).map((f, i) => (
        <li key={i} className="flex gap-3 text-sm">
          <Clock className="mt-0.5 size-3.5 shrink-0 text-white/30" />
          <div className="min-w-0">
            <p className="text-white/80">{f.text}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-white/40">
              {new Date(f.at).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
              {f.email?.ok && <span className="text-success">emailed</span>}
              {f.whatsapp && <a href={f.whatsapp} target="_blank" rel="noreferrer" className="text-[#25d366] hover:underline">WhatsApp</a>}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
