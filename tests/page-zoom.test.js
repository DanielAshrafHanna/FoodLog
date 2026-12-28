import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

describe("accessible page zoom (NAV-08)", () => {
  it("allows browser pinch-zoom in index.html without blocking WCAG 1.4.4", () => {
    const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    const viewport = html.match(/<meta\s+name="viewport"\s+content="([^"]+)"/i)?.[1] ?? "";
    expect(viewport).toContain("width=device-width");
    expect(viewport).toContain("initial-scale=1");
    expect(viewport).toContain("viewport-fit=cover");
    expect(viewport).not.toMatch(/user-scalable\s*=\s*no/i);
    expect(viewport).not.toMatch(/maximum-scale\s*=\s*1(\b|\.)/i);
  });

  it("does not bind global non-passive page-zoom listeners in app.js", () => {
    const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
    expect(app).not.toContain("bindPageZoomLock");
    expect(app).not.toContain("page-zoom.js");
  });

  it("uses touch-action: manipulation on interactive controls in design4.css", () => {
    const css = readFileSync(new URL("../design4.css", import.meta.url), "utf8");
    expect(css).toMatch(/touch-action:\s*manipulation\s*;/);
  });
});
