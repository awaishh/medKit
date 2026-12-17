"use client";
import { useEffect, useRef, useState } from "react";
import { UploadCloud, FileImage, CheckCircle2, Loader2, Circle, ScanText, Cloud, Database, Sparkles, FileText, CalendarDays, Building2 } from "lucide-react";
import { api, fileUrl, longDate } from "@/lib/api";
import MedicineCard from "@/components/MedicineCard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

const STEPS = [
  { label: "Uploading to Amazon S3", icon: Cloud },
  { label: "Reading the prescription with AI vision", icon: ScanText },
  { label: "Understanding medicines and doses", icon: Sparkles },
  { label: "Saving to Amazon DynamoDB", icon: Database },
];

export default function PrescriptionsPage() {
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

  const load = () => api("/api/prescriptions").then(setList).catch((e) => setError(e.message));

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

  // Rough progress: S3 is quick, reading takes most of the time.
  const stepIdx = elapsed < 1.5 ? 0 : elapsed < 22 ? 1 : elapsed < 40 ? 2 : 3;

  return (
    <div className="mx-auto max-w-7xl px-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Prescriptions</h1>
          <p className="mt-1.5 text-lg text-muted-foreground">Upload a prescription photo once. medKit reads it and remembers every medicine.</p>
        </div>
        {health && (
          <div className="flex gap-2">
            <Badge variant="secondary" className="gap-1"><Sparkles className="size-3" /> {health.models.vision || health.models.chat}</Badge>
            <Badge variant="outline" className="gap-1"><Cloud className="size-3" /> AWS {health.region}</Badge>
          </div>
        )}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.1fr]">
        <Card className="rounded-3xl">
          <CardContent className="p-6">
            <div
              onClick={() => !busy && inputRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files[0]); }}
              className={cn(
                "flex min-h-72 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition",
                drag ? "border-primary bg-secondary" : "border-border bg-muted/40 hover:border-primary/50 hover:bg-secondary/40"
              )}
            >
              {preview ? (
                <img src={preview} alt="preview" className="max-h-96 rounded-xl shadow-md" />
              ) : (
                <>
                  <span className="mb-4 flex size-16 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-lg shadow-violet-500/30">
                    <UploadCloud className="size-8" />
                  </span>
                  <div className="text-lg font-semibold">Drop a prescription photo here</div>
                  <div className="text-muted-foreground">or click to browse · JPG or PNG</div>
                </>
              )}
              <input ref={inputRef} type="file" accept="image/*,application/pdf" hidden onChange={(e) => pick(e.target.files[0])} />
            </div>

            {file && !busy && (
              <div className="mt-4 flex items-center gap-3 rounded-xl border p-3">
                <FileImage className="size-5 text-primary" />
                <span className="flex-1 truncate font-medium">{file.name}</span>
                <span className="text-sm text-muted-foreground">{Math.round(file.size / 1024)} KB</span>
              </div>
            )}

            <Button onClick={upload} disabled={!file || busy} className="mt-4 h-12 w-full rounded-xl text-base font-semibold shadow-lg shadow-primary/25">
              {busy ? <><Loader2 className="size-4 animate-spin" /> Reading… {elapsed.toFixed(0)}s</> : <><UploadCloud className="size-4" /> Upload & read prescription</>}
            </Button>

            {busy && (
              <ol className="mt-5 space-y-3">
                {STEPS.map(({ label, icon: Icon }, i) => (
                  <li key={label} className={cn("flex items-center gap-3 text-sm", i < stepIdx ? "text-success" : i === stepIdx ? "font-semibold text-foreground" : "text-muted-foreground")}>
                    {i < stepIdx ? <CheckCircle2 className="size-5" /> : i === stepIdx ? <Loader2 className="size-5 animate-spin text-primary" /> : <Circle className="size-5" />}
                    <Icon className="size-4" /> {label}
                  </li>
                ))}
              </ol>
            )}
            {error && <Alert variant="destructive" className="mt-4"><AlertDescription>{error}</AlertDescription></Alert>}
          </CardContent>
        </Card>

        <div>
          {result ? (
            <Card className="rounded-3xl ring-2 ring-success/30">
              <CardHeader>
                <div className="flex items-center gap-2 text-success"><CheckCircle2 className="size-5" /> <span className="font-semibold">Saved in {(result.tookMs / 1000).toFixed(0)} seconds</span></div>
                <CardTitle className="text-xl">{result.doctorName || "Prescription"}</CardTitle>
                <CardDescription className="flex flex-wrap gap-x-4">
                  {result.clinic && <span className="flex items-center gap-1"><Building2 className="size-3.5" />{result.clinic}</span>}
                  <span className="flex items-center gap-1"><CalendarDays className="size-3.5" />{longDate(result.date)}</span>
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {result.status === "NEEDS_REVIEW" && <Alert><AlertDescription>Some items were hard to read. Please double-check them.</AlertDescription></Alert>}
                {result.medicines.map((m) => <MedicineCard key={m.medicineId} m={m} showConfidence />)}
                <details className="rounded-xl border p-3 text-sm">
                  <summary className="cursor-pointer font-medium">What the AI read</summary>
                  <pre className="mt-2 whitespace-pre-wrap font-sans text-muted-foreground">{result.rawText}</pre>
                </details>
              </CardContent>
            </Card>
          ) : (
            <Card className="h-full rounded-3xl border-dashed">
              <CardContent className="flex h-full flex-col items-center justify-center py-12 text-center">
                <span className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-secondary text-primary"><ScanText className="size-7" /></span>
                <div className="text-lg font-semibold">The extracted medicines appear here</div>
                <p className="mt-1 max-w-sm text-muted-foreground">Doctor, date, every medicine with its dose and timing, each with a confidence check.</p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <div className="mt-10 flex items-center justify-between">
        <h2 className="text-2xl font-bold tracking-tight">Saved prescriptions</h2>
        <Badge variant="secondary">{list.length}</Badge>
      </div>
      {list.length === 0 && <p className="mt-3 text-muted-foreground">No prescriptions yet.</p>}
      <div className="mt-4 space-y-5">
        {list.map((rx) => (
          <Card key={rx.rxId} className="gap-0 overflow-hidden rounded-3xl py-0">
            <div className="grid gap-0 md:grid-cols-[220px_1fr]">
              <a href={fileUrl(rx.s3Key)} target="_blank" rel="noreferrer" className="block border-b bg-muted/40 p-4 md:border-b-0 md:border-r">
                {rx.s3Key.endsWith(".pdf") ? <FileText className="mx-auto size-16 text-muted-foreground" /> : <img src={fileUrl(rx.s3Key)} alt="prescription" className="w-full rounded-lg border bg-white shadow-sm" />}
              </a>
              <div className="p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-bold">{rx.doctorName || "Doctor"}</h3>
                  <Badge variant="outline" className={rx.status === "PROCESSED" ? "border-success/30 text-success" : "border-warning/30 text-warning"}>
                    {rx.status === "PROCESSED" ? "Verified" : "Needs review"}
                  </Badge>
                </div>
                <div className="mb-4 text-sm text-muted-foreground">{[rx.clinic, longDate(rx.date)].filter(Boolean).join(" · ")}</div>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {rx.medicines.map((m) => <MedicineCard key={m.medicineId} m={m} compact />)}
                </div>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
