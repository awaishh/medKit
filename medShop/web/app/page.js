"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { MapPin, ArrowRight, ShieldCheck } from "lucide-react";
import { RxMark } from "@/components/RxHeader";
import { api } from "@/lib/api";

export default function PharmacyPicker() {
  const [shops, setShops] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/shops").then(setShops).catch((e) => setError(e.message));
  }, []);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-rx-line bg-rx-card">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-2.5 px-6 text-rx-primary">
          <RxMark />
          <span className="text-lg font-semibold text-rx-ink">medShop</span>
          <span className="ml-1 rounded-full bg-rx-variant px-2.5 py-0.5 text-xs font-medium text-rx-muted">Partner pharmacies</span>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-8 px-6 py-14">
        <div className="flex flex-col gap-2 text-center">
          <h1 className="text-[40px] font-bold leading-[48px] tracking-[-0.5px]">Choose a pharmacy</h1>
          <p className="text-base text-rx-muted">Browse a pharmacy&apos;s medicines, or sign in to its owner portal to answer medKit orders.</p>
        </div>
        {error && <p className="rounded-md bg-rx-error-bg px-4 py-3 text-sm text-rx-error-ink">{error}</p>}
        <div className="grid gap-6 sm:grid-cols-2">
          {(shops || []).map((s) => {
            const inStock = Object.values(s.inventory || {}).filter((q) => q > 0).length;
            return (
              <article key={s.shopId} className="flex flex-col gap-4 rounded-md border border-rx-line bg-rx-card p-6">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-lg font-semibold">{s.name}</h2>
                  <span className="rounded-full bg-rx-success-bg px-2.5 py-0.5 text-xs font-medium text-rx-success-ink">{inStock} in stock</span>
                </div>
                <p className="flex items-start gap-1.5 text-sm text-rx-muted"><MapPin className="mt-0.5 size-4 shrink-0" /> {s.address}</p>
                <div className="mt-auto flex gap-2 border-t border-rx-container pt-4">
                  <Link href={`/${s.shopId}`} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-rx-primary px-4 py-2 text-sm font-medium text-white hover:bg-rx-primary-2">
                    Medicine Catalog <ArrowRight className="size-4" />
                  </Link>
                  <Link href={`/${s.shopId}/orders`} className="inline-flex items-center justify-center gap-1.5 rounded-md border border-rx-line px-4 py-2 text-sm font-medium text-rx-primary hover:bg-rx-low">
                    <ShieldCheck className="size-4" /> Owner Portal
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </main>
    </div>
  );
}
