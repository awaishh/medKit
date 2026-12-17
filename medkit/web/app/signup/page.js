"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import AuthLayout from "@/components/AuthLayout";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function SignupPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState({ name: "", email: "", password: "", confirm: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    if (form.password !== form.confirm) return setError("The two passwords don't match");
    setBusy(true);
    setError("");
    try {
      const r = await api("/api/auth/signup", { method: "POST", body: JSON.stringify({ name: form.name, email: form.email, password: form.password }) });
      login(r.token, r.user);
      router.replace("/profile?welcome=1");
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  const field = "h-11 border-white/10 bg-[#141414] text-base";
  return (
    <AuthLayout>
      <h1 className="text-3xl font-bold tracking-tight text-white">Create your account</h1>
      <p className="mt-2 text-white/55">Three details now. Age and health info can wait for your profile.</p>

      <form onSubmit={submit} className="mt-8 space-y-5">
        <div className="space-y-2">
          <Label htmlFor="name" className="text-white/80">Full name</Label>
          <Input id="name" value={form.name} onChange={set("name")} placeholder="Your name" autoComplete="name" className={field} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="email" className="text-white/80">Email</Label>
          <Input id="email" type="email" value={form.email} onChange={set("email")} placeholder="you@example.com" autoComplete="email" className={field} required />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label htmlFor="pw" className="text-white/80">Password</Label>
            <Input id="pw" type="password" value={form.password} onChange={set("password")} placeholder="6+ characters" autoComplete="new-password" className={field} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="pw2" className="text-white/80">Confirm</Label>
            <Input id="pw2" type="password" value={form.confirm} onChange={set("confirm")} placeholder="Again" autoComplete="new-password" className={field} required />
          </div>
        </div>
        {error && <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
        <button type="submit" disabled={busy}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-md bg-coral-deep font-mono text-sm font-semibold text-white ring-1 ring-coral/60 transition hover:bg-coral hover:text-black disabled:opacity-60">
          {busy && <Loader2 className="size-4 animate-spin" />} Create account
        </button>
      </form>

      <p className="mt-8 text-sm text-white/55">Already have an account? <Link href="/login" className="font-semibold text-coral hover:underline">Log in</Link></p>
    </AuthLayout>
  );
}
