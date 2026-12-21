import { cn } from "@/lib/utils";
import { Container } from "./container";

type SectionHeaderProps = {
  title: string;
  /** Word(s) after the title in the italic gold face. */
  accent?: string;
  subtitle?: string;
  eyebrow?: string;
  className?: string;
  titleId?: string;
  /** "split": title left, subtitle right on wide screens (the editorial layout). */
  layout?: "stack" | "split";
};

/** Serif heading with an optional italic gold accent, as in the hero. */
export function SectionTitle({ title, accent, id, className }: { title: string; accent?: string; id?: string; className?: string }) {
  return (
    <h2 id={id} className={cn("font-heading text-[2.1rem] leading-[1.08] font-normal tracking-tight text-balance sm:text-5xl lg:text-[3.4rem]", className)}>
      {title}
      {accent && (
        <>
          {" "}
          <em className="text-gold">{accent}</em>
        </>
      )}
    </h2>
  );
}

export function SectionHeader({ title, accent, subtitle, eyebrow, className, titleId, layout = "split" }: SectionHeaderProps) {
  return (
    <header className={cn("grid gap-4", layout === "split" && "lg:grid-cols-[1.25fr_1fr] lg:items-end lg:gap-16", className)}>
      <div>
        {eyebrow && (
          <p className="mb-4 flex items-center gap-3 text-sm font-medium text-gold">
            <span className="h-px w-8 bg-gold" aria-hidden />
            {eyebrow}
          </p>
        )}
        <SectionTitle title={title} accent={accent} id={titleId} />
      </div>
      {subtitle && <p className="max-w-xl text-base text-muted-foreground sm:text-lg lg:pb-2">{subtitle}</p>}
    </header>
  );
}

type SectionProps = Omit<React.ComponentProps<"section">, "title"> &
  Omit<SectionHeaderProps, "className" | "titleId"> & {
    id: string;
    tone?: "default" | "muted";
  };

/** Every home-page section: anchor id, heading, consistent spacing. */
export function Section({ id, title, accent, subtitle, eyebrow, layout, tone = "default", className, children, ...props }: SectionProps) {
  const titleId = `${id}-title`;
  return (
    <section
      id={id}
      aria-labelledby={titleId}
      className={cn("scroll-mt-16 py-16 sm:py-20 lg:py-28", tone === "muted" && "bg-muted/50", className)}
      {...props}
    >
      <Container>
        <SectionHeader title={title} accent={accent} subtitle={subtitle} eyebrow={eyebrow} titleId={titleId} layout={layout} className="mb-10 lg:mb-14" />
        {children}
      </Container>
    </section>
  );
}
