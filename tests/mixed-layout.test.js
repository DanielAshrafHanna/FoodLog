import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { COVER_TONES, coverTone, featuredReview, mixedLayout, orderForMixedFeed } from "../lib/render-list.js";

const plan = (pattern, options) => [...mixedLayout([...pattern].map((kind, id) => ({ id, photo: kind === "p" })), { hasPhoto: item => item.photo, ...options }).values()];

describe("mixed photo layout", () => {
  it("promotes the first photo item to lead when the newest entry has no photo", () => {
    const items = [
      { id: "cover-1", photo: false },
      { id: "photo-1", photo: true },
      { id: "photo-2", photo: true }
    ];
    expect(orderForMixedFeed(items, { hasPhoto: item => item.photo }).map(item => item.id)).toEqual(["photo-1", "cover-1", "photo-2"]);
    expect(orderForMixedFeed(items, { hasPhoto: item => item.photo, uniform: true }).map(item => item.id)).toEqual(["cover-1", "photo-1", "photo-2"]);
  });

  it("leads once, then alternates pairs with a wide break", () => {
    expect(plan("ppppppppp")).toEqual(["lead", "tile", "tile", "wide", "tile", "tile", "wide", "tile", "tile"]);
  });

  it("never leaves a hole beside a tile", () => {
    expect(plan("pp")).toEqual(["lead", "wide"]);
    expect(plan("pp-ppp")).toEqual(["lead", "tile", "tile", "wide", "tile", "tile"]);
    expect(plan("pp-ppp", { empty: "row" })).toEqual(["lead", "wide", "row", "tile", "tile", "wide"]);
    for (const pattern of ["ppp-p", "-p-p-pp", "pppp-pppp-p", "---", ""]) {
      let open = 0;
      for (const layout of plan(pattern)) {
        if (layout === "tile") open = (open + 1) % 2;
        else expect(open).toBe(0);
      }
      expect(open).toBe(0);
    }
  });

  it("keeps search results uniform", () => {
    expect(plan("pp-p", { uniform: true })).toEqual(["wide", "wide", "wide", "wide"]);
  });
});

describe("covers without a photo", () => {
  it("join the pairs and never take the lead", () => {
    expect(plan("-p--p")).toEqual(["tile", "tile", "tile", "tile", "lead"]);
    expect(plan("----")).toEqual(["tile", "tile", "tile", "tile"]);
  });

  it("keep one stable color per place", () => {
    expect(coverTone("place-a")).toBe(coverTone("place-a"));
    const tones = new Set(Array.from({ length: 60 }, (_, index) => coverTone(`place-${index}`)));
    expect(tones.size).toBe(COVER_TONES);
  });
});

describe("featured review", () => {
  it("prefers the newest readable note over newer very long or tiny ones", () => {
    const quote = featuredReview([
      { notes: "Ok", updatedAt: 9 },
      { notes: "x".repeat(200), updatedAt: 8 },
      { notes: "  Calm room,\n kind staff. ", updatedAt: 7 },
      { notes: "An older readable note.", updatedAt: 1 }
    ]);
    expect(quote.text).toBe("Calm room, kind staff.");
  });

  it("falls back to any note and ignores score-only reviews", () => {
    expect(featuredReview([{ notes: "Ok", updatedAt: 1 }, { notes: "", updatedAt: 2 }]).text).toBe("Ok");
    expect(featuredReview([{ notes: "" }])).toBeNull();
  });
});

describe("design4.css", () => {
  it("ships unlayered over the legacy layer and needs no !important", () => {
    const css = readFileSync(new URL("../design4.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const build = readFileSync(new URL("../build.mjs", import.meta.url), "utf8");
    expect(css).not.toMatch(/!important/);
    expect(css).not.toMatch(/(html|body)[^{},]*:has\(/);
    expect(build).toContain("@layer legacy {");
  });
});
