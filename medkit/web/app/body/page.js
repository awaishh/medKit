"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { listenOnce, speak, speechSupported } from "@/lib/voice";

// three.js needs the browser
const Skeleton3D = dynamic(() => import("@/components/Skeleton3D"), { ssr: false, loading: () => <div className="skel loading">Loading 3D body…</div> });

const KINDS = ["Pain", "Swelling", "Stiffness", "Numbness / tingling", "Burning", "Itching", "Injury / fall"];
const ALL_PARTS = [
  "Head", "Neck", "Chest", "Upper back", "Lower back", "Stomach / belly", "Hips / pelvis",
  "Left shoulder", "Right shoulder", "Left elbow", "Right elbow", "Left hand", "Right hand",
  "Left hip", "Right hip", "Left knee", "Right knee", "Left foot", "Right foot",
];
const FACES = ["🙂", "🙂", "😐", "😐", "😟", "😟", "😣", "😣", "😫", "😭"];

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
    <div className="bodypage">
      <h1>🦴 Where does it hurt?</h1>
      <p className="sub">Turn the body with your finger or mouse, then tap the place that hurts. medKit notes it for your family and doctor.</p>

      <div className="body-grid">
        <div className="skel-wrap">
          <Skeleton3D selected={part} marked={marked} onSelect={choose} />
          <div className="skel-hint">🖐️ Drag to turn · scroll to zoom · tap a body part</div>
          <div className="part-chips">
            {ALL_PARTS.map((p) => (
              <button key={p} className={`chip ${p === part ? "on" : ""} ${marked.includes(p) ? "marked" : ""}`} onClick={() => choose(p)}>{p}</button>
            ))}
          </div>
        </div>

        <div className="symptom-panel">
          {!part ? (
            <div className="pick-hint">👈 Tap where it hurts on the body</div>
          ) : (
            <>
              <div className="picked">📍 {part}</div>
              <div className="field-label">What do you feel?</div>
              <div className="kinds">
                {KINDS.map((k) => <button key={k} className={`chip big ${k === kind ? "on" : ""}`} onClick={() => setKind(k)}>{k}</button>)}
              </div>

              <div className="field-label">How bad is it? <b>{severity}/10</b> {FACES[severity - 1]}</div>
              <div className="sev-row">
                {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                  <button key={n} className={`sev s${n} ${n === severity ? "on" : ""}`} onClick={() => setSeverity(n)}>{n}</button>
                ))}
              </div>

              <div className="field-label">Tell me more (optional)</div>
              <div className="note-row">
                <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3}
                  placeholder="e.g. I am having pain since yesterday when I climb stairs" />
                {canTalk && (
                  <button className={`micsmall ${listening ? "on" : ""}`} onClick={dictate} disabled={listening} title="Speak instead of typing">🎤</button>
                )}
              </div>

              {error && <div className="error">⚠️ {error}</div>}
              <button className="primary" onClick={save} disabled={busy}>{busy ? "Saving…" : "✅ Save"}</button>
            </>
          )}

          {saved && (
            <div className={`saved ${serious ? "serious" : ""}`}>
              {serious ? (
                <>
                  <b>⚠️ This sounds serious.</b> Please get help now.
                  <div className="call-row">
                    {callTo && <a className="callbtn" href={`tel:${callTo}`}>📞 Call {user?.emergencyContactName || user?.caregiverName || "family"}</a>}
                    <a className="callbtn sos" href="tel:112">🚑 Call 112</a>
                  </div>
                </>
              ) : (
                <>✅ Noted: <b>{saved.kind}</b> in <b>{saved.part}</b> ({saved.severity}/10). It's on your medical card for your family and doctor.</>
              )}
            </div>
          )}

          <h2>Recently noted</h2>
          {list.length === 0 && <div className="muted">Nothing noted yet.</div>}
          {list.slice(0, 8).map((s) => (
            <div key={s.symptomId} className="sym">
              <div>
                <b>{s.kind} · {s.part}</b> <span className={`sevtag s${s.severity}`}>{s.severity}/10</span>
                {s.note && <div className="muted">“{s.note}”</div>}
                <div className="muted small">{new Date(s.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</div>
              </div>
              <button className="x" onClick={() => remove(s.symptomId)} title="Remove">✕</button>
            </div>
          ))}
          <p className="muted small">medKit does not diagnose. For a medical emergency, call 112.</p>
        </div>
      </div>
    </div>
  );
}
