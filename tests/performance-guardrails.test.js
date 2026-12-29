import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { buildLookupCatalog, canonicalLookupValue, exactLookupEntry } from "../lib/lookup-catalog.js";
import { findSimilarRestaurants } from "../lib/foodlog-core.js";
import { computeMenuTransformOrigin } from "../lib/overlay-motion.js";
import { restaurantRowFingerprint } from "../lib/render-list.js";
import { computeFabSheetMetrics } from "../lib/trigger-motion.js";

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

  it("Wave 2: styles.css and design4.css forbid root html/body :has() invalidation storms and keep card containment", () => {
    for (const file of ["styles.css", "design4.css"]) {
      const css = stripCssComments(readProjectFile(file));
      const rootHasMatches = css.match(/(?:^|[\s,}])(?:html|body)[.#[\w="'-]*:has\(/gm) ?? [];
      expect(
        rootHasMatches,
        `${file}: Avoid root html:has()/body:has() selectors (they trigger full-document style invalidation). Use event-driven classes like body.has-floating-chrome-blocker instead.`
      ).toEqual([]);
    }

    const css = stripCssComments(readProjectFile("styles.css"));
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
    expect(appSrc).toMatch(/Promise\.resolve\(\s*abortableQuery\(client\.rpc\("get_want_to_go_totals"\),\s*prefetchController\.signal\)\s*\)/);
  });

  it("2026 standards: styles.css and design4.css never put allow-discrete inside transition shorthand", () => {
    for (const file of ["styles.css", "design4.css"]) {
      const css = stripCssComments(readProjectFile(file));
      const shorthandMatches = [...css.matchAll(/transition\s*:[^;{}]*\ballow-discrete\b[^;{}]*;/g)];
      expect(
        shorthandMatches.map((m) => m[0]),
        `${file}: Use a separate \`transition-behavior: allow-discrete;\` declaration instead of putting \`allow-discrete\` inside \`transition:\` shorthand.`
      ).toEqual([]);
    }
    expect(stripCssComments(readProjectFile("styles.css"))).toContain("transition-behavior: allow-discrete;");
  });

  it("2026 standards: app.js prioritizes LCP images and avoids blocking window.prompt()", () => {
    const appSrc = readProjectFile("app.js");
    const htmlSrc = readProjectFile("index.html");
    expect(appSrc).toContain('isPrimaryLcp ? \' fetchpriority="high"\' : \' loading="lazy"\'');
    expect(appSrc).toMatch(/detailHeroMedia[\s\S]{0,400}fetchpriority="high"/);
    expect(htmlSrc).toMatch(/class="shared-gallery-image"[^>]*fetchpriority="low"/);
    expect(htmlSrc).toMatch(/id="lightboxImage"[^>]*fetchpriority="low"/);
    expect(appSrc).not.toMatch(/\b(?:window\.)?prompt\s*\(/);
  });

  it("2026 standards: anchored menu transform-origin and FAB sheet math clamp cleanly", () => {
    const rightOrigin = computeMenuTransformOrigin({
      anchor: { left: 330, width: 44, top: 12, height: 44 },
      menuLeft: 108,
      menuTop: 64,
      menuWidth: 270,
      menuHeight: 220,
      placement: "below"
    });
    expect(rightOrigin).toEqual({ x: 244, y: 0 });

    const aboveLeftOrigin = computeMenuTransformOrigin({
      anchor: { left: 16, width: 64, top: 700, height: 36 },
      menuLeft: 12,
      menuTop: 460,
      menuWidth: 240,
      menuHeight: 232,
      placement: "above"
    });
    expect(aboveLeftOrigin).toEqual({ x: 36, y: 232 });

    expect(computeMenuTransformOrigin({
      anchor: null,
      menuLeft: 50,
      menuTop: 100,
      menuWidth: 280,
      menuHeight: 200,
      placement: "below"
    })).toEqual({ x: 140, y: 0 });

    const fab = computeFabSheetMetrics(
      { left: 260, right: 374, top: 760, bottom: 808, width: 114, height: 48 },
      390,
      540,
      390,
      844
    );
    expect(fab).toMatchObject({
      x: -16,
      y: -36,
      inset: "auto 16px 36px 260px"
    });
    expect(fab.scaleX).toBeCloseTo(114 / 390, 5);
    expect(fab.scaleY).toBeCloseTo(48 / 540, 5);
    expect(computeFabSheetMetrics({ left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 48 }, 390, 540, 390, 844)).toBeNull();
  });

  it("motion guardrails: section indicator, pill nudge, toast drag, and desktop drawer stay compositor-only and overshoot-free", () => {
    const legacyCss = stripCssComments(readProjectFile("styles.css"));
    const design4Css = stripCssComments(readProjectFile("design4.css"));
    for (const [file, css] of [["styles.css", legacyCss], ["design4.css", design4Css]]) {
      const indicatorBlocks = [...css.matchAll(/\.journal-section-indicator\s*\{[^}]*\}/g)].map((m) => m[0]);
      expect(indicatorBlocks.length, `${file} should define .journal-section-indicator`).toBeGreaterThan(0);
      for (const block of indicatorBlocks) {
        expect(block, `${file} .journal-section-indicator must not animate width`).not.toMatch(/\bwidth\s+\d+ms/);
      }
      expect(indicatorBlocks.some((block) => block.includes("transform-origin: 0 50%")), `${file} should keep left transform-origin`).toBe(true);
    }

    const appSrc = readProjectFile("app.js");
    const syncIndicatorFn = appSrc.match(/function syncJournalSectionIndicator[\s\S]*?\n\}/)?.[0] ?? "";
    expect(syncIndicatorFn).toContain("scaleX(");
    expect(syncIndicatorFn).not.toContain("indicator.style.width");

    expect(legacyCss).not.toContain("--seg-track-nudge");
    expect(legacyCss).not.toContain("--toast-drag-y");

    const desktopDrawerBlock = legacyCss.match(/html\.desktop-grid-view\s+\.detail-panel\s*\{[^}]*\}/)?.[0] ?? "";
    expect(desktopDrawerBlock).toContain("var(--ease-drawer)");
    expect(desktopDrawerBlock).not.toContain("var(--ease-spring)");

    const desktopScrimBlock = legacyCss.match(/html\.desktop-grid-view\s+\.desktop-detail-scrim\s*\{[^}]*\}/)?.[0] ?? "";
    expect(desktopScrimBlock).toContain("transition-behavior: allow-discrete;");
    expect(desktopScrimBlock).not.toContain("backdrop-filter:");
  });
});
