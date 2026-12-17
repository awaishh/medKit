"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import Phone from "@/components/Phone";
import AuthScreen from "@/components/AuthScreen";
import { HomeScreen, PickupScreen, DropScreen, DeliveredScreen, EarningsScreen } from "@/components/Screens";
import { api, getToken, setToken, clearToken, getSocket } from "@/lib/api";

const ACTIVE = ["ASSIGNED", "PICKED_UP", "ON_THE_WAY"];
const EMPTY_DAY = { earnings: 0, trips: 0, onTime: 100, jobs: [] };

export default function CaptainApp() {
  const [ready, setReady] = useState(false);
  const [me, setMe] = useState(null);
  const [today, setToday] = useState(EMPTY_DAY);
  const [job, setJob] = useState(null); // current offer or active trip
  const [done, setDone] = useState(null); // trip just delivered
  const [view, setView] = useState("main"); // main | earnings
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const meRef = useRef(null);
  meRef.current = me;

  const flash = useCallback((t) => {
    setToast(t);
    setTimeout(() => setToast(""), 2600);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const [m, j] = await Promise.all([api("/api/me"), api("/api/me/job")]);
      setMe(m.rider);
      setToday(m.today);
      setJob(j);
    } catch (e) {
      if (e.status === 401) { clearToken(); setMe(null); }
    }
  }, []);

  // first load
  useEffect(() => {
    (async () => {
      if (getToken()) await refresh();
      setReady(true);
    })();
  }, [refresh]);

  // live updates from the server
  useEffect(() => {
    if (!me?.riderId) return;
    const s = getSocket();
    const onJob = (j) => {
      const rid = meRef.current?.riderId;
      if (j.status === "OFFERED" && j.offeredTo === rid) return setJob(j);
      if (j.riderId === rid && ACTIVE.includes(j.status)) return setJob(j);
      if (j.riderId === rid && j.status === "DELIVERED") return;
      // the offer went to someone else or timed out
      setJob((cur) => (cur?.jobId === j.jobId ? null : cur));
    };
    const onRider = (r) => { if (r.riderId === meRef.current?.riderId) setMe(r); };
    s.on("job:update", onJob);
    s.on("rider:update", onRider);
    s.on("connect", refresh);
    // fallback in case a socket message is missed
    const t = setInterval(refresh, 6000);
    return () => { s.off("job:update", onJob); s.off("rider:update", onRider); s.off("connect", refresh); clearInterval(t); };
  }, [me?.riderId, refresh]);

  async function run(fn) {
    setBusy(true);
    try { await fn(); } catch (e) { flash(e.message); await refresh(); }
    setBusy(false);
  }

  const onLoggedIn = async (token) => { setToken(token); await refresh(); };
  const logout = () => { clearToken(); setMe(null); setJob(null); setDone(null); setView("main"); };

  const duty = (online) => run(async () => { setMe(await api("/api/me/duty", { method: "POST", body: JSON.stringify({ online }) })); });
  const accept = () => run(async () => { setJob(await api(`/api/jobs/${job.jobId}/accept`, { method: "POST" })); });
  const decline = () => run(async () => { await api(`/api/jobs/${job.jobId}/decline`, { method: "POST" }); setJob(null); flash("Order passed to the next captain"); });
  const pickedUp = () => run(async () => { setJob(await api(`/api/jobs/${job.jobId}/pickup`, { method: "POST" })); });
  const delivered = () => run(async () => {
    const j = await api(`/api/jobs/${job.jobId}/deliver`, { method: "POST" });
    const m = await api("/api/me");
    setMe(m.rider);
    setToday(m.today);
    setJob(null);
    setDone(j);
  });
  const call = () => flash("Calling is turned off in the demo");

  const YELLOW = { bar: "#f8c537", dark: true };
  const BLACK = { bar: "#141414", dark: false };
  const WHITE = { bar: "#ffffff", dark: true };
  let screen;
  let status = WHITE;
  if (!ready) screen = <div className="flex h-full items-center justify-center"><Loader2 className="size-6 animate-spin" /></div>;
  else if (!me) { screen = <AuthScreen onLoggedIn={onLoggedIn} />; status = YELLOW; }
  else if (view === "earnings") { screen = <EarningsScreen me={me} today={today} onBack={() => setView("main")} onLogout={logout} />; status = BLACK; }
  else if (done) { screen = <DeliveredScreen job={done} today={today} onBack={() => setDone(null)} onEarnings={() => { setDone(null); setView("earnings"); }} />; status = YELLOW; }
  else if (job?.status === "ASSIGNED") { screen = <PickupScreen job={job} onPickedUp={pickedUp} busy={busy} onCall={call} toast={toast} />; status = YELLOW; }
  else if (job && ACTIVE.includes(job.status)) { screen = <DropScreen job={job} onDelivered={delivered} busy={busy} onCall={call} toast={toast} />; status = BLACK; }
  else screen = (
    <HomeScreen me={me} today={today} offer={job?.status === "OFFERED" ? job : null} busy={busy} toast={toast}
      onDuty={duty} onAccept={accept} onDecline={decline} onMenu={() => setView("earnings")} />
  );

  return <Phone bar={status.bar} dark={status.dark}>{screen}</Phone>;
}
