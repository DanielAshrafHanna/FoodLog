# FoodLog Performance Optimization & Rust Migration Log

**Branch:** `perf/startup-style-render-optimization` (branched from `design3.0` at `7041f1b`)
**Started:** 2026-12-08
**Status:** Merged to `design3.0` (`ba64a2d`), pushed to `origin/design3.0`, and **verified live** on `https://food.danyhanna.uk` (`2026-12-08T10:32:53.177Z`). Pre-merge rollback tag: `backup/pre-perf-2026-12-08` (`7041f1b`).

> **Session Resume Guide:** Read this file + `thought_Process.md` before continuing any optimization or migration work. Every wave is committed atomically on this branch with reproducible before/after benchmarks. Never push to `design3.0` or production without Dany's explicit approval.

---

## 1. Installed Skills & Methodology

| Skill | Source | Local Path | Role |
|---|---|---|---|
| `rust-engineer` | `Jeffallan/claude-skills` | `.agents/skills/rust-engineer/SKILL.md` | Idiomatic Rust, ownership, clippy/fmt/test rigor (ready if/when Rust trigger is met) |
| `m10-performance` | `actionbook/rust-skills` | `.agents/skills/m10-performance/SKILL.md` | Measure-first profiling, algorithm → data structure → allocation → cache priority |
| `rust-anything` | `erkamyaman/rust-anything` | `.agents/skills/rust-anything/SKILL.md` | Characterization parity, bridge overhead accounting, bench-gated cut-over |

---

## 2. Original Performance Baselines (`7041f1b` on `design3.0`)

### A. Build, Test & Bundle Footprint
- `npm run build` (`build.mjs` + `esbuild`): **372 ms**
- `npm test` (Vitest, 22 files / 212 tests): **1,989 ms**
- Eager/shell code in `dist/`: **1,203.2 KB raw / 287.8 KB gzipped** across **28+ JS/CSS files** (`app.js` 370 KB min / 103.8 KB gz, `styles.css` 404 KB min / 68.0 KB gz, `vendor/supabase-2.110.8.js` 203 KB / 51.5 KB gz, `index.html` 108.8 KB / 19.1 KB gz, 24 `lib/*.js` 172 KB min / 40.3 KB gz)
- Assets in `dist/assets/` + `dist/icons/`: **340.7 KB referenced** + **3,585.2 KB unreferenced dead assets** copied on every deploy

### B. Node V8 Pure-CPU Micro-Benchmarks (Disposable Fixtures)
| Operation | 50 Places (p50 / p95) | 500 Places (p50 / p95) | 2,500 Places (p50 / p95) |
|---|---:|---:|---:|
| `buildLookupCatalog` (loc + cuisine) | 0.017 / 0.032 ms | 0.020 / 0.046 ms | 0.019 / 0.022 ms |
| `filteredRestaurants` search + lookup scan | 0.132 / 0.180 ms | 1.333 / 1.373 ms | 6.608 / 6.913 ms |
| `findSimilarRestaurants` (Levenshtein + Dice + token) | 0.280 / 0.334 ms | 2.939 / 3.181 ms | 14.434 / 14.611 ms |
| `restaurantFilterFingerprint(all)` | 0.023 / 0.051 ms | 0.225 / 0.334 ms | 1.088 / 1.162 ms |
| `restaurantRowFingerprint` (all rows) | 0.040 / 0.079 ms | 0.367 / 0.442 ms | 1.785 / 1.983 ms |
| `JSON.stringify(state.data)` (1×) | 0.220 / 0.243 ms | 2.310 / 2.382 ms | 11.452 / 12.251 ms |
| `validateImportPayload(all)` | 0.025 / 0.055 ms | 0.140 / 0.185 ms | 0.855 / 1.106 ms |
| `cloudflare-worker.mjs` (`parseGoogleMapsUrl` / `/config.js` / `/api/health`) | 0.98 / 5.05 / 10.32 µs/op | — | — |

