import { Mic, Pill, Bike, ShieldCheck, Sparkles } from "lucide-react";
import Logo from "@/components/Logo";

const FEATURES = [
  { icon: Mic, title: "Just ask by voice", text: "“I need my thyroid tablet”: no typing needed." },
  { icon: Pill, title: "Remembers every prescription", text: "Doctor, date and dose, read from a photo." },
  { icon: Bike, title: "Delivered to your door", text: "Nearest pharmacy first, live rider tracking." },
];

/** Split-screen layout for login / sign-up. */
export default function AuthShell({ children }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      {/* brand panel */}
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-violet-600 via-indigo-600 to-indigo-800 p-12 text-white lg:flex lg:flex-col">
        <div className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-20 size-[28rem] rounded-full bg-fuchsia-400/20 blur-3xl" />
        <Logo light size="lg" />

        <div className="relative mt-auto max-w-md">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur">
            <Sparkles className="size-3.5" /> AI health assistant
          </span>
          <h1 className="mt-5 text-4xl font-bold leading-tight tracking-tight">
            Your medicines,<br />delivered home this winter.
          </h1>
          <p className="mt-4 text-lg text-violet-100">
            medKit reads your prescriptions, answers in simple words and orders from the nearest pharmacy.
          </p>

          {/* mock assistant card */}
          <div className="mt-8 rounded-2xl border border-white/20 bg-white/10 p-4 shadow-2xl backdrop-blur-md">
            <div className="flex items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-indigo-600"><Mic className="size-4" /></span>
              <div className="rounded-2xl rounded-tl-sm bg-white px-4 py-2.5 text-sm text-slate-700 shadow">
                From your prescription by <b>Dr. S. Sharma</b> (2 Nov): <b>Thyronorm 50 mcg</b>, one tablet before breakfast. Shall I order a strip?
              </div>
            </div>
          </div>
        </div>

        <ul className="relative mt-10 grid gap-4">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white/15"><Icon className="size-4" /></span>
              <div>
                <div className="font-semibold">{title}</div>
                <div className="text-sm text-violet-100">{text}</div>
              </div>
            </li>
          ))}
        </ul>
        <div className="relative mt-10 flex items-center gap-2 text-xs text-violet-200">
          <ShieldCheck className="size-4" /> Your health data stays private. Built on AWS.
        </div>
      </aside>

      {/* form panel */}
      <section className="flex items-center justify-center bg-background px-6 py-12">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden"><Logo size="lg" /></div>
          {children}
        </div>
      </section>
    </div>
  );
}
