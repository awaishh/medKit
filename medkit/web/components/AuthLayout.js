import Link from "next/link";
import Logo from "@/components/Logo";
import Sketch from "@/components/Sketch";
import HeroField from "@/components/HeroField";
import EyeBot from "@/components/EyeBot";

/** Login / sign-up: form on the left, a handwritten note on the right. */
export default function AuthLayout({ children }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <section className="flex flex-col px-6 py-8 sm:px-12">
        <Link href="/" className="mx-auto w-fit"><Logo size={46} className="gap-3 text-[2rem]" /></Link>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">{children}</div>
        <p className="text-center font-cursive text-[2rem] leading-tight text-white/75">
          Your medicines, <Sketch type="underline" color="#ff5c39" strokeWidth={2.5} padding={2} delay={500}>remembered</Sketch>.
        </p>
      </section>

      <aside className="relative hidden overflow-hidden border-l border-white/[0.07] bg-[#0d0d0d] lg:flex lg:flex-col lg:items-center lg:justify-center">
        {/* the same mouse-reactive character field as the home page */}
        <HeroField className="absolute inset-0" />
        <div className="pointer-events-none absolute left-1/2 top-1/2 size-[560px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-coral/10 blur-[120px]" />
        <div className="pointer-events-none absolute left-1/2 top-1/2 h-[420px] w-[620px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#0d0d0d]/80 blur-3xl" />
        <div className="relative flex max-w-lg flex-col items-center px-10 text-center">
          <EyeBot className="mb-8" size={140} />
          <p className="font-cursive text-[2.4rem] leading-snug text-white/80">
            A medicine assistant for elderly people. It remembers every prescription, answers in plain words by voice,
            and gets refills delivered from the nearest pharmacy, so nobody has to step out in the cold.
          </p>
        </div>
      </aside>
    </div>
  );
}
