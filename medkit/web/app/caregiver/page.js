"use client";
import { useEffect, useRef, useState } from "react";
import { api, fileUrl, longDate, USER_ID } from "@/lib/api";
import MedicineCard from "@/components/MedicineCard";

const STEPS = [
  "Uploading to Amazon S3",
  "Reading the prescription with AI vision",
  "Creating search embeddings (RAG)",
  "Saving to Amazon DynamoDB",
];

export default function CaregiverPage() {
  const [list, setList] = useState([]);
  const [health, setHealth] = useState(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [drag, setDrag] = useState(false);
  const inputRef = useRef(null);

  const load = () => api(`/api/prescriptions?userId=${USER_ID}`).then(setList).catch((e) => setError(e.message));

  useEffect(() => {
    load();
    api("/api/health").then(setHealth).catch(() => {});
  }, []);

  useEffect(() => {
    if (!busy) return;
    const t0 = Date.now();
    const t = setInterval(() => setElapsed((Date.now() - t0) / 1000), 250);
    return () => clearInterval(t);
  }, [busy]);

  function pick(f) {
    if (!f) return;
    setFile(f);
    setResult(null);
    setError("");
    setPreview(f.type.startsWith("image/") ? URL.createObjectURL(f) : "");
  }

  async function upload() {
    if (!file) return;
    setBusy(true);
    setElapsed(0);
    setError("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const r = await api(`/api/prescriptions?userId=${USER_ID}`, { method: "POST", body: fd });
      setResult(r);
      load();
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  }

  // Rough progress: S3 is quick, the vision model takes most of the time.
  const stepIdx = elapsed < 1.5 ? 0 : elapsed < 25 ? 1 : 2;

  return (
    <div className="caregiver">
      <h1>🧑‍⚕️ Caregiver: prescriptions</h1>
      <p className="sub">
        Upload Mom's prescriptions once. medKit reads them and remembers every medicine.
        {health && <span className="muted"> · AI: {health.providers.ocr} ({health.models.vision || health.models.chat}) · AWS {health.region}</span>}
      </p>

      <div className="upload-row">
        <div
          className={`drop ${drag ? "drag" : ""}`}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files[0]); }}
        >
          {preview ? <img src={preview} alt="preview" /> : (
            <div>
              <div className="big-emoji">📄</div>
              <b>Drop a prescription photo here</b>
              <div className="muted">or click to choose (JPG / PNG)</div>
            </div>
          )}
          <input ref={inputRef} type="file" accept="image/*,application/pdf" hidden onChange={(e) => pick(e.target.files[0])} />
        </div>

        <div className="upload-side">
          <button className="primary" onClick={upload} disabled={!file || busy}>
            {busy ? `Processing… ${elapsed.toFixed(0)} s` : "⬆️ Upload & read prescription"}
          </button>
          {busy && (
            <ol className="progress">
              {STEPS.map((s, i) => (
                <li key={s} className={i < stepIdx ? "done" : i === stepIdx ? "now" : ""}>
                  {i < stepIdx ? "✅" : i === stepIdx ? "⏳" : "○"} {s}
                </li>
              ))}
            </ol>
          )}
          {error && <div className="error">⚠️ {error}</div>}
          {result && (
            <div className="result">
              <h3>✅ Saved: {result.doctorName || "Doctor"} · {longDate(result.date)} <span className="muted">({(result.tookMs / 1000).toFixed(1)} s)</span></h3>
              {result.status === "NEEDS_REVIEW" && <div className="warn">Some items were hard to read. Please double-check them.</div>}
              {result.medicines.map((m) => <MedicineCard key={m.medicineId} m={m} showConfidence />)}
              <details>
                <summary>What the AI read</summary>
                <pre>{result.rawText}</pre>
              </details>
            </div>
          )}
        </div>
      </div>

      <h2>Saved prescriptions ({list.length})</h2>
      {list.length === 0 && <div className="muted">No prescriptions yet. Try the sample files in the <code>samples/</code> folder.</div>}
      <div className="rx-list">
        {list.map((rx) => (
          <div key={rx.rxId} className="rx">
            <a href={fileUrl(rx.s3Key)} target="_blank" rel="noreferrer" className="rx-thumb">
              {rx.s3Key.endsWith(".pdf") ? <div className="big-emoji">📑</div> : <img src={fileUrl(rx.s3Key)} alt="prescription" />}
            </a>
            <div className="rx-body">
              <h3>
                {rx.doctorName || "Doctor"} <span className="muted">· {rx.clinic} · {longDate(rx.date)}</span>
                <span className={`badge ${rx.status === "PROCESSED" ? "conf-high" : "conf-low"}`}>{rx.status}</span>
              </h3>
              <div className="rx-meds">
                {rx.medicines.map((m) => <MedicineCard key={m.medicineId} m={m} showConfidence />)}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
