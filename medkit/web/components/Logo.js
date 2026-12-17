import { cn } from "@/lib/utils";

/**
 * medKit brand: Staff of Aesculapius (Twemoji, CC-BY 4.0, recoloured) + wordmark.
 */
export default function Logo({ className, size = 28, wordmark = true }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <img src="/mark.svg" alt="medKit" width={size} height={size} style={{ width: size, height: size }} />
      {wordmark && <span className="text-[1.15em] font-bold tracking-tight text-white">medKit</span>}
    </span>
  );
}
