"use client";
import Link from "next/link";
import { ArrowLeft, LogOut, ReceiptText } from "lucide-react";
import { cn } from "@/lib/utils";

/** Pharmacy cross mark (like the design's "local pharmacy" symbol). */
export function RxMark({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("size-6", className)} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden>
      <path d="M4 4.5h16M5.5 4.5v15h13v-15" />
      <path d="M12 9v6M9 12h6" strokeLinecap="round" />
      <path d="M3 19.5h18" strokeLinecap="round" />
    </svg>
  );
}

function Brand({ shop, href }) {
  return (
    <Link href={href} className="flex items-center gap-2.5 rounded text-rx-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rx-primary">
      <RxMark />
      <span className="text-lg font-semibold text-rx-ink">{shop?.name || "Pharmacy"}</span>
    </Link>
  );
}

const tab = (active) =>
  cn("border-b-2 py-5 text-sm font-medium transition-colors", active ? "border-rx-primary text-rx-primary" : "border-transparent text-rx-muted hover:text-rx-primary");

/**
 * variant "public": Medicines | Owner Portal + Order Request button
 * variant "owner":  Owner Portal pill, Order Checklist | Medicine Catalog + Sign Out
 * variant "auth":   brand + back to catalogue
 */
export default function RxHeader({ shop, shopId, variant, active, cartCount = 0, onOpenCart, onSignOut, ownerHref }) {
  return (
    <header className="sticky top-0 z-30 border-b border-rx-line bg-rx-card">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-6">
        <div className="flex items-center gap-3">
          <Brand shop={shop} href={`/${shopId}`} />
          {variant === "owner" && <span className="rounded-full bg-rx-variant px-2.5 py-0.5 text-xs font-medium text-rx-muted">Owner Portal</span>}
        </div>

        {variant === "public" && (
          <nav aria-label="Primary navigation" className="flex items-center gap-6">
            <Link href={`/${shopId}`} className={tab(active === "catalog")} aria-current={active === "catalog" ? "page" : undefined}>Medicines</Link>
            <Link href={ownerHref || `/${shopId}/login`} className={tab(false)}>Owner Portal</Link>
          </nav>
        )}
        {variant === "owner" && (
          <nav aria-label="Owner navigation" className="flex items-center gap-6">
            <Link href={`/${shopId}/orders`} className={tab(active === "orders")} aria-current={active === "orders" ? "page" : undefined}>Order Checklist</Link>
            <Link href={`/${shopId}`} className={tab(active === "catalog")} aria-current={active === "catalog" ? "page" : undefined}>Medicine Catalog</Link>
          </nav>
        )}

        {variant === "public" && (
          <button onClick={onOpenCart} data-testid="open-cart" className="inline-flex items-center gap-2 rounded-md border border-rx-line bg-rx-card px-4 py-2 text-sm font-medium text-rx-primary transition-colors hover:bg-rx-low">
            <ReceiptText className="size-4" /> Order Request
            <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-rx-primary px-2 text-xs font-medium text-white tabular-nums" role="status">{cartCount}</span>
          </button>
        )}
        {variant === "owner" && (
          <button onClick={onSignOut} data-testid="sign-out" className="inline-flex items-center gap-1.5 rounded-md border border-rx-line bg-rx-card px-4 py-2 text-sm font-medium transition-colors hover:bg-rx-low">
            <LogOut className="size-4" /> Sign Out
          </button>
        )}
        {variant === "auth" && (
          <Link href={`/${shopId}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-rx-primary hover:underline">
            <ArrowLeft className="size-4" /> Back to Medicine Catalog
          </Link>
        )}
      </div>
    </header>
  );
}
