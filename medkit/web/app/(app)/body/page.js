"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { Mic, Loader2, Sparkles, Siren, PhoneCall, Stethoscope, Pill, ShoppingBag, Trash2, Info, RotateCcw, Hand, Volume2, VolumeX } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { listenOnce, speak, speechSupported, stopSpeaking, voiceEnabled, setVoiceEnabled } from "@/lib/voice";
import { newChatId } from "@/lib/chats";
import IntensitySlider from "@/components/IntensitySlider";
import { cn } from "@/lib/utils";

const Body3D = dynamic(() => import("@/components/Body3D"), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-sm text-white/30">Loading 3D body…</div>,
});

const KINDS = ["Pain", "Swelling", "Stiffness", "Burning", "Numbness", "Itching", "Injury / fall"];
const SEV = (n) => (n <= 3 ? "bg-success" : n <= 6 ? "bg-warning" : "bg-destructive");

export default function BodyCheck() {
  const { user } = useAuth();
  const router = useRouter();
  const [sex, setSex] = useState(user.sex === "Male" ? "Male" : "Female");
  const [view, setView] = useState("front");
  const [part, setPart] = useState("");
  const [kind, setKind] = useState("Pain");
  const [severity, setSeverity] = useState(5);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [canTalk, setCanTalk] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [list, setList] = useState([]);
  const [voiceOn, setVoiceOn] = useState(true);

  const load = () => api("/api/symptoms").then(setList).catch(() => {});
  useEffect(() => { load(); setCanTalk(speechSupported()); setVoiceOn(voiceEnabled()); return () => stopSpeaking(); }, []);
  const toggleVoice = () => { setVoiceEnabled(!voiceOn); setVoiceOn(!voiceOn); };

  function choose(p) { setPart(p); setResult(null); setError(""); }

  async function dictate() {
    setListening(true);
    try {
      const t = await listenOnce(user.language === "hi-IN" ? "hi-IN" : "en-IN");
      setNote((n) => (n ? `${n} ${t}` : t));
    } catch (e) { setError(e.message); }
    setListening(false);
  }

  async function analyze() {
    if (!part) return setError("Tap the body where you feel it first");
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const r = await api("/api/symptoms/analyze", { method: "POST", body: JSON.stringify({ part, kind, severity, note }) });
      setResult(r.analysis);
      load();
      const a = r.analysis;
      speak(a.urgency === "emergency"
        ? `This could be serious. Please call 108 or ${user.emergencyContactName || "your family"} right now.`
        : `This looks like ${a.condition.toLowerCase()}. ${a.explanation}`, "en-IN");
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  }

  function orderInChat(m) {
    router.push(`/chat?c=${newChatId()}`);
    sessionStorage.setItem("medkit_prefill", `Please order ${m.name} ${m.strength || ""}`.trim());
  }

  async function remove(id) {
    await api(`/api/symptoms/${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => {});
    load();
  }

  const callTo = user.emergencyContactPhone || user.caregiverPhone;

  return (
    <div className="grid h-full min-h-screen lg:grid-cols-[minmax(0,1fr)_440px]">
      {/* 3D body */}
      <section className="relative min-h-[520px] bg-[radial-gradient(ellipse_at_50%_40%,#1d1612_0%,#0b0b0b_65%)]">
        <div className="absolute left-6 top-6 z-10">
          <div className="eyebrow">Body check</div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-white">Where do you feel it?</h1>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-white/45"><Hand className="size-3.5" /> Drag to turn · tap the exact spot</p>
        </div>
        <div className="absolute right-6 top-6 z-10 flex gap-2">
          <button onClick={toggleVoice} title={voiceOn ? "Voice on: tap to mute" : "Voice off: tap to unmute"}
            className="rounded-full border border-white/10 bg-black/40 p-2 text-white/60 transition hover:bg-white/10 hover:text-white">
            {voiceOn ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
          </button>
          <Seg value={sex} onChange={(v) => { setSex(v); setPart(""); setResult(null); }} options={[["Female", "Female"], ["Male", "Male"]]} />
          <Seg value={view} onChange={setView} options={[["front", "Front"], ["back", "Back"]]} />
        </div>
        <div className="absolute inset-0">
          <Body3D sex={sex} view={view} selected={part} onSelect={choose} />
        </div>
        {part && (
          <div className="absolute bottom-6 left-1/2 z-10 -translate-x-1/2 rounded-full border border-coral/40 bg-black/70 px-4 py-2 text-sm text-white backdrop-blur">
            <span className="text-coral">●</span> {part}
          </div>
        )}
      </section>

      {/* panel */}
      <aside className="overflow-y-auto border-l border-white/[0.06] bg-[#0e0e0e] p-6">
        {!part ? (
          <div className="flex h-56 flex-col items-center justify-center rounded-xl border border-dashed border-white/10 text-center">
            <Stethoscope className="size-6 text-coral" />
            <div className="mt-3 font-semibold text-white">Tap a spot on the body</div>
            <p className="mt-1 max-w-[16rem] text-sm text-white/45">medKit will work out what it may be and what could help.</p>
          </div>
        ) : (
          <div className="space-y-6">
            <div>
              <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/35">Selected</div>
              <div className="mt-1 text-2xl font-bold text-white">{part}</div>
            </div>

            <div>
              <div className="mb-2 text-sm font-medium text-white/70">What do you feel?</div>
              <div className="flex flex-wrap gap-1.5">
                {KINDS.map((k) => (
                  <button key={k} onClick={() => setKind(k)}
                    className={cn("rounded-full border px-3 py-1.5 text-sm transition", k === kind ? "border-coral bg-coral/10 text-white" : "border-white/10 text-white/55 hover:text-white")}>{k}</button>
                ))}
              </div>
            </div>

            <IntensitySlider value={severity} onChange={setSeverity} />

            <div>
              <div className="mb-2 text-sm font-medium text-white/70">Describe it <span className="text-white/35">(optional)</span></div>
              <div className="flex gap-2">
                <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="e.g. throbbing since morning, worse in light"
                  className="min-h-[68px] flex-1 resize-none rounded-lg border border-white/10 bg-[#141414] px-3 py-2 text-sm text-white placeholder:text-white/30 focus:border-white/25 focus:outline-none" />
                {canTalk && (
                  <button onClick={dictate} disabled={listening} title="Speak"
                    className={cn("w-11 rounded-lg border border-white/10 text-white/60 transition hover:text-white", listening && "mic-pulse bg-coral text-black")}>
                    {listening ? <Loader2 className="mx-auto size-4 animate-spin" /> : <Mic className="mx-auto size-4" />}
                  </button>
                )}
              </div>
            </div>

            {error && <p className="text-sm text-destructive">{error}</p>}
            <button onClick={analyze} disabled={busy}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-md bg-coral-deep font-mono text-sm font-semibold text-white ring-1 ring-coral/60 transition hover:bg-coral hover:text-black disabled:opacity-60">
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} {busy ? "Checking…" : "Check with medKit AI"}
            </button>

            {result && <Analysis a={result} callTo={callTo} user={user} onOrder={orderInChat} />}
          </div>
        )}

        <div className="mt-10">
          <div className="mb-2 font-mono text-[11px] uppercase tracking-[0.14em] text-white/35">Recently noted</div>
          {list.length === 0 && <p className="text-sm text-white/35">Nothing noted yet.</p>}
          <div className="divide-y divide-white/[0.06]">
            {list.slice(0, 6).map((s) => (
              <div key={s.symptomId} className="group flex items-start gap-3 py-2.5">
                <span className={cn("mt-1 size-2 shrink-0 rounded-full", SEV(s.severity))} />
                <div className="min-w-0 flex-1">
                  <div className="text-sm text-white">{s.kind} · {s.part} <span className="font-mono text-xs text-white/40">{s.severity}/10</span></div>
                  {s.note && <div className="truncate text-xs text-white/40">“{s.note}”</div>}
                </div>
                <button onClick={() => remove(s.symptomId)} className="hidden text-white/30 hover:text-white group-hover:block" title="Remove"><Trash2 className="size-3.5" /></button>
              </div>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}

function Seg({ value, onChange, options }) {
  return (
    <div className="flex rounded-lg border border-white/10 bg-black/50 p-0.5 backdrop-blur">
      {options.map(([v, l]) => (
        <button key={v} onClick={() => onChange(v)} className={cn("rounded-md px-3 py-1.5 text-sm transition", value === v ? "bg-white/10 text-white" : "text-white/45 hover:text-white")}>{l}</button>
      ))}
    </div>
  );
}

function Analysis({ a, callTo, user, onOrder }) {
  const emergency = a.urgency === "emergency";
  return (
    <div className="space-y-4 rounded-xl border border-white/[0.08] bg-[#121212] p-4">
      <div>
        <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-coral"><Sparkles className="size-3" /> Likely</div>
        <div className="mt-1 text-xl font-bold text-white">{a.condition}</div>
        {a.explanation && <p className="mt-1.5 text-sm leading-relaxed text-white/65">{a.explanation}</p>}
      </div>

      {emergency ? (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3">
          <div className="flex items-center gap-2 font-semibold text-destructive"><Siren className="size-4" /> Get help now</div>
          <p className="mt-1 text-sm text-white/70">{a.warning || "This could be serious. Don't wait."}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <a href="tel:108" className="flex items-center justify-center gap-1.5 rounded-md bg-destructive py-2 text-sm font-semibold text-white"><Siren className="size-4" /> Call 108</a>
            {callTo && <a href={`tel:${callTo}`} className="flex items-center justify-center gap-1.5 rounded-md border border-white/15 py-2 text-sm text-white"><PhoneCall className="size-4" /> {user.emergencyContactName?.split(" ")[0] || "Family"}</a>}
          </div>
        </div>
      ) : (
        <>
          {a.prescribed.length > 0 && (
            <div>
              <div className="mb-1.5 text-sm font-medium text-white/70">From your prescriptions</div>
              {a.prescribed.map((m) => (
                <div key={m.medicineId} className="flex items-center gap-3 rounded-lg border border-white/[0.08] px-3 py-2.5">
                  <Pill className="size-4 text-coral" />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-white">{m.name} {m.strength}</div>
                    <div className="truncate text-xs text-white/45">{[m.frequency, m.instructions].filter(Boolean).join(" · ")} · {m.doctorName}</div>
                  </div>
                  <button onClick={() => onOrder(m)} className="flex items-center gap-1 rounded-md border border-white/10 px-2 py-1 text-xs text-white/70 hover:text-white"><ShoppingBag className="size-3" /> Order</button>
                </div>
              ))}
            </div>
          )}
          {a.otc.length > 0 && (
            <div>
              <div className="mb-1.5 text-sm font-medium text-white/70">Over the counter, may help</div>
              <div className="space-y-1.5">
                {a.otc.map((o) => (
                  <div key={o.name} className="rounded-lg border border-white/[0.08] px-3 py-2.5">
                    <div className="text-sm font-semibold text-white">{o.name} <span className="font-normal text-white/40">· {o.generic}</span></div>
                    <div className="text-xs text-white/45">{o.note}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
          {a.selfCare.length > 0 && (
            <div>
              <div className="mb-1.5 text-sm font-medium text-white/70">What you can do</div>
              <ul className="space-y-1 text-sm text-white/65">{a.selfCare.map((s) => <li key={s} className="flex gap-2"><span className="text-coral">–</span>{s}</li>)}</ul>
            </div>
          )}
          {(a.urgency === "see_doctor" || a.warning) && (
            <div className={cn("rounded-lg px-3 py-2 text-sm", a.urgency === "see_doctor" ? "bg-warning/10 text-warning" : "bg-white/[0.04] text-white/55")}>
              <Stethoscope className="mr-1.5 inline size-3.5" />{a.warning || "If it doesn't improve in 2–3 days, see your doctor."}
            </div>
          )}
          <a href={`/appointments?reason=${encodeURIComponent(a.condition)}`} data-testid="body-appointment"
            className="flex items-center justify-center gap-1.5 rounded-md border border-white/15 py-2 text-sm font-medium text-white hover:bg-white/[0.04]">
            <Stethoscope className="size-4 text-coral" /> Book a doctor appointment
          </a>
        </>
      )}
      <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-white/35"><Info className="mt-px size-3 shrink-0" /> {a.disclaimer}</p>
    </div>
  );
}
