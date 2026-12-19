"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Stethoscope, CalendarClock, Loader2, MessageCircle, Plus, X, Trash2, Phone, UserRound, ChevronRight, History } from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardAction, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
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

  // squared, flat look: shadcn cards with small corners
  const card = "rounded-sm bg-[#101010] ring-white/[0.08]";
  const field = "h-10 rounded-sm border-white/10 bg-[#0b0b0b] text-sm";
  const chip = (on) => cn("rounded-sm border px-3 py-1.5 text-xs transition", on ? "border-coral bg-coral/10 text-white" : "border-white/10 text-white/60 hover:border-white/25 hover:text-white");
  const initials = (n) => n.replace(/^Dr\.?\s*/, "").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const sourceText = (d) => d.clinic || d.speciality || (d.source === "prescription" ? "From your prescription" : d.source === "booking" ? "Booked before" : d.source === "profile" ? "From your profile" : "Saved doctor");

  return (
    <div className="mx-auto max-w-6xl px-6 py-10">
      <div className="eyebrow">Doctor</div>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-white">Book an appointment</h1>
      <p className="mt-2 max-w-2xl text-white/55">Choose your doctor and WhatsApp opens with your details, reason and current medicines ready. Press Send and the clinic replies with a time.</p>

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[1.35fr_1fr]">
        {/* ---------- book with one of your doctors ---------- */}
        <Card className={card}>
          <CardHeader className="border-b border-white/[0.06]">
            <CardTitle className="text-base font-semibold text-white">Book with your doctor</CardTitle>
            <CardDescription>Doctors you saved, and the ones on your prescriptions.</CardDescription>
            <CardAction>
              {!adding && (
                <Button variant="outline" size="sm" className="rounded-sm" onClick={() => setAdding(true)} data-testid="add-doctor">
                  <Plus /> Add doctor
                </Button>
              )}
            </CardAction>
          </CardHeader>

          <CardContent className="space-y-6">
            {/* 1. doctor */}
            <section>
              <Label className="mb-2 text-xs font-medium uppercase tracking-[0.12em] text-white/40">1 · Doctor</Label>
              <div className="divide-y divide-white/[0.06] overflow-hidden rounded-sm border border-white/[0.08]" role="radiogroup" aria-label="Choose a doctor" data-testid="doctors">
                {!doctors && <div className="flex items-center gap-2 px-4 py-4 text-sm text-white/40"><Loader2 className="size-4 animate-spin" /> Loading your doctors…</div>}
                {doctors && !doctors.length && !adding && <div className="px-4 py-4 text-sm text-white/45">No doctors yet. Add one to book in one tap next time.</div>}
                {doctors?.map((d) => {
                  const on = d.id === doctorId;
                  return (
                    <div key={d.id} role="radio" aria-checked={on} tabIndex={0} onClick={() => setDoctorId(d.id)} onKeyDown={(e) => e.key === "Enter" && setDoctorId(d.id)}
                      className={cn("group relative flex cursor-pointer items-center gap-3 px-4 py-3 transition", on ? "bg-coral/[0.06]" : "hover:bg-white/[0.02]")}>
                      <span className={cn("absolute inset-y-0 left-0 w-0.5", on ? "bg-coral" : "bg-transparent")} />
                      <span className={cn("flex size-4 shrink-0 items-center justify-center rounded-full border", on ? "border-coral" : "border-white/25")}>
                        {on && <span className="size-2 rounded-full bg-coral" />}
                      </span>
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-sm bg-white/[0.05] text-xs font-semibold text-white/70">{initials(d.name)}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-white">{d.name}</p>
                        <p className="truncate text-xs text-white/45">{sourceText(d)}</p>
                      </div>
                      <div className="hidden shrink-0 text-right sm:block">
                        <Badge variant="outline" className="rounded-sm border-white/10 font-normal text-white/55">
                          <Phone /> {d.phone ? d.phone : "Clinic line"}
                        </Badge>
                        {d.lastBooked && <p className="mt-1 text-[11px] text-white/35">Booked {new Date(d.lastBooked).toLocaleDateString([], { day: "numeric", month: "short" })}</p>}
                      </div>
                      {d.saved && (
                        <Button variant="ghost" size="icon-sm" title="Remove from your doctors" className="rounded-sm text-white/30 opacity-0 transition group-hover:opacity-100 hover:text-destructive"
                          onClick={(e) => { e.stopPropagation(); removeDoctor(d.id); }}><Trash2 /></Button>
                      )}
                    </div>
                  );
                })}
              </div>

              {adding && (
                <form onSubmit={addDoctor} className="mt-3 space-y-3 rounded-sm border border-white/[0.08] bg-white/[0.015] p-4" data-testid="doctor-form">
                  <p className="text-sm font-medium text-white">New doctor</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5"><Label className="text-xs text-white/50">Name</Label><Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Dr. Sharma" required className={field} /></div>
                    <div className="space-y-1.5"><Label className="text-xs text-white/50">Clinic or hospital</Label><Input value={draft.clinic} onChange={(e) => setDraft({ ...draft, clinic: e.target.value })} placeholder="Optional" className={field} /></div>
                  </div>
                  <div className="space-y-1.5"><Label className="text-xs text-white/50">WhatsApp number</Label><Input value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} placeholder="Optional, 10 digits (else the clinic line is used)" inputMode="tel" className={field} /></div>
                  <div className="flex gap-2">
                    <Button type="submit" size="sm" className="rounded-sm bg-coral text-black hover:bg-coral/90">Save doctor</Button>
                    {doctors?.length > 0 && <Button type="button" variant="ghost" size="sm" className="rounded-sm" onClick={() => setAdding(false)}><X /> Cancel</Button>}
                  </div>
                </form>
              )}
            </section>

            <Separator className="bg-white/[0.06]" />

            {/* 2. reason */}
            <section>
              <Label className="mb-2 text-xs font-medium uppercase tracking-[0.12em] text-white/40">2 · Reason</Label>
              <div className="flex flex-wrap gap-2">
                {REASONS.map((r) => <button type="button" key={r} onClick={() => setReason(r)} className={chip(reason === r)}>{r}</button>)}
              </div>
              <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={200} placeholder="Or describe it in your own words…" data-testid="appointment-reason"
                className="mt-2 min-h-0 resize-none rounded-sm border-white/10 bg-[#0b0b0b] text-sm" />
            </section>

            {/* 3. when */}
            <section>
              <Label className="mb-2 flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.12em] text-white/40"><CalendarClock className="size-3.5" /> 3 · When suits you</Label>
              <div className="flex flex-wrap gap-2">
                {TIMES.map((t) => <button type="button" key={t} onClick={() => setWhen(t)} className={chip(when === t)}>{t}</button>)}
              </div>
            </section>

            {error && <p className="rounded-sm border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
            {latest && <AppointmentCard a={latest} />}
          </CardContent>

          <CardFooter className="border-t border-white/[0.06] bg-transparent py-4">
            <form onSubmit={book} className="flex w-full items-center justify-between gap-4">
              <p className="hidden min-w-0 truncate text-xs text-white/40 sm:block">{chosen ? `${chosen.name}${chosen.phone ? " · WhatsApp " + chosen.phone : " · via the clinic line"}` : "Choose a doctor"}</p>
              <Button disabled={busy || !chosen} data-testid="book-appointment" className="h-10 rounded-sm bg-[#25d366] px-5 font-semibold text-black hover:bg-[#25d366]/90">
                {busy ? <Loader2 className="animate-spin" /> : <MessageCircle />} {chosen ? `Book ${chosen.name}` : "Book appointment"}
              </Button>
            </form>
          </CardFooter>
        </Card>

        <div className="space-y-6">
          {/* ---------- a doctor not in the list: type, press Enter, WhatsApp opens (not saved) ---------- */}
          <Card className={card} data-testid="quick-book">
            <CardHeader className="border-b border-white/[0.06]">
              <CardTitle className="flex items-center gap-2 text-base font-semibold text-white"><UserRound className="size-4 text-white/50" /> Another doctor</CardTitle>
              <CardDescription>One-time request. This doctor is not saved.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={bookOnce} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5"><Label className="text-xs text-white/50">Doctor's name</Label><Input value={quick.name} onChange={(e) => setQuick({ ...quick, name: e.target.value })} placeholder="Dr. Mehra" required className={field} /></div>
                  <div className="space-y-1.5"><Label className="text-xs text-white/50">WhatsApp number</Label><Input value={quick.phone} onChange={(e) => setQuick({ ...quick, phone: e.target.value })} placeholder="10 digits" inputMode="tel" required className={field} /></div>
                </div>
                <div className="space-y-1.5"><Label className="text-xs text-white/50">Reason</Label><Input value={quick.reason} onChange={(e) => setQuick({ ...quick, reason: e.target.value })} placeholder="Optional, then press Enter" className={field} /></div>
                {quickError && <p className="text-sm text-destructive">{quickError}</p>}
                <Button disabled={quickBusy} variant="outline" className="h-10 w-full rounded-sm border-[#25d366]/50 hover:bg-[#25d366]/10">
                  {quickBusy ? <Loader2 className="animate-spin" /> : <MessageCircle className="text-[#25d366]" />} Open WhatsApp <ChevronRight className="ml-auto opacity-50" />
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* ---------- recent requests ---------- */}
          <Card className={card}>
            <CardHeader className="border-b border-white/[0.06]">
              <CardTitle className="flex items-center gap-2 text-base font-semibold text-white"><History className="size-4 text-white/50" /> Recent requests</CardTitle>
              <CardDescription>Open any request in WhatsApp again.</CardDescription>
            </CardHeader>
            <CardContent className="px-0">
              <ul className="divide-y divide-white/[0.06]" data-testid="appointments">
                {!list && <li className="flex items-center gap-2 px-4 py-4 text-sm text-white/40"><Loader2 className="size-4 animate-spin" /> Loading…</li>}
                {list && !list.length && <li className="px-4 py-4 text-sm text-white/45">No requests yet. You can also say “book a doctor appointment” in the chat.</li>}
                {list?.map((a) => (
                  <li key={a.appointmentId} className="flex items-center gap-3 px-4 py-3">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-sm bg-white/[0.05]"><Stethoscope className="size-4 text-white/50" /></span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-white">{a.doctor || "Doctor"}{a.reason ? <span className="font-normal text-white/50"> · {a.reason}</span> : null}</p>
                      <p className="text-xs text-white/40">{a.when} · {new Date(a.createdAt).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</p>
                    </div>
                    <Button asChild variant="ghost" size="icon-sm" className="rounded-sm text-white/50 hover:text-[#25d366]" title="Open in WhatsApp again">
                      <a href={a.waLink} target="_blank" rel="noreferrer"><MessageCircle /></a>
                    </Button>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>

      <p className="mt-8 text-xs text-white/35">For a serious problem, don’t wait for an appointment: call 108.</p>
    </div>
  );
}
