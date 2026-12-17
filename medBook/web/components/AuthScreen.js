"use client";
import { useState } from "react";
import { Mail, ArrowRight, User, Bike, Loader2, Lock, Eye, EyeOff } from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

const DEMO = { email: "captain@gmail.com", password: "123456" };

export default function AuthScreen({ onLoggedIn }) {
  const [tab, setTab] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [name, setName] = useState("");
  const [vehicle, setVehicle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = tab === "login"
        ? await api("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) })
        : await api("/api/auth/signup", { method: "POST", body: JSON.stringify({ name, email, password, vehicle }) });
      await onLoggedIn(r.token, r.rider);
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  const input = "h-12 w-full rounded-xl border border-[#e4e4e0] bg-[#f7f7f5] pl-11 pr-4 text-[15px] outline-none transition focus:border-[#141414] focus:bg-white";
  const Icon = ({ as: I }) => <I className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-[#6b6a63]" />;

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      {/* yellow header */}
      <div className="shrink-0 rounded-b-[28px] bg-brand-yellow px-5 pb-6 pt-3">
        <div className="mx-auto flex size-28 items-center justify-center rounded-full bg-white shadow-sm">
          <img src="/scooter.png" alt="medBook delivery scooter" className="size-24 object-contain" />
        </div>
        <h1 className="mt-4 text-center text-[27px] font-black leading-tight">Deliver care, earn fast</h1>
        <p className="mx-auto mt-1.5 max-w-[280px] text-center text-sm text-[#3d3a2e]">Accept nearby pharmacy &amp; essentials orders with instant payouts.</p>
      </div>

      <div className="flex flex-1 flex-col px-5 pt-5">
        <div className="flex rounded-2xl bg-[#f1f1ef] p-1">
          {[["login", "Login"], ["signup", "Sign Up"]].map(([k, l]) => (
            <button key={k} onClick={() => { setTab(k); setError(""); }}
              className={cn("h-11 flex-1 rounded-xl text-sm font-bold transition", tab === k ? "bg-[#141414] text-white shadow" : "text-[#55534c]")}>{l}</button>
          ))}
        </div>

        <form onSubmit={submit} className="mt-4 space-y-3.5">
          {tab === "signup" && (
            <label className="block">
              <span className="mb-1.5 block text-sm font-bold">Full name</span>
              <span className="relative block"><Icon as={User} /><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" className={input} autoComplete="name" required /></span>
            </label>
          )}
          <label className="block">
            <span className="mb-1.5 block text-sm font-bold">Email address</span>
            <span className="relative block"><Icon as={Mail} /><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className={input} autoComplete="email" required /></span>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-bold">Password</span>
            <span className="relative block">
              <Icon as={Lock} />
              <input type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={tab === "signup" ? "At least 6 characters" : "Your password"}
                className={cn(input, "pr-12")} autoComplete={tab === "signup" ? "new-password" : "current-password"} minLength={tab === "signup" ? 6 : undefined} required />
              <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#6b6a63]" aria-label={show ? "Hide password" : "Show password"}>
                {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </span>
          </label>
          {tab === "signup" && (
            <label className="block">
              <span className="mb-1.5 block text-sm font-bold">Vehicle number <span className="font-normal text-[#8a887f]">(optional)</span></span>
              <span className="relative block"><Icon as={Bike} /><input value={vehicle} onChange={(e) => setVehicle(e.target.value.toUpperCase())} placeholder="DL-3S-1234" className={input} /></span>
            </label>
          )}
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <button type="submit" disabled={busy} data-testid="auth-submit"
            className="flex w-full items-center justify-center gap-2 rounded-full bg-brand-yellow py-4 text-[15px] font-bold shadow-sm transition active:scale-[0.99] disabled:opacity-60">
            {busy ? <Loader2 className="size-4 animate-spin" /> : <>{tab === "login" ? "Login" : "Create account"} <ArrowRight className="size-4" /></>}
          </button>
        </form>
        {tab === "login" && (
          <button onClick={() => { setEmail(DEMO.email); setPassword(DEMO.password); }} className="mt-3.5 text-left text-xs text-[#6b6a63]">
            Demo captain: <span className="font-mono font-semibold text-[#141414]">captain@gmail.com</span> / <span className="font-mono font-semibold text-[#141414]">123456</span> <span className="ml-1 font-semibold text-[#141414] underline">Use</span>
          </button>
        )}

        <p className="mt-auto pb-6 pt-5 text-center text-xs leading-relaxed text-[#55534c]">
          By continuing, you agree to medBook Captain Partner Terms &amp; Cold-Chain Safety Guidelines.
        </p>
      </div>
    </div>
  );
}