### C. Headless Chromium + CDP Baselines (Mobile 390×844 @ 4× CPU)
| Metric | 50 Places | 500 Places |
|---|---:|---:|
| Cold load (0 ms RTT): Wall / DCL / FCP | 673 / 526 / 216 ms | 753 / 613 / 96 ms |
| Cold load resources: Reqs / Decoded / DOM | 33 / 1,281 KB / 2,949 | 33 / 1,281 KB / 15,909 |
| Cold boot CDP: Script / RecalcStyle / Layout (count) / Heap | 177.0 / 128.1 / 64.2 ms (24) / 3.88 MB | 138.0 / 369.9 / 95.2 ms (23) / 7.96 MB |
| **80 ms RTT Cold load**: Wall / DCL / FCP | **1,118 / 765 / 216 ms** | — |
| **80 ms RTT Warm SW reload**: Wall / DCL / FCP | **1,217 / 722 / 208 ms** | — |
| Narrow search (`all → Bistro 42`): Wall (Script / RecalcStyle / Layout) | 258.6 ms (11.9 / 28.4 / 3.1 ms) | 326.2 ms (36.4 / 90.2 / 5.4 ms) |
| Widen search (`clear → all`): Wall (Script / RecalcStyle / Layout) | 131.3 ms (10.9 / 19.5 / 7.7 ms) | 389.2 ms (62.3 / 122.0 / 71.9 ms) |
| Section switch (`Dine → Order`): Wall (Script / RecalcStyle / Layout) | 114.7 ms (16.6 / 30.0 / 4.7 ms) | 295.4 ms (56.7 / 128.3 / 22.1 ms) |
| **Open Place Detail**: Wall (Script / RecalcStyle / Layout / Layouts) | **188.7 ms** (17.4 / 64.6 / 41.7 ms / 14) | **950.9 ms** (32.9 / 338.4 / 39.5 ms / 14) |
| **Tab switch (`Dishes → Reviews`)**: Wall (Script / RecalcStyle / Layout / Layouts) | **346.9 ms** (32.5 / 35.5 / 5.9 ms / 26) | **252.8 ms** (21.1 / 146.1 / 8.6 ms / 16) |

---

## 3. Architectural Decisions

- **DEC-01 — 0 Rust/Wasm migrations at current scale (2026-12-08, aligned with `BASE-01`).** Pure-JS compute takes 0.13–0.28 ms at 50 places (1.33–2.94 ms at 500 places). JS↔Wasm serialization (`JSON.stringify` / UTF-16→UTF-8) costs 0.22–2.31 ms per call, erasing algorithmic wins while adding `.wasm` transfer/compile latency, CI Rust toolchain complexity, and `NFKD`/Arabic/locale parity risk. Real bottlenecks are network/SW caching, Blink `RecalcStyle` + `Layout`, serial auth→collection boot waterfall, and redundant JS work inside `render()`.
  - **Future Rust/Wasm Trigger:** Re-evaluate only if FoodLog hits sustained client-side CPU ceilings (e.g., 10,000+ local records needing an in-memory resident BM25/fuzzy + spatial index) or adds a server-side Rust image transcoding service. Note: for >1,000 places, Postgres already has `search_vector` GIN indexing (`supabase-migration-search.sql`) for server-side FTS.
- **DEC-02 — Keep source `lib/*.js` modular; bundle only in `dist/` via `esbuild`.** Preserves Vitest direct ESM imports, readability, and `node --check` while eliminating 24 separate browser HTTP requests in production `dist/`.
- **DEC-03 — Preserve all existing invariants:** `BASE-02`, `BASE-03` (`plate-log-*` storage keys), `DATA-01..06` (sign-in ≠ approval, OAuth `?code=`/`#error=` bypass), `NAV-01..10` (`content-visibility: visible` on `<=980px` for WebKit, drawer parallax, keyed rows), `PHOTO-01..04`, `UI-01..13`, `OPS-02`, `RISK-03`.

---

