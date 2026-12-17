"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Mic, ScanLine, Store, Bike, QrCode, HeartPulse, ShieldCheck, Languages, Send, Check } from "lucide-react";
import { useAuth } from "@/lib/auth";
import Logo from "@/components/Logo";
import HeroField from "@/components/HeroField";
import Sketch from "@/components/Sketch";
import { cn } from "@/lib/utils";

const TABS = [
  {
    key: "refill",
    label: "Order a refill",
    quote: "“I need my thyroid tablet, the one from my last prescription.”",
    user: "I need my thyroid tablet",
    reply: (
      <>In your prescription from <b className="text-white">Dr. S. Sharma</b> dated <b className="text-white">2 November 2026</b>, I found <b className="text-white">Thyronorm 50 mcg</b>, one tablet every morning before breakfast. Shall I order one strip?</>
    ),
    side: { title: "Order on the way", rows: [["City Care Pharmacy", "Out of stock"], ["Apollo Medicos", "Accepted · ₹190"], ["Rider Ravi Kumar", "Arriving in 10 min"]] },
  },
  {
    key: "read",
    label: "Read a prescription",
    quote: "“Here's a photo of the new prescription my daughter got.”",
    user: "Uploaded rx_latest.png",
    reply: (
      <>Read it. <b className="text-white">Dr. S. Sharma</b>, Life Hospital, 2 Nov 2026: Thyronorm 50 mcg, Metformin 500 mg, Amlodipine 5 mg and Shelcal 500 mg. All four saved with their timings.</>
    ),
    side: { title: "Extracted medicines", rows: [["Thyronorm 50 mcg", "once daily (morning)"], ["Metformin 500 mg", "twice daily"], ["Amlodipine 5 mg", "once daily (night)"], ["Shelcal 500 mg", "once daily (afternoon)"]] },
  },
  {
    key: "pain",
    label: "Report pain",
    quote: "“My left knee has been hurting since this morning.”",
    user: "Left knee · pain · 6/10",
    reply: (
      <>Noted <b className="text-white">pain in your left knee</b>, level 6. Amit and your doctor can see it on your medical card. If it gets much worse, call 112.</>
    ),
    side: { title: "Medical card", rows: [["Blood group", "B+"], ["Allergies", "Sulfa drugs"], ["Recently reported", "Left knee · 6/10"], ["Emergency contact", "Amit (son)"]] },
  },
];

const STEPS = [
  { n: "01", title: "Upload the prescription", text: "Take a photo. medKit reads the doctor, date and every medicine with its dose and timing." },
  { n: "02", title: "Just ask", text: "“What do I take for sugar?” Answers come only from your prescriptions, with the doctor and date." },
  { n: "03", title: "Delivered home", text: "The nearest pharmacy gets 60 seconds to confirm. If it can't, the next one is asked. A rider brings it over." },
];

const FEATURES = [
  { icon: Mic, title: "Voice first", text: "Speak in English or Hindi. Replies are read aloud in a natural Indian voice." },
  { icon: ScanLine, title: "Reads handwriting", text: "A vision model turns prescription photos into structured medicines." },
  { icon: Store, title: "Nearest pharmacy first", text: "Shops are asked one by one, with a timeout, until one confirms stock." },
  { icon: Bike, title: "Live delivery", text: "Track the rider on a map, with spoken updates at every step." },
  { icon: QrCode, title: "Medical QR card", text: "Blood group, allergies and current medicines for emergencies." },
  { icon: HeartPulse, title: "Report symptoms", text: "Point to where it hurts on a body map and note how bad it is." },
];

