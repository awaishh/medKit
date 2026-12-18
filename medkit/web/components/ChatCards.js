"use client";
import { MessageCircle, Mail, Pill, AlertTriangle, ShieldAlert, Stethoscope, CalendarClock } from "lucide-react";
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
