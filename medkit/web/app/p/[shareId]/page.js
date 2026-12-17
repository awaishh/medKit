"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { PhoneCall, Siren, AlertTriangle, HeartPulse, Stethoscope, Pill, Activity, ShieldCheck } from "lucide-react";
import { api, longDate } from "@/lib/api";
import Logo from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";

// Public emergency medical card opened by scanning the QR code. No login needed.
export default function MedicalCard() {
  const { shareId } = useParams();
  const [card, setCard] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api(`/api/public/card/${shareId}`).then(setCard).catch((e) => setError(e.message));
  }, [shareId]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-violet-100 to-background px-4 py-8">
      <div className="mx-auto max-w-lg">
        <div className="mb-5 flex justify-center"><Logo /></div>
        {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
        {!card && !error && <div className="h-96 animate-pulse rounded-3xl bg-white/70" />}
        {card && (
          <Card className="gap-0 overflow-hidden rounded-3xl py-0 shadow-xl">
            <div className="bg-gradient-to-br from-rose-500 to-red-700 px-6 py-6 text-white">
              <div className="flex items-center gap-2 text-sm font-semibold text-rose-100"><HeartPulse className="size-4" /> Emergency medical card</div>
              <div className="mt-1 text-3xl font-bold">{card.name}</div>
              <div className="mt-2 flex flex-wrap gap-2">
                {card.age && <Badge className="bg-white/20 text-white">{card.age} yrs</Badge>}
                {card.sex && <Badge className="bg-white/20 text-white">{card.sex}</Badge>}
                {card.bloodGroup && <Badge className="bg-white text-red-700">Blood {card.bloodGroup}</Badge>}
              </div>
            </div>
            <CardContent className="space-y-5 p-6">
              <div className="grid gap-2">
                {card.emergencyContactPhone && (
                  <Button asChild className="h-12 rounded-xl bg-success text-base hover:bg-success/90">
                    <a href={`tel:${card.emergencyContactPhone}`}><PhoneCall className="size-5" /> Call {card.emergencyContactName || "emergency contact"}</a>
                  </Button>
                )}
                {card.caregiverPhone && card.caregiverPhone !== card.emergencyContactPhone && (
                  <Button asChild variant="secondary" className="h-12 rounded-xl text-base">
                    <a href={`tel:${card.caregiverPhone}`}><PhoneCall className="size-5" /> Call {card.caregiverName || "caregiver"}</a>
                  </Button>
                )}
                <Button asChild variant="destructive" className="h-12 rounded-xl text-base"><a href="tel:112"><Siren className="size-5" /> Emergency 112</a></Button>
              </div>

              <div className="divide-y rounded-2xl border bg-amber-50/60">
                <Row icon={AlertTriangle} label="Allergies" value={card.allergies || "None recorded"} strong />
                {card.conditions && <Row icon={HeartPulse} label="Conditions" value={card.conditions} />}
                {card.doctorName && <Row icon={Stethoscope} label="Doctor" value={card.doctorName} />}
              </div>

              <section>
                <h3 className="mb-2 flex items-center gap-2 font-semibold"><Pill className="size-4 text-primary" /> Current medicines</h3>
                {card.medicines.length === 0 && <p className="text-sm text-muted-foreground">No prescriptions uploaded yet.</p>}
                <div className="space-y-2">
                  {card.medicines.map((m, i) => (
                    <div key={i} className="rounded-xl border p-3">
                      <div className="font-semibold">{m.name} <span className="text-primary">{m.strength}</span></div>
                      <div className="text-sm text-muted-foreground">{[m.frequency, m.instructions].filter(Boolean).join(" · ")}</div>
                      <div className="text-xs text-muted-foreground">{m.doctorName}, {longDate(m.prescriptionDate)}</div>
                    </div>
                  ))}
                </div>
              </section>

              {card.recentSymptoms.length > 0 && (
                <section>
                  <h3 className="mb-2 flex items-center gap-2 font-semibold"><Activity className="size-4 text-primary" /> Recently reported</h3>
                  <div className="space-y-2">
                    {card.recentSymptoms.map((s) => (
                      <div key={s.symptomId} className="rounded-xl border p-3">
                        <div className="flex items-center justify-between font-semibold">{s.kind} · {s.part} <Badge variant="outline" className="border-destructive/30 text-destructive">{s.severity}/10</Badge></div>
                        {s.note && <div className="text-sm text-muted-foreground">“{s.note}”</div>}
                        <div className="text-xs text-muted-foreground">{new Date(s.createdAt).toLocaleString("en-IN")}</div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground"><ShieldCheck className="size-3.5" /> Shared via medKit · updated {longDate(card.updatedAt)}</p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

function Row({ icon: Icon, label, value, strong }) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-3">
      <span className="flex items-center gap-2 text-muted-foreground"><Icon className="size-4" /> {label}</span>
      <span className={strong ? "text-right font-bold text-red-700" : "text-right font-semibold"}>{value}</span>
    </div>
  );
}
