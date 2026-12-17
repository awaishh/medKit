"use client";
import { useRef, useState } from "react";
import { Mail, ArrowRight, Plus, User, Bike, Loader2, ArrowLeft } from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

export default function AuthScreen({ onLoggedIn }) {
  const [tab, setTab] = useState("login");
  const [step, setStep] = useState("form"); // form | otp
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [vehicle, setVehicle] = useState("");
  const [otp, setOtp] = useState(["", "", "", ""]);
  const [demoOtp, setDemoOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const boxes = useRef([]);

  async function sendOtp(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = tab === "login"
        ? await api("/api/auth/request-otp", { method: "POST", body: JSON.stringify({ email }) })
        : await api("/api/auth/signup", { method: "POST", body: JSON.stringify({ name, email, vehicle: vehicle ? `Scooter · ${vehicle}` : "Scooter" }) });
      setDemoOtp(r.demoOtp);
      setOtp(["", "", "", ""]);
      setStep("otp");
      setTimeout(() => boxes.current[0]?.focus(), 50);
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  async function verify(code) {
    setBusy(true);
    setError("");
    try {
      const r = await api("/api/auth/verify", { method: "POST", body: JSON.stringify({ email, otp: code }) });
      onLoggedIn(r.token, r.rider);
    } catch (err) {
      setError(err.message);
      setOtp(["", "", "", ""]);
      boxes.current[0]?.focus();
    }
    setBusy(false);
  }

  function setDigit(i, v) {
    const d = v.replace(/\D/g, "").slice(-1);
    const next = [...otp];
    next[i] = d;
    setOtp(next);
    if (d && i < 3) boxes.current[i + 1]?.focus();
    if (next.every(Boolean)) verify(next.join(""));
  }

  const input = "h-12 w-full rounded-xl border border-[#e4e4e0] bg-[#f7f7f5] pl-11 pr-4 text-[15px] outline-none transition focus:border-[#141414] focus:bg-white";

  return (
    <div className="flex h-full flex-col">
      {/* yellow header */}
      <div className="rounded-b-[28px] bg-brand-yellow px-5 pb-7 pt-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-full bg-[#141414] text-brand-yellow"><Plus className="size-4" strokeWidth={3} /></span>
            <span className="text-lg font-bold">medBook Captain</span>
          </div>
          <span className="rounded-full bg-[#141414] px-2.5 py-1 text-[11px] font-bold text-white">Rx Partner</span>
        </div>
        <div className="mx-auto mt-5 flex size-32 items-center justify-center rounded-full bg-white shadow-sm">
          <img src="/scooter.png" alt="medBook delivery scooter" className="size-28 object-contain" />
        </div>
        <h1 className="mt-5 text-center text-[27px] font-black leading-tight">Deliver care, earn fast</h1>
        <p className="mx-auto mt-1.5 max-w-[280px] text-center text-sm text-[#3d3a2e]">Accept nearby pharmacy &amp; essentials orders with instant payouts.</p>
      </div>

      <div className="flex flex-1 flex-col px-5 pt-6">
        {step === "form" ? (
          <>
            <div className="flex rounded-2xl bg-[#f1f1ef] p-1">
              {[["login", "Login"], ["signup", "Sign Up"]].map(([k, l]) => (
                <button key={k} onClick={() => { setTab(k); setError(""); }}
                  className={cn("h-11 flex-1 rounded-xl text-sm font-bold transition", tab === k ? "bg-[#141414] text-white shadow" : "text-[#55534c]")}>{l}</button>
              ))}
            </div>

            <form onSubmit={sendOtp} className="mt-5 space-y-4">
              {tab === "signup" && (
                <label className="block">
                  <span className="mb-1.5 block text-sm font-bold">Full name</span>
                  <span className="relative block">
                    <User className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-[#6b6a63]" />
                    <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" className={input} required />
                  </span>
                </label>
              )}
              <label className="block">
                <span className="mb-1.5 block text-sm font-bold">Email address</span>
                <span className="relative block">
                  <Mail className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-[#6b6a63]" />
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className={input} autoComplete="email" required />
                </span>
                <span className="mt-1.5 block text-xs text-[#6b6a63]">We will send a 4-digit verification code</span>
              </label>
              {tab === "signup" && (
                <label className="block">
                  <span className="mb-1.5 block text-sm font-bold">Vehicle number <span className="font-normal text-[#8a887f]">(optional)</span></span>
                  <span className="relative block">
                    <Bike className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-[#6b6a63]" />
                    <input value={vehicle} onChange={(e) => setVehicle(e.target.value.toUpperCase())} placeholder="DL-3S-1234" className={input} />
                  </span>
                </label>
              )}
              {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
              <button type="submit" disabled={busy}
                className="flex h-13 w-full items-center justify-center gap-2 rounded-full bg-brand-yellow py-4 text-[15px] font-bold shadow-sm transition active:scale-[0.99] disabled:opacity-60">
                {busy ? <Loader2 className="size-4 animate-spin" /> : <>Send OTP &amp; Continue <ArrowRight className="size-4" /></>}
              </button>
            </form>
            {tab === "login" && (
              <button onClick={() => setEmail("captain@gmail.com")} className="mt-4 text-left text-xs text-[#6b6a63]">
                Demo captain: <span className="font-mono font-semibold text-[#141414]">captain@gmail.com</span> <span className="ml-1 font-semibold text-[#141414] underline">Use</span>
              </button>
            )}
          </>
        ) : (
          <div>
            <button onClick={() => { setStep("form"); setError(""); }} className="flex items-center gap-1.5 text-sm font-semibold text-[#55534c]"><ArrowLeft className="size-4" /> Change email</button>
            <h2 className="mt-4 text-2xl font-black">Enter the code</h2>
            <p className="mt-1 text-sm text-[#55534c]">Sent to <span className="font-semibold text-[#141414]">{email}</span></p>
            <div className="mt-6 flex justify-between gap-3">
              {otp.map((d, i) => (
                <input key={i} ref={(el) => (boxes.current[i] = el)} value={d} inputMode="numeric" maxLength={1} autoFocus={i === 0} aria-label={`Code digit ${i + 1}`}
                  onChange={(e) => setDigit(i, e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Backspace" && !otp[i] && i > 0) boxes.current[i - 1]?.focus(); }}
                  className="h-16 w-full rounded-2xl border-2 border-[#e4e4e0] bg-[#f7f7f5] text-center text-2xl font-bold outline-none focus:border-[#141414] focus:bg-white" />
              ))}
            </div>
            {demoOtp && <p className="mt-4 rounded-xl bg-[#fff7dc] px-3 py-2.5 text-sm text-[#6b5300]">Demo mode: your code is <span className="font-mono font-bold">{demoOtp}</span></p>}
            {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
            <button onClick={() => verify(otp.join(""))} disabled={busy || otp.some((x) => !x)}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-brand-yellow py-4 text-[15px] font-bold disabled:opacity-50">
              {busy ? <Loader2 className="size-4 animate-spin" /> : "Verify & Start"}
            </button>
          </div>
        )}

        <p className="mt-auto pb-6 pt-6 text-center text-xs leading-relaxed text-[#55534c]">
          By continuing, you agree to medBook Captain Partner Terms &amp; Cold-Chain Safety Guidelines.
        </p>
      </div>
    </div>
  );
}
