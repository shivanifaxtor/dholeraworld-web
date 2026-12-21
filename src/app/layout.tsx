import type { Metadata, Viewport } from "next";
import { Inter, Playfair_Display } from "next/font/google";
import { getSiteConfig } from "@/lib/data";
import { hiddenSectionIds } from "@/lib/sections";
import { ThemeProvider } from "@/components/common/theme-provider";
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { cn } from "@/lib/utils";
import "./globals.css";

// design-system/dholera-world/MASTER.md: Playfair Display for display type (italic accent), Inter for UI.
const display = Playfair_Display({ subsets: ["latin"], style: ["normal", "italic"], variable: "--font-display", display: "swap" });
const body = Inter({ subsets: ["latin"], variable: "--font-body", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const { seo, brand } = await getSiteConfig();
  return {
    title: seo.title,
    description: seo.description,
    metadataBase: new URL(seo.siteUrl),
    openGraph: { title: seo.title, description: seo.description, siteName: brand.name, type: "website", images: [{ url: brand.icons.icon, alt: brand.logo.alt }] },
    icons: {
      icon: [{ url: brand.icons.favicon, sizes: "any" }, { url: brand.icons.icon, type: "image/png", sizes: "512x512" }],
      apple: { url: brand.icons.apple, sizes: "180x180" },
    },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbf8f5" },
    { media: "(prefers-color-scheme: dark)", color: "#12100e" },
  ],
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const site = await getSiteConfig();
  const hidden = await hiddenSectionIds({ approvals: site.sections.approvals.id });
  return (
    <html lang="en" suppressHydrationWarning className={cn("antialiased", display.variable, body.variable)}>
      <body className="flex min-h-dvh flex-col">
        <ThemeProvider>
          <Header site={site} hidden={hidden} />
          <main id="main" className="flex-1">
            {children}
          </main>
          <Footer site={site} hidden={hidden} />
        </ThemeProvider>
      </body>
    </html>
  );
}
