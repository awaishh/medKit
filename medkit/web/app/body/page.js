"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Hand, Mic, Loader2, Save, Trash2, Siren, PhoneCall, CheckCircle2, MapPin, Info } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { listenOnce, speak, speechSupported } from "@/lib/voice";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

// three.js needs the browser
const Skeleton3D = dynamic(() => import("@/components/Skeleton3D"), {
  ssr: false,
  loading: () => <div className="skel flex items-center justify-center text-muted-foreground">Loading 3D body…</div>,
});

const KINDS = ["Pain", "Swelling", "Stiffness", "Numbness / tingling", "Burning", "Itching", "Injury / fall"];
const ALL_PARTS = [
  "Head", "Neck", "Chest", "Upper back", "Lower back", "Stomach / belly", "Hips / pelvis",
  "Left shoulder", "Right shoulder", "Left elbow", "Right elbow", "Left hand", "Right hand",
  "Left hip", "Right hip", "Left knee", "Right knee", "Left foot", "Right foot",
];
const FACES = ["🙂", "🙂", "😐", "😐", "😟", "😟", "😣", "😣", "😫", "😭"];
const SEV_COLOR = (n) => (n <= 3 ? "bg-emerald-500" : n <= 5 ? "bg-amber-400" : n <= 7 ? "bg-orange-500" : "bg-rose-600");
const SEV_LABEL = (n) => (n <= 3 ? "Mild" : n <= 5 ? "Moderate" : n <= 7 ? "Strong" : "Severe");

function isSerious({ part, kind, severity }) {
  return severity >= 8 || kind === "Injury / fall" || (/chest|head/i.test(part) && kind === "Pain" && severity >= 5);
}

