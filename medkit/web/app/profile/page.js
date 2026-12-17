"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { UserRound, HeartPulse, PhoneCall, QrCode, Download, Share2, Eye, RefreshCw, Save, Loader2, PartyPopper, CheckCircle2, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

const SECTIONS = [
  {
    title: "About you", icon: UserRound, fields: [
      { key: "name", label: "Full name", required: true },
      { key: "age", label: "Age", required: true, type: "number" },
      { key: "sex", label: "Sex", required: true, options: ["Female", "Male", "Other"] },
      { key: "bloodGroup", label: "Blood group", options: ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", "Unknown"] },
      { key: "address", label: "Home address (for delivery)", required: true, wide: true },
      { key: "language", label: "Preferred language", options: ["en-IN", "hi-IN"], labels: { "en-IN": "English", "hi-IN": "हिन्दी" } },
    ],
  },
  {
    title: "Health", icon: HeartPulse, fields: [
      { key: "allergies", label: "Allergies", placeholder: "e.g. Penicillin, peanuts (or None)", wide: true },
      { key: "conditions", label: "Long-term conditions", placeholder: "e.g. Diabetes, high BP", wide: true },
      { key: "doctorName", label: "Your doctor" },
    ],
  },
  {
    title: "People to call", icon: PhoneCall, fields: [
      { key: "emergencyContactName", label: "Emergency contact name", required: true },
      { key: "emergencyContactPhone", label: "Emergency contact mobile", required: true, type: "tel" },
      { key: "caregiverName", label: "Caregiver / family member" },
      { key: "caregiverPhone", label: "Caregiver mobile", type: "tel" },
    ],
  },
];
const FIELDS = SECTIONS.flatMap((s) => s.fields);
const KEYS = FIELDS.map((f) => f.key);
const REQUIRED = FIELDS.filter((f) => f.required).length;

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

  // QR code -> public medical card link
  useEffect(() => {
    if (!user?.shareId) return;
    const url = `${window.location.origin}/p/${user.shareId}`;
    setCardUrl(url);
    QRCode.toDataURL(url, { width: 400, margin: 1, color: { dark: "#2a1f7a", light: "#ffffff" } }).then(setQr);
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
  const done = REQUIRED - missing.length;
  const isLocal = cardUrl.includes("localhost");

  return (
    <div className="mx-auto max-w-7xl px-6 py-8">
      <h1 className="text-3xl font-bold tracking-tight">My profile</h1>
      <p className="mt-1.5 text-lg text-muted-foreground">Details used for delivery, emergencies and your medical card.</p>

      {welcome && (
        <Alert className="mt-5 border-primary/30 bg-secondary">
          <PartyPopper className="size-4 text-primary" />
          <AlertDescription className="text-secondary-foreground">Account created! Please fill the fields marked <b>*</b> so pharmacies and family can help you.</AlertDescription>
        </Alert>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.55fr_1fr]">
        <form onSubmit={save} className="space-y-6">
          <Card className="rounded-3xl">
            <CardContent className="flex items-center gap-4 p-5">
              <span className={cn("flex size-11 items-center justify-center rounded-2xl", user?.profileComplete ? "bg-success/15 text-success" : "bg-warning/15 text-warning")}>
                <CheckCircle2 className="size-5" />
              </span>
              <div className="flex-1">
                <div className="font-semibold">{user?.profileComplete ? "Profile complete" : `Profile ${done} of ${REQUIRED} required fields done`}</div>
                <Progress value={(done / REQUIRED) * 100} className="mt-2 h-2" />
              </div>
            </CardContent>
          </Card>

          {SECTIONS.map(({ title, icon: Icon, fields }) => (
            <Card key={title} className="rounded-3xl">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-lg"><Icon className="size-5 text-primary" /> {title}</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                {fields.map((f) => {
                  const need = missing.includes(f.key);
                  return (
                    <div key={f.key} className={cn("space-y-2", f.wide && "sm:col-span-2")}>
                      <Label htmlFor={f.key}>{f.label} {f.required && <span className="text-destructive">*</span>}</Label>
                      {f.options ? (
                        <Select value={form[f.key] || undefined} onValueChange={(v) => setVal(f.key, v)}>
                          <SelectTrigger id={f.key} className={cn("h-11 w-full rounded-xl", need && "border-warning bg-warning/5")}>
                            <SelectValue placeholder="Choose…" />
                          </SelectTrigger>
                          <SelectContent>
                            {f.options.map((o) => <SelectItem key={o} value={o}>{f.labels?.[o] || o}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      ) : (
                        <Input
                          id={f.key}
                          type={f.type || "text"}
                          inputMode={f.type === "tel" || f.type === "number" ? "numeric" : undefined}
                          value={form[f.key]}
                          onChange={(e) => setVal(f.key, e.target.value)}
                          placeholder={f.placeholder || ""}
                          className={cn("h-11 rounded-xl", need && "border-warning bg-warning/5")}
                        />
                      )}
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          ))}

          {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
          {msg && <Alert className="border-success/30 bg-success/10"><CheckCircle2 className="size-4 text-success" /><AlertDescription className="text-success">{msg}</AlertDescription></Alert>}
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-muted-foreground">Login mobile: +91 {user?.phone}</span>
            <Button type="submit" disabled={saving} className="h-12 rounded-xl px-8 text-base font-semibold shadow-lg shadow-primary/25">
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} Save profile
            </Button>
          </div>
        </form>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <Card className="gap-0 overflow-hidden rounded-3xl py-0">
            <div className="bg-gradient-to-br from-violet-600 to-indigo-700 px-6 pb-20 pt-6 text-white">
              <div className="flex items-center gap-2 text-sm font-semibold text-violet-200"><QrCode className="size-4" /> Medical QR card</div>
              <div className="mt-1 text-2xl font-bold">{user?.name}</div>
              <div className="text-violet-200">
                {[user?.age && `${user.age} yrs`, user?.sex, user?.bloodGroup && `Blood ${user.bloodGroup}`].filter(Boolean).join(" · ") || "Complete your profile"}
              </div>
            </div>
            <CardContent className="-mt-16 space-y-4 pb-6">
              <div className="mx-auto w-fit rounded-2xl border bg-white p-3 shadow-xl">
                {qr ? <img src={qr} alt="Medical card QR code" className="size-52" /> : <div className="size-52 animate-pulse rounded-lg bg-muted" />}
              </div>
              <p className="flex items-start gap-2 text-sm text-muted-foreground">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
                Scanning shows your emergency card: blood group, allergies, conditions, current medicines and who to call. Never your address or login.
              </p>
              {!user?.profileComplete && <Badge variant="outline" className="border-warning/40 text-warning">Fill your profile so the card is useful</Badge>}
              <div className="grid grid-cols-3 gap-2">
                <Button asChild variant="secondary" className="rounded-xl"><a href={qr} download="medkit-medical-card.png"><Download className="size-4" /> Save</a></Button>
                <Button variant="secondary" className="rounded-xl" onClick={shareQr}><Share2 className="size-4" /> Share</Button>
                <Button asChild variant="secondary" className="rounded-xl"><a href={cardUrl} target="_blank" rel="noreferrer"><Eye className="size-4" /> View</a></Button>
              </div>
              <Button variant="ghost" className="w-full text-muted-foreground" onClick={resetLink}><RefreshCw className="size-4" /> Make a new QR (old one stops working)</Button>
              {isLocal && (
                <p className="rounded-xl bg-muted p-3 text-xs text-muted-foreground">
                  To scan with a phone on the same Wi-Fi, open this site using the laptop's network address (shown as <b>Network:</b> when the website starts, e.g. <code>http://192.168.x.x:3000</code>).
                </p>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}
