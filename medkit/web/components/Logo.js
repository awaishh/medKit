import Sketch from "@/components/Sketch";
import { cn } from "@/lib/utils";

/**
 * medKit brand: Staff of Aesculapius (Twemoji, CC-BY 4.0, recoloured) + handwritten wordmark
 * with a hand-drawn underline.
 */
export default function Logo({ className, size = 28, wordmark = true }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <img src="/mark.svg" alt="medKit" width={size} height={size} style={{ width: size, height: size }} />
      {wordmark && (
        <span className="font-cursive text-[1.55em] font-bold uppercase leading-none tracking-wide text-white">
          <Sketch type="underline" color="#ff5c39" strokeWidth={2} padding={1} delay={150} multiline={false}>medKit</Sketch>
        </span>
      )}
    </span>
  );
}