export default function Home() {
  const { user } = useAuth() || {};
  const [tab, setTab] = useState(TABS[0].key);
  const active = TABS.find((t) => t.key === tab);
  const appHref = user ? "/chat" : "/signup";

  return (
    <div className="min-h-screen bg-background">
      {/* nav */}
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-8 px-6">
          <Link href="/"><Logo size={30} /></Link>
          <nav className="ml-auto hidden items-center gap-7 text-[15px] text-white/75 md:flex">
            <a href="#how" className="hover:text-white">How it works</a>
            <a href="#features" className="hover:text-white">Features</a>
            <a href="#safety" className="hover:text-white">Safety</a>
            <a href="#stack" className="hover:text-white">Built on AWS</a>
          </nav>
          <div className="ml-auto flex items-center gap-3 md:ml-0">
            {!user && <Link href="/login" className="text-[15px] text-white/75 hover:text-white">Log in</Link>}
            <Link href={appHref} className="rounded-md bg-coral-deep px-4 py-2 font-mono text-sm font-semibold text-white ring-1 ring-coral/50 transition hover:bg-coral hover:text-black">
              {user ? "Open medKit" : "Get started"}
            </Link>
          </div>
        </div>
      </header>

      {/* hero */}
      <section className="relative overflow-hidden">
        <HeroField className="absolute inset-x-0 top-0 h-[360px]" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[360px] bg-gradient-to-b from-transparent via-transparent to-background" />
        <div className="relative mx-auto max-w-5xl px-6 pb-20 pt-56 text-center">
          <h1 className="text-5xl font-bold leading-[1.02] tracking-[-0.035em] text-white sm:text-7xl">
            Your medicines, <span className="font-serif font-normal italic tracking-normal text-coral">remembered</span>
            <br />
            and <Sketch type="underline" strokeWidth={3} padding={2} delay={700}>delivered.</Sketch>
          </h1>
          <p className="mx-auto mt-7 max-w-2xl text-xl leading-relaxed text-white/70">
            medKit reads your prescriptions, answers in plain words and orders from the nearest pharmacy, so elders never have to step out in the cold.
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-4">
            <Link href={appHref} className="inline-flex items-center gap-2 rounded-md bg-coral-deep px-7 py-4 font-mono text-[15px] font-semibold text-white ring-1 ring-coral/60 transition hover:bg-coral hover:text-black">
              <Send className="size-4" /> {user ? "Open medKit" : "Start for free"}
            </Link>
            <a href="#how" className="inline-flex items-center gap-2 rounded-md px-7 py-4 font-mono text-[15px] font-semibold text-white ring-1 ring-white/20 transition hover:bg-white/5">
              How does it work?
            </a>
          </div>
          <div className="mt-6 flex flex-wrap justify-center gap-x-6 gap-y-1 text-sm text-white/50">
            <span>Free demo</span>
            <span>demo@gmail.com · 123456</span>
            <span className="underline decoration-white/30 underline-offset-4">Built on AWS</span>
          </div>
        </div>
      </section>

      {/* tabbed preview */}
      <section className="mx-auto max-w-6xl px-6 pb-24">
        <div className="mx-auto flex max-w-2xl border-b border-white/10">
          {TABS.map((t) => (
            <button key={t.key} onClick={() => setTab(t.key)}
              className={cn("flex-1 border-b-2 pb-3 text-lg font-bold transition", tab === t.key ? "border-coral text-white" : "border-transparent text-white/45 hover:text-white/80")}>
              {t.label}
            </button>
          ))}
        </div>
        <p className="mx-auto mt-10 max-w-3xl text-center font-serif text-3xl italic leading-snug text-white/90">{active.quote}</p>

        <div className="mt-10 overflow-hidden rounded-xl border border-white/10 bg-[#0e0e0e] shadow-2xl shadow-black">
          <div className="flex items-center gap-2 border-b border-white/[0.07] px-4 py-2.5">
            <span className="size-2.5 rounded-full bg-white/15" /><span className="size-2.5 rounded-full bg-white/15" /><span className="size-2.5 rounded-full bg-white/15" />
            <span className="ml-4 text-xs text-white/40">medKit · {active.label}</span>
          </div>
          <div className="grid md:grid-cols-[190px_1fr_300px]">
            <div className="hidden border-r border-white/[0.07] p-3 text-sm md:block">
              <div className="mb-3"><Logo size={20} /></div>
              {["Chat", "Prescriptions", "Where it hurts", "Profile"].map((x, i) => (
                <div key={x} className={cn("rounded-md px-2.5 py-1.5", i === 0 ? "bg-white/[0.07] text-white" : "text-white/45")}>{x}</div>
              ))}
            </div>
            <div className="flex min-h-80 flex-col gap-5 p-6">
              <div className="ml-auto max-w-sm rounded-2xl bg-[#1c1c1c] px-4 py-2.5 text-[15px] text-white/90">{active.user}</div>
              <div className="flex gap-3">
                <img src="/mark.svg" alt="" className="mt-0.5 size-6" />
                <p className="max-w-lg text-[15px] leading-relaxed text-white/70">{active.reply}</p>
              </div>
              <div className="mt-auto flex items-center gap-2 rounded-xl border border-white/10 bg-[#141414] px-4 py-3 text-sm text-white/35">
                Ask about your medicines… <Mic className="ml-auto size-4" /><span className="flex size-7 items-center justify-center rounded-full bg-coral text-black"><ArrowRight className="size-3.5" /></span>
              </div>
            </div>
            <div className="hidden border-l border-white/[0.07] p-5 md:block">
              <div className="text-sm font-semibold text-white">{active.side.title}</div>
              <div className="mt-4 divide-y divide-white/[0.07] text-sm">
                {active.side.rows.map(([a, b]) => (
                  <div key={a} className="flex justify-between gap-3 py-2.5"><span className="text-white/50">{a}</span><span className="text-right text-white/85">{b}</span></div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* how it works */}
      <section id="how" className="border-y border-white/[0.07]">
        <div className="mx-auto max-w-6xl px-6 py-24">
          <div className="eyebrow">How it works</div>
          <h2 className="mt-3 max-w-2xl text-4xl font-bold tracking-tight text-white">From a photo of a prescription to a <Sketch type="circle" padding={8} strokeWidth={2}>strip at the door</Sketch>.</h2>
          <div className="mt-14 grid border-l border-t border-white/[0.07] md:grid-cols-3">
            {STEPS.map((s) => (
              <div key={s.n} className="border-b border-r border-white/[0.07] p-8">
                <div className="font-mono text-sm text-coral">{s.n}</div>
                <div className="mt-4 text-xl font-bold text-white">{s.title}</div>
                <p className="mt-2 leading-relaxed text-white/60">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* features */}
      <section id="features" className="mx-auto max-w-6xl px-6 py-24">
        <div className="flex items-end justify-between">
          <div>
            <div className="eyebrow">What it does</div>
            <h2 className="mt-3 text-4xl font-bold tracking-tight text-white">Built for people who'd rather <Sketch type="highlight" color="rgba(255,92,57,0.28)" padding={2}>not type</Sketch>.</h2>
          </div>
        </div>
        <div className="mt-12 grid border-l border-t border-white/[0.07] sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="group border-b border-r border-white/[0.07] p-8 transition hover:bg-white/[0.02]">
              <Icon className="size-5 text-coral" strokeWidth={1.8} />
              <div className="mt-5 text-lg font-bold text-white">{title}</div>
              <p className="mt-2 leading-relaxed text-white/55">{text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* safety */}
      <section id="safety" className="border-y border-white/[0.07] bg-[#0d0d0d]">
        <div className="mx-auto grid max-w-6xl gap-12 px-6 py-24 md:grid-cols-2">
          <div>
            <div className="eyebrow">Safety</div>
            <h2 className="mt-3 text-4xl font-bold tracking-tight text-white">It never <Sketch type="crossed-off" strokeWidth={2}>guesses</Sketch> a dose.</h2>
            <p className="mt-5 text-lg leading-relaxed text-white/60">
              Every answer comes from your own prescriptions and names the doctor and the date. Nothing is ordered until you say yes.
            </p>
          </div>
          <ul className="space-y-4 self-center">
            {[
              "Answers only from stored prescriptions, with the source",
              "Asks for a clear “yes” before placing an order",
              "No medical advice, no dose changes, no substitutes",
              "Severe symptoms trigger a call-112 prompt",
              "Medical card hides your address and login",
            ].map((x) => (
              <li key={x} className="flex items-start gap-3 text-white/80"><Check className="mt-0.5 size-5 shrink-0 text-coral" /> {x}</li>
            ))}
          </ul>
        </div>
      </section>

      {/* stack */}
      <section id="stack" className="mx-auto max-w-6xl px-6 py-20">
        <div className="eyebrow">Built on</div>
        <div className="mt-6 flex flex-wrap gap-x-10 gap-y-4 font-mono text-lg text-white/70">
          {["Amazon S3", "Amazon DynamoDB", "Amazon Polly", "Qwen3 · Ollama", "OpenStreetMap"].map((x) => <span key={x}>{x}</span>)}
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-6xl px-6 pb-24">
        <div className="dot-grid relative overflow-hidden rounded-2xl border border-white/10 px-8 py-16 text-center">
          <h2 className="text-4xl font-bold tracking-tight text-white">Stay warm. <span className="font-serif font-normal italic text-coral">We'll</span> bring it over.</h2>
          <Link href={appHref} className="mt-8 inline-flex items-center gap-2 rounded-md bg-coral-deep px-7 py-4 font-mono font-semibold text-white ring-1 ring-coral/60 transition hover:bg-coral hover:text-black">
            {user ? "Open medKit" : "Create your account"} <ArrowRight className="size-4" />
          </Link>
        </div>
      </section>

      <footer className="border-t border-white/[0.07]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-3 px-6 py-8 text-sm text-white/40">
          <Logo size={20} />
          <span>Winter Hacks · AWS</span>
          <span className="flex items-center gap-1"><ShieldCheck className="size-3.5" /> Not a substitute for a doctor</span>
          <span className="flex items-center gap-1"><Languages className="size-3.5" /> English · हिन्दी</span>
          <a className="ml-auto flex items-center gap-1 hover:text-white/70" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
            Logo: Staff of Aesculapius from Twemoji, CC-BY 4.0 <ArrowUpRight className="size-3.5" />
          </a>
        </div>
      </footer>
    </div>
  );
}
