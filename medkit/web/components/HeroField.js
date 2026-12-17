"use client";
import { useEffect, useRef } from "react";

/**
 * Interactive ASCII field behind the hero: arcs of characters plus a dot grid.
 * Characters near the mouse light up, grow denser and scramble.
 */
const RAMP = " .:-=+*xX#%8";

export default function HeroField({ className }) {
  const wrap = useRef(null);
  const canvas = useRef(null);

  useEffect(() => {
    const host = wrap.current;
    const cv = canvas.current;
    const ctx = cv.getContext("2d");
    const CELL = 13;
    let w = 0, h = 0, dpr = 1, raf = 0;
    const mouse = { x: -9999, y: -9999, tx: -9999, ty: -9999 };

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = host.clientWidth;
      h = host.clientHeight;
      cv.width = w * dpr;
      cv.height = h * dpr;
      cv.style.width = `${w}px`;
      cv.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = `600 ${CELL - 2}px "Roboto Mono", ui-monospace, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
    }

    // arcs of an ellipse family centred below the hero, like a glowing horizon
    function arcValue(x, y, t) {
      const cx = w / 2, cy = h * 1.02;
      let v = 0;
      for (let k = 1; k <= 4; k++) {
        const rx = w * (0.16 + k * 0.13), ry = h * (0.22 + k * 0.17);
        const d = Math.abs(Math.hypot((x - cx) / rx, (y - cy) / ry) - 1);
        const band = Math.max(0, 1 - d / (0.045 + k * 0.006));
        v += band * (1.05 - k * 0.15);
      }
      // gentle shimmer
      v *= 0.82 + 0.18 * Math.sin(x * 0.02 + y * 0.03 + t * 0.0012);
      return v;
    }

    function frame(t) {
      mouse.x += (mouse.tx - mouse.x) * 0.18;
      mouse.y += (mouse.ty - mouse.y) * 0.18;
      ctx.clearRect(0, 0, w, h);
      const R = 150;
      for (let y = CELL / 2; y < h; y += CELL) {
        for (let x = CELL / 2; x < w; x += CELL) {
          const md = Math.hypot(x - mouse.x, y - mouse.y);
          const m = Math.max(0, 1 - md / R);
          const a = arcValue(x, y, t);
          const v = Math.min(1, a + m * m * 0.95);
          if (v < 0.04) {
            // faint dot grid everywhere else
            if (((x / CELL) | 0) % 2 === 0 && ((y / CELL) | 0) % 2 === 0) {
              ctx.fillStyle = "rgba(255,255,255,0.06)";
              ctx.fillRect(x - 0.6, y - 0.6, 1.2, 1.2);
            }
            continue;
          }
          let idx = Math.min(RAMP.length - 1, Math.floor(v * (RAMP.length - 1)));
          if (m > 0.15 && Math.random() < m * 0.35) idx = 1 + Math.floor(Math.random() * (RAMP.length - 1)); // scramble near cursor
          const ch = RAMP[idx];
          if (ch === " ") continue;
          const alpha = 0.1 + v * 0.75;
          // coral, warming towards white right under the cursor
          const g = Math.round(92 + m * 120), b = Math.round(57 + m * 140);
          ctx.fillStyle = `rgba(255,${g},${b},${alpha})`;
          ctx.fillText(ch, x, y);
        }
      }
      raf = requestAnimationFrame(frame);
    }

    const onMove = (e) => {
      const r = host.getBoundingClientRect();
      mouse.tx = e.clientX - r.left;
      mouse.ty = e.clientY - r.top;
      if (mouse.x < -1000) { mouse.x = mouse.tx; mouse.y = mouse.ty; }
    };
    const onLeave = () => { mouse.tx = -9999; mouse.ty = -9999; };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    const target = host.parentElement || host;
    target.addEventListener("pointermove", onMove);
    target.addEventListener("pointerleave", onLeave);
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      target.removeEventListener("pointermove", onMove);
      target.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
    <div ref={wrap} className={className} aria-hidden>
      <canvas ref={canvas} className="pointer-events-none block" />
    </div>
  );
}
