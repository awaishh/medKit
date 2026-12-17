"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Loader2 } from "lucide-react";
import Phone from "@/components/Phone";
import AuthScreen from "@/components/AuthScreen";
import { TopCard, TabBar, IdleSheet, OfferSheet, NavHeader, TripSheet, DeliveredView, Toast } from "@/components/Overlays";
import { OrdersTab, EarningsTab, ProfileTab } from "@/components/Tabs";
import { api, getToken, setToken, clearToken, getSocket, rejoin } from "@/lib/api";
import { useTrip, useRoute } from "@/lib/useTrip";

const LiveMap = dynamic(() => import("@/components/LiveMap"), { ssr: false });

const ACTIVE = ["ASSIGNED", "PICKED_UP", "ON_THE_WAY"];
const EMPTY_DAY = { earnings: 0, trips: 0, onTime: 100, jobs: [] };
const ll = (p) => (p?.lat != null ? [p.lat, p.lng] : null);

// short three-note chime + vibration for a new order
function chime() {
  try {
    const C = new (window.AudioContext || window.webkitAudioContext)();
    [880, 1175, 1568].forEach((f, i) => {
      const o = C.createOscillator(), g = C.createGain(), t = C.currentTime + i * 0.17;
      o.frequency.value = f;
      o.connect(g); g.connect(C.destination);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      o.start(t); o.stop(t + 0.2);
    });
    navigator.vibrate?.([200, 100, 200]);
  } catch {}
}

