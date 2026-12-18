"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download, Share2, ExternalLink, RefreshCw, Loader2, Check, Mail, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

const SECTIONS = [
  {
    title: "About you", fields: [
      { key: "name", label: "Full name", required: true },
      { key: "phone", label: "Mobile number", type: "tel" },
      { key: "age", label: "Age", required: true, type: "number" },
      { key: "sex", label: "Sex", required: true, options: ["Female", "Male", "Other"] },
      { key: "bloodGroup", label: "Blood group", options: ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", "Unknown"] },
      { key: "language", label: "Language", options: ["en-IN", "hi-IN"], labels: { "en-IN": "English", "hi-IN": "हिन्दी" } },
      { key: "address", label: "Home address (for delivery)", required: true, wide: true },
    ],
  },
  {
    title: "Health", fields: [
      { key: "allergies", label: "Allergies", placeholder: "e.g. Penicillin (or None)", wide: true },
      { key: "conditions", label: "Long-term conditions", placeholder: "e.g. Diabetes, high BP", wide: true },
      { key: "doctorName", label: "Your doctor" },
    ],
  },
  {
    title: "People to call", fields: [
      { key: "emergencyContactName", label: "Emergency contact", required: true },
      { key: "emergencyContactPhone", label: "Emergency contact mobile", required: true, type: "tel" },
      { key: "emergencyContactEmail", label: "Emergency contact email (for updates)", type: "email" },
      { key: "familyUpdates", label: "Send order updates to family", options: ["On", "Off"] },
      { key: "caregiverName", label: "Caregiver / family member" },
      { key: "caregiverPhone", label: "Caregiver mobile", type: "tel" },
    ],
  },
];
const FIELDS = SECTIONS.flatMap((s) => s.fields);
const KEYS = FIELDS.map((f) => f.key);
const REQUIRED = FIELDS.filter((f) => f.required).length;
const control = "h-10 w-full rounded-md border border-white/10 bg-[#141414] px-3 text-sm text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none";

export default function ProfilePage() {
  const { user, setUser } = useAuth();
  const [form, setForm] = useState(() => Object.fromEntries(KEYS.map((k) => [k, user?.[k] != null ? String(user[k]) : ""])));
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [welcome, setWelcome] = useState(false);
  const [qr, setQr] = useState("");
  const [cardUrl, setCardUrl] = useState("");

  useEffect(() => {
    setWelcome(new URLSearchParams(window.location.search).has("welcome"));
  }, []);

  useEffect(() => {
    if (!user?.shareId) return;
    const url = `${window.location.origin}/p/${user.shareId}`;
    setCardUrl(url);
    QRCode.toDataURL(url, { width: 400, margin: 1, color: { dark: "#0b0b0b", light: "#ffffff" } }).then(setQr);
  }, [user?.shareId]);

  const setVal = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    setMsg("");
    setError("");
    try {
      const u = await api("/api/me", { method: "PUT", body: JSON.stringify(form) });
      setUser(u);
      setMsg(u.profileComplete ? "Saved. Your profile is complete." : "Saved. A few required details are still missing.");
    } catch (err) {
      setError(err.message);
    }
    setSaving(false);
  }

  async function resetLink() {
    if (!confirm("Make a new QR code? The old one will stop working.")) return;
    setUser(await api("/api/me/share", { method: "POST" }));
  }

  async function shareQr() {
    const blob = await (await fetch(qr)).blob();
    const file = new File([blob], "medkit-medical-card.png", { type: "image/png" });
    const text = `${user.name}'s medical card (medKit)`;
    try {
      if (navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file], title: text, text: cardUrl });
      if (navigator.share) return await navigator.share({ title: text, url: cardUrl });
    } catch {
      return;
    }
    await navigator.clipboard.writeText(cardUrl);
    setMsg("Link copied. Paste it in WhatsApp or SMS.");
  }

  const missing = user?.missingFields || [];
  const done = REQUIRED - missing.length;
  const initials = user.name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="mx-auto max-w-6xl px-6 py-10">
      <div className="eyebrow">Profile</div>

      {/* profile view */}
      <div className="mt-3 flex flex-wrap items-center gap-5 rounded-xl border border-white/[0.08] bg-[#111] p-5">
        <span className="flex size-16 items-center justify-center rounded-full bg-coral/15 text-xl font-bold text-coral">{initials}</span>
        <div className="min-w-0 flex-1">
          <div className="text-2xl font-bold text-white">{user.name}</div>
          <div className="mt-0.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-white/50">
            <span className="flex items-center gap-1.5"><Mail className="size-3.5" />{user.email}</span>
            {[user.age && `${user.age} yrs`, user.sex, user.bloodGroup && `Blood ${user.bloodGroup}`].filter(Boolean).map((x) => <span key={x}>{x}</span>)}
          </div>
        </div>
        <div className="w-full sm:w-56">
          <div className="flex justify-between font-mono text-xs text-white/45"><span>PROFILE</span><span>{done}/{REQUIRED}</span></div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-coral transition-all" style={{ width: `${(done / REQUIRED) * 100}%` }} /></div>
        </div>
      </div>
      {welcome && <p className="mt-4 rounded-lg border border-coral/30 bg-coral/[0.06] px-4 py-3 text-sm text-white/80">Account created. Please fill the fields marked <span className="text-coral">*</span> so pharmacies and family can help you.</p>}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
        <form onSubmit={save} className="space-y-6">
          {SECTIONS.map((s) => (
            <section key={s.title} className="rounded-xl border border-white/[0.08] bg-[#0f0f0f] p-5">
              <h2 className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-white/45">{s.title}</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {s.fields.map((f) => (
                  <label key={f.key} className={cn("space-y-1.5", f.wide && "sm:col-span-2")}>
                    <span className="text-sm text-white/70">{f.label} {f.required && <span className="text-coral">*</span>}</span>
                    {f.options ? (
                      <select value={form[f.key]} onChange={(e) => setVal(f.key, e.target.value)} className={cn(control, missing.includes(f.key) && "border-warning/60")}>
                        <option value="">Choose…</option>
                        {f.options.map((o) => <option key={o} value={o}>{f.labels?.[o] || o}</option>)}
                      </select>
                    ) : (
                      <input type={f.type || "text"} inputMode={f.type === "tel" || f.type === "number" ? "numeric" : undefined}
                        value={form[f.key]} onChange={(e) => setVal(f.key, e.target.value)} placeholder={f.placeholder || ""}
                        className={cn(control, missing.includes(f.key) && "border-warning/60")} />
                    )}
                  </label>
                ))}
              </div>
            </section>
          ))}
          {error && <p className="text-sm text-destructive">{error}</p>}
          {msg && <p className="flex items-center gap-1.5 text-sm text-success"><Check className="size-4" />{msg}</p>}
          <button type="submit" disabled={saving}
            className="flex h-11 items-center gap-2 rounded-md bg-coral-deep px-6 font-mono text-sm font-semibold text-white ring-1 ring-coral/60 transition hover:bg-coral hover:text-black disabled:opacity-60">
            {saving && <Loader2 className="size-4 animate-spin" />} Save profile
          </button>
        </form>

        <aside className="lg:sticky lg:top-8 lg:self-start">
          <div className="rounded-xl border border-white/[0.08] bg-[#111] p-5">
            <div className="eyebrow">Medical QR card</div>
            <p className="mt-2 text-sm leading-relaxed text-white/50">Anyone who scans this sees your emergency card: blood group, allergies, current medicines and who to call.</p>
            <div className="mx-auto mt-5 w-fit rounded-lg bg-white p-3">
              {qr ? <img src={qr} alt="Medical card QR code" className="size-48" /> : <div className="size-48 animate-pulse bg-black/10" />}
            </div>
            <div className="mt-5 grid grid-cols-3 gap-2">
              <a href={qr} download="medkit-medical-card.png" className="flex flex-col items-center gap-1 rounded-md border border-white/10 py-2.5 text-xs text-white/70 hover:bg-white/5 hover:text-white"><Download className="size-4" />Save</a>
              <button onClick={shareQr} className="flex flex-col items-center gap-1 rounded-md border border-white/10 py-2.5 text-xs text-white/70 hover:bg-white/5 hover:text-white"><Share2 className="size-4" />Share</button>
              <a href={cardUrl} target="_blank" rel="noreferrer" className="flex flex-col items-center gap-1 rounded-md border border-white/10 py-2.5 text-xs text-white/70 hover:bg-white/5 hover:text-white"><ExternalLink className="size-4" />Open</a>
            </div>
            <button onClick={resetLink} className="mt-3 flex w-full items-center justify-center gap-1.5 text-xs text-white/40 hover:text-white"><RefreshCw className="size-3" /> New QR (old one stops working)</button>
            <p className="mt-4 flex items-start gap-1.5 text-[11px] leading-relaxed text-white/35"><ShieldCheck className="mt-px size-3 shrink-0" /> Your address and login are never shown on the card.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
