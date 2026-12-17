"use client";
import { useEffect, useRef, useState } from "react";
import { UploadCloud, FileImage, CheckCircle2, Loader2, Circle, FileText } from "lucide-react";
import { api, fileUrl, longDate } from "@/lib/api";
import MedicineCard from "@/components/MedicineCard";
import { cn } from "@/lib/utils";

const STEPS = ["Uploading to Amazon S3", "Reading the prescription (vision model)", "Understanding medicines and doses", "Saving to Amazon DynamoDB"];

export default function PrescriptionsPage() {
  const [list, setList] = useState([]);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [drag, setDrag] = useState(false);
  const inputRef = useRef(null);

  const load = () => api("/api/prescriptions").then(setList).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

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
      const r = await api("/api/prescriptions", { method: "POST", body: fd });
      setResult(r);
      setFile(null);
      setPreview("");
      load();
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  }

  const stepIdx = elapsed < 1.5 ? 0 : elapsed < 22 ? 1 : elapsed < 40 ? 2 : 3;
  const medCount = list.reduce((n, rx) => n + rx.medicines.length, 0);

  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      <div className="eyebrow">Prescriptions</div>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-white">Your prescriptions</h1>
      <p className="mt-1.5 text-white/50">{list.length} prescriptions · {medCount} medicines remembered</p>

      <div className="mt-8 grid gap-4 md:grid-cols-[1fr_1fr]">
        <div
          onClick={() => !busy && inputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files[0]); }}
          className={cn("dot-grid flex min-h-60 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed p-6 text-center transition",
            drag ? "border-coral bg-coral/5" : "border-white/15 hover:border-white/30")}
        >
          {preview ? <img src={preview} alt="preview" className="max-h-72 rounded-lg" /> : (
            <>
              <UploadCloud className="size-7 text-coral" />
              <div className="mt-3 font-semibold text-white">Drop a prescription photo</div>
              <div className="text-sm text-white/45">or click to browse · JPG / PNG</div>
            </>
          )}
          <input ref={inputRef} type="file" accept="image/*,application/pdf" hidden onChange={(e) => pick(e.target.files[0])} />
        </div>

        <div className="flex flex-col rounded-xl border border-white/[0.08] bg-[#111] p-5">
          {file && !busy && (
            <div className="mb-4 flex items-center gap-3 rounded-lg border border-white/10 px-3 py-2.5 text-sm">
              <FileImage className="size-4 text-coral" /><span className="flex-1 truncate text-white">{file.name}</span><span className="text-white/40">{Math.round(file.size / 1024)} KB</span>
            </div>
          )}
          {busy ? (
            <ol className="space-y-3">
              {STEPS.map((s, i) => (
                <li key={s} className={cn("flex items-center gap-3 text-sm", i < stepIdx ? "text-success" : i === stepIdx ? "text-white" : "text-white/35")}>
                  {i < stepIdx ? <CheckCircle2 className="size-4" /> : i === stepIdx ? <Loader2 className="size-4 animate-spin text-coral" /> : <Circle className="size-4" />}{s}
                </li>
              ))}
              <li className="pt-1 font-mono text-xs text-white/35">{elapsed.toFixed(0)}s · usually 30–50s</li>
            </ol>
          ) : (
            <p className="text-sm leading-relaxed text-white/50">medKit reads the doctor, the date and every medicine with its dose and timing. Older prescriptions are kept, and the latest one is always used.</p>
          )}
          <button onClick={upload} disabled={!file || busy}
            className="mt-auto flex h-11 items-center justify-center gap-2 rounded-md bg-coral-deep font-mono text-sm font-semibold text-white ring-1 ring-coral/60 transition hover:bg-coral hover:text-black disabled:bg-white/5 disabled:text-white/30 disabled:ring-white/10">
            {busy ? <Loader2 className="size-4 animate-spin" /> : <UploadCloud className="size-4" />} Upload & read
          </button>
          {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
        </div>
      </div>

      {result && (
        <div className="mt-6 rounded-xl border border-success/30 bg-success/[0.04] p-5">
          <div className="flex items-center gap-2 text-sm text-success"><CheckCircle2 className="size-4" /> Saved in {(result.tookMs / 1000).toFixed(0)}s</div>
          <div className="mt-1 text-lg font-semibold text-white">{result.doctorName || "Prescription"} <span className="font-normal text-white/45">· {[result.clinic, longDate(result.date)].filter(Boolean).join(" · ")}</span></div>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">{result.medicines.map((m) => <MedicineCard key={m.medicineId} m={m} showConfidence />)}</div>
          <details className="mt-4 text-sm">
            <summary className="cursor-pointer text-white/50 hover:text-white">What the AI read</summary>
            <pre className="mt-2 whitespace-pre-wrap rounded-lg bg-black/40 p-3 font-mono text-xs text-white/55">{result.rawText}</pre>
          </details>
        </div>
      )}

      <div className="mt-12 space-y-4">
        {list.length === 0 && <p className="text-white/40">No prescriptions yet. Upload your first one above.</p>}
        {list.map((rx) => (
          <div key={rx.rxId} className="grid overflow-hidden rounded-xl border border-white/[0.08] bg-[#0f0f0f] md:grid-cols-[180px_1fr]">
            <a href={fileUrl(rx.s3Key)} target="_blank" rel="noreferrer" className="block border-b border-white/[0.06] bg-black/30 p-3 md:border-b-0 md:border-r">
              {rx.s3Key.endsWith(".pdf") ? <FileText className="mx-auto size-12 text-white/30" /> : <img src={fileUrl(rx.s3Key)} alt="prescription" className="w-full rounded-md opacity-90 transition hover:opacity-100" />}
            </a>
            <div className="p-5">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-semibold text-white">{rx.doctorName || "Doctor"}</h3>
                <span className={cn("font-mono text-[11px] uppercase", rx.status === "PROCESSED" ? "text-success" : "text-warning")}>{rx.status === "PROCESSED" ? "verified" : "needs review"}</span>
                <span className="ml-auto font-mono text-xs text-white/40">{longDate(rx.date)}</span>
              </div>
              {rx.clinic && <div className="text-sm text-white/45">{rx.clinic}</div>}
              <div className="mt-4 grid gap-2 lg:grid-cols-2">{rx.medicines.map((m) => <MedicineCard key={m.medicineId} m={m} />)}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