export default function BodyPage() {
  const { user } = useAuth();
  const [part, setPart] = useState("");
  const [kind, setKind] = useState("Pain");
  const [severity, setSeverity] = useState(5);
  const [note, setNote] = useState("");
  const [list, setList] = useState([]);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [saved, setSaved] = useState(null);
  const [error, setError] = useState("");
  const [canTalk, setCanTalk] = useState(false);

  const load = () => api("/api/symptoms").then(setList).catch((e) => setError(e.message));
  useEffect(() => { load(); setCanTalk(speechSupported()); }, []);

  const lang = user?.language === "hi-IN" ? "hi-IN" : "en-IN";
  const marked = [...new Set(list.filter((s) => Date.now() - new Date(s.createdAt) < 7 * 864e5).map((s) => s.part))];

  function choose(p) {
    setPart(p);
    setSaved(null);
    setError("");
  }

  async function dictate() {
    setListening(true);
    setError("");
    try {
      const text = await listenOnce(lang);
      setNote((n) => (n ? `${n} ${text}` : text));
    } catch (e) {
      setError(e.message);
    }
    setListening(false);
  }

  async function save() {
    if (!part) return setError("Tap the body where it hurts first");
    setBusy(true);
    setError("");
    try {
      const s = await api("/api/symptoms", { method: "POST", body: JSON.stringify({ part, kind, severity, note }) });
      setSaved(s);
      setNote("");
      load();
      const who = user?.caregiverName || user?.emergencyContactName || "your family";
      const msg = isSerious(s)
        ? `I have noted ${kind.toLowerCase()} in your ${part.toLowerCase()}. This sounds serious. Please call ${who} or 112 right now.`
        : `I have noted ${kind.toLowerCase()} in your ${part.toLowerCase()}, level ${severity}. ${who} and your doctor can see it on your medical card.`;
      speak(msg, "en-IN");
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  }

  async function remove(id) {
    await api(`/api/symptoms/${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => {});
    load();
  }

  const serious = saved && isSerious(saved);
  const callTo = user?.emergencyContactPhone || user?.caregiverPhone;

  return (
    <div className="mx-auto max-w-7xl px-6 py-8">
      <h1 className="text-3xl font-bold tracking-tight">Where does it hurt?</h1>
      <p className="mt-1.5 text-lg text-muted-foreground">Turn the body, tap the place that hurts, and medKit notes it for your family and doctor.</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        <Card className="gap-0 overflow-hidden rounded-3xl py-0">
          <div className="bg-[radial-gradient(circle_at_50%_35%,#ffffff_0%,#efedff_55%,#e3dfff_100%)] p-3">
            <Skeleton3D selected={part} marked={marked} onSelect={choose} />
          </div>
          <CardContent className="space-y-3 pb-5 pt-4">
            <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground"><Hand className="size-4" /> Drag to turn · scroll to zoom · tap a body part</div>
            <div className="flex flex-wrap gap-1.5">
              {ALL_PARTS.map((p) => (
                <button key={p} onClick={() => choose(p)}
                  className={cn("rounded-full border px-3 py-1 text-sm font-medium transition",
                    p === part ? "border-primary bg-primary text-primary-foreground" :
                    marked.includes(p) ? "border-orange-300 bg-orange-50 text-orange-700 hover:bg-orange-100" :
                    "bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground")}>
                  {p}
                </button>
              ))}
            </div>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card className="rounded-3xl">
            {!part ? (
              <CardContent className="flex flex-col items-center py-16 text-center">
                <span className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-secondary text-primary"><MapPin className="size-7" /></span>
                <div className="text-lg font-semibold">Tap where it hurts</div>
                <p className="mt-1 text-muted-foreground">Choose a place on the 3D body or from the list.</p>
              </CardContent>
            ) : (
              <>
                <CardHeader>
                  <CardDescription>Selected area</CardDescription>
                  <CardTitle className="flex items-center gap-2 text-2xl text-primary"><MapPin className="size-6" /> {part}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div>
                    <div className="mb-2 font-semibold">What do you feel?</div>
                    <div className="flex flex-wrap gap-2">
                      {KINDS.map((k) => (
                        <Button key={k} type="button" variant={k === kind ? "default" : "outline"} className="rounded-full" onClick={() => setKind(k)}>{k}</Button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 flex items-center justify-between font-semibold">
                      <span>How bad is it?</span>
                      <span className="flex items-center gap-2 text-sm"><span className="text-xl">{FACES[severity - 1]}</span> {severity}/10 · {SEV_LABEL(severity)}</span>
                    </div>
                    <div className="grid grid-cols-10 gap-1.5">
                      {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                        <button key={n} onClick={() => setSeverity(n)}
                          className={cn("h-11 rounded-lg text-sm font-bold text-white transition", SEV_COLOR(n),
                            n === severity ? "scale-110 ring-2 ring-foreground ring-offset-2" : "opacity-35 hover:opacity-70")}>
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 font-semibold">Tell me more <span className="font-normal text-muted-foreground">(optional)</span></div>
                    <div className="flex gap-2">
                      <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} className="rounded-xl text-base"
                        placeholder="e.g. I am having pain since yesterday when I climb stairs" />
                      {canTalk && (
                        <Button type="button" size="icon" variant={listening ? "destructive" : "secondary"} className="h-auto w-14 rounded-xl" onClick={dictate} disabled={listening} title="Speak instead of typing">
                          {listening ? <Loader2 className="size-5 animate-spin" /> : <Mic className="size-5" />}
                        </Button>
                      )}
                    </div>
                  </div>

                  {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
                  <Button onClick={save} disabled={busy} className="h-12 w-full rounded-xl text-base font-semibold shadow-lg shadow-primary/25">
                    {busy ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} Save
                  </Button>
                </CardContent>
              </>
            )}
          </Card>

          {saved && (serious ? (
            <Alert variant="destructive" className="rounded-2xl border-2">
              <Siren className="size-5" />
              <AlertTitle className="text-base">This sounds serious. Please get help now.</AlertTitle>
              <AlertDescription>
                <div className="mt-3 flex w-full flex-wrap gap-2">
                  {callTo && <Button asChild className="flex-1 bg-success hover:bg-success/90"><a href={`tel:${callTo}`}><PhoneCall className="size-4" /> Call {user?.emergencyContactName || user?.caregiverName || "family"}</a></Button>}
                  <Button asChild variant="destructive" className="flex-1"><a href="tel:112"><Siren className="size-4" /> Call 112</a></Button>
                </div>
              </AlertDescription>
            </Alert>
          ) : (
            <Alert className="rounded-2xl border-success/30 bg-success/10">
              <CheckCircle2 className="size-5 text-success" />
              <AlertDescription className="text-foreground">Noted <b>{saved.kind}</b> in <b>{saved.part}</b> ({saved.severity}/10). It's on your medical card for your family and doctor.</AlertDescription>
            </Alert>
          ))}

          <Card className="rounded-3xl">
            <CardHeader className="pb-2"><CardTitle className="text-lg">Recently noted</CardTitle></CardHeader>
            <CardContent>
              {list.length === 0 && <p className="text-muted-foreground">Nothing noted yet.</p>}
              <div className="divide-y">
                {list.slice(0, 8).map((s) => (
                  <div key={s.symptomId} className="flex items-start gap-3 py-3">
                    <span className={cn("mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white", SEV_COLOR(s.severity))}>{s.severity}</span>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold">{s.kind} · {s.part}</div>
                      {s.note && <div className="text-sm text-muted-foreground">“{s.note}”</div>}
                      <div className="text-xs text-muted-foreground">{new Date(s.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</div>
                    </div>
                    <Button variant="ghost" size="icon" onClick={() => remove(s.symptomId)} title="Remove"><Trash2 className="size-4" /></Button>
                  </div>
                ))}
              </div>
              <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground"><Info className="size-3.5" /> medKit does not diagnose. For a medical emergency, call 112.</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
