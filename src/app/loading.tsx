import { BrandLoader } from "@/components/common/brand-loader";
import { getSiteConfig } from "@/lib/data";

/** Shown while a page streams in: the brand mark, from the site config. */
export default async function Loading() {
  const site = await getSiteConfig();
  return <BrandLoader logo={site.brand.logo} label={site.labels.loading} className="min-h-[70dvh]" />;
}
