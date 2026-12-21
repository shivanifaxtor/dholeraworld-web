import { ExternalLink } from "lucide-react";
import { Section } from "@/components/common/section";
import { LandmarkIcon } from "@/components/common/icons";
import { Button } from "@/components/ui/button";
import type { Location, SiteConfig } from "@/lib/data/types";

/** Why Dholera: the region's numbers and what is coming up around it, from the location data. */
export function LocationSection({ site, location }: { site: SiteConfig; location: Location }) {
  const s = site.sections.location;
  const { labels } = site;
  return (
    <Section id={s.id} title={s.title} accent={s.accent} subtitle={s.subtitle}>
      {location.facts.length > 0 && (
        <dl className="mb-10 grid gap-px overflow-hidden rounded-3xl border border-border bg-border sm:grid-cols-3">
          {location.facts.map((f) => (
            <div key={f.label} className="bg-card p-6 sm:p-8">
              <dd className="tabular font-heading text-4xl text-gold">{f.value}</dd>
              <dt className="mt-2 text-sm text-muted-foreground">{f.label}</dt>
            </div>
          ))}
        </dl>
      )}
      <ol className="grid gap-px overflow-hidden rounded-3xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
        {location.landmarks.map((l, i) => (
          <li key={l.name} className="flex gap-4 bg-card p-6">
            <span className="tabular font-heading text-2xl text-gold">{String(i + 1).padStart(2, "0")}</span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 font-semibold">
                <LandmarkIcon category={l.category} className="size-4 shrink-0 text-gold" />
                {l.name}
              </p>
              {l.description && <p className="mt-1 text-sm text-muted-foreground">{l.description}</p>}
              {l.distance && <p className="tabular mt-1 text-sm font-medium text-gold">{l.distance}</p>}
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-2xl text-muted-foreground">{location.summary}</p>
        {location.mapUrl && (
          <Button asChild variant="outline" size="lg">
            <a href={location.mapUrl} target="_blank" rel="noopener noreferrer">
              {labels.getDirections} <ExternalLink aria-hidden />
            </a>
          </Button>
        )}
      </div>
    </Section>
  );
}