## 4. Approved Optimization Plan & Progress Tracker

- [x] **Wave 1 — Network, Bundling, SW Immutable Caching & Asset Hygiene**
  - Bundled `app.js` + eager `lib/*.js` into single `dist/app.js` via `esbuild` in `build.mjs` (kept minified `dist/lib/*.js` for Playwright diagnostic imports)
  - Served `BUILD_ID`-stamped CSS/JS (`?v=BUILD_ID`) and semver-pinned `vendor/supabase-2.110.8.js` cache-first from active `CACHE_NAME` in `sw.js` while keeping `navigate`, `/config.js`, and OAuth callbacks strictly network-first / bypassed
  - Added `defer` on `config.js` & `vendor/supabase-2.110.8.js`, stamped `lib/service-worker-update.js?v=__BUILD_ID__`, and added `loading="lazy"` on closed `#photoLightbox` and `#sharedGallery` placeholder images in `index.html`
  - Copied only the 15 referenced `RUNTIME_ASSETS` into `dist/` in `build.mjs` (eliminated 3.58 MB dead source PNGs/legacy icons/unused fonts from Cloudflare uploads)
- [x] **Wave 3 — Eliminate Redundant JS Computation & Fingerprinting**
  - Memoized `lookupCatalog(key)` keyed by `(state.data, state.dataVersion, localDataRevision, list, state.lookupCatalog)` + added O(1) `WeakMap`-indexed `exactLookupEntry` in `lib/lookup-catalog.js`
  - Cached per-restaurant lowercase search text (`WeakMap`) in `app.js`
  - Cached `restaurantFilterFingerprint` by revision, skipped `restaurantDetailFingerprint` when `!detailVisible` on phones, flattened `restaurantRowFingerprint` & `rowFingerprint` (removed 4× `JSON.stringify`/row)
  - Deduplicated `JSON.stringify(state.data)` in `loadRemoteData()` + passed pre-serialized JSON to `saveLocalData()`
  - Replaced boxed array with reusable `Int32Array` + `.charCodeAt()` + exact length-bound early exit & single-pass normalization in `lib/foodlog-core.js`
- [x] **Wave 2 — Rendering, Style Containment & Forced-Layout Elimination**
  - Replaced root `body:has(dialog[open], [popover]:popover-open, input:focus, ...)` (3 rules) and `html:has(body.has-mobile-create)` in `styles.css` with event-driven `body.has-floating-chrome-blocker` (`focusin`/`focusout` + capture `toggle` + `<dialog>` `MutationObserver`) and `html.has-mobile-create` in `app.js` — eliminating 1,868+ node document-wide Blink `:has()` style invalidation storms on every click/tab switch
  - Added safe `contain: layout style` on `.restaurant-row` and `.dish-card` while strictly preserving `NAV-07` (`content-visibility: visible` on `<=980px`) and `NAV-03` drawer parallax
  - Skipped redundant DOM attribute/style/HTML writes in `applyDetailSection()` and `updateDetailFab()`
- [x] **Wave 4 — Guarded Startup Auth/Collection Overlap**
  - Prefetched public-read `fetchRestaurantCollection()` + `get_want_to_go_totals` in parallel with `establishSession()` / `refreshAccess()` inside `boot()` when `!finishingOAuth && !urlAuthError`
  - Preserved `DATA-01` (zero mutation to `state.data`, `state.loading`, `.hero-panel`, or edit/saved UI until `refreshAccess()` completes) and aborted prefetch cleanly on auth/session failure
  - Added regression contracts in `tests/safety-contracts.test.js` preventing re-introduction of `html/body :has()` storms and verifying OAuth prefetch guards
