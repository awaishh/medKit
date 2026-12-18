"use client";
import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Siren, Ambulance, PhoneCall, MessageCircle, Mail, CheckCircle2, AlertTriangle, Loader2, Hospital, X, Clock } from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

const MapView = dynamic(() => import("@/components/MapView"), { ssr: false, loading: () => <div className="h-full animate-pulse bg-white/5" /> });

const STEPS = ["REQUESTED", "ASSIGNED", "ON_THE_WAY", "ARRIVED"];
const TITLE = { REQUESTED: "Ambulance requested", ASSIGNED: "Ambulance assigned", ON_THE_WAY: "Ambulance on the way", ARRIVED: "Ambulance arrived", CANCELLED: "Ambulance cancelled" };

/** Shown when the chat sounds like an emergency: book an ambulance, call 108, call the family. */
export function EmergencyCard({ user, onBooked }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const callTo = user.emergencyContactPhone || user.caregiverPhone;
  const who = (user.emergencyContactName || user.caregiverName || "Family").split(" ")[0];

  async function book() {
    setBusy(true);
    setError("");
    try {
      onBooked?.(await api("/api/emergency/ambulance", { method: "POST", body: JSON.stringify({ reason: "Booked from chat" }) }));
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
    setConfirm(false);
  }

  return (
    <div data-testid="emergency-card" className="overflow-hidden rounded-xl border border-destructive/40 bg-destructive/[0.07]">
      <div className="flex items-center gap-3 px-4 py-3">
        <span className="flex size-8 items-center justify-center rounded-lg bg-destructive/20 text-destructive"><Siren className="size-4" /></span>
        <div className="flex-1">
          <div className="font-semibold text-white">Need help right now?</div>
          <div className="text-xs text-white/55">If this is serious, call 108 first.</div>
        </div>
      </div>
      <div className="grid gap-2 px-4 pb-4 sm:grid-cols-3">
        <a href="tel:108" className="flex items-center justify-center gap-1.5 rounded-md bg-destructive py-2.5 text-sm font-semibold text-white"><PhoneCall className="size-4" /> Call 108</a>
        {confirm ? (
          <button onClick={book} disabled={busy} data-testid="confirm-ambulance" className="flex items-center justify-center gap-1.5 rounded-md bg-white py-2.5 text-sm font-semibold text-black">
            {busy ? <Loader2 className="size-4 animate-spin" /> : <><Ambulance className="size-4" /> Yes, send it</>}
          </button>
        ) : (
          <button onClick={() => setConfirm(true)} data-testid="book-ambulance" className="flex items-center justify-center gap-1.5 rounded-md border border-white/15 py-2.5 text-sm font-semibold text-white hover:bg-white/5"><Ambulance className="size-4" /> Book ambulance</button>
        )}
        {callTo ? <a href={`tel:${callTo}`} className="flex items-center justify-center gap-1.5 rounded-md border border-white/15 py-2.5 text-sm text-white hover:bg-white/5"><PhoneCall className="size-4" /> Call {who}</a>
          : <Link href="/profile" className="flex items-center justify-center rounded-md border border-white/15 py-2.5 text-sm text-white/70">Add emergency contact</Link>}
      </div>
      {confirm && !busy && <p className="px-4 pb-3 text-xs text-white/60">An ambulance will be sent to your current location and {who} will be told.</p>}
      {error && <p className="px-4 pb-3 text-xs text-destructive">{error}</p>}
    </div>
  );
}

/** Live ambulance tracker (updates come over the socket). */
export function AmbulanceCard({ a, onCancel }) {
  if (!a) return null;
  const stage = STEPS.indexOf(a.status);
  const done = a.status === "ARRIVED";
  const cancelled = a.status === "CANCELLED";
  return (
    <div data-testid="ambulance-card" data-status={a.status} className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#111]">
      <div className="flex items-center gap-3 px-4 py-3">
        <span className={cn("flex size-8 items-center justify-center rounded-lg", done ? "bg-success/15 text-success" : cancelled ? "bg-white/10 text-white/50" : "bg-destructive/15 text-destructive")}>
          <Ambulance className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-white">{TITLE[a.status] || "Ambulance"}</div>
          <div className="truncate text-xs text-white/45">{a.hospital?.name}{a.unit ? ` · ${a.unit}` : ""}</div>
        </div>
        {!done && !cancelled && a.etaMins != null && <span className="rounded-md bg-destructive/15 px-2 py-1 font-mono text-xs font-semibold text-destructive">{a.etaMins} min</span>}
      </div>
      {!cancelled && (
        <div className="flex gap-1 px-4 pb-3">
          {STEPS.map((s, i) => <div key={s} className={cn("h-1 flex-1 rounded-full", i <= stage ? "bg-destructive" : "bg-white/10")} />)}
        </div>
      )}
      {!cancelled && a.home && a.hospital && (
        <div className="map-dark h-52 border-t border-white/[0.06]">
          <MapView pickup={{ ...a.hospital, label: a.hospital.name }} drop={{ ...a.home, label: "You" }} route={a.route} pickupEmoji="🏥" riderEmoji="🚑"
            rider={a.position || (a.status === "ARRIVED" ? a.home : null)} />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.06] px-4 py-3">
        <a href="tel:108" className="flex items-center gap-1.5 rounded-md bg-destructive px-3 py-1.5 text-xs font-semibold text-white"><PhoneCall className="size-3.5" /> Call 108</a>
        {a.hospital?.phone && <a href={`tel:${a.hospital.phone}`} className="flex items-center gap-1.5 rounded-md border border-white/15 px-3 py-1.5 text-xs text-white"><Hospital className="size-3.5" /> Call hospital</a>}
        {!done && !cancelled && onCancel && <button onClick={onCancel} className="ml-auto flex items-center gap-1 text-xs text-white/50 hover:text-white"><X className="size-3.5" /> Cancel</button>}
      </div>
      {a.demo && <p className="flex items-center gap-1.5 border-t border-white/[0.06] px-4 py-2 text-[11px] text-white/40"><AlertTriangle className="size-3" /> Demo dispatch: no real ambulance is sent. In a real emergency call 108.</p>}
    </div>
  );
}

/** Receipt for an update sent to the family: email status and a one-tap WhatsApp button. */
export function FamilyCard({ f }) {
  if (!f) return null;
  return (
    <div data-testid="family-card" className="rounded-xl border border-white/[0.08] bg-[#111] px-4 py-3">
      <div className="flex items-start gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-coral/10 text-coral"><MessageCircle className="size-4" /></span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-white">Message for {f.to}</div>
          <p className="mt-0.5 text-sm text-white/60">{f.text}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            {f.email ? (
              f.email.ok
                ? <span className="flex items-center gap-1 text-success"><CheckCircle2 className="size-3.5" /> Email sent to {f.email.to}</span>
                : <span className="flex items-center gap-1 text-white/45" title={f.email.reason}><Mail className="size-3.5" /> Email not sent</span>
            ) : <span className="flex items-center gap-1 text-white/40"><Mail className="size-3.5" /> No email in profile</span>}
            {f.whatsapp && (
              <a href={f.whatsapp} target="_blank" rel="noreferrer" className="flex items-center gap-1 rounded-md bg-[#25d366] px-2.5 py-1 font-semibold text-black">
                <MessageCircle className="size-3.5" /> Send on WhatsApp
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function FamilyLog({ log }) {
  if (!log?.length) return <p className="text-sm text-white/40">Nothing sent yet. Order updates and emergencies are shared automatically.</p>;
  return (
    <ol className="space-y-3">
      {log.slice(0, 8).map((f, i) => (
        <li key={i} className="flex gap-3 text-sm">
          <Clock className="mt-0.5 size-3.5 shrink-0 text-white/30" />
          <div className="min-w-0">
            <p className="text-white/80">{f.text}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-white/40">
              {new Date(f.at).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
              {f.email && <span className={f.email.ok ? "text-success" : ""}>{f.email.ok ? "emailed" : "email not sent"}</span>}
              {f.whatsapp && <a href={f.whatsapp} target="_blank" rel="noreferrer" className="text-[#25d366] hover:underline">WhatsApp</a>}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
