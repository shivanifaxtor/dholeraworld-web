"use client";
import { useState } from "react";
import { Menu, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { Link as LinkT } from "@/lib/data/types";

type Props = {
  links: LinkT[];
  call: LinkT;
  labels: { openMenu: string; closeMenu: string };
  brandName: string;
};

export function MobileNav({ links, call, labels, brandName }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="xl:hidden" aria-label={labels.openMenu}>
          <Menu aria-hidden />
        </Button>
      </SheetTrigger>
      <SheetContent side="right" closeLabel={labels.closeMenu} className="w-[min(20rem,85vw)] p-6 pt-16">
        <SheetTitle className="sr-only">{brandName}</SheetTitle>
        <nav>
          <ul className="flex flex-col">
            {links.map((l) => (
              <li key={l.href}>
                <a
                  href={l.href}
                  onClick={() => setOpen(false)}
                  className="flex min-h-12 items-center rounded-lg px-3 text-lg font-medium hover:bg-muted"
                >
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <Button asChild size="lg" className="mt-6">
          <a href={call.href}>
            <Phone aria-hidden /> {call.label}
          </a>
        </Button>
      </SheetContent>
    </Sheet>
  );
}
