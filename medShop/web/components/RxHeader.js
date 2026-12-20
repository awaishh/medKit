"use client";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { cn } from "@/lib/utils";

/** medshop emblem (folded green cross). */
export function RxMark({ className }) {
  return <img src="/logo-mark.png" alt="" aria-hidden className={cn("size-7 object-contain", className)} />;
}

/** Emblem + the name "medshop" (sign-in page). */
export function RxLogo({ className }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <RxMark className="size-8" />
      <span className="text-xl font-semibold tracking-tight text-rx-ink">medshop</span>
    </span>
  );
}

const tab = (active) =>
  cn("border-b-2 py-5 text-sm font-medium transition-colors", active ? "border-rx-primary text-rx-primary" : "border-transparent text-rx-muted hover:text-rx-primary");

/** Owner portal header: the signed-in pharmacy, its two pages, and sign out. */
export default function RxHeader({ shop, email, active, onSignOut }) {
  return (
    <header className="sticky top-0 z-30 border-b border-rx-line bg-rx-card">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/orders" className="flex min-w-0 items-center gap-2.5 rounded text-rx-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rx-primary">
            <RxMark className="shrink-0" />
            <span className="truncate text-lg font-semibold text-rx-ink" data-testid="shop-name">{shop?.name || "…"}</span>
          </Link>
          <span className="shrink-0 rounded-full bg-rx-variant px-2.5 py-0.5 text-xs font-medium text-rx-muted">Owner Portal</span>
        </div>

        <nav aria-label="Owner navigation" className="flex items-center gap-6">
          <Link href="/orders" className={tab(active === "orders")} aria-current={active === "orders" ? "page" : undefined}>Order Checklist</Link>
          <Link href="/inventory" className={tab(active === "inventory")} aria-current={active === "inventory" ? "page" : undefined}>Medicine Catalog</Link>
        </nav>

        <div className="flex items-center gap-3">
          {email && <span className="hidden text-xs text-rx-muted lg:inline" title="Signed in as">{email}</span>}
          <button onClick={onSignOut} data-testid="sign-out" className="inline-flex items-center gap-1.5 rounded-md border border-rx-line bg-rx-card px-4 py-2 text-sm font-medium transition-colors hover:bg-rx-low">
            <LogOut className="size-4" /> Sign Out
          </button>
        </div>
      </div>
    </header>
  );
}
