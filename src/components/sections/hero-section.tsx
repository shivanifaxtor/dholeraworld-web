import { Suspense } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HeroViewer } from "@/components/viewer/hero-viewer";
import { summariseUnits } from "@/lib/data/units";
import { formatArea } from "@/lib/format/area";
import type { DemoSettings, Facility, HeroScene, Home, Place, Site3D, SiteConfig, SunlightStudy, Unit } from "@/lib/data/types";

type Props = {
  site: SiteConfig;
  units: Unit[];
  site3d: Site3D | null;
  projectName: string;
  scene: HeroScene;
  sunlight: SunlightStudy;
  demo: DemoSettings | null;
  surroundings: { places: Place[]; facilities: Facility[]; demo: boolean };
  homes: Home[];
};

/** Full-screen 3D hero: the site model with the headline and plot picker over it. */
export function HeroSection({ site, units, site3d, projectName, scene, sunlight, demo, surroundings, homes }: Props) {
  const hero = site.sections.hero;
  const { labels } = site;
  const summary = summariseUnits(units);
  const zones = new Set(units.map((u) => u.surveyNos[0]).filter(Boolean)).size;
  const roads = site3d ? [...new Set(site3d.internalRoads.map((r) => r.widthM))].sort((a, b) => a - b) : [];
  const stats = [
    { value: String(summary.total), label: labels.totalPlots },
    summary.areaRange && {
      value: `${formatArea(Math.round(summary.areaRange[0]))}–${formatArea(Math.round(summary.areaRange[1]))}`,
      label: `${labels.plotSizes} (${labels.sqYd})`,
    },
    zones > 1 && { value: String(zones), label: labels.viewer.zones },
    roads.length > 0 && { value: `${roads.join(" · ")} m`, label: labels.viewer.roads },
  ].filter(Boolean) as { value: string; label: string }[];

  const copy = (
    <div className="text-foreground">
      <p className="mb-4 flex items-center gap-3 text-sm font-medium text-gold">
        <span className="h-px w-8 bg-gold" aria-hidden />
        {hero.eyebrow}
      </p>
      <h1 id="hero-title" className="font-heading text-[2.6rem] leading-[1.04] tracking-tight sm:text-6xl lg:text-[4.6rem]">
        {hero.title}
        {hero.titleAccent && (
          <>
            {" "}
            <em className="text-gold">{hero.titleAccent}</em>
          </>
        )}
      </h1>
      <p className="mt-4 max-w-lg text-base text-foreground/85 sm:text-lg">{hero.subtitle}</p>
      {stats.length > 0 && (
        <dl className="mt-5 hidden gap-x-7 gap-y-2 sm:flex sm:flex-wrap">
          {stats.map((s) => (
            <div key={s.label}>
              <dd className="tabular text-xl font-semibold">{s.value}</dd>
              <dt className="text-xs text-muted-foreground">{s.label}</dt>
            </div>
          ))}
        </dl>
      )}
      <div className="mt-6 flex flex-wrap gap-3">
        <Button asChild size="lg">
          <a href={hero.primaryCta.href}>
            {hero.primaryCta.label} <ArrowRight aria-hidden />
          </a>
        </Button>
        <Button asChild size="lg" variant="glass">
          <a href={hero.secondaryCta.href}>{hero.secondaryCta.label}</a>
        </Button>
      </div>
    </div>
  );

  return (
    <section
      id="hero"
      aria-labelledby="hero-title"
      className="relative h-[calc(100svh-4rem)] min-h-[600px] overflow-hidden bg-background sm:min-h-[680px]"
    >
      {site3d ? (
        <Suspense fallback={<div className="absolute inset-0 grid items-end p-6 lg:items-center lg:p-10">{copy}</div>}>
          <HeroViewer
            site3d={site3d}
            units={units}
            projectName={projectName}
            hero={scene}
            sunlight={sunlight}
            labels={labels}
            demo={demo}
            enquiryHref="#enquiry"
            surroundings={surroundings}
            homes={homes}
            logo={site.brand.logo}
          >
            {copy}
          </HeroViewer>
        </Suspense>
      ) : (
        <div className="absolute inset-0 grid items-end p-6 lg:items-center lg:p-10">{copy}</div>
      )}
    </section>
  );
}
