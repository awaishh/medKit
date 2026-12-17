"use client";
import { cn } from "@/lib/utils";

const LEVELS = [
  { max: 3, label: "Mild", color: "#3ccf91" },
  { max: 6, label: "Moderate", color: "#f5a524" },
  { max: 8, label: "Strong", color: "#ff7a45" },
  { max: 10, label: "Severe", color: "#ff4d4f" },
];
export const levelOf = (n) => LEVELS.find((l) => n <= l.max);

/** Draggable 1-10 intensity control with labelled stops (like an effort selector). */
export default function IntensitySlider({ value, onChange }) {
  const pct = ((value - 1) / 9) * 100;
  const level = levelOf(value);

  return (
    <div className="select-none">
      <div className="mb-3 flex items-baseline justify-between">
        <span className="text-sm font-medium text-white/70">How bad is it?</span>
        <span className="font-mono text-sm" style={{ color: level.color }}>{value}/10 · {level.label}</span>
      </div>

      <div className="relative h-9">
        {/* track */}
        <div className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 rounded-full bg-white/[0.08]" />
        <div className="absolute left-0 top-1/2 h-2 -translate-y-1/2 rounded-full transition-[width] duration-150"
          style={{ width: `${pct}%`, background: "linear-gradient(90deg,#3ccf91,#f5a524 45%,#ff7a45 70%,#ff4d4f)" }} />
        {/* stop dots */}
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} className={cn("absolute top-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full", i + 1 <= value ? "bg-black/40" : "bg-white/25")}
            style={{ left: `${(i / 9) * 100}%` }} />
        ))}
        {/* thumb */}
        <span className="pointer-events-none absolute top-1/2 size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-[#0e0e0e] shadow-lg transition-[left] duration-150"
          style={{ left: `${pct}%`, background: level.color, boxShadow: `0 0 0 4px ${level.color}33` }} />
        {/* native range on top for drag + keyboard */}
        <input type="range" min={1} max={10} step={1} value={value} onChange={(e) => onChange(Number(e.target.value))}
          aria-label="Intensity from 1 to 10" className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
      </div>

      <div className="relative mt-1 h-4">
        {Array.from({ length: 10 }, (_, i) => (
          <button key={i} type="button" onClick={() => onChange(i + 1)}
            className={cn("absolute -translate-x-1/2 font-mono text-[11px] transition", i + 1 === value ? "font-semibold text-white" : "text-white/35 hover:text-white/70")}
            style={{ left: `${(i / 9) * 100}%` }}>{i + 1}</button>
        ))}
      </div>
      <div className="mt-2 flex justify-between font-mono text-[10px] uppercase tracking-wider text-white/30">
        <span>Mild</span><span>Moderate</span><span>Strong</span><span>Severe</span>
      </div>
    </div>
  );
}
