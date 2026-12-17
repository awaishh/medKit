import { Pill, History } from "lucide-react";
import { longDate } from "@/lib/api";
import { cn } from "@/lib/utils";

const CONF = { high: "text-success", medium: "text-warning", low: "text-destructive" };

export default function MedicineCard({ m, showConfidence = false, className }) {
  if (!m) return null;
  return (
    <div className={cn("rounded-xl border border-white/[0.08] bg-[#121212] p-4", className)}>
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-coral/10 text-coral"><Pill className="size-4" /></span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-semibold text-white">{m.name}</span>
            {m.strength && <span className="text-sm text-coral">{m.strength}</span>}
            {showConfidence && m.confidence && <span className={cn("ml-auto font-mono text-[11px] uppercase", CONF[m.confidence])}>{m.confidence}</span>}
          </div>
          {(m.genericName || m.conditionHint) && (
            <div className="truncate text-xs text-white/45">{[m.genericName, m.conditionHint && `for ${m.conditionHint}`].filter(Boolean).join(" · ")}</div>
          )}
        </div>
      </div>
      {(m.dosage || m.frequency || m.instructions) && (
        <div className="mt-3 text-sm text-white/80">
          {[m.dosage, m.frequency].filter(Boolean).join(" · ")}
          {m.instructions && <span className="text-white/50"> · {m.instructions}</span>}
        </div>
      )}
      <div className="mt-2 font-mono text-[11px] text-white/35">
        {m.doctorName || "Doctor"} · {longDate(m.prescriptionDate)}{m.durationDays ? ` · ${m.durationDays} days` : ""}
      </div>
      {m.previousVersions?.length > 0 && (
        <div className="mt-3 flex items-start gap-2 rounded-lg bg-warning/[0.08] px-3 py-2 text-xs text-warning">
          <History className="mt-px size-3.5 shrink-0" />
          Older prescription had {m.previousVersions.map((p) => p.strength).join(", ")}. Using the latest.
        </div>
      )}
    </div>
  );
}
