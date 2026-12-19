"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Stethoscope, CalendarClock, Loader2, MessageCircle, Plus, Check, X, Trash2, Phone } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { AppointmentCard, openWhatsApp, openBlank } from "@/components/ChatCards";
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
  const [doctors, setDoctors] = useState(null); // saved doctors + those found on prescriptions
  const [doctorId, setDoctorId] = useState("");
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ name: "", clinic: "", phone: "" });
  const [list, setList] = useState(null);
  const [latest, setLatest] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/appointments").then(setList).catch((e) => { setList([]); setError(e.message); });
    loadDoctors();
  }, []);

  async function loadDoctors(select) {
    const d = await api("/api/doctors").catch(() => []);
    setDoctors(d);
    setDoctorId((cur) => select || (d.some((x) => x.id === cur) ? cur : d[0]?.id || ""));
    if (!d.length) setAdding(true);
  }
  async function addDoctor(e) {
    e.preventDefault();
    setError("");
    try {
      const doc = await api("/api/doctors", { method: "POST", body: JSON.stringify(draft) });
      setDraft({ name: "", clinic: "", phone: "" });
      setAdding(false);
      await loadDoctors(doc.id);
    } catch (err) {
      setError(err.message);
    }
  }
  async function removeDoctor(id) {
    await api(`/api/doctors/${id}`, { method: "DELETE" }).catch(() => {});
    await loadDoctors();
  }
  const chosen = doctors?.find((d) => d.id === doctorId);

  // one-time booking: type any doctor's details and press Enter; nothing is saved to "Your doctors"
  const [quick, setQuick] = useState({ name: "", phone: "", reason: "" });
  const [quickBusy, setQuickBusy] = useState(false);
  const [quickError, setQuickError] = useState("");
  async function bookOnce(e) {
    e.preventDefault();
    const win = openBlank(); // opened during the key press / click so WhatsApp is not blocked
    setQuickBusy(true);
    setQuickError("");
    try {
      const a = await api("/api/appointments", { method: "POST", body: JSON.stringify({ reason: quick.reason, when: "Earliest available", oneTime: { name: quick.name, phone: quick.phone } }) });
      setList((l) => [a, ...(l || [])]);
      setQuick({ name: "", phone: "", reason: "" });
      openWhatsApp(a.waLink, win);
    } catch (err) {
      win?.close();
      setQuickError(err.message);
    }
    setQuickBusy(false);
  }

  async function book(e) {
    e.preventDefault();
    const win = openBlank(); // opened during the click so the browser allows WhatsApp to open
    setBusy(true);
    setError("");
    try {
      const a = await api("/api/appointments", { method: "POST", body: JSON.stringify({ reason, when, doctorId: chosen?.saved ? chosen.id : undefined, doctor: chosen && !chosen.saved ? chosen.name : undefined }) });
      setLatest(a);
      loadDoctors(a.doctorId); // a doctor from a prescription is saved once booked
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
      <p className="mt-2 text-white/55">Pick your doctor, and WhatsApp opens with your details, reason and medicines ready. Just press Send, and they will reply with a time.</p>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        <div className="space-y-5 rounded-xl border border-white/[0.08] bg-[#111] p-5">
          {/* your doctors: one tap to choose */}
          <div>
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-white/70">Your doctors</span>
              {!adding && (
                <button type="button" onClick={() => setAdding(true)} className="flex items-center gap-1 text-xs font-semibold text-coral hover:underline" data-testid="add-doctor">
                  <Plus className="size-3.5" /> Add a doctor
                </button>
              )}
            </div>
            <div className="mt-2 grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Choose a doctor" data-testid="doctors">
              {!doctors && <div className="py-4"><Loader2 className="size-4 animate-spin text-white/40" /></div>}
              {doctors?.map((d) => {
                const on = d.id === doctorId;
                return (
                  <div key={d.id} role="radio" aria-checked={on} tabIndex={0} onClick={() => setDoctorId(d.id)} onKeyDown={(e) => e.key === "Enter" && setDoctorId(d.id)}
                    className={cn("group relative cursor-pointer rounded-lg border p-3 text-left transition", on ? "border-coral bg-coral/[0.07]" : "border-white/10 hover:border-white/25")}>
                    <div className="flex items-start gap-3">
                      <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-bold", on ? "bg-coral text-black" : "bg-white/[0.06] text-white/70")}>
                        {on ? <Check className="size-4" /> : d.name.replace(/^Dr\.?\s*/, "").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase()}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-white">{d.name}</p>
                        <p className="truncate text-xs text-white/45">{d.clinic || d.speciality || (d.source === "prescription" ? "From your prescription" : d.source === "booking" ? "Booked before" : d.source === "profile" ? "From your profile" : "Saved doctor")}</p>
                        <p className="mt-1 flex items-center gap-1 text-[11px] text-white/40">
                          <Phone className="size-3" /> {d.phone ? `WhatsApp ${d.phone}` : "Via the clinic line"}
                          {d.lastBooked && <span>· booked {new Date(d.lastBooked).toLocaleDateString([], { day: "numeric", month: "short" })}</span>}
                        </p>
                      </div>
                    </div>
                    {d.saved && (
                      <button type="button" onClick={(e) => { e.stopPropagation(); removeDoctor(d.id); }} title="Remove from your doctors"
                        className="absolute right-2 top-2 hidden rounded p-1 text-white/30 hover:text-destructive group-hover:block"><Trash2 className="size-3.5" /></button>
                    )}
                  </div>
                );
              })}
            </div>
            {adding && (
              <form onSubmit={addDoctor} className="mt-3 space-y-2 rounded-lg border border-white/10 bg-white/[0.02] p-3" data-testid="doctor-form">
                <div className="grid gap-2 sm:grid-cols-2">
                  <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Doctor's name" required
                    className="h-9 rounded-md border border-white/10 bg-[#141414] px-3 text-sm text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none" />
                  <input value={draft.clinic} onChange={(e) => setDraft({ ...draft, clinic: e.target.value })} placeholder="Clinic or hospital (optional)"
                    className="h-9 rounded-md border border-white/10 bg-[#141414] px-3 text-sm text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none" />
                </div>
                <input value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} placeholder="Doctor's WhatsApp number (optional, 10 digits)" inputMode="tel"
                  className="h-9 w-full rounded-md border border-white/10 bg-[#141414] px-3 text-sm text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none" />
                <div className="flex gap-2">
                  <button className="rounded-md bg-coral px-3 py-1.5 text-xs font-semibold text-black">Save doctor</button>
                  {doctors?.length > 0 && <button type="button" onClick={() => setAdding(false)} className="flex items-center gap-1 rounded-md border border-white/10 px-3 py-1.5 text-xs text-white/70"><X className="size-3" /> Cancel</button>}
                </div>
              </form>
            )}
          </div>

        <form onSubmit={book} className="space-y-5">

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
            {busy ? <Loader2 className="size-4 animate-spin" /> : <MessageCircle className="size-4" />} {chosen ? `Book ${chosen.name} on WhatsApp` : "Book on WhatsApp"}
          </button>
          {error && <p className="text-sm text-destructive">{error}</p>}
          {latest && <AppointmentCard a={latest} />}
        </form>
        </div>

        <div className="space-y-6">
        {/* a doctor who is not in your list: type the details, press Enter, WhatsApp opens (not saved) */}
        <form onSubmit={bookOnce} className="rounded-xl border border-white/[0.08] bg-[#111] p-5" data-testid="quick-book">
          <h2 className="flex items-center gap-2 font-semibold text-white"><MessageCircle className="size-4 text-[#25d366]" /> Another doctor</h2>
          <p className="mt-1 text-sm text-white/45">Type the details and press Enter. WhatsApp opens with your request; this doctor is not saved.</p>
          <div className="mt-3 space-y-2">
            <div className="grid gap-2 sm:grid-cols-2">
              <input value={quick.name} onChange={(e) => setQuick({ ...quick, name: e.target.value })} placeholder="Doctor's name" required
                className="h-10 rounded-md border border-white/10 bg-[#141414] px-3 text-sm text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none" />
              <input value={quick.phone} onChange={(e) => setQuick({ ...quick, phone: e.target.value })} placeholder="WhatsApp number" inputMode="tel" required
                className="h-10 rounded-md border border-white/10 bg-[#141414] px-3 text-sm text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none" />
            </div>
            <input value={quick.reason} onChange={(e) => setQuick({ ...quick, reason: e.target.value })} placeholder="Reason (optional), then press Enter"
              className="h-10 w-full rounded-md border border-white/10 bg-[#141414] px-3 text-sm text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none" />
            <button disabled={quickBusy} className="flex w-full items-center justify-center gap-2 rounded-md border border-[#25d366]/60 py-2 text-sm font-semibold text-white transition hover:bg-[#25d366]/10 disabled:opacity-60">
              {quickBusy ? <Loader2 className="size-4 animate-spin" /> : <MessageCircle className="size-4 text-[#25d366]" />} Open WhatsApp
            </button>
            {quickError && <p className="text-sm text-destructive">{quickError}</p>}
          </div>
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
      </div>

      <p className="mt-8 text-xs text-white/35">For a serious problem, don’t wait for an appointment: call 108.</p>
    </div>
  );
}
