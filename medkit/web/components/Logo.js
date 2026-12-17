import { BriefcaseMedical } from "lucide-react";
import { cn } from "@/lib/utils";

/** medKit brand mark: Lucide "briefcase-medical" icon on a violet gradient tile. */
export default function Logo({ className, size = "md", light = false }) {
  const box = size === "lg" ? "size-12 rounded-2xl" : "size-9 rounded-xl";
  const icon = size === "lg" ? "size-6" : "size-5";
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span className={cn("flex items-center justify-center bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-lg shadow-violet-500/30", box)}>
        <BriefcaseMedical className={icon} strokeWidth={2.2} />
      </span>
      <span className={cn("font-bold tracking-tight", size === "lg" ? "text-2xl" : "text-xl", light ? "text-white" : "text-foreground")}>
        med<span className={light ? "text-violet-200" : "text-primary"}>Kit</span>
      </span>
    </span>
  );
}