- [x] **Final Validation & Documentation**
  - `npm run cloudflare:check`: 22/22 Vitest suites (214/214 tests), quiet build **324 ms** (baseline 372 ms), `wrangler deploy --dry-run` clean (52 assets, 1.8 MB `dist/`, down from 5.4 MB)
  - Full Playwright E2E sweep across **all 38 E2E specs** on Desktop & Mobile Chromium + Desktop Safari & iPhone 13 WebKit (`menus-and-filters`, `segmented-pill`, `micro-motion`): **0 failures** (caught and fixed a synchronous `<dialog>.close()` return-focus timing issue in `navigation-actions.e2e.spec.js` by syncing `has-floating-chrome-blocker` synchronously on `beforetoggle`)
  - Runtime shell code gzipped: **287.8 KB → 276.3 KB (-11.5 KB gz)** across **10 HTTP requests** (down from 33)

---

## 5. Benchmark Log (Before vs After Each Wave)

### Wave 1 — Network, Bundling, SW Caching & Asset Hygiene (Mobile 390×844 @ 4× CPU)
| Metric | Baseline (`7041f1b`) | After Wave 1 | Delta |
|---|---:|---:|---:|
| Initial HTTP requests | 33 | **10** | **-69.7%** |
| `dist/assets/` + `dist/icons/` | 4,180 KB | **436 KB** | **-89.6%** (-3.58 MB) |
| 80 ms RTT Cold DCL / Load | 765 / 766 ms | **434 / 435 ms** | **-43.3%** (-331 ms) |
| 80 ms RTT Warm SW DCL / Load | 722 / 724 ms | **292 / 292 ms** | **-59.6%** (-430 ms) |
| 80 ms RTT Warm SW FCP | 208 ms | **132 ms** | **-36.5%** (-76 ms) |
| 80 ms RTT Warm SW Wall | 1,217 ms | **705 ms** | **-42.1%** (-512 ms) |
| Verification | `cloudflare:check` 212/212 + Playwright (`startup-stability`, `render-performance`, `auth-access`) 35/35 passed (1 platform skip) | | |

### Wave 3 — JS Computation, Lookup Indexing & Fingerprinting
| Metric | Before Wave 3 | After Wave 3 | Delta |
|---|---:|---:|---:|
| Search + lookup scan (50 / 500 / 2,500 places, Node p50) | 0.132 / 1.333 / 6.608 ms | **0.059 / 0.607 / 2.997 ms** | **-55.3% / -54.5% / -54.6% (2.2×)** |
| `findSimilarRestaurants` (50 / 500 / 2,500 places, Node p50) | 0.280 / 2.939 / 14.434 ms | **0.130 / 1.492 / 7.711 ms** | **-53.6% / -49.2% / -46.6% (2.0×)** |
| `restaurantRowFingerprint` (50 / 500 / 2,500 rows, Node p50) | 0.040 / 0.367 / 1.785 ms | **0.030 / 0.309 / 1.474 ms** | **-25.0% / -15.8% / -17.4%** |
| Mobile 4× CPU Narrow search (500 places, Script / Wall) | 38.6 / 322.1 ms | **32.9 / 300.8 ms** | **-14.8% script / -21.3 ms wall** |
| Mobile 4× CPU Widen search (500 places, Script) | 65.4 ms | **58.2 ms** | **-11.0% script** |
| Mobile 4× CPU Open Detail (500 places, Script) | 32.8 ms | **28.3 ms** | **-13.7% script** |

