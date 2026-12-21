import { Section } from "@/components/common/section";
import { ContentIcon } from "@/components/common/icons";
import type { Amenity, SiteConfig } from "@/lib/data/types";

export function AmenitiesSection({ site, amenities }: { site: SiteConfig; amenities: Amenity[] }) {
  const s = site.sections.amenities;
  return (
    <Section id={s.id} title={s.title} accent={s.accent} subtitle={s.subtitle} tone="muted">
      <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5">
        {amenities.map((a) => (
          <li key={a.id} className="flex flex-col gap-3 rounded-3xl border border-border bg-card p-4 transition-colors sm:gap-4 sm:p-6 duration-200 hover:border-gold/50">
            <span className="grid size-12 place-items-center rounded-2xl bg-secondary text-secondary-foreground">
              <ContentIcon name={a.icon} className="size-6" />
            </span>
            <div>
              <h3 className="font-heading text-lg sm:text-xl">{a.name}</h3>
              {a.description && <p className="mt-1 text-sm text-muted-foreground">{a.description}</p>}
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}
