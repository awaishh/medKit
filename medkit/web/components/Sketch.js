"use client";
import { useEffect, useRef } from "react";
import { annotate } from "rough-notation";

/**
 * Hand-drawn annotation around/under its children (rough-notation).
 * type: underline | circle | box | highlight | bracket | strike-through | crossed-off
 * Draws when the element scrolls into view.
 */
export default function Sketch({ children, type = "underline", color = "#ff5c39", strokeWidth = 2, padding = 4, delay = 250, multiline = true, brackets, className }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const a = annotate(el, { type, color, strokeWidth, padding, multiline, brackets, animationDuration: 900, iterations: 2 });
    let timer;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        timer = setTimeout(() => a.show(), delay);
        io.disconnect();
      }
    }, { threshold: 0.6 });
    io.observe(el);
    return () => { clearTimeout(timer); io.disconnect(); a.remove(); };
  }, [type, color, strokeWidth, padding, delay, multiline, brackets]);
  return <span ref={ref} className={className}>{children}</span>;
}
