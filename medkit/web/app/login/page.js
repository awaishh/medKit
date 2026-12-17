"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";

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

  return (
    <div className="auth">
      <div className="auth-card">
        <h1>🩺 Welcome to medKit</h1>
        <p className="sub">Your medicines, delivered home this winter.</p>
        <form onSubmit={submit}>
          <label>Mobile number
            <input inputMode="numeric" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit mobile number" required />
          </label>
          <label>PIN / password
            <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Your PIN" required />
          </label>
          {error && <div className="error">⚠️ {error}</div>}
          <button className="primary" disabled={busy}>{busy ? "Logging in…" : "Log in"}</button>
        </form>
        <p className="switch">New here? <Link href="/signup">Create an account</Link></p>
        <p className="demo-hint">Demo account: <b>9000000001</b> · PIN <b>1234</b></p>
      </div>
    </div>
  );
}
