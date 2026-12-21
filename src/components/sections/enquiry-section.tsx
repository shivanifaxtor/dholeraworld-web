import { Suspense } from "react";
import { Mail, MapPin, Phone } from "lucide-react";
import { Container } from "@/components/common/container";
import { SectionHeader } from "@/components/common/section";
import { EnquiryForm } from "@/components/enquiry/enquiry-form";
import type { SiteConfig, Unit } from "@/lib/data/types";

type Props = { site: SiteConfig; projectId: string | null; units: Unit[] };

export function EnquirySection({ site, projectId, units }: Props) {
  const s = site.sections.enquiry;
  const unitNumbers = Object.fromEntries(units.map((u) => [u.id, u.number]));
  return (
    <section id={s.id} aria-labelledby={`${s.id}-title`} className="scroll-mt-16 py-16 sm:py-20 lg:py-28">
      <Container className="grid gap-10 lg:grid-cols-[1fr_1.3fr] lg:gap-16">
        <div className="flex flex-col gap-8">
          <SectionHeader eyebrow={s.eyebrow} title={s.title} accent={s.accent} subtitle={s.subtitle} titleId={`${s.id}-title`} layout="stack" />
          <ul className="flex flex-col gap-3">
            {site.contact.phones.map((p) => (
              <li key={p.href}>
                <a href={p.href} className="flex min-h-11 items-center gap-3 text-lg font-semibold hover:text-gold">
                  <span className="grid size-11 place-items-center rounded-xl bg-secondary text-secondary-foreground">
                    <Phone className="size-5" aria-hidden />
                  </span>
                  <span className="tabular">{p.number}</span>
                </a>
              </li>
            ))}
            <li>
              <a href={`mailto:${site.contact.email}`} className="flex min-h-11 items-center gap-3 break-all hover:text-gold">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-secondary text-secondary-foreground">
                  <Mail className="size-5" aria-hidden />
                </span>
                {site.contact.email}
              </a>
            </li>
            {site.contact.offices.map((o) => (
              <li key={o.label} className="flex gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-secondary text-secondary-foreground">
                  <MapPin className="size-5" aria-hidden />
                </span>
                <p className="text-sm">
                  <span className="block font-semibold">{o.label}</span>
                  <span className="text-muted-foreground">{o.address}</span>
                </p>
              </li>
            ))}
          </ul>
        </div>
        {/* The form reads the picked plot from ?plot=, so it renders on the client. */}
        <Suspense fallback={<div className="h-[36rem] animate-pulse rounded-2xl bg-card" />}>
          <EnquiryForm labels={site.labels} projectId={projectId} unitNumbers={unitNumbers} />
        </Suspense>
      </Container>
    </section>
  );
}
