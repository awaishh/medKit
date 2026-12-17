"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Phone, ArrowRight, Loader2, Info } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import AuthShell from "@/components/AuthShell";
import PasswordInput from "@/components/PasswordInput";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api("/api/auth/login", { method: "POST", body: JSON.stringify({ phone, password }) });
      login(r.token, r.user);
      router.replace("/");
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  const useDemo = () => { setPhone("9000000001"); setPassword("1234"); };

  return (
    <AuthShell>
      <h2 className="text-3xl font-bold tracking-tight">Welcome back 👋</h2>
      <p className="mt-2 text-muted-foreground">Log in with your mobile number to continue.</p>

      <form onSubmit={submit} className="mt-8 space-y-5">
        <div className="space-y-2">
          <Label htmlFor="phone">Mobile number</Label>
          <div className="relative">
            <Phone className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <span className="pointer-events-none absolute left-9 top-1/2 -translate-y-1/2 text-sm font-medium text-muted-foreground">+91</span>
            <Input id="phone" inputMode="numeric" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)}
                   placeholder="98765 43210" className="h-12 rounded-xl pl-[4.25rem] text-base" required />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="pin">PIN / password</Label>
          <PasswordInput id="pin" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter your PIN" required />
        </div>

        {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}

        <Button type="submit" disabled={busy} className="h-12 w-full rounded-xl text-base font-semibold shadow-lg shadow-primary/25">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <>Log in <ArrowRight className="size-4" /></>}
        </Button>
      </form>

      <div className="mt-6 flex items-center gap-3 rounded-xl border border-dashed bg-secondary/50 p-3 text-sm">
        <Info className="size-4 shrink-0 text-primary" />
        <span className="text-muted-foreground">Demo account: <b className="text-foreground">9000000001</b> · PIN <b className="text-foreground">1234</b></span>
        <Button type="button" variant="link" size="sm" className="ml-auto h-auto p-0" onClick={useDemo}>Fill</Button>
      </div>

      <p className="mt-8 text-center text-sm text-muted-foreground">
        New to medKit? <Link href="/signup" className="font-semibold text-primary hover:underline">Create an account</Link>
      </p>
    </AuthShell>
  );
}
