import Image from "next/image";
import type { SiteConfig } from "@/lib/data/types";
import { cn } from "@/lib/utils";

/**
 * Loading screen with the DW mark (from the brand config) breathing gently and
 * a short line under it. `done` fades it out; it stays mounted so the fade is
 * smooth. Motion is off under reduced motion.
 */
export function BrandLoader({ logo, label, done = false, className }: { logo: SiteConfig["brand"]["logo"]; label: string; done?: boolean; className?: string }) {
  const h = 56;
  const w = Math.round((logo.width / logo.height) * h);
  return (
    <div
      role="status"
      aria-live="polite"
      aria-hidden={done}
      className={cn(
        "grid place-items-center bg-background transition-opacity duration-500 ease-out",
        done ? "pointer-events-none opacity-0" : "opacity-100",
        className,
      )}
    >
      <div className="flex flex-col items-center gap-5">
        <Image src={logo.src} alt={logo.alt} width={w} height={h} style={{ width: w, height: h }} priority className="motion-safe:animate-[brand-breathe_1.8s_ease-in-out_infinite]" />
        <span className="h-0.5 w-24 overflow-hidden rounded-full bg-secondary" aria-hidden>
          <span className="block h-full w-1/3 rounded-full bg-primary motion-safe:animate-[brand-bar_1.4s_ease-in-out_infinite]" />
        </span>
        <p className="text-sm text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}
