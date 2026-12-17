"use client";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ShieldCheck, Mail, Lock, Eye, EyeOff, ArrowRight, Loader2 } from "lucide-react";
import RxHeader from "@/components/RxHeader";
import { api, getToken, setToken } from "@/lib/api";

// demo owner accounts created by medShop's setup script
const DEMO = { shop_1: "citycare@gmail.com", shop_2: "apollo@gmail.com" };

export default function OwnerLogin() {
  const { shopId } = useParams();
  const router = useRouter();
  const [shop, setShop] = useState(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (getToken(shopId)) router.replace(`/${shopId}/orders`);
    api(`/api/shops/${shopId}`).then(setShop).catch(() => {});
  }, [shopId, router]);

  async function submit(e) {
    e.preventDefault();
    if (!email.trim() || !password) return setError("Please enter both your owner email and password.");
    setBusy(true);
    setError("");
    try {
      const r = await api("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
      // the account decides the pharmacy
      setToken(r.shop.shopId, r.token);
      router.push(`/${r.shop.shopId}/orders`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  const field = "w-full rounded-md border border-rx-line bg-rx-card py-2.5 pl-10 text-sm outline-none transition-colors placeholder:text-rx-muted focus:border-rx-primary focus:ring-2 focus:ring-rx-primary/20";

  return (
    <div className="flex min-h-screen flex-col">
      <RxHeader shop={shop} shopId={shopId} variant="auth" />
      <main className="flex flex-1 items-center justify-center px-6 py-12">
        <section aria-labelledby="owner-login-heading" className="flex w-full max-w-md flex-col gap-6 rounded-md border border-rx-line bg-rx-card p-8">
          <header className="flex flex-col gap-2">
            <div className="inline-flex items-center gap-2 text-rx-primary">
              <ShieldCheck className="size-5" />
              <span className="text-xs font-medium uppercase tracking-wider">Authorized Access</span>
            </div>
            <h1 id="owner-login-heading" className="text-[28px] font-bold leading-9 tracking-[-0.25px]">Owner Portal Sign In</h1>
            <p className="text-sm text-rx-muted">Sign in with your shop owner account to review customer orders and mark medicine availability.</p>
          </header>

          <form onSubmit={submit} noValidate className="flex flex-col gap-5">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium">Owner email</span>
              <span className="relative flex items-center">
                <Mail className="pointer-events-none absolute left-3 size-4 text-rx-muted" />
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" placeholder={DEMO[shopId] || "owner@pharmacy.com"} className={`${field} pr-3.5`} />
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

          {DEMO[shopId] && (
            <button onClick={() => { setEmail(DEMO[shopId]); setPassword("123456"); }} className="-mt-2 rounded-md border border-dashed border-rx-line px-3 py-2 text-left text-xs text-rx-muted hover:bg-rx-low">
              Demo owner: <span className="font-mono text-rx-ink">{DEMO[shopId]}</span> / <span className="font-mono text-rx-ink">123456</span> <span className="float-right font-medium text-rx-primary">Use</span>
            </button>
          )}

          <footer className="border-t border-rx-container pt-4 text-center">
            <p className="text-xs text-rx-muted">Owner accounts are provisioned by the pharmacy administrator.</p>
          </footer>
        </section>
      </main>
    </div>
  );
}
