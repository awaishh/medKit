"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Eye, EyeOff } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import AuthLayout from "@/components/AuthLayout";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function LoginPage() {
  const { login, user, ready } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (ready && user) router.replace("/chat"); }, [ready, user, router]);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
      login(r.token, r.user);
      router.replace("/chat");
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  return (
    <AuthLayout>
      <h1 className="text-3xl font-bold tracking-tight text-white">Log in</h1>
      <p className="mt-2 text-white/55">Welcome back. Your prescriptions are waiting.</p>

      <form onSubmit={submit} className="mt-8 space-y-5">
        <div className="space-y-2">
          <Label htmlFor="email" className="text-white/80">Email</Label>
          <Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}
                 placeholder="you@example.com" className="h-11 border-white/10 bg-[#141414] text-base" required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="pw" className="text-white/80">Password</Label>
          <div className="relative">
            <Input id="pw" type={show ? "text" : "password"} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)}
                   placeholder="••••••" className="h-11 border-white/10 bg-[#141414] pr-10 text-base" required />
            <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white" aria-label="Show password">
              {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </div>
        {error && <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
        <button type="submit" disabled={busy}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-md bg-coral-deep font-mono text-sm font-semibold text-white ring-1 ring-coral/60 transition hover:bg-coral hover:text-black disabled:opacity-60">
          {busy && <Loader2 className="size-4 animate-spin" />} Log in
        </button>
      </form>

      <button onClick={() => { setEmail("demo@gmail.com"); setPassword("123456"); }}
        className="mt-4 w-full rounded-md border border-dashed border-white/15 px-3 py-2.5 text-left text-sm text-white/55 transition hover:border-white/30 hover:text-white/80">
        Demo account · <span className="font-mono text-white/85">demo@gmail.com</span> / <span className="font-mono text-white/85">123456</span>
        <span className="float-right text-coral">Use</span>
      </button>

      <p className="mt-8 text-sm text-white/55">No account? <Link href="/signup" className="font-semibold text-coral hover:underline">Create one</Link></p>
    </AuthLayout>
  );
}
