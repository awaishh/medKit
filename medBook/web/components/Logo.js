import { Bike } from "lucide-react";
import { cn } from "@/lib/utils";

/** medBook brand mark: Lucide "bike" on a yellow tile. */
export default function Logo({ className }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span className="flex size-10 items-center justify-center rounded-xl bg-brand-yellow text-[#121212] shadow-lg shadow-yellow-400/30">
        <Bike className="size-5" strokeWidth={2.4} />
      </span>
      <span className="text-xl font-bold tracking-tight text-white">med<span className="text-brand-yellow">Book</span></span>
    </span>
  );
}
