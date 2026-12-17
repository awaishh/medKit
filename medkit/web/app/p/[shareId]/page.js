"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { PhoneCall, Siren, Pill, Activity } from "lucide-react";
import { api, longDate } from "@/lib/api";
import Logo from "@/components/Logo";

// Public emergency medical card opened by scanning the QR code. No login needed.
export default function MedicalCard() {
  const { shareId } = useParams();
  const [card, setCard] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api(`/api/public/card/${shareId}`).then(setCard).catch((e) => setError(e.message));
  }, [shareId]);

  return (
    <div className="dot-grid min-h-screen px-4 py-8">
      <div className="mx-auto max-w-md">
        <div className="mb-6 flex justify-center"><Logo size={24} /></div>
        {error && <p className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">{error}</p>}
        {!card && !error && <div className="h-96 animate-pulse rounded-xl bg-white/5" />}
        {card && (
          <div className="overflow-hidden rounded-xl border border-white/10 bg-[#0f0f0f] shadow-2xl shadow-black">
            <div className="border-b border-white/[0.08] p-6">
              <div className="eyebrow">Emergency medical card</div>
              <div className="mt-2 text-3xl font-bold text-white">{card.name}</div>
              <div className="mt-1 font-mono text-sm text-white/55">
                {[card.age && `${card.age} yrs`, card.sex].filter(Boolean).join(" · ")}
                {card.bloodGroup && <> · <span className="text-coral">Blood {card.bloodGroup}</span></>}
              </div>
            </div>
            <div className="space-y-2 p-5">
              {card.emergencyContactPhone && (
                <a href={`tel:${card.emergencyContactPhone}`} className="flex items-center justify-center gap-2 rounded-md bg-success py-3 font-semibold text-black">
                  <PhoneCall className="size-4" /> Call {card.emergencyContactName || "emergency contact"}
                </a>
              )}
              <a href="tel:112" className="flex items-center justify-center gap-2 rounded-md bg-destructive py-3 font-semibold text-white"><Siren className="size-4" /> Emergency 112</a>
            </div>
            <dl className="divide-y divide-white/[0.06] border-y border-white/[0.06] text-sm">
              {[["Allergies", card.allergies || "None recorded", true], ["Conditions", card.conditions], ["Doctor", card.doctorName], ["Caregiver", card.caregiverName && `${card.caregiverName} · ${card.caregiverPhone || ""}`]]
                .filter(([, v]) => v)
                .map(([k, v, hot]) => (
                  <div key={k} className="flex justify-between gap-4 px-5 py-3">
                    <dt className="text-white/45">{k}</dt><dd className={hot ? "text-right font-semibold text-coral" : "text-right text-white/85"}>{v}</dd>
                  </div>
                ))}
            </dl>
            <div className="p-5">
              <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-white/40"><Pill className="size-3" /> Current medicines</div>
              {card.medicines.length === 0 && <p className="mt-2 text-sm text-white/40">No prescriptions uploaded yet.</p>}
              <div className="mt-3 space-y-2">
                {card.medicines.map((m, i) => (
                  <div key={i} className="rounded-lg border border-white/[0.08] px-3 py-2.5">
                    <div className="text-sm font-semibold text-white">{m.name} <span className="text-coral">{m.strength}</span></div>
                    <div className="text-xs text-white/45">{[m.frequency, m.instructions].filter(Boolean).join(" · ")}</div>
                  </div>
                ))}
              </div>
              {card.recentSymptoms.length > 0 && (
                <>
                  <div className="mt-6 flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-white/40"><Activity className="size-3" /> Recently reported</div>
                  <div className="mt-3 space-y-2">
                    {card.recentSymptoms.map((s) => (
                      <div key={s.symptomId} className="rounded-lg border border-white/[0.08] px-3 py-2.5 text-sm">
                        <div className="flex justify-between text-white">{s.kind} · {s.part}<span className="font-mono text-xs text-coral">{s.severity}/10</span></div>
                        {s.note && <div className="text-xs text-white/45">“{s.note}”</div>}
                      </div>
                    ))}
                  </div>
                </>
              )}
              <p className="mt-6 text-center font-mono text-[11px] text-white/30">Shared via medKit · updated {longDate(card.updatedAt)}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
