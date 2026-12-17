"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";

const FIELDS = [
  { section: "About you" },
  { key: "name", label: "Full name", required: true },
  { key: "age", label: "Age", required: true, type: "number" },
  { key: "sex", label: "Sex", required: true, options: ["Female", "Male", "Other"] },
  { key: "bloodGroup", label: "Blood group", options: ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", "Unknown"] },
  { key: "address", label: "Home address (for delivery)", required: true, wide: true },
  { key: "language", label: "Language", options: ["en-IN", "hi-IN"], labels: { "en-IN": "English", "hi-IN": "हिन्दी" } },
  { section: "Health" },
  { key: "allergies", label: "Allergies", placeholder: "e.g. Penicillin, peanuts (or None)", wide: true },
  { key: "conditions", label: "Long-term conditions", placeholder: "e.g. Diabetes, high BP", wide: true },
  { key: "doctorName", label: "Your doctor" },
  { section: "People to call" },
  { key: "emergencyContactName", label: "Emergency contact name", required: true },
  { key: "emergencyContactPhone", label: "Emergency contact mobile", required: true, type: "tel" },
  { key: "caregiverName", label: "Caregiver / family member" },
  { key: "caregiverPhone", label: "Caregiver mobile", type: "tel" },
];
const KEYS = FIELDS.filter((f) => f.key).map((f) => f.key);

export default function ProfilePage() {
  const { user, setUser } = useAuth();
  const [form, setForm] = useState(() => Object.fromEntries(KEYS.map((k) => [k, user?.[k] ?? ""])));
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [welcome, setWelcome] = useState(false);
  const [qr, setQr] = useState("");
  const [cardUrl, setCardUrl] = useState("");

  useEffect(() => {
    setWelcome(new URLSearchParams(window.location.search).has("welcome"));
  }, []);

  // QR code -> public medical card link
  useEffect(() => {
    if (!user?.shareId) return;
    const url = `${window.location.origin}/p/${user.shareId}`;
    setCardUrl(url);
    QRCode.toDataURL(url, { width: 360, margin: 1, color: { dark: "#13315c", light: "#ffffff" } }).then(setQr);
  }, [user?.shareId]);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    setMsg("");
    setError("");
    try {
      const u = await api("/api/me", { method: "PUT", body: JSON.stringify(form) });
      setUser(u);
      setMsg(u.profileComplete ? "✅ Saved. Your profile is complete." : "Saved. A few required details are still missing.");
    } catch (err) {
      setError(err.message);
    }
    setSaving(false);
  }

  async function resetLink() {
    if (!confirm("Make a new QR code? The old QR code will stop working.")) return;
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
      return; // user cancelled
    }
    await navigator.clipboard.writeText(cardUrl);
    setMsg("Link copied. Paste it in WhatsApp or SMS.");
  }

  const missing = user?.missingFields || [];
  const done = KEYS.filter((k) => FIELDS.find((f) => f.key === k)?.required).length - missing.length;
  const total = done + missing.length;
  const isLocal = cardUrl.includes("localhost");

  return (
    <div className="profile">
      <h1>👤 My profile</h1>
      {welcome && <div className="welcome">🎉 Account created! Please fill in the details marked <b>*</b> so shops and family can help you.</div>}

      <div className="profile-grid">
        <form className="pform" onSubmit={save}>
          <div className={`completeness ${user?.profileComplete ? "ok" : ""}`}>
            <div className="bar"><div style={{ width: `${(done / total) * 100}%` }} /></div>
            {user?.profileComplete ? "Profile complete ✅" : `Profile ${done}/${total} done: please fill the fields marked *`}
          </div>
          <div className="fields">
            {FIELDS.map((f, i) =>
              f.section ? (
                <h2 key={i} className="wide">{f.section}</h2>
              ) : (
                <label key={f.key} className={`${f.wide ? "wide" : ""} ${missing.includes(f.key) ? "need" : ""}`}>
                  <span>{f.label} {f.required && <span className="req">*</span>}</span>
                  {f.options ? (
                    <select value={form[f.key]} onChange={set(f.key)}>
                      <option value="">Choose…</option>
                      {f.options.map((o) => <option key={o} value={o}>{f.labels?.[o] || o}</option>)}
                    </select>
                  ) : (
                    <input type={f.type || "text"} inputMode={f.type === "tel" || f.type === "number" ? "numeric" : undefined}
                           value={form[f.key]} onChange={set(f.key)} placeholder={f.placeholder || ""} />
                  )}
                </label>
              )
            )}
          </div>
          <div className="muted">Mobile (login): {user?.phone}</div>
          {error && <div className="error">⚠️ {error}</div>}
          {msg && <div className="okmsg">{msg}</div>}
          <button className="primary" disabled={saving}>{saving ? "Saving…" : "💾 Save profile"}</button>
        </form>

        <aside className="qrbox">
          <h2>🔳 My medical QR code</h2>
          <p className="muted">
            Anyone who scans this sees your <b>emergency medical card</b>: blood group, allergies, conditions,
            current medicines and who to call. Your address and login are never shown.
          </p>
          {qr ? <img src={qr} alt="Medical card QR code" className="qr" /> : <div className="loading">Making QR…</div>}
          {!user?.profileComplete && <div className="warn">Fill your profile first so the card is useful.</div>}
          <div className="qr-actions">
            <a className="btnlink" href={qr} download="medkit-medical-card.png">⬇️ Download</a>
            <button className="btnlink" onClick={shareQr}>📤 Send / share</button>
            <a className="btnlink" href={cardUrl} target="_blank" rel="noreferrer">👁️ Preview card</a>
          </div>
          <button className="linkbtn" onClick={resetLink}>↻ Make a new QR (old one stops working)</button>
          {isLocal && (
            <p className="hint">
              To scan with a phone on the same Wi-Fi, open this site using your computer's network address
              (shown as <b>Network:</b> when the website starts, e.g. <code>http://192.168.x.x:3000</code>) and the QR will use it.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
