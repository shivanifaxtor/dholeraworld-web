import { Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/common/container";
import { Logo } from "@/components/common/logo";
import { ThemeToggle } from "@/components/common/theme-toggle";
import type { SiteConfig } from "@/lib/data/types";
import { visibleLinks } from "@/lib/sections";
import { MobileNav } from "./mobile-nav";

export function Header({ site, hidden }: { site: SiteConfig; hidden: Set<string> }) {
  const links = visibleLinks(site.navigation, hidden);
  const phone = site.contact.phones[0];
  const call = { label: phone.label, href: phone.href };
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur-md supports-[backdrop-filter]:bg-background/70">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        {site.labels.skipToContent}
      </a>
      <Container className="flex h-16 items-center justify-between gap-4">
        <Logo brand={site.brand} />
        <nav aria-label={site.labels.navPrimary} className="hidden xl:block">
          <ul className="flex items-center gap-1">
            {links.map((l) => (
              <li key={l.href}>
                <a
                  href={l.href}
                  className="inline-flex min-h-11 items-center rounded-lg px-2 text-[0.95rem] font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground 2xl:px-3"
                >
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center gap-1">
          <a
            href={call.href}
            className="hidden min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-foreground hover:bg-muted 2xl:inline-flex"
          >
            <Phone className="size-4 text-gold" aria-hidden />
            <span className="tabular whitespace-nowrap">{phone.number}</span>
          </a>
          <Button asChild variant="ghost" size="icon" className="2xl:hidden" aria-label={`${call.label} ${phone.number}`}>
            <a href={call.href}>
              <Phone aria-hidden />
            </a>
          </Button>
          <Button asChild className="hidden rounded-full px-5 sm:inline-flex">
            <a href={site.sections.visit.cta.href}>{site.sections.visit.cta.label}</a>
          </Button>
          <ThemeToggle label={site.labels.toggleTheme} />
          <MobileNav links={links} call={call} brandName={site.brand.name} labels={site.labels} />
        </div>
      </Container>
    </header>
  );
}
