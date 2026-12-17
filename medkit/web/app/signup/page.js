"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";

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
      const r = await api("/api/auth/signup", {
        method: "POST",
        body: JSON.stringify({ name: form.name, phone: form.phone, password: form.password }),
      });
      login(r.token, r.user);
      router.replace("/profile?welcome=1"); // fill age, sex etc. next
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  return (
    <div className="auth">
      <div className="auth-card">
        <h1>Create your account</h1>
        <p className="sub">Only 3 things now. You can add age and other details later on your profile.</p>
        <form onSubmit={submit}>
          <label>Your name
            <input value={form.name} onChange={set("name")} placeholder="e.g. Kamla Devi" autoComplete="name" required />
          </label>
          <label>Mobile number
            <input inputMode="numeric" value={form.phone} onChange={set("phone")} placeholder="10-digit mobile number" autoComplete="tel" required />
          </label>
          <label>Choose a PIN / password (at least 4 characters)
            <input type="password" value={form.password} onChange={set("password")} autoComplete="new-password" required />
          </label>
          <label>Type it again
            <input type="password" value={form.confirm} onChange={set("confirm")} autoComplete="new-password" required />
          </label>
          {error && <div className="error">⚠️ {error}</div>}
          <button className="primary" disabled={busy}>{busy ? "Creating…" : "Sign up"}</button>
        </form>
        <p className="switch">Already have an account? <Link href="/login">Log in</Link></p>
      </div>
    </div>
  );
}
