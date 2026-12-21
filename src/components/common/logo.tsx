import Image from "next/image";
import Link from "next/link";
import type { SiteConfig } from "@/lib/data/types";

type Brand = Pick<SiteConfig["brand"], "logo" | "name">;

/**
 * The official DW mark (rust on transparent, from the brand config) beside the
 * name. The mark is the logo's own colour in both themes: rust reads on the
 * light cream and on the dark background (over 3:1 for a graphic).
 */
export function Logo({ brand, href = "/" }: { brand: Brand; href?: string }) {
  const h = 26;
  const w = Math.round((brand.logo.width / brand.logo.height) * h);
  return (
    <Link href={href} className="flex min-h-11 items-center gap-2.5 rounded-lg" aria-label={brand.name}>
      <Image src={brand.logo.src} alt="" width={w} height={h} style={{ width: w, height: h }} priority />
      <span className="font-heading text-lg font-semibold tracking-tight whitespace-nowrap">{brand.name}</span>
    </Link>
  );
}
