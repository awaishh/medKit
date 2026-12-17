"use client";
import { useRef, useState } from "react";
import { ChevronsRight, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

/** Swipe-to-confirm button, like real rider apps. Enter/Space also confirms. */
export default function Swipe({ label, onConfirm, busy, disabled, tone = "yellow", testId }) {
  const track = useRef(null);
  const start = useRef(null);
  const [x, setX] = useState(0); // knob offset in local px
  const KNOB = 52;

  const max = () => (track.current ? track.current.offsetWidth - KNOB - 8 : 260);
  // the phone frame may be scaled: convert screen px to local px
  const ratio = () => (track.current ? track.current.offsetWidth / track.current.getBoundingClientRect().width : 1);

  function down(e) {
    if (busy || disabled) return;
    start.current = e.clientX;
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e) {
    if (start.current == null) return;
    setX(Math.max(0, Math.min(max(), (e.clientX - start.current) * ratio())));
  }
  function up() {
    if (start.current == null) return;
    start.current = null;
    if (x > max() * 0.8) { setX(max()); onConfirm?.(); setTimeout(() => setX(0), 600); }
    else setX(0);
  }

  const colors = {
    yellow: "bg-brand-yellow text-[#141414]",
    green: "bg-success text-white",
    black: "bg-[#141414] text-white",
  }[tone];

  return (
    <div
      ref={track}
      data-testid={testId}
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-disabled={disabled || busy}
      onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && !busy && !disabled) { e.preventDefault(); onConfirm?.(); } }}
      className={cn("relative h-[60px] w-full select-none overflow-hidden rounded-full outline-none focus-visible:ring-4 focus-visible:ring-black/20", colors, (disabled) && "opacity-45")}
    >
      <div className="absolute inset-y-0 left-0 rounded-full bg-black/10" style={{ width: x + KNOB + 8 }} />
      <span className={cn("absolute inset-0 flex items-center justify-center pl-10 text-[15px] font-bold", !busy && !disabled && (tone === "yellow" ? "swipe-hint" : "swipe-hint swipe-hint-light"))}>
        {busy ? "Please wait…" : label}
      </span>
      <div
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        style={{ transform: `translateX(${x}px)`, transition: start.current == null ? "transform .25s ease" : "none", width: KNOB, height: KNOB }}
        className={cn("absolute left-1 top-1 flex cursor-grab touch-none items-center justify-center rounded-full shadow-md active:cursor-grabbing", tone === "yellow" ? "bg-[#141414] text-brand-yellow" : "bg-white text-[#141414]")}
      >
        {busy ? <Loader2 className="size-5 animate-spin" /> : <ChevronsRight className="size-6" />}
      </div>
    </div>
  );
}
