"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Stethoscope, CalendarClock, Loader2, MessageCircle } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { AppointmentCard, openWhatsApp, openBlank } from "@/components/EmergencyCards";
import { cn } from "@/lib/utils";

const REASONS = ["Regular check-up", "Medicine review", "Fever or cold", "Pain that is not going away", "Blood pressure / sugar check"];
const TIMES = ["Earliest available", "Today evening", "Tomorrow morning", "Tomorrow evening", "This week"];

export default function AppointmentsPage() {
  return <Suspense fallback={null}><Appointments /></Suspense>;
}

function Appointments() {
  const { user } = useAuth();
  const params = useSearchParams();
  const [reason, setReason] = useState(params.get("reason") || "");
  const [when, setWhen] = useState(TIMES[0]);
  const [doctor, setDoctor] = useState(user.doctorName || "");
  const [list, setList] = useState(null);
  const [latest, setLatest] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/appointments").then(setList).catch((e) => { setList([]); setError(e.message); });
  }, []);

  async function book(e) {
    e.preventDefault();
    const win = openBlank(); // opened during the click so the browser allows WhatsApp to open
    setBusy(true);
    setError("");
    try {
      const a = await api("/api/appointments", { method: "POST", body: JSON.stringify({ reason, when, doctor }) });
      setLatest(a);
      setList((l) => [a, ...(l || [])]);
      openWhatsApp(a.waLink, win);
    } catch (err) {
      win?.close();
      setError(err.message);
    }
    setBusy(false);
  }

  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      <div className="eyebrow">Doctor</div>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-white">Book an appointment</h1>
      <p className="mt-2 text-white/55">WhatsApp opens with your details, reason and medicines ready for the clinic. Just press Send, and they will reply with a time.</p>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        <form onSubmit={book} className="space-y-5 rounded-xl border border-white/[0.08] bg-[#111] p-5">
          <label className="block">
            <span className="text-sm font-medium text-white/70">Doctor</span>
            <input value={doctor} onChange={(e) => setDoctor(e.target.value)} placeholder="Your doctor (from your prescription)"
              className="mt-1.5 h-10 w-full rounded-md border border-white/10 bg-[#141414] px-3 text-sm text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none" />
          </label>

          <div>
            <span className="text-sm font-medium text-white/70">Reason</span>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {REASONS.map((r) => (
                <button type="button" key={r} onClick={() => setReason(r)}
                  className={cn("rounded-full border px-3 py-1.5 text-xs transition", reason === r ? "border-coral bg-coral/10 text-white" : "border-white/10 text-white/60 hover:border-white/25 hover:text-white")}>{r}</button>
              ))}
            </div>
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={200} placeholder="Or write it in your own words…" data-testid="appointment-reason"
              className="mt-2 w-full resize-none rounded-md border border-white/10 bg-[#141414] px-3 py-2 text-sm text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none" />
          </div>

          <div>
            <span className="flex items-center gap-1.5 text-sm font-medium text-white/70"><CalendarClock className="size-3.5" /> When suits you</span>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {TIMES.map((t) => (
                <button type="button" key={t} onClick={() => setWhen(t)}
                  className={cn("rounded-full border px-3 py-1.5 text-xs transition", when === t ? "border-coral bg-coral/10 text-white" : "border-white/10 text-white/60 hover:border-white/25 hover:text-white")}>{t}</button>
              ))}
            </div>
          </div>

          <button disabled={busy} data-testid="book-appointment"
            className="flex w-full items-center justify-center gap-2 rounded-md bg-[#25d366] py-3 text-sm font-semibold text-black transition hover:brightness-105 disabled:opacity-60">
            {busy ? <Loader2 className="size-4 animate-spin" /> : <MessageCircle className="size-4" />} Book on WhatsApp
          </button>
          {error && <p className="text-sm text-destructive">{error}</p>}
          {latest && <AppointmentCard a={latest} />}
        </form>

        <section className="rounded-xl border border-white/[0.08] bg-[#111] p-5">
          <h2 className="flex items-center gap-2 font-semibold text-white"><Stethoscope className="size-4 text-coral" /> Your requests</h2>
          <ul className="mt-4 divide-y divide-white/[0.06]" data-testid="appointments">
            {!list && <li className="py-6 text-center"><Loader2 className="mx-auto size-5 animate-spin text-white/40" /></li>}
            {list && !list.length && <li className="py-4 text-sm text-white/45">No appointment requests yet. You can also say “book a doctor appointment” in the chat.</li>}
            {list?.map((a) => (
              <li key={a.appointmentId} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-white">{a.reason || "Appointment"}{a.doctor ? ` · ${a.doctor}` : ""}</p>
                  <p className="text-xs text-white/45">{a.when} · asked {new Date(a.createdAt).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</p>
                </div>
                <a href={a.waLink} target="_blank" rel="noreferrer" className="rounded-md border border-white/15 p-2 text-white/70 hover:text-white" title="Open in WhatsApp again"><MessageCircle className="size-4" /></a>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <p className="mt-8 text-xs text-white/35">For a serious problem, don’t wait for an appointment: call 108 or use Emergency.</p>
    </div>
  );
}
