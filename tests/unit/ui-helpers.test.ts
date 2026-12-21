import { describe, expect, it } from "vitest";
import { fill } from "@/lib/text";
import { visibleLinks } from "@/lib/sections";

describe("fill", () => {
  it("replaces known placeholders and keeps unknown ones", () => {
    expect(fill("{count} plots match", { count: 12 })).toBe("12 plots match");
    expect(fill("Call {phone} or {other}", { phone: "+91 1" })).toBe("Call +91 1 or {other}");
  });
});

describe("visibleLinks", () => {
  it("drops in-page links to hidden sections only", () => {
    const links = [
      { label: "A", href: "#approvals" },
      { label: "L", href: "#layout" },
      { label: "X", href: "https://example.com/#approvals" },
    ];
    expect(visibleLinks(links, new Set(["approvals"])).map((l) => l.label)).toEqual(["L", "X"]);
  });
});
