"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { api, longDate } from "@/lib/api";

// Public emergency medical card opened by scanning the QR code. No login needed.
export default function MedicalCard() {
  const { shareId } = useParams();
  const [card, setCard] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api(`/api/public/card/${shareId}`).then(setCard).catch((e) => setError(e.message));
  }, [shareId]);

  if (error) return <div className="mcard"><div className="error">⚠️ {error}</div></div>;
  if (!card) return <div className="loading">Loading medical card…</div>;

  const row = (label, value) => value ? <div className="mrow"><span>{label}</span><b>{value}</b></div> : null;

  return (
    <div className="mcard">
      <div className="mcard-head">
        <div className="mcard-title">🩺 Emergency medical card</div>
        <div className="mcard-name">{card.name}</div>
        <div className="mcard-sub">{[card.age && `${card.age} yrs`, card.sex, card.bloodGroup && `Blood ${card.bloodGroup}`].filter(Boolean).join(" · ")}</div>
      </div>

      <div className="mcard-body">
        {card.emergencyContactPhone && (
          <a className="callbtn" href={`tel:${card.emergencyContactPhone}`}>📞 Call {card.emergencyContactName || "emergency contact"} · {card.emergencyContactPhone}</a>
        )}
        {card.caregiverPhone && card.caregiverPhone !== card.emergencyContactPhone && (
          <a className="callbtn alt" href={`tel:${card.caregiverPhone}`}>📞 Call {card.caregiverName || "caregiver"} · {card.caregiverPhone}</a>
        )}
        <a className="callbtn sos" href="tel:112">🚑 Emergency 112</a>

        <div className="mgroup">
          {row("⚠️ Allergies", card.allergies || "None recorded")}
          {row("🩺 Conditions", card.conditions)}
          {row("👨‍⚕️ Doctor", card.doctorName)}
        </div>

        <h3>💊 Current medicines</h3>
        {card.medicines.length === 0 && <div className="muted">No prescriptions uploaded yet.</div>}
        {card.medicines.map((m, i) => (
          <div key={i} className="mmed">
            <b>{m.name} {m.strength}</b>
            <div className="muted">{[m.frequency, m.instructions].filter(Boolean).join(" · ")}</div>
            <div className="muted small">{m.doctorName}, {longDate(m.prescriptionDate)}</div>
          </div>
        ))}

        {card.recentSymptoms.length > 0 && (
          <>
            <h3>🦴 Recently reported</h3>
            {card.recentSymptoms.map((s) => (
              <div key={s.symptomId} className="mmed">
                <b>{s.kind} · {s.part}</b> <span className="msev">severity {s.severity}/10</span>
                {s.note && <div className="muted">“{s.note}”</div>}
                <div className="muted small">{new Date(s.createdAt).toLocaleString("en-IN")}</div>
              </div>
            ))}
          </>
        )}
        <div className="muted small updated">Shared via medKit · updated {longDate(card.updatedAt)}</div>
      </div>
    </div>
  );
}
