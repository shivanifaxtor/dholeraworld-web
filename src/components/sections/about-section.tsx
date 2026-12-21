import { Section } from "@/components/common/section";
import { ContentIcon } from "@/components/common/icons";
import type { SiteConfig } from "@/lib/data/types";

/** Who we are: the headline, the company's numbers and its four pillars. */
export function AboutSection({ site }: { site: SiteConfig }) {
  const s = site.sections.about;
  const p = site.sections.pillars;
  const { about } = site;
  return (
    <>
      <Section id={s.id} eyebrow={s.eyebrow} title={s.title} accent={s.accent} subtitle={s.subtitle}>
        {about.stats.length > 0 && (
          <dl className="grid grid-cols-2 border-y border-border lg:grid-cols-4">
            {about.stats.map((st, i) => (
              <div
                key={st.label}
                className="border-border px-1 py-6 sm:px-6 sm:py-8 max-lg:[&:nth-child(odd)]:border-r lg:border-r lg:last:border-r-0 max-lg:[&:nth-child(-n+2)]:border-b"
                style={{ ["--i" as string]: i }}
              >
                <dd className="tabular font-heading text-4xl text-gold sm:text-5xl">{st.value}</dd>
                <dt className="mt-2 text-sm text-muted-foreground">{st.label}</dt>
              </div>
            ))}
          </dl>
        )}
      </Section>

      {about.pillars.length > 0 && (
        <Section id={p.id} title={p.title} accent={p.accent} subtitle={p.subtitle} className="pt-0 sm:pt-0 lg:pt-0">
          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {about.pillars.map((pl, i) => (
              <li
                key={pl.title}
                className="group flex flex-col gap-4 rounded-3xl border border-border bg-card p-6 transition-colors duration-200 hover:border-gold/50 sm:p-7"
              >
                <span className="tabular text-sm font-semibold text-gold">{String(i + 1).padStart(2, "0")}</span>
                <span className="grid size-11 place-items-center rounded-xl bg-secondary text-secondary-foreground">
                  <ContentIcon name={pl.icon} className="size-5" />
                </span>
                <h3 className="font-heading text-2xl">{pl.title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{pl.body}</p>
              </li>
            ))}
          </ol>
        </Section>
      )}
    </>
  );
}
