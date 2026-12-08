import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { buildLookupCatalog, canonicalLookupValue, exactLookupEntry } from "../lib/lookup-catalog.js";
import { findSimilarRestaurants } from "../lib/foodlog-core.js";
import { restaurantRowFingerprint } from "../lib/render-list.js";

const rootDir = resolve(import.meta.dirname, "..");
const readProjectFile = (relPath) => readFileSync(resolve(rootDir, relPath), "utf8");
const stripCssComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "");

describe("performance guardrails (Waves 1–4)", () => {
  it("Wave 1: build.mjs bundles app.js and copies only referenced runtime assets", () => {
    const buildSrc = readProjectFile("build.mjs");
    expect(buildSrc).toMatch(/entryPoints:\s*\[join\(sourceRoot,\s*["']app\.js["']\)\]/);
    expect(buildSrc).toMatch(/bundle:\s*true/);
    expect(buildSrc).toMatch(/minify:\s*true/);

    const assetsBlock = buildSrc.match(/const\s+RUNTIME_ASSETS\s*=\s*\[([\s\S]*?)\];/);
    expect(assetsBlock).not.toBeNull();
    const assets = [...assetsBlock[1].matchAll(/["']([^"']+)["']/g)].map((m) => m[1]);
    expect(assets.length).toBeGreaterThan(0);

    const runtimeSources = [
      readProjectFile("index.html"),
      readProjectFile("styles.css"),
      readProjectFile("manifest.json"),
      readProjectFile("sw.js"),
      readProjectFile("app.js"),
      readProjectFile("offline.html")
    ].join("\n");

    const unreferenced = [];
    for (const asset of assets) {
      expect(existsSync(resolve(rootDir, asset)), `Missing runtime asset ${asset}`).toBe(true);
      expect(asset, `Master/source asset must not ship in dist: ${asset}`).not.toMatch(/-source\.(png|jpg|webp)$/i);
      if (!runtimeSources.includes(asset)) unreferenced.push(asset);
    }
    expect(unreferenced, "Every RUNTIME_ASSETS entry must be referenced by runtime HTML/CSS/JS/manifest").toEqual([]);
  });

  it("Wave 1: sw.js serves BUILD_ID-stamped shell assets cache-first while bypassing config.js and OAuth", () => {
    const swSrc = readProjectFile("sw.js");
    expect(swSrc).toContain("function isImmutableShellAsset(");
    expect(swSrc).toContain("function cacheFirstShell(");
    expect(swSrc).toMatch(/url\.pathname\.endsWith\(["']\/config\.js["']\)\)\s*return\s+false/);
    expect(swSrc).toMatch(/url\.searchParams\.get\(["']v["']\)\s*===\s*BUILD_ID/);
    expect(swSrc).toMatch(/isImmutableShellAsset\(url\)[\s\S]{0,120}cacheFirstShell/);
    // OAuth callbacks must still bypass SW interception.
    expect(swSrc).toMatch(/url\.searchParams\.has\(["']code["']\)/);
  });

  it("Wave 2: styles.css forbids root html/body :has() invalidation storms and keeps card containment", () => {
    const css = stripCssComments(readProjectFile("styles.css"));
    const rootHasMatches = css.match(/(?:^|[\s,}])(?:html|body)[.#[\w="'-]*:has\(/gm) ?? [];
    expect(
      rootHasMatches,
      "Avoid root html:has()/body:has() selectors (they trigger full-document style invalidation). Use event-driven classes like body.has-floating-chrome-blocker instead."
    ).toEqual([]);

    expect(css).toMatch(/\.restaurant-row,\s*\n?\s*\.dish-card\s*\{\s*contain:\s*layout\s+style;/);
    // Preserve NAV-07 WebKit mobile list visibility safeguard.
    expect(css).toMatch(/\.restaurant-row\s*\{[\s\S]*?content-visibility:\s*visible;/);

    const appSrc = readProjectFile("app.js");
    expect(appSrc).toContain("has-floating-chrome-blocker");
    expect(appSrc).toContain("syncFloatingChromeBlocker");
  });

  it("Wave 3: indexed lookups, fuzzy duplicate matching, and row fingerprints stay fast at 500 places", () => {
    const locations = Array.from({ length: 40 }, (_, i) => `District ${i}`);
    const catalog = buildLookupCatalog("location", locations, [
      { id: "loc-maadi", kind: "location", name: "Maadi", aliases: ["المعادي", "El Maadi"], retired: false }
    ]);
    expect(exactLookupEntry("El Maadi", catalog)?.name).toBe("Maadi");
    expect(canonicalLookupValue("المعادي", catalog)).toBe("Maadi");

    const places = Array.from({ length: 500 }, (_, i) => ({
      id: `perf-${i}`,
      name: `Kitchen ${i} Grill & Mezze`,
      location: i % 2 ? "Maadi" : `District ${i % 40}`,
      cuisine: ["Egyptian", "Italian", "Japanese", "Lebanese"][i % 4],
      price: "$$",
      playlists: ["Dinner"],
      ratings: [{ rating: 4.5, notes: "Solid spot" }],
      photos: [],
      dishes: [{ id: `d-${i}`, name: `Signature Plate ${i}`, ratings: [], likedBy: [] }],
      visited: ["Dany"],
      updatedAt: 1_700_000_000_000 + i
    }));

    const start = performance.now();
    for (let i = 0; i < places.length; i += 1) {
      canonicalLookupValue(places[i].location, catalog);
      restaurantRowFingerprint(places[i], { visitStatus: "visited", wantToGo: false, rating: 4.5, ratingCount: 1 });
    }
    const matches = findSimilarRestaurants({ name: "Kitchen 41 Grill & Mezze", location: "Maadi" }, places);
    const elapsedMs = performance.now() - start;

    expect(matches.some((m) => m.restaurant.id === "perf-41")).toBe(true);
    // Typical runtime is ~3-12ms; 250ms ceiling catches O(N^2) regressions without CI flakiness.
    expect(elapsedMs).toBeLessThan(250);
  });

  it("Wave 4: app.js preserves non-OAuth public collection boot prefetch", () => {
    const appSrc = readProjectFile("app.js");
    expect(appSrc).toContain("bootPrefetch");
    expect(appSrc).toMatch(/fetchRestaurantCollection\(null,\s*prefetchController\.signal\)/);
  });
});
