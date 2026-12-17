"use client";
import { useEffect, useState } from "react";

// iPhone-sized screen inside a device body
const SCREEN_W = 390;
const SCREEN_H = 844;
const BEZEL = 12;
const BODY_W = SCREEN_W + BEZEL * 2;
const BODY_H = SCREEN_H + BEZEL * 2;

function Clock() {
  const [t, setT] = useState("");
  useEffect(() => {
    const f = () => setT(new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit", hour12: false }));
    f();
    const id = setInterval(f, 20000);
    return () => clearInterval(id);
  }, []);
  return <span>{t}</span>;
}

function StatusIcons() {
  return (
    <span className="flex items-center gap-1.5">
      <svg width="18" height="12" viewBox="0 0 18 12" fill="currentColor" aria-hidden>
        <rect x="0" y="8" width="3" height="4" rx="1" /><rect x="5" y="5.5" width="3" height="6.5" rx="1" />
        <rect x="10" y="3" width="3" height="9" rx="1" /><rect x="15" y="0" width="3" height="12" rx="1" />
      </svg>
      <svg width="16" height="12" viewBox="0 0 16 12" fill="currentColor" aria-hidden>
        <path d="M8 2.2c2.4 0 4.6.9 6.3 2.5l1.2-1.3A10.6 10.6 0 0 0 8 .4 10.6 10.6 0 0 0 .5 3.4l1.2 1.3A9 9 0 0 1 8 2.2Zm0 3.6c1.4 0 2.7.5 3.7 1.4l1.2-1.3A7.2 7.2 0 0 0 8 4a7.2 7.2 0 0 0-4.9 1.9l1.2 1.3c1-.9 2.3-1.4 3.7-1.4Zm0 3.6c-.6 0-1.1.2-1.5.6L8 11.6l1.5-1.6c-.4-.4-.9-.6-1.5-.6Z" />
      </svg>
      <span className="flex items-center">
        <span className="flex h-[12px] w-[24px] items-center rounded-[4px] border border-current p-[1.5px] opacity-90">
          <span className="h-full w-[80%] rounded-[2px] bg-current" />
        </span>
        <span className="ml-[1px] h-[4px] w-[1.5px] rounded-r bg-current opacity-60" />
      </span>
    </span>
  );
}

/**
 * On a computer the app renders inside a phone body that scales to fit the window.
 * On a real phone it fills the screen with no frame.
 * bar: status bar colour, dark: dark status bar text.
 */
export default function Phone({ children, bar = "#ffffff", dark = true }) {
  const [mode, setMode] = useState(null); // null until we know the window size
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const fit = () => {
      setMode(window.innerWidth < 640 ? "mobile" : "desktop");
      setScale(Math.min(1, (window.innerHeight - 32) / BODY_H, (window.innerWidth - 32) / BODY_W));
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  if (!mode) return <div className="min-h-[100dvh] bg-[#1f2023]" />;

  if (mode === "mobile") {
    return <div className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-white text-[#141414]">{children}</div>;
  }

  return (
    <div className="flex h-[100dvh] items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_center,#2b2c30_0%,#17181a_70%)]">
      {/* layout box the size of the scaled phone */}
      <div style={{ width: BODY_W * scale, height: BODY_H * scale }} className="relative">
        <div
          style={{ width: BODY_W, height: BODY_H, transform: `scale(${scale})`, transformOrigin: "top left" }}
          className="absolute left-0 top-0 rounded-[58px] bg-[#0c0c0e] p-[12px] shadow-[0_0_0_2px_#3b3c42,0_0_0_5px_#1a1b1e,0_40px_90px_rgba(0,0,0,0.6)]"
        >
          {/* side buttons */}
          <span className="absolute -left-[7px] top-[150px] h-[32px] w-[4px] rounded-l-md bg-[#2c2d32]" />
          <span className="absolute -left-[7px] top-[210px] h-[62px] w-[4px] rounded-l-md bg-[#2c2d32]" />
          <span className="absolute -left-[7px] top-[285px] h-[62px] w-[4px] rounded-l-md bg-[#2c2d32]" />
          <span className="absolute -right-[7px] top-[235px] h-[96px] w-[4px] rounded-r-md bg-[#2c2d32]" />

          {/* screen */}
          <div className="relative flex h-full w-full flex-col overflow-hidden rounded-[46px] bg-white text-[#141414]">
            <div
              className="relative z-30 flex h-[50px] shrink-0 items-center justify-between px-8 pt-1 text-[15px] font-semibold transition-colors"
              style={{ background: bar, color: dark ? "#141414" : "#ffffff" }}
            >
              <Clock />
              <span className="absolute left-1/2 top-[11px] h-[32px] w-[118px] -translate-x-1/2 rounded-full bg-black" />
              <StatusIcons />
            </div>
            <div className="relative min-h-0 flex-1"><div className="absolute inset-0 flex flex-col">{children}</div></div>
            <span className="pointer-events-none absolute bottom-[8px] left-1/2 z-40 h-[5px] w-[134px] -translate-x-1/2 rounded-full bg-[#141414]/70" />
          </div>
        </div>
      </div>
    </div>
  );
}
