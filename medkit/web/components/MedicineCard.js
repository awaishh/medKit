import { longDate } from "@/lib/api";

export default function MedicineCard({ m, showConfidence = false }) {
  if (!m) return null;
  return (
    <div className="med-card">
      <div className="med-top">
        <span className="med-pill">💊</span>
        <div>
          <div className="med-name">
            {m.name} <span className="med-strength">{m.strength}</span>
          </div>
          {m.genericName && <div className="med-generic">{m.genericName}{m.conditionHint ? ` · for ${m.conditionHint}` : ""}</div>}
        </div>
        {showConfidence && m.confidence && <span className={`badge conf-${m.confidence}`}>{m.confidence}</span>}
      </div>
      <div className="med-dose">
        {[m.dosage, m.frequency].filter(Boolean).join(" · ")}
        {m.instructions && <div className="med-instr">{m.instructions}</div>}
      </div>
      <div className="med-source">
        📄 {m.doctorName || "Doctor"} · {longDate(m.prescriptionDate)}
        {m.durationDays ? ` · ${m.durationDays} days` : ""}
      </div>
      {m.previousVersions?.length > 0 && (
        <div className="med-old">
          Older prescription: {m.previousVersions.map((p) => `${p.strength} (${p.doctorName}, ${longDate(p.prescriptionDate)})`).join(", ")}
        </div>
      )}
    </div>
  );
}
