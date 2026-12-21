import { ArrowRight } from "lucide-react";
import { Container } from "@/components/common/container";
import { SectionTitle } from "@/components/common/section";
import { Button } from "@/components/ui/button";
import type { SiteConfig } from "@/lib/data/types";

/** The free site-visit band: a brand-rust panel with the three steps and one call to action. */
export function VisitSection({ site }: { site: SiteConfig }) {
  const s = site.sections.visit;
  return (
    <section id={s.id} aria-labelledby={`${s.id}-title`} className="scroll-mt-16 py-10 sm:py-14">
      <Container>
        <div className="grid gap-8 rounded-[2rem] bg-[linear-gradient(135deg,#b9532f,#a8462b_55%,#8c3820)] p-7 text-[#fff8f3] sm:p-10 lg:grid-cols-[1.2fr_1fr] lg:items-center lg:gap-14 lg:p-14">
          <div>
            {/* Warm white on the rust panel in both themes (over 5:1 on its lightest stop). */}
            <SectionTitle title={s.title} id={`${s.id}-title`} className="text-[#fff8f3]" />
            {s.accent && <p className="font-heading text-[2.1rem] leading-[1.08] italic sm:text-5xl lg:text-[3.4rem]">{s.accent}</p>}
            <p className="mt-5 max-w-lg text-base text-[#ffe6da] sm:text-lg">{s.subtitle}</p>
            <Button asChild size="lg" className="mt-7 bg-[#fff8f3] text-[#7a2f1b] hover:bg-white">
              <a href={s.cta.href}>
                {s.cta.label} <ArrowRight aria-hidden />
              </a>
            </Button>
          </div>
          <ol className="grid gap-3">
            {s.steps.map((step, i) => (
              <li key={step} className="flex items-center gap-4 rounded-2xl border border-white/25 bg-white/10 px-5 py-4 font-semibold">
                <span className="tabular grid size-8 shrink-0 place-items-center rounded-full bg-[#fff8f3] text-sm text-[#7a2f1b]">{i + 1}</span>
                {step}
              </li>
            ))}
          </ol>
        </div>
      </Container>
    </section>
  );
}
