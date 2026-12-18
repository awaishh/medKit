"use client";
import { useEffect, useRef } from "react";

/**
 * Calm dot grid: evenly spaced dots whose size and glow drift in slow, soft waves.
 * Purely ambient: it does not react to the mouse.
 */
export default function DotField({ className, gap = 16 }) {
  const wrap = useRef(null);
  const canvas = useRef(null);

  useEffect(() => {
    const host = wrap.current;
    const cv = canvas.current;
    const ctx = cv.getContext("2d");
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0, h = 0, raf = 0, last = 0;

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = host.clientWidth;
      h = host.clientHeight;
      cv.width = w * dpr;
      cv.height = h * dpr;
      cv.style.width = `${w}px`;
      cv.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (still) draw(0);
    }

    // brightness of the dot at (x, y): a few slow sine waves crossing each other, 0..1
    function wave(x, y, t) {
      const a = Math.sin(x * 0.011 + t * 0.00042);
      const b = Math.cos(y * 0.014 - t * 0.00035);
      const c = Math.sin((x + y) * 0.006 + t * 0.00028);
      const d = Math.sin(Math.hypot(x - w * 0.5, y - h * 0.55) * 0.018 - t * 0.0006);
      return Math.max(0, Math.min(1, (a * b + c + d * 0.8 + 1.4) / 3.6));
    }

    function draw(t) {
      ctx.clearRect(0, 0, w, h);
      for (let y = gap / 2; y < h; y += gap) {
        for (let x = gap / 2; x < w; x += gap) {
          const v = wave(x, y, t);
          const k = v * v * v; // keep most dots quiet, let the crests stand out
          const r = 0.7 + k * 1.9;
          // white dots that warm to coral on the crests
          ctx.fillStyle = k > 0.35
            ? `rgba(255,${Math.round(150 - k * 58)},${Math.round(120 - k * 63)},${0.12 + k * 0.6})`
            : `rgba(255,255,255,${0.07 + k * 0.35})`;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    function frame(t) {
      if (t - last > 33) { draw(t); last = t; } // ~30 fps is plenty for slow waves
      raf = requestAnimationFrame(frame);
    }

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    if (!still) raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [gap]);

  return (
    <div ref={wrap} className={className} aria-hidden>
      <canvas ref={canvas} className="pointer-events-none block" />
    </div>
  );
}
