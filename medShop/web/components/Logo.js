import { ShoppingBag } from "lucide-react";
import { cn } from "@/lib/utils";

/** medShop brand mark: Lucide "shopping-bag" on a green tile with a yellow accent. */
export default function Logo({ className }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span className="relative flex size-10 items-center justify-center rounded-xl bg-primary text-brand-yellow shadow-lg shadow-primary/25">
        <ShoppingBag className="size-5" strokeWidth={2.3} />
        <span className="absolute -right-1 -top-1 size-3 rounded-full border-2 border-white bg-brand-yellow" />
      </span>
      <span className="text-xl font-bold tracking-tight">med<span className="text-primary">Shop</span></span>
    </span>
  );
}
