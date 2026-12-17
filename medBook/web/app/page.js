"use client";
import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Store, Home, Navigation, Wallet, Bike, Clock, Route, CheckCircle2, Loader2, Package, Radar, Pill } from "lucide-react";
import { api, getSocket } from "@/lib/api";
import { riderPosition } from "@/lib/rider";
import Logo from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

const MapView = dynamic(() => import("@/components/MapView"), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center bg-muted text-muted-foreground">Loading map…</div>,
});

const STATUS = {
  WAITING_RIDER: { chip: "Finding rider", action: "Assign a free rider" },
  ASSIGNED: { chip: "Going to pickup", action: "Picked up the order" },
  PICKED_UP: { chip: "At pickup", action: "Start ride" },
  ON_THE_WAY: { chip: "On the way", action: "Complete delivery" },
  DELIVERED: { chip: "Delivered" },
};
const STEPS = ["ASSIGNED", "PICKED_UP", "ON_THE_WAY", "DELIVERED"];
const fare = (km) => Math.round(25 + (km || 2) * 8);
const time = (iso) => (iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "");

export default function RiderApp() {
  const [jobs, setJobs] = useState([]);
  const [riders, setRiders] = useState([]);
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [online, setOnline] = useState(false);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    api("/api/jobs").then(setJobs).catch((e) => setError(e.message));
    api("/api/riders").then(setRiders).catch(() => {});
    const s = getSocket();
    const onJob = (j) => {
      setJobs((l) => [j, ...l.filter((x) => x.jobId !== j.jobId)].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      if (j.status !== "DELIVERED") setSelected((cur) => cur || j.jobId);
    };
    const onRider = (r) => setRiders((l) => l.map((x) => (x.riderId === r.riderId ? r : x)));
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    setOnline(s.connected);
    s.on("job:update", onJob);
    s.on("rider:update", onRider);
    s.on("connect", on);
    s.on("disconnect", off);
    return () => {
      s.off("job:update", onJob);
      s.off("rider:update", onRider);
      s.off("connect", on);
      s.off("disconnect", off);
    };
  }, []);

  const active = jobs.filter((j) => j.status !== "DELIVERED");
  const done = jobs.filter((j) => j.status === "DELIVERED");
  const job = jobs.find((j) => j.jobId === selected) || active[0] || null;
  const rider = useMemo(() => (job ? riderPosition(job, now) : null), [job, now]);
  const earnings = done.reduce((s, j) => s + fare(j.distanceKm), 0);
  const stepIdx = job ? STEPS.indexOf(job.status) : -1;

  async function advance() {
    if (!job) return;
    setBusy(true);
    setError("");
    try {
      const j = await api(`/api/jobs/${job.jobId}/advance`, { method: "POST", body: "{}" });
      setJobs((l) => l.map((x) => (x.jobId === j.jobId ? j : x)));
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  }

  const st = job ? STATUS[job.status] || {} : {};

  return (
    <div className="flex h-screen flex-col">
      <header className="flex items-center gap-6 bg-[#121212] px-6 py-3 text-white">
        <Logo />
        <Badge className="bg-brand-yellow font-bold text-[#121212]">Rider</Badge>
        <div className="ml-auto flex items-center gap-6">
          <div className="text-right"><div className="text-xs text-white/50">Today's earnings</div><div className="text-lg font-bold text-brand-yellow">₹{earnings}</div></div>
          <div className="text-right"><div className="text-xs text-white/50">Trips</div><div className="text-lg font-bold">{done.length}</div></div>
          <Badge className={cn("h-8 gap-1.5 rounded-full px-3 font-bold", online ? "bg-success text-white" : "bg-white/15 text-white/60")}>
            <span className={cn("size-2 rounded-full", online ? "bg-white" : "bg-white/40")} /> {online ? "ON DUTY" : "OFFLINE"}
          </Badge>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_440px]">
        <section className="relative min-h-80">
          <MapView
            pickup={job ? { ...job.pickup, label: `Pickup · ${job.pickup?.shopName}` } : null}
            drop={job ? { ...job.drop, label: `Drop · ${job.drop?.name}` } : null}
            rider={job && job.status !== "DELIVERED" ? rider : null}
          />
          {job && job.status !== "DELIVERED" && (
            <div className="absolute left-1/2 top-4 z-[500] flex -translate-x-1/2 items-center gap-3 rounded-full bg-white px-4 py-2 shadow-xl">
              <Badge className="bg-brand-yellow font-bold text-[#121212]">{st.chip}</Badge>
              {job.etaMins ? <span className="flex items-center gap-1 font-bold"><Clock className="size-4" />{job.etaMins} min</span> : null}
              {job.distanceKm != null && <span className="flex items-center gap-1 text-muted-foreground"><Route className="size-4" />{job.distanceKm} km</span>}
            </div>
          )}
        </section>

        <aside className="overflow-y-auto border-l bg-card p-5">
          {error && <Alert variant="destructive" className="mb-4"><AlertDescription>{error}</AlertDescription></Alert>}

          {!job && (
            <div className="flex flex-col items-center py-16 text-center">
              <span className="ping-soft flex size-16 items-center justify-center rounded-full bg-brand-yellow"><Radar className="size-7" /></span>
              <h2 className="mt-6 text-xl font-bold">Looking for deliveries…</h2>
              <p className="mt-1 text-muted-foreground">Stay online. New medicine deliveries from medKit appear here.</p>
            </div>
          )}

          {job && (
            <Card className="gap-0 overflow-hidden rounded-3xl py-0 shadow-lg">
              <div className="flex items-start justify-between bg-[#121212] px-5 py-4 text-white">
                <div>
                  <div className="text-lg font-bold">{job.status === "DELIVERED" ? "Trip completed" : "Medicine delivery"}</div>
                  <div className="text-sm text-white/60">#{job.jobId.replace("job_", "").toUpperCase()} · {time(job.createdAt)}</div>
                </div>
                <div className="text-right">
                  <div className="flex items-center gap-1 text-2xl font-bold text-brand-yellow"><Wallet className="size-5" />₹{fare(job.distanceKm)}</div>
                  <div className="text-xs text-white/60">you earn</div>
                </div>
              </div>
              <CardContent className="space-y-4 p-5">
                <div className="flex gap-1">
                  {STEPS.map((s, i) => <div key={s} className={cn("h-1.5 flex-1 rounded-full", i <= stepIdx ? "bg-brand-yellow" : "bg-muted")} />)}
                </div>

                <div className="relative space-y-4 pl-8">
                  <div className="absolute bottom-4 left-[11px] top-4 border-l-2 border-dashed" />
                  <Stop icon={Store} color="bg-success" label="Pickup" title={job.pickup?.shopName} sub={job.pickup?.address} />
                  <Stop icon={Home} color="bg-destructive" label="Drop" title={job.drop?.name} sub={job.drop?.address} />
                </div>

                <div className="space-y-2 rounded-2xl bg-muted/60 p-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase text-muted-foreground"><Package className="size-3.5" /> Package</div>
                  {job.items.map((it) => (
                    <div key={it.medicineId} className="flex items-center gap-3">
                      {it.imageUrl ? <img src={it.imageUrl} alt="" className="size-11 rounded-lg bg-white object-contain" /> : <span className="flex size-11 items-center justify-center rounded-lg bg-white"><Pill className="size-4" /></span>}
                      <div><div className="font-semibold">{it.name} {it.strength ?? ""}</div><div className="text-xs text-muted-foreground">qty {it.quantity}</div></div>
                    </div>
                  ))}
                </div>

                {job.riderName && (
                  <div className="flex items-center gap-3">
                    <Avatar className="size-11"><AvatarFallback className="bg-[#121212] font-bold text-brand-yellow">{job.riderName[0]}</AvatarFallback></Avatar>
                    <div className="flex-1"><div className="font-semibold">{job.riderName}</div><div className="text-xs text-muted-foreground">{job.riderVehicle}</div></div>
                    {job.pickup?.lat && job.drop?.lat && (
                      <Button asChild variant="outline" size="sm" className="rounded-full">
                        <a target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&origin=${job.pickup.lat},${job.pickup.lng}&destination=${job.drop.lat},${job.drop.lng}&travelmode=two-wheeler`}>
                          <Navigation className="size-3.5" /> Navigate
                        </a>
                      </Button>
                    )}
                  </div>
                )}

                {st.action && (
                  <Button onClick={advance} disabled={busy}
                    className="h-14 w-full rounded-2xl bg-brand-yellow text-lg font-extrabold text-[#121212] shadow-[0_4px_0_#c9a800] hover:bg-brand-yellow/90 active:translate-y-0.5 active:shadow-[0_2px_0_#c9a800]">
                    {busy ? <Loader2 className="size-5 animate-spin" /> : <Bike className="size-5" />} {st.action}
                  </Button>
                )}
                {job.status === "DELIVERED" && (
                  <div className="flex items-center justify-center gap-2 font-bold text-success"><CheckCircle2 className="size-5" /> Delivered at {time(job.updatedAt)}</div>
                )}
              </CardContent>
            </Card>
          )}

          {active.length > 1 && (
            <Section title="Other active trips">
              {active.filter((j) => j.jobId !== job?.jobId).map((j) => (
                <button key={j.jobId} onClick={() => setSelected(j.jobId)} className="flex w-full items-center justify-between rounded-xl border p-3 text-left hover:bg-muted">
                  <span className="font-semibold">{j.pickup?.shopName} → {j.drop?.name}</span>
                  <Badge className="bg-brand-yellow text-[#121212]">{STATUS[j.status]?.chip}</Badge>
                </button>
              ))}
            </Section>
          )}

          <Section title="Riders">
            {riders.map((r) => (
              <div key={r.riderId} className="flex items-center gap-3 py-1.5">
                <Avatar className="size-9"><AvatarFallback className="bg-[#121212] text-sm font-bold text-brand-yellow">{r.name[0]}</AvatarFallback></Avatar>
                <div className="flex-1"><div className="font-semibold">{r.name}</div><div className="text-xs text-muted-foreground">{r.vehicle}</div></div>
                <Badge variant="outline" className={r.status === "FREE" ? "border-success/30 text-success" : "border-yellow-400 bg-secondary text-secondary-foreground"}>
                  {r.status === "FREE" ? "Available" : "On trip"}
                </Badge>
              </div>
            ))}
          </Section>

          {done.length > 0 && (
            <Section title="Completed today">
              {done.slice(0, 5).map((j) => (
                <button key={j.jobId} onClick={() => setSelected(j.jobId)} className="flex w-full items-center justify-between rounded-xl border p-3 text-left hover:bg-muted">
                  <span className="text-sm">{j.pickup?.shopName} → {j.drop?.name}</span>
                  <b>₹{fare(j.distanceKm)}</b>
                </button>
              ))}
            </Section>
          )}
        </aside>
      </div>
    </div>
  );
}

function Stop({ icon: Icon, color, label, title, sub }) {
  return (
    <div className="relative">
      <span className={cn("absolute -left-8 top-0.5 flex size-6 items-center justify-center rounded-full text-white", color)}><Icon className="size-3.5" /></span>
      <div className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="font-bold">{title}</div>
      <div className="text-sm text-muted-foreground">{sub}</div>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div className="mt-6">
      <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">{title}</h3>
      <div className="space-y-2">{children}</div>
    </div>
  );
}
