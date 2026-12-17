import { Pill, FileText, CalendarDays, History } from "lucide-react";
import { longDate } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const CONF = {
  high: "bg-success/10 text-success border-success/20",
  medium: "bg-warning/10 text-warning border-warning/20",
  low: "bg-destructive/10 text-destructive border-destructive/20",
};

export default function MedicineCard({ m, showConfidence = false, compact = false }) {
  if (!m) return null;
  return (
    <div className={cn("rounded-2xl border bg-card p-4 shadow-sm transition hover:shadow-md", compact && "p-3")}>
      <div className="flex items-start gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-100 to-indigo-100 text-primary">
          <Pill className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-lg font-bold">{m.name}</span>
            {m.strength && <span className="font-semibold text-primary">{m.strength}</span>}
          </div>
          {(m.genericName || m.conditionHint) && (
            <div className="truncate text-sm text-muted-foreground">
              {m.genericName}{m.conditionHint ? `${m.genericName ? " · " : ""}for ${m.conditionHint}` : ""}
            </div>
          )}
        </div>
        {showConfidence && m.confidence && <Badge variant="outline" className={cn("capitalize", CONF[m.confidence])}>{m.confidence}</Badge>}
      </div>

      {(m.dosage || m.frequency || m.instructions) && (
        <div className="mt-3 rounded-xl bg-muted/60 px-3 py-2.5">
          <div className="font-medium">{[m.dosage, m.frequency].filter(Boolean).join(" · ")}</div>
          {m.instructions && <div className="text-sm font-medium text-primary">{m.instructions}</div>}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <span className="flex items-center gap-1.5"><FileText className="size-3.5" /> {m.doctorName || "Doctor"}</span>
        <span className="flex items-center gap-1.5"><CalendarDays className="size-3.5" /> {longDate(m.prescriptionDate)}</span>
        {m.durationDays ? <span>{m.durationDays} days</span> : null}
      </div>

      {m.previousVersions?.length > 0 && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          <History className="mt-0.5 size-4 shrink-0" />
          <span>Older prescription: {m.previousVersions.map((p) => `${p.strength} (${p.doctorName}, ${longDate(p.prescriptionDate)})`).join(", ")}. Using the latest.</span>
        </div>
      )}
    </div>
  );
}
