"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Phone, UserRound, ArrowRight, Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import AuthShell from "@/components/AuthShell";
import PasswordInput from "@/components/PasswordInput";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";

export default function SignupPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState({ name: "", phone: "", password: "", confirm: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    if (form.password !== form.confirm) return setError("The two PINs don't match");
    setBusy(true);
    setError("");
    try {
      const r = await api("/api/auth/signup", { method: "POST", body: JSON.stringify({ name: form.name, phone: form.phone, password: form.password }) });
      login(r.token, r.user);
      router.replace("/profile?welcome=1");
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  return (
    <AuthShell>
      <h2 className="text-3xl font-bold tracking-tight">Create your account</h2>
      <p className="mt-2 text-muted-foreground">Just 3 details now. Add age and health info later on your profile.</p>

      <form onSubmit={submit} className="mt-8 space-y-5">
        <div className="space-y-2">
          <Label htmlFor="name">Full name</Label>
          <div className="relative">
            <UserRound className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input id="name" value={form.name} onChange={set("name")} placeholder="Your name" autoComplete="name" className="h-12 rounded-xl pl-10 text-base" required />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="phone">Mobile number</Label>
          <div className="relative">
            <Phone className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <span className="pointer-events-none absolute left-9 top-1/2 -translate-y-1/2 text-sm font-medium text-muted-foreground">+91</span>
            <Input id="phone" inputMode="numeric" value={form.phone} onChange={set("phone")} placeholder="98765 43210" autoComplete="tel" className="h-12 rounded-xl pl-[4.25rem] text-base" required />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="pin">Choose a PIN</Label>
            <PasswordInput id="pin" value={form.password} onChange={set("password")} placeholder="4+ characters" autoComplete="new-password" required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="pin2">Confirm PIN</Label>
            <PasswordInput id="pin2" value={form.confirm} onChange={set("confirm")} placeholder="Type it again" autoComplete="new-password" required />
          </div>
        </div>

        {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}

        <Button type="submit" disabled={busy} className="h-12 w-full rounded-xl text-base font-semibold shadow-lg shadow-primary/25">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <>Create account <ArrowRight className="size-4" /></>}
        </Button>
      </form>

      <p className="mt-8 text-center text-sm text-muted-foreground">
        Already have an account? <Link href="/login" className="font-semibold text-primary hover:underline">Log in</Link>
      </p>
    </AuthShell>
  );
}
