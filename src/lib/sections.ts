import "server-only";
import { getApprovals } from "@/lib/data";
import type { Link } from "@/lib/data/types";

/**
 * Sections are drawn only when they have content. Navigation links to a
 * hidden section are dropped, so the menu never points at nothing.
 */
export async function hiddenSectionIds(sectionIds: { approvals: string }): Promise<Set<string>> {
  const hidden = new Set<string>();
  if ((await getApprovals()).length === 0) hidden.add(sectionIds.approvals);
  return hidden;
}

/** Navigation without links to hidden sections. */
export function visibleLinks(links: Link[], hidden: Set<string>): Link[] {
  return links.filter((l) => !(l.href.startsWith("#") && hidden.has(l.href.slice(1))));
}
