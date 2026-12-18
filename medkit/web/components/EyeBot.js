"use client";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * A small robot head that stays in place while its eyes follow the mouse.
 * It blinks now and then, and closes its eyes while a password is being typed.
 */
export default function EyeBot({ className, size = 150 }) {
  const eyes = [useRef(null), useRef(null)];
  const pupils = [useRef(null), useRef(null)];
  const [blink, setBlink] = useState(false);
  const [shy, setShy] = useState(false);

  // eyes follow the pointer anywhere on the page
  useEffect(() => {
    let raf = 0, x = window.innerWidth / 2, y = window.innerHeight / 2;
    const draw = () => {
      raf = 0;
      eyes.forEach((eye, i) => {
        const e = eye.current, p = pupils[i].current;
        if (!e || !p) return;
        const r = e.getBoundingClientRect();
        const dx = x - (r.left + r.width / 2), dy = y - (r.top + r.height / 2);
        const max = r.width * 0.24;
        const d = Math.hypot(dx, dy) || 1;
        const k = Math.min(max, d / 12) / d;
        p.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
      });
    };
    const move = (ev) => { x = ev.clientX; y = ev.clientY; if (!raf) raf = requestAnimationFrame(draw); };
    window.addEventListener("pointermove", move);
    draw();
    return () => { window.removeEventListener("pointermove", move); cancelAnimationFrame(raf); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // blink every few seconds
  useEffect(() => {
    let t;
    const next = () => {
      t = setTimeout(() => { setBlink(true); setTimeout(() => setBlink(false), 140); next(); }, 2500 + Math.random() * 3500);
    };
    next();
    return () => clearTimeout(t);
  }, []);

  // look away while a password is typed
  useEffect(() => {
    const isPw = (el) => el?.tagName === "INPUT" && el.type === "password";
    const onIn = (e) => setShy(isPw(e.target));
    const onOut = () => setShy(false);
    document.addEventListener("focusin", onIn);
    document.addEventListener("focusout", onOut);
    return () => { document.removeEventListener("focusin", onIn); document.removeEventListener("focusout", onOut); };
  }, []);

  const closed = blink || shy;
  return (
    <div className={cn("relative select-none", className)} style={{ width: size, height: size * 1.05 }} aria-hidden data-testid="eyebot">
      {/* antenna */}
      <div className="absolute left-1/2 top-0 h-[16%] w-[3px] -translate-x-1/2 rounded-full bg-white/25" />
      <div className="absolute left-1/2 top-0 size-[11%] -translate-x-1/2 -translate-y-1/3 rounded-full bg-coral shadow-[0_0_18px_4px_rgba(255,92,57,0.55)] animate-pulse" />
      {/* ears */}
      <div className="absolute left-0 top-[44%] h-[22%] w-[7%] rounded-l-md bg-[#232323] ring-1 ring-white/10" />
      <div className="absolute right-0 top-[44%] h-[22%] w-[7%] rounded-r-md bg-[#232323] ring-1 ring-white/10" />
      {/* head */}
      <div className="absolute inset-x-[6%] bottom-0 top-[15%] rounded-[30%] bg-gradient-to-b from-[#262626] to-[#141414] shadow-[0_18px_50px_rgba(0,0,0,0.6)] ring-1 ring-white/10">
        {/* face screen */}
        <div className="absolute inset-[11%] rounded-[26%] bg-[#0a0a0a] ring-1 ring-coral/25">
          <div className="absolute inset-x-0 top-[30%] flex justify-center gap-[16%]">
            {[0, 1].map((i) => (
              <div key={i} ref={eyes[i]} className="relative overflow-hidden rounded-full bg-white transition-[height] duration-100"
                style={{ width: size * 0.2, height: closed ? size * 0.025 : size * 0.2, marginTop: closed ? size * 0.09 : 0 }}>
                <div ref={pupils[i]} className="absolute left-1/2 top-1/2 -ml-[22%] -mt-[22%] size-[44%] rounded-full bg-[#111] transition-transform duration-75 ease-out">
                  <div className="absolute left-[18%] top-[16%] size-[30%] rounded-full bg-white/90" />
                </div>
              </div>
            ))}
          </div>
          {/* mouth */}
          <div className={cn("absolute bottom-[16%] left-1/2 h-[9%] -translate-x-1/2 rounded-b-full border-2 border-t-0 border-coral transition-all duration-200", shy ? "w-[16%]" : "w-[30%]")} />
        </div>
      </div>
    </div>
  );
}
