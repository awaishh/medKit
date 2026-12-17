import Link from "next/link";
import Logo from "@/components/Logo";

/** Login / sign-up: form on the left, brand panel (logo + handwritten note) on the right. */
export default function AuthLayout({ children }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <section className="flex flex-col px-6 py-8 sm:px-12">
        <Link href="/" className="w-fit"><Logo size={26} /></Link>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">{children}</div>
        <p className="text-xs text-white/35">medKit does not replace your doctor. In an emergency call 112.</p>
      </section>

      <aside className="dot-grid relative hidden overflow-hidden border-l border-white/[0.07] bg-[#0d0d0d] lg:flex lg:flex-col lg:items-center lg:justify-center">
        <div className="pointer-events-none absolute left-1/2 top-1/2 size-[560px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-coral/10 blur-[120px]" />
        <div className="relative flex max-w-lg flex-col items-center px-10 text-center">
          <img src="/mark.svg" alt="medKit" className="size-44 drop-shadow-[0_0_40px_rgba(255,92,57,0.35)]" />
          <div className="mt-4 text-6xl font-bold tracking-tight text-white">medKit</div>
          <p className="mt-8 font-cursive text-[2.1rem] leading-snug text-white/75">
            A medicine assistant for elderly people. It remembers every prescription, answers in plain words by voice,
            and gets refills delivered from the nearest pharmacy, so nobody has to step out in the cold.
          </p>
        </div>
      </aside>
    </div>
  );
}
