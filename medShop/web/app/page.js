"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, Mail, Lock, Eye, EyeOff, ArrowRight, Loader2, Info, BellRing, PackageCheck, Bike } from "lucide-react";
import { RxLogo } from "@/components/RxHeader";
import { PharmacyScene, PillsBackdrop } from "@/components/Illustrations";
import { api, getSession, saveSession } from "@/lib/api";

// demo owner accounts created by medShop's setup script (password 123456)
const DEMO = [
  { name: "City Care Pharmacy", email: "citycare@gmail.com" },
  { name: "Apollo Medicos", email: "apollo@gmail.com" },
];
const ENDED = { expired: "Your session has ended. Please sign in again.", signout: "You have signed out." };

export default function OwnerSignIn() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (getSession()) { router.replace("/orders"); return; }
    setNote(ENDED[new URLSearchParams(window.location.search).get("ended")] || "");
  }, [router]);

  async function submit(e) {
    e.preventDefault();
    if (!email.trim() || !password) return setError("Please enter both your owner email and password.");
    setBusy(true);
    setError("");
    try {
      const r = await api("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
      saveSession({ token: r.token, expiresAt: r.expiresAt, email: r.shop.ownerEmail, shopName: r.shop.name });
      router.replace("/orders");
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  const field = "w-full rounded-md border border-rx-line bg-rx-card py-2.5 pl-10 text-sm outline-none transition-colors placeholder:text-rx-muted focus:border-rx-primary focus:ring-2 focus:ring-rx-primary/20";

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-rx-line bg-rx-card">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-2.5 px-6 text-rx-primary">
          <RxLogo />
          <span className="ml-2 rounded-full bg-rx-variant px-2.5 py-0.5 text-xs font-medium text-rx-muted">Pharmacy Partner Portal</span>
        </div>
      </header>

      <main className="relative flex flex-1 items-center justify-center overflow-hidden px-6 py-12">
        <PillsBackdrop className="pointer-events-none absolute inset-0 size-full" />
        <div className="relative grid w-full max-w-6xl items-center gap-12 lg:grid-cols-[1.1fr_1fr]">
        {/* illustration and what the portal does */}
        <aside className="hidden flex-col gap-6 lg:flex">
          <PharmacyScene className="w-full max-w-[520px]" />
          <div className="max-w-[480px]">
            <h2 className="text-2xl font-bold tracking-tight text-rx-ink">Every medkit order, one simple checklist</h2>
            <ul className="mt-4 flex flex-col gap-3 text-sm text-rx-muted">
              <li className="flex items-start gap-3"><span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-rx-variant text-rx-primary"><BellRing className="size-4" /></span><span><b className="font-semibold text-rx-ink">Orders arrive live</b>, with a sound and a 4-minute countdown to answer.</span></li>
              <li className="flex items-start gap-3"><span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-rx-variant text-rx-primary"><PackageCheck className="size-4" /></span><span><b className="font-semibold text-rx-ink">Stock stays in sync</b>: every item shows your count, and accepted orders reduce it.</span></li>
              <li className="flex items-start gap-3"><span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-rx-variant text-rx-primary"><Bike className="size-4" /></span><span><b className="font-semibold text-rx-ink">Delivery is booked for you</b>: a medbook rider picks the order up from your counter.</span></li>
            </ul>
          </div>
        </aside>

        <section aria-labelledby="owner-login-heading" className="mx-auto flex w-full max-w-md flex-col gap-6 rounded-md border border-rx-line bg-rx-card p-8 shadow-[0_8px_30px_rgba(0,69,52,0.08)]">
          <header className="flex flex-col gap-2">
            <div className="inline-flex items-center gap-2 text-rx-primary">
              <ShieldCheck className="size-5" />
              <span className="text-xs font-medium uppercase tracking-wider">Authorized Access</span>
            </div>
            <h1 id="owner-login-heading" className="text-[28px] font-bold leading-9 tracking-[-0.25px]">Owner Portal Sign In</h1>
            <p className="text-sm text-rx-muted">Sign in with your pharmacy owner account to review medKit orders and keep your medicine stock up to date.</p>
          </header>

          {note && <p className="flex items-center gap-2 rounded bg-rx-low px-3 py-2 text-xs text-rx-muted"><Info className="size-3.5 shrink-0" /> {note}</p>}

          <form onSubmit={submit} noValidate className="flex flex-col gap-5">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium">Owner email</span>
              <span className="relative flex items-center">
                <Mail className="pointer-events-none absolute left-3 size-4 text-rx-muted" />
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" placeholder="owner@yourpharmacy.com" className={`${field} pr-3.5`} />
              </span>
            </label>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="owner-password" className="text-xs font-medium">Password</label>
              <span className="relative flex items-center">
                <Lock className="pointer-events-none absolute left-3 size-4 text-rx-muted" />
                <input id="owner-password" type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" placeholder="Enter your password" className={`${field} pr-11`} />
                <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-2.5 rounded p-1 text-rx-muted hover:text-rx-ink">
                  {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </span>
            </div>

            {error && <p role="alert" className="rounded bg-rx-error-bg px-3 py-2 text-xs text-rx-error">{error}</p>}

            <button type="submit" disabled={busy} data-testid="owner-login" className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-rx-primary px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-rx-primary-2 disabled:opacity-60">
              {busy ? <Loader2 className="size-4 animate-spin" /> : <>Sign In to Portal <ArrowRight className="size-4" /></>}
            </button>
          </form>

          <div className="rounded-md border border-dashed border-rx-line p-3">
            <p className="text-xs font-medium text-rx-muted">Demo pharmacies · password 123456</p>
            <div className="mt-2 flex flex-col gap-1.5">
              {DEMO.map((d) => (
                <button key={d.email} onClick={() => { setEmail(d.email); setPassword("123456"); setError(""); }} data-testid={`demo-${d.email}`}
                  className="flex items-center justify-between rounded px-2 py-1.5 text-left text-xs hover:bg-rx-low">
                  <span><span className="font-medium text-rx-ink">{d.name}</span> <span className="font-mono text-rx-muted">{d.email}</span></span>
                  <span className="font-medium text-rx-primary">Use</span>
                </button>
              ))}
            </div>
          </div>

          <footer className="border-t border-rx-container pt-4 text-center">
            <p className="text-xs text-rx-muted">Owner accounts are provisioned by the medShop administrator. Each account sees only its own pharmacy.</p>
          </footer>
        </section>
        </div>
      </main>
    </div>
  );
}