### Wave 2 — Root `:has()` Elimination, CSS Containment & DOM Write Guards (Mobile 390×844 @ 4× CPU)
| Metric | Before Wave 2 | After Wave 2 | Delta |
|---|---:|---:|---:|
| Narrow search `RecalcStyle` (50 / 500 places) | 34.2 / 92.9 ms | **11.4 / 9.1 ms** | **-66.7% / -90.2% (10.2×)** |
| Section switch `RecalcStyle` (50 / 500 places) | 28.9 / 141.9 ms | **8.2 / 31.8 ms** | **-71.6% / -77.6% (4.5×)** |
| Section switch Wall (50 / 500 places) | 115.2 / 320.6 ms | **98.4 / 178.8 ms** | **-14.6% / -44.2%** |
| **Open Place Detail `RecalcStyle` (50 / 500 places)** | 66.4 / 347.3 ms | **28.4 / 104.8 ms** | **-57.2% / -69.8% (3.3×)** |
| **Open Place Detail Wall (50 / 500 places)** | 205.6 / 1,015.6 ms | **151.5 / 543.7 ms** | **-26.3% / -46.5% (-472 ms)** |
| **Tab switch `Dishes → Reviews` `RecalcStyle` (50 / 500)** | 35.5 / 136.3 ms | **9.7 / 12.0 ms** | **-72.7% / -91.2% (11.4×)** |
| **Tab switch `Dishes → Reviews` Wall (50 / 500)** | 362.3 / 234.5 ms | **328.3 / 130.1 ms** | **-9.4% / -44.5%** |
| 80 ms RTT Cold / Warm SW DCL | 432 / 295 ms | **375 / 231 ms** | **-13.2% / -21.7%** (total **-51% / -68%** vs baseline) |

### Wave 4 — Guarded Startup Auth/Collection Overlap (Mobile 390×844 @ 4× CPU, Mocked Supabase RTTs)
| Metric (in-page first `.restaurant-row[data-id]` paint, 5-run median) | Before Wave 4 (`c512901`) | After Wave 4 | Delta |
|---|---:|---:|---:|
| Cloud cold boot — Guest (120 ms session + 240 ms collection) | 498 ms | **366 ms** | **-26.5% (-132 ms)** |
| Cloud cold boot — Editor (120 ms session + 180 ms approval + 240 ms collection + 80 ms bookmarks) | 674 ms | **517 ms** | **-23.3% (-157 ms)** |
| Verification | `cloudflare:check` 214/214 + Playwright (`startup-stability`, `auth-access`, `render-stability`, `navigation-stability`) 89/89 passed (1 platform skip) | | |

---

## 6. Known Issues & Constraints

- Physical iOS Safari testing remains open (`RISK-03`); all browser benchmarks run on desktop/phone-sized Playwright Chromium and WebKit.
- Pre-existing uncommitted edits in `thought_Process.md` and `docs/CLOUDFLARE_RELEASES.md` belong to Dany's prior session and must be preserved cleanly.

---

## 7. Rollback Instructions

- Pre-merge safety tag on `design3.0`: `backup/pre-perf-2026-12-08` (`7041f1b`)
- Merge commit live on `design3.0`: `ba64a2d` (`Merge perf/startup-style-render-optimization: Waves 1-4 performance optimization`)
- Branch commits (isolated per wave on `perf/startup-style-render-optimization`):
  - Wave 1 (`006900b`): bundle `app.js`, cache-first stamped SW assets, prune `dist/`
  - Wave 3 (`2b9be65`): memoize lookup/search/fingerprints & optimize Levenshtein
  - Wave 2 (`c512901` + `5658924`): replace root `:has()` storms with synchronous `beforetoggle`/event class & card containment
  - Wave 4 (`6b5aa99`): overlap public collection fetch with auth/access boot
- **Instant production rollback (revert entire release safely):** `git revert -m 1 ba64a2d && git push origin design3.0`
- **Revert a single wave:** `git revert <wave-commit-sha> && git push origin design3.0`
- **Cloudflare immediate dashboard/CLI rollback:** see `docs/CLOUDFLARE_RELEASES.md`.

---

## 8. Exact Next Steps

1. Dany tests live `https://food.danyhanna.uk` (especially physical iOS Safari warm reload, drawer swipe-back, and dialog/keyboard floating chrome per `RISK-03`).
2. If any issue appears on live, run `git revert -m 1 ba64a2d && git push origin design3.0` to revert cleanly to `7041f1b`.
3. Once live testing is confirmed, commit the local release verification notes in `thought_Process.md`, `docs/CLOUDFLARE_RELEASES.md`, and `MIGRATION.md` (note: docs-only pushes also trigger a Workers Build with identical frontend assets).
