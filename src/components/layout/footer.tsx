import { cacheLife } from "next/cache";
import { Mail, MapPin, Phone } from "lucide-react";
import { Container } from "@/components/common/container";
import { Logo } from "@/components/common/logo";
import { SocialIcon } from "@/components/common/icons";
import type { SiteConfig } from "@/lib/data/types";
import { visibleLinks } from "@/lib/sections";

async function currentYear() {
  "use cache";
  cacheLife("days");
  return new Date().getFullYear();
}

export async function Footer({ site, hidden }: { site: SiteConfig; hidden: Set<string> }) {
  const links = visibleLinks(site.navigation, hidden);
  const year = await currentYear();
  return (
    <footer className="border-t border-border bg-muted/60">
      <Container className="grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1.6fr] lg:py-16">
        <div className="space-y-4">
          <Logo brand={site.brand} />
          <p className="max-w-xs text-muted-foreground">{site.brand.tagline}</p>
          {site.social.length > 0 && (
            <ul className="flex gap-1">
              {site.social.map((s) => (
                <li key={s.href}>
                  <a
                    href={s.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={site.labels.social[s.network] ?? s.network}
                    className="grid size-11 place-items-center rounded-lg text-muted-foreground hover:bg-background hover:text-foreground"
                  >
                    <SocialIcon network={s.network} />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>

        <nav aria-label={site.labels.navFooter}>
          <ul className="grid gap-1">
            {links.map((l) => (
              <li key={l.href}>
                <a href={l.href} className="inline-flex min-h-11 items-center text-muted-foreground hover:text-foreground">
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <address className="grid gap-4 not-italic sm:col-span-2 lg:col-span-1">
          {site.contact.phones.map((p) => (
            <a key={p.href} href={p.href} className="flex min-h-11 items-center gap-3 hover:text-primary">
              <Phone className="size-5 shrink-0 text-primary" aria-hidden />
              <span className="tabular">{p.number}</span>
            </a>
          ))}
          <a href={`mailto:${site.contact.email}`} className="flex min-h-11 items-center gap-3 break-all hover:text-primary">
            <Mail className="size-5 shrink-0 text-primary" aria-hidden />
            {site.contact.email}
          </a>
          {site.contact.offices.map((o) => (
            <div key={o.label} className="flex gap-3">
              <MapPin className="mt-1 size-5 shrink-0 text-primary" aria-hidden />
              <p>
                <span className="block font-semibold">{o.label}</span>
                <span className="text-muted-foreground">{o.address}</span>
              </p>
            </div>
          ))}
        </address>
      </Container>
      <div className="border-t border-border">
        <Container className="flex flex-col gap-3 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {year} {site.brand.legalName}. {site.footer.note}
          </p>
          <ul className="flex flex-wrap gap-x-4">
            {site.footer.links.map((l) => (
              <li key={l.href}>
                <a href={l.href} className="inline-flex min-h-11 items-center hover:text-foreground">
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </Container>
      </div>
    </footer>
  );
}
