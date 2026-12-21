import Image from "next/image";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Section } from "@/components/common/section";
import type { Project, SiteConfig } from "@/lib/data/types";
import { cn } from "@/lib/utils";

/**
 * Projects as an editorial bento: the first (the one live in 3D) is the large
 * tile, the rest follow. The photo sits on top and the text below it on the
 * card colour, so it reads in light and dark mode without a scrim.
 */
export function ProjectsSection({
  site,
  projects,
}: {
  site: SiteConfig;
  projects: Project[];
}) {
  const s = site.sections.projects;
  const { labels } = site;
  const ordered = [...projects].sort(
    (a, b) => Number(b.hasInteractiveLayout) - Number(a.hasInteractiveLayout),
  );
  return (
    <Section
      id={s.id}
      title={s.title}
      accent={s.accent}
      subtitle={s.subtitle}
      tone="muted"
    >
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {ordered.map((p, i) => {
          const big = i === 0;
          return (
            <li key={p.id} className={cn(big && "sm:col-span-2 lg:row-span-2")}>
              <article className="group flex h-full flex-col overflow-hidden rounded-3xl border border-border bg-card transition-colors duration-200 hover:border-gold/50">
                <div
                  className={cn(
                    "relative overflow-hidden bg-muted",
                    big
                      ? "aspect-[16/10] lg:aspect-auto lg:min-h-0 lg:flex-1"
                      : "aspect-[16/10]",
                  )}
                >
                  {p.image && (
                    <Image
                      src={p.image.src}
                      alt={p.image.alt}
                      fill
                      sizes={
                        big
                          ? "(min-width: 1024px) 66vw, 100vw"
                          : "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                      }
                      className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04] motion-reduce:transition-none"
                      priority={i < 2}
                    />
                  )}
                </div>
                <div
                  className={cn(
                    "flex flex-col gap-2 p-6",
                    big && "sm:p-8 lg:p-10",
                  )}
                >
                  <p className="text-sm font-medium text-gold">
                    {[
                      p.status && labels.projectStatuses[p.status],
                      p.hasInteractiveLayout && labels.viewer.liveInventory,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  <h3
                    className={cn(
                      "font-heading text-2xl",
                      big && "sm:text-4xl",
                    )}
                  >
                    {p.name}
                  </h3>
                  <p className="max-w-md text-sm text-muted-foreground sm:text-base">
                    {p.tagline}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-x-5">
                    {p.hasInteractiveLayout && (
                      <a
                        href="#plot-search"
                        className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-foreground underline-offset-4 hover:underline"
                      >
                        {site.sections.hero.primaryCta.label}{" "}
                        <ArrowRight className="size-4" aria-hidden />
                      </a>
                    )}
                    {!p.hasInteractiveLayout && (
                      <a
                        href={`#${site.sections.enquiry.id}`}
                        className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-foreground underline-offset-4 hover:underline"
                      >
                        {labels.enquireNow}
                        <ArrowRight className="size-4" aria-hidden />
                        <span className="sr-only">: {p.name}</span>
                      </a>
                    )}
                    {p.detailsUrl && (
                      <a
                        href={p.detailsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 items-center gap-1 font-semibold text-foreground underline-offset-4 hover:underline"
                      >
                        {labels.viewDetails}
                        <ArrowUpRight className="size-4" aria-hidden />
                        <span className="sr-only">: {p.name}</span>
                      </a>
                    )}
                  </div>
                </div>
              </article>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
