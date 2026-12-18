"use client";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * A small ghost mascot that stays in place (gently floating) while its eyes follow the mouse.
 * It blinks now and then, and closes its eyes while a password is being typed.
 */
export default function EyeBot({ className, size = 72 }) {
  const svg = useRef(null);
  const eyes = useRef(null);
  const [blink, setBlink] = useState(false);
  const [shy, setShy] = useState(false);

  // eyes follow the pointer anywhere on the page (in SVG units, max 5 of the 100-wide box)
  useEffect(() => {
    let raf = 0, x = window.innerWidth / 2, y = window.innerHeight / 2;
    const draw = () => {
      raf = 0;
      const s = svg.current, g = eyes.current;
      if (!s || !g) return;
      const r = s.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height * 0.42;
      const dx = x - cx, dy = y - cy;
      const d = Math.hypot(dx, dy) || 1;
      const k = Math.min(5, d / 40) / d;
      g.setAttribute("transform", `translate(${(dx * k).toFixed(2)} ${(dy * k).toFixed(2)})`);
    };
    const move = (ev) => { x = ev.clientX; y = ev.clientY; if (!raf) raf = requestAnimationFrame(draw); };
    window.addEventListener("pointermove", move);
    draw();
    return () => { window.removeEventListener("pointermove", move); cancelAnimationFrame(raf); };
  }, []);

  // blink every few seconds
  useEffect(() => {
    let t;
    const next = () => {
      t = setTimeout(() => { setBlink(true); setTimeout(() => setBlink(false), 130); next(); }, 2500 + Math.random() * 3500);
    };
    next();
    return () => clearTimeout(t);
  }, []);

  // close the eyes while a password is typed
  useEffect(() => {
    const onIn = (e) => setShy(e.target?.tagName === "INPUT" && e.target.type === "password");
    const onOut = () => setShy(false);
    document.addEventListener("focusin", onIn);
    document.addEventListener("focusout", onOut);
    return () => { document.removeEventListener("focusin", onIn); document.removeEventListener("focusout", onOut); };
  }, []);

  const closed = blink || shy;
  return (
    <div className={cn("ghost-float select-none", className)} style={{ width: size, height: size * 1.15 }} aria-hidden data-testid="eyebot">
      <svg ref={svg} viewBox="0 0 100 115" className="h-full w-full overflow-visible drop-shadow-[0_10px_24px_rgba(255,92,57,0.25)]">
        <defs>
          <linearGradient id="ghost-body" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#e9e4e2" />
          </linearGradient>
        </defs>
        {/* body: round top, wavy bottom */}
        <path d="M50 4C25 4 10 22 10 48v52c0 4 4 7 8 4l8-6 8 7c3 3 7 3 10 0l6-6 6 6c3 3 7 3 10 0l8-7 8 6c4 3 8 0 8-4V48C90 22 75 4 50 4z" fill="url(#ghost-body)" />
        {/* blush */}
        <ellipse cx="28" cy="58" rx="6" ry="3.5" fill="#ff5c39" opacity="0.35" />
        <ellipse cx="72" cy="58" rx="6" ry="3.5" fill="#ff5c39" opacity="0.35" />
        {/* eyes */}
        <g ref={eyes}>
          {closed ? (
            <>
              <path d="M31 46q6 5 12 0" stroke="#141414" strokeWidth="3.5" strokeLinecap="round" fill="none" />
              <path d="M57 46q6 5 12 0" stroke="#141414" strokeWidth="3.5" strokeLinecap="round" fill="none" />
            </>
          ) : (
            <>
              <ellipse cx="37" cy="45" rx="6" ry="9" fill="#141414" />
              <ellipse cx="63" cy="45" rx="6" ry="9" fill="#141414" />
              <circle cx="39" cy="41" r="2" fill="#fff" />
              <circle cx="65" cy="41" r="2" fill="#fff" />
            </>
          )}
        </g>
      </svg>
    </div>
  );
}