export default function CaptainApp() {
  const [ready, setReady] = useState(false);
  const [me, setMe] = useState(null);
  const [today, setToday] = useState(EMPTY_DAY);
  const [history, setHistory] = useState([]);
  const [lifetime, setLifetime] = useState({ trips: 0, earnings: 0 });
  const [job, setJob] = useState(null); // current offer or active trip
  const [done, setDone] = useState(null); // trip just delivered
  const [tab, setTab] = useState("home");
  const [busy, setBusy] = useState(false);
  const [toast, setToastText] = useState("");
  const [onlineSince, setOnlineSince] = useState(Date.now());
  const meRef = useRef(null);
  meRef.current = me;
  const jobRef = useRef(null);
  jobRef.current = job;
  const acting = useRef(false); // true while this app itself changes the job (so we don't show "offer missed")

  const flash = useCallback((t) => {
    setToastText(t);
    clearTimeout(flash.t);
    flash.t = setTimeout(() => setToastText(""), 2800);
  }, []);

  const loadMe = useCallback(async () => {
    const m = await api("/api/me");
    setMe(m.rider);
    setToday(m.today);
    setHistory(m.history || []);
    setLifetime(m.lifetime || { trips: 0, earnings: 0 });
    return m;
  }, []);

  const refresh = useCallback(async () => {
    try {
      const [, j] = await Promise.all([loadMe(), api("/api/me/job")]);
      setJob((cur) => {
        if (cur?.status === "OFFERED" && !j && !acting.current) flash("The order went to another captain");
        return j;
      });
    } catch (e) {
      if (e.status === 401) { clearToken(); setMe(null); }
    }
  }, [loadMe, flash]);

  useEffect(() => {
    (async () => {
      if (getToken()) await refresh();
      setReady(true);
    })();
  }, [refresh]);

  // live updates
  useEffect(() => {
    if (!me?.riderId) return;
    const s = getSocket();
    const onJob = (j) => {
      const rid = meRef.current?.riderId;
      if (j.status === "OFFERED" && j.offeredTo === rid) return setJob(j);
      if (j.riderId === rid && ACTIVE.includes(j.status)) return setJob(j);
      if (j.riderId === rid && j.status === "DELIVERED") return;
      if (jobRef.current?.jobId === j.jobId) {
        if (!acting.current) flash("Offer expired. The order went to another captain");
        setJob(null);
      }
    };
    const onRider = (r) => { if (r.riderId === meRef.current?.riderId) setMe((m) => ({ ...m, ...r })); };
    s.on("job:update", onJob);
    s.on("rider:update", onRider);
    s.on("connect", refresh);
    const t = setInterval(refresh, 8000); // safety net if a socket message is missed
    return () => { s.off("job:update", onJob); s.off("rider:update", onRider); s.off("connect", refresh); clearInterval(t); };
  }, [me?.riderId, refresh, flash]);

  // ring when a new offer arrives
  const lastOffer = useRef("");
  useEffect(() => {
    if (job?.status === "OFFERED" && job.jobId !== lastOffer.current) {
      lastOffer.current = job.jobId;
      setTab("home");
      chime();
    }
  }, [job?.jobId, job?.status]);

  async function run(fn) {
    setBusy(true);
    acting.current = true;
    try { await fn(); } catch (e) { flash(e.message); await refresh(); }
    acting.current = false;
    setBusy(false);
  }

  // the phone's current location while idle (the map and the next offer start from here)
  const [gps, setGps] = useState("unknown"); // unknown | on | off
  const idle = !!me?.riderId && !(job && ACTIVE.includes(job.status));
  useEffect(() => {
    if (!idle || !navigator.geolocation) { if (!navigator.geolocation) setGps("off"); return; }
    const locate = () => navigator.geolocation.getCurrentPosition(
      async (p) => {
        setGps("on");
        try {
          const r = await api("/api/me/location", { method: "POST", body: JSON.stringify({ lat: p.coords.latitude, lng: p.coords.longitude }) });
          setMe((m) => ({ ...m, lat: r.lat, lng: r.lng }));
        } catch {}
      },
      () => setGps("off"),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
    );
    locate();
    const t = setInterval(locate, 60000);
    return () => clearInterval(t);
  }, [idle, me?.online]);

  const leg = job?.status === "ASSIGNED" ? "pickup" : job && ACTIVE.includes(job.status) ? "drop" : null;
  const trip = useTrip(leg ? job : null, leg);
  const offer = job?.status === "OFFERED" ? job : null;
  const toPickupRoute = useRoute(offer?.riderStart, offer?.pickup);
  const dropRoute = useRoute(offer?.pickup, offer?.drop);

  const onLoggedIn = async (token) => { setToken(token); rejoin(); await refresh(); };
  const logout = async () => {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    clearToken(); setMe(null); setJob(null); setDone(null); setTab("home");
  };
  const duty = (online) => run(async () => {
    const r = await api("/api/me/duty", { method: "POST", body: JSON.stringify({ online }) });
    setMe((m) => ({ ...m, ...r }));
    if (online) setOnlineSince(Date.now());
    flash(online ? "You're on duty. Orders will pop up here." : "You're off duty");
  });
  const accept = () => run(async () => { setJob(await api(`/api/jobs/${job.jobId}/accept`, { method: "POST" })); flash("Order accepted. Head to the pharmacy"); });
  const decline = () => run(async () => { await api(`/api/jobs/${job.jobId}/decline`, { method: "POST" }); setJob(null); flash("Order passed to the next captain"); });
  const pickedUp = () => run(async () => { setJob(await api(`/api/jobs/${job.jobId}/pickup`, { method: "POST" })); flash("Picked up. Deliver to the customer"); });
  const delivered = (pin) => run(async () => {
    const j = await api(`/api/jobs/${job.jobId}/deliver`, { method: "POST", body: JSON.stringify({ pin }) });
    await loadMe();
    setJob(null);
    setDone(j);
  });
  const call = () => flash("Calling is turned off in the demo");

  /* ---------- not logged in ---------- */
  if (!ready) return <Phone><div className="flex h-full items-center justify-center"><Loader2 className="size-6 animate-spin" /></div></Phone>;
  if (!me) return <Phone bar="#f8c537"><AuthScreen onLoggedIn={onLoggedIn} /></Phone>;

  /* ---------- what the map shows ---------- */
  const riderPos = trip?.pos || ll(me);
  let mapProps;
  if (leg && trip?.ready) {
    const color = leg === "pickup" ? "#141414" : "#1b7a3d";
    mapProps = {
      rider: { pos: trip.pos, heading: trip.heading },
      pickup: ll(job.pickup), drop: ll(job.drop),
      lines: [{ coords: trip.behind, faded: true }, { coords: trip.ahead, color }],
      follow: { top: trip.arrived ? 70 : 165, bottom: trip.arrived ? 420 : 250 },
    };
  } else if (offer) {
    const a = toPickupRoute?.coords || [ll(offer.riderStart), ll(offer.pickup)];
    const b = dropRoute?.coords || [ll(offer.pickup), ll(offer.drop)];
    mapProps = {
      rider: { pos: ll(offer.riderStart) || riderPos, heading: 0 },
      pickup: ll(offer.pickup), drop: ll(offer.drop),
      lines: [{ coords: a, color: "#141414", dashed: true }, { coords: b, color: "#1b7a3d" }],
      fit: { key: `offer-${offer.jobId}-${!!toPickupRoute}-${!!dropRoute}`, points: [...a, ...b], top: 90, bottom: 470 },
    };
  } else {
    mapProps = { rider: { pos: riderPos, heading: 0 }, fit: { key: `idle-${riderPos}`, points: [riderPos] } };
  }

  const bar = done ? "#f8c537" : leg === "pickup" ? "#f8c537" : leg === "drop" ? "#141414" : "#ffffff";
  const showTabs = !leg && !offer && !done;

  return (
    <Phone bar={bar} dark={leg !== "drop"}>
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <LiveMap {...mapProps} />
        <Toast text={toast} />
        {gps === "off" && !leg && !done && tab === "home" && (
          <div className="absolute inset-x-3 top-[86px] z-20 rounded-xl bg-[#141414]/90 px-3 py-2 text-center text-xs text-white">Location is off, so the map shows a demo spot. Allow location for this site to use where you are.</div>
        )}

        {/* home: idle or incoming order */}
        {!leg && !done && tab === "home" && (
          <>
            <TopCard me={me} today={today} onDuty={duty} busy={busy} onProfile={() => setTab("profile")} />
            <div className="absolute inset-x-0 bottom-0 z-20">
              {offer ? (
                <OfferSheet key={offer.jobId} job={offer} toPickupKm={toPickupRoute?.distanceKm} dropKm={dropRoute?.distanceKm} onAccept={accept} onDecline={decline} busy={busy} />
              ) : (
                <IdleSheet online={me.online} onDuty={duty} busy={busy} waitingSince={onlineSince} />
              )}
            </div>
          </>
        )}

        {/* on a trip */}
        {leg && (
          <>
            <NavHeader leg={leg} job={job} trip={trip} />
            <TripSheet key={`${job.jobId}-${leg}`} leg={leg} job={job} trip={trip} busy={busy} onCall={call} onPickedUp={pickedUp} onDelivered={delivered} />
          </>
        )}

        {showTabs && tab === "orders" && <OrdersTab history={history} />}
        {showTabs && tab === "earnings" && <EarningsTab today={today} history={history} />}
        {showTabs && tab === "profile" && <ProfileTab me={me} lifetime={lifetime} onLogout={logout} />}

        {done && <DeliveredView job={done} today={today} onBack={() => { setDone(null); setTab("home"); }} onEarnings={() => { setDone(null); setTab("earnings"); }} />}
      </div>
      {showTabs && <TabBar tab={tab} setTab={setTab} />}
    </Phone>
  );
}
