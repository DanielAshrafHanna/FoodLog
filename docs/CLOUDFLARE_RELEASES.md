# Current Cloudflare release runbook — 25 October 2026

Worker `foodlog` serves [food.danyhanna.uk](https://food.danyhanna.uk). Workers Builds is connected to `DanielAshrafHanna/FoodLog`. Dany authorized publishing `design3.0` and switching production from `design2.0` on 25 October 2026. GitHub publication of source `9c94006` and the saved Cloudflare production-branch/build settings are verified. A fresh push after the saved settings change deployed production source `b383457` (build `fd945bca-ca93-4304-a0e3-4cd5d503e42c`); live health reports `ok` / `Design 3.0` / `b383457`, and HTML/JS/CSS/service-worker release stamps were verified. Restaurant-layout/larger-photo frontend source `9fff4b6` subsequently deployed successfully in build `2fc1f18c-5d55-43a2-b7b3-80d96151f865`. Live health reports `ok` / `Design 3.0` / `9fff4b6`, built at `2026-10-25T20:38:24.635Z`; HTML/SW stamps match and live app.js/styles.css/lib/detail-view.js SHA-256 hashes match source. Later documentation-only pushes can produce a newer build with the same frontend. The previous live source and rollback branch are `design2.0` / `eeb4917`, with Worker version `434dfaac` (build `a5634af3-978b-453e-8174-938643fb233a`).

This section supersedes the older `main`, Astra, Stable Beta, proxy/Worker VERSION, and deployment instructions preserved below. Current deployment packages the Worker and `dist/` static assets atomically. Do not manually edit a Worker VERSION, paste a GitHub URL into Worker code, or commit `dist/`.

## Current production configuration

The search-clear press-jump fix, Place Detail left-swipe sticky-header fix, and Photos sub-tab horizontal swipe went live on 2 December 2026 as `5a9f83a`. It replaces `.search-clear`'s `top: 50%; transform: translateY(-50%)` (which dropped 22px when `button:not(:disabled):active` overwrote `transform`) with `top: 0; bottom: 0; margin-block: auto;` + in-place `:active { transform: scale(0.92) }` and `pointerdown`/`mousedown` `preventDefault()`, wraps Place Detail `[role="tabpanel"]` sections in `.detail-tab-stage` (`overflow-x: clip`, wired into `lib/detail-view.js` reconciliation) with `left: 0` on mobile `.detail-mobile-nav` so incoming `+24px` left-swipe travel never expands `.detail-panel.scrollWidth` or shifts the top Back / Bookmark / `•••` bar, and adds horizontal touch swiping across the Photos sub-tabs (`All ↔ Place ↔ Dishes`, seamlessly returning to `Reviews` when swiping right from `All`). Production health returned `ok` on `Design 3.0` / `5a9f83a`, built at `2026-12-02T11:37:40.271Z`. Live stamped HTML (`5a9f83a`), service worker (`5a9f83a`), and `app.js` (`d9b8c0928ea3`), `styles.css` (`7b1cb07a61b1`), and `lib/detail-view.js` (`33a06d6c76b1`) matched local source byte-for-byte by SHA-256. Plain and versioned `/config.js` returned HTTP 200 with `Cache-Control: no-store`. Pre-push verification passed Chromium and WebKit press/swipe checks (`centerDy = 0.00px`, `0` overflow, `0` nav shift), `npm run cloudflare:check` (186 unit/contract tests + Wrangler dry-run), and 52/52 Playwright E2E checks across `place-detail-redesign`, `photo-library`, `browse-controls`, and `ux-upgrade-2026-12-02`. The release ran no database operations. Physical iOS Safari testing remains open.

The dual-agent UX/technical audit fixes and Round 2 senior UX/UI elevation went live on 2 December 2026 as `bc211f8`. It tightens Place Detail hero sizing (`212–242px` mobile / `220–228px` desktop) with an inline mobile visit pill (`Not visited`) so the first full dish card sits above the fold on phones, caps `#dishReviewsSheet` photos at `16:10` (`max-height: 215px` on phones) with an elevated sticky footer and higher histogram thresholds (`>=6` Dish Detail; `>=5` Restaurant Reviews with a compact 1-line `.rating-snapshot-compact` strip at 3–4 ratings) so the first written friend review appears immediately above the fold, places written review dates inline beside stars, fixes `#detailFab` bottom-clearance specificity (`96px + safe-area`), `.toast` overlap, duplicate `#detailFab` on 0-dish empty Dishes, `#dishReviewsSheet .review-filter-pill.is-active` contrast, Photos count light contrast (`5.47:1`), `#restaurantRatingModal` Trash button clipping, unified `#282624` dark sheet surfaces + circular `44px` close buttons + `touch-action: none` on all 5 capture/review sheets, `#filterSheet` phone footer, geometric `Schibsted Grotesk` counter numerals, calm solid-bordered empty cards, symmetrical bottom-left `.card-quick-add-photo` on imageless cards, Axe `nested-interactive` via sibling stretched `.restaurant-card-open`, heading order (`h1→h2→h3`), keyboard-reachable `#importInput`, `>=44px` phone touch targets, SVG guest/local avatar icon, dedicated empty `Saved` state, desktop-only `.restaurant-row.active` tint, stale help copy, and strips per-card `backdrop-filter` / `filter: blur()` transitions / resting `will-change`. Production health returned `ok` on `Design 3.0` / `bc211f8`, built at `2026-12-02T11:02:28.606Z`. Live stamped HTML (`Optional` Cuisine header, `bc211f8`), service worker (`bc211f8`), and `app.js` (`cf87955757fa`) and `styles.css` (`32421faab433`) matched local source byte-for-byte by SHA-256. Plain and versioned `/config.js` returned HTTP 200 with `Cache-Control: no-store`. Pre-push verification passed `npm run cloudflare:check` (186 unit/contract tests + Wrangler dry-run), 0 non-`NAV-08` Axe violations, 0 visible `<44px` touch targets, 0 horizontal overflow, light/dark phone & desktop screenshot inspection, and all 11 Desktop/Mobile Chromium Playwright E2E suites. The release ran no database operations. Physical iOS Safari testing remains open.

The Place Detail Photos & Reviews single-CTA cleanup and full-width Photos segmented control went live on 2 December 2026 as `089979d`. Photos removes the duplicate top `+ Add` button (`#photoLibraryAdd`, keeping `.sr-only` `#photoLibraryInput` wired to `#detailFab` `Add photos`) and expands `All / Place / Dishes` into a full-width 3-column `44px` segmented control flush with the photo grid. Reviews removes `#restaurantReviewsWriteButton`, inline `Edit` / `+ Add a note` pills, the dashed all-star-only nudge box, and the empty-card duplicate button so `#detailFab` (`Write review` / `Add a note` / `Edit review`, matched by `#dishReviewsWriteButton` in Dish Detail) is the single primary CTA, while compact rating rows use a 2-line name+date stack (`Ratings · N` when no written notes exist, `Also rated by · N` below written reviews) with quiet `•••` and borderless owner-moderation `×`. Production health returned `ok` on `Design 3.0` / `089979d`, built at `2026-12-02T00:38:39.395Z`. Live stamped HTML (`#photoLibraryAdd` removed, `#photoLibraryInput` present), service worker (`089979d`), release metadata, and `app.js` (`1fbdae52f1c3`) and `styles.css` (`5d1f64517bf4`) matched local source byte-for-byte by SHA-256. `/config.js` returned HTTP 200 with `Cache-Control: no-store`. Pre-push verification passed `npm run cloudflare:check` (186 unit/contract tests + Wrangler dry-run), `impeccable detect --no-advisory` (`0` issues), light/dark mobile screenshot inspection, and 7 Desktop/Mobile Chromium Playwright E2E suites. The release ran no database operations. Physical iOS Safari testing remains open.

The Google Maps link preview/confirmation box removal and flat `Locations` link field cleanup went live on 2 December 2026 as `dd5d0a9`. It removes the `Link details found` / `Apply details` / `Keep what I typed` confirmation card, nested tinted `.maps-capture-card` chrome inside `#restaurantForm`, and noisy `Maps listing:` branch status text so full Google Maps URLs save quietly while `maps.app.goo.gl` short links silently expand in place via `/api/maps/resolve` for map-pin `@lat,lng` coordinates (keeping abort cancellation and non-blocking `Retry link`). Production health returned `ok` on `Design 3.0` / `dd5d0a9`, built at `2026-12-02T00:19:49.482Z`. Live stamped HTML (`Used for directions and map pins.`), service worker (`dd5d0a9`), release metadata, and `app.js` (`23e1f7893692`) and `styles.css` (`267a0b65df5d`) matched local source byte-for-byte by SHA-256. `/config.js` returned HTTP 200 with `Cache-Control: no-store`. Pre-push verification passed `npm run cloudflare:check` (186 unit/contract tests + Wrangler dry-run), `impeccable detect --no-advisory` (`0` issues), mobile dark screenshot verification, and Desktop/Mobile Chromium Playwright E2E suites (`maps-capture`, `restaurant-locations`, `restaurant-form`, `foodlog`, `ux-upgrade-2026-12-02`). The release ran no database operations. Physical iOS Safari testing remains open.

The phone-first Place Detail action bar fix, sleek Maps button, zero-shift visit/Saved switching, and single-bookmark card cleanup went live on 2 December 2026 as `5933075`. It restores a horizontal `48px` `.detail-actions` row (fixing vertical stretching on `Log visit & rate`), replaces the boxed Maps card with a sleek `48px` full-width `Open in Maps · Area` tonal button, removes redundant filter chips / `Show all` / false `#filterBadge` counts when switching `All` / `Not visited` / `Visited` or phone `Feed` / `Saved` (relabeling `#playlistShowAllButton` to `Reset`), and keeps one bookmark indicator per card (photo-corner toggle on phones, `.want-to-go-mark` on desktop). Production health returned `ok` on `Design 3.0` / `5933075`, built at `2026-12-01T23:57:42.466Z`. Live stamped HTML (`Reset`), service worker (`5933075`), release metadata, and `app.js` (`b743ffa282f4`) and `styles.css` (`c2e1e3cc27f2`) matched local source byte-for-byte by SHA-256. Plain and versioned `/config.js` returned HTTP 200 with `Cache-Control: no-store`. Pre-push verification passed `npm run cloudflare:check` (186 unit/contract tests + Wrangler dry-run), `impeccable detect --no-advisory` (`0` issues), fresh phone screenshot inspection, and Desktop/Mobile Chromium Playwright E2E suites. The release ran no database operations. Physical iOS Safari testing remains open.

The mobile Browse cleanup, live photo/pill visual fixes, and bigger interactive Place Detail Maps card went live on 2 December 2026 as `dcd568a`. On phones (`<=980px`), it removes the redundant top `Bookmarks` button and `#filterBar` strip so `Saved` lives solely in the floating dock and filters live inside the Search bar (`#filterButton`), places a compact content-width `[ All | Not visited | Visited ]` pill on one row beside the count and `Recent ⇅` sort menu (`#mobileSortButton`), collapses the idle applied-filters row, removes the 50px gap left of `All places`, eliminates the 28px dead band below panoramic mobile card photos, restores the dark glass pill on `Not visited` cards, centers imageless `+ Add photo` clear of the floating dock, and replaces the redundant top `Add dish` button on visited Place Detail with a full-width interactive Maps card (`.detail-maps-card`) paired with floating `#detailFab` (`Add dish`). Production health returned `ok` on `Design 3.0` / `dcd568a`, built at `2026-12-01T23:35:38.649Z`. Live stamped HTML (`#mobileSortButton`), service worker (`dcd568a`), release metadata, and `app.js` (`a93f339c5f62`), `styles.css` (`e8d1c09e8761`), and `lib/filter-bar.js` (`44634bfa6294`) matched local source byte-for-byte by SHA-256. Plain and versioned `/config.js` returned HTTP 200 with `Cache-Control: no-store`. Pre-push verification passed `npm run cloudflare:check` (186 unit/contract tests + Wrangler dry-run), `impeccable detect --no-advisory` (`0` issues), fresh light/dark screenshot inspection, and all 9 affected Desktop/Mobile Chromium Playwright E2E specs. The release ran no database operations. Physical iOS Safari testing remains open.

Browse UX modernization, non-fullscreen bottom sheets, floating controls, dish verdict tags (`Must order` / `Solid` / `Skip`), and dotted imageless texture went live on 2 December 2026 as `5b757cb`. The additive [dish verdict migration](../supabase/migrations/20261202000000_dish_verdict.sql) was verified on disposable local PostgreSQL (`supabase/tests/dish_verdict_local.sql`), applied to production Supabase (`lmkkmzpwsdhlpjugrwjr`) before the frontend push, and recorded as `20261202000000` (`dish_verdict`); all row counts (`47` restaurants, `50` dishes with `verdict = ''`, `33` restaurant ratings, `58` dish ratings) and all 4 `dishes` RLS policies matched before and after, and PostgREST returned `verdict` with HTTP 200. Production health returned `ok` on `Design 3.0` / `5b757cb`, built at `2026-12-01T22:54:38.412Z`. Live stamped HTML (`#detailFab`, `#mobileFloatingDock`), service worker (`5b757cb`), release metadata, and `app.js` (`aa95b66f6e8c`), `styles.css` (`a5fbcf4b213e`), `lib/foodlog-core.js` (`5feddc4f81e7`), `lib/navigation.js` (`88581a5892a6`), and `lib/render-list.js` (`1b9beae79c78`) matched local source byte-for-byte by SHA-256. Plain and versioned `/config.js` returned HTTP 200 with `Cache-Control: no-store`. Pre-push verification passed `npm run cloudflare:check` (186 unit/contract tests + Wrangler dry-run), `impeccable detect --no-advisory` (`0` issues), an independent GPT 6.2 Astra Medium UX audit, light/dark screenshot inspection, and the full Desktop/Mobile Chromium Playwright E2E regression sweep (`tests/ux-upgrade-2026-12-02.e2e.spec.js` and all affected specs). Physical iOS Safari testing remains open.

Restaurant-tab swipes and the UX polish went live on 1 December 2026 as `41a6207`. The release adds phone swipes between Dishes, Reviews, and Photos, preserves scroll and focus while filtering, keeps the selected dish photo during review filtering, and steadies sheet expansion. Browse filters restore focus after removal and show an empty search state. Maps short-link redirects share a 3.5-second deadline and surface upstream HTTP failures for retry. Production health returned `ok` on `Design 3.0`, built at `2026-12-01T18:59:16.843Z`. The stamped HTML, service worker, release metadata, `app.js`, `styles.css`, `lib/detail-view.js`, `lib/filter-bar.js`, and `lib/render-list.js` matched the build by SHA-256. Plain and versioned `/config.js` matched the pre-push runtime config and returned `Cache-Control: no-store`. A read-only Maps resolver smoke check passed. The Cloudflare dry run, 185 unit and contract tests, 109 pre-push Chromium and WebKit checks, and three disposable PostgreSQL dish contracts passed. Physical iOS Safari testing remains open. [Regression coverage](../REGRESSION_GUIDE.md#interaction-continuity--2026-12-01).

The dish-card tap and swipe dismissal fixes went live on 1 December 2026 as `7c1b9db`. Tapping the card opens Dish Detail, and a committed downward drag closes the sheet in one continuous exit. Production health returned `ok` on `Design 3.0`, built at `2026-12-01T16:10:50.252Z`. SHA-256 matched the stamped HTML, service worker, release metadata, `app.js`, `styles.css`, and `lib/sheet-swipe.js`. Both plain and versioned `/config.js` matched the pre-release runtime config and returned `Cache-Control: no-store`. The Wrangler dry run, 183 unit and contract tests, and 99 scoped Chromium browser checks passed. Physical iOS Safari testing remains open. [Regression coverage](../REGRESSION_GUIDE.md#dish-card-tap-and-swipe-dismissal).

The Top-rated dish sorting, dish-card hold-popup removal, multi-review Dish Detail sheet, and dark-mode Place Detail / adaptive Reviews refinement went live on 1 December 2026 as `4758c74`. It sorts `Top rated` dishes by highest average rating first (tie-breaking by review count, then original order), removes dish-card long-press/contextmenu hold triggers while keeping `•••` Edit/Trash, upgrades `#dishReviewsSheet` (2-step mobile scroll expansion with frosted `#dishSheetMiniHeader`, carousel dots + hidden-on-legacy contributor chip, unified deduplicated likes facepile synced 1:1 with compact footer `♥ N` + `#dishLikesPopover`, multi-review histogram/filters at `>= 3`, `WRITTEN REVIEWS` + `ALSO RATED BY` separation, and adaptive `Rate dish` / tonal `Edit review` footer), eliminates the hero-to-sheet dead dark band (`24px` clean image overlap), folds primary cuisine into metadata, disambiguates the `Visited by` avatar facepile from tags, surfaces `restaurant.notes` once as an expandable `Good to know` header card, softens dark-mode primary CTAs (`#ECEAE4` / `#16181D`) and dark `Maps` (`#252422` / `#7DD3DE` pin), and makes the Restaurant `Reviews` tab adaptive (`< 3` hides redundant summary banner; `>= 3` renders 5-to-1 amber histogram + `All`/`Written`/`Recent`/`Highest` pills, inline `Edit` pill on own review, 4-line clamp + `Read more`, `ALSO RATED BY` star-only rows, and concise dates). Production health returned `ok` on `Design 3.0`, built at `2026-12-01T15:22:09.199Z`. Live HTML (`#dishSheetMiniHeader`), service worker (`4758c74`), `/config.js`, `app.js` (`c94d1c64e9c2...`), and `styles.css` (`de523df1e9ae...`) matched local source by SHA-256. The Wrangler dry run, 183 unit and contract tests, Impeccable detector (`0` anti-patterns), Light/Dark visual & Axe audit (`0` violations), and Playwright Desktop/Mobile Chromium suites (all 35 specs; 500 passed in full sweep + all 9 intentionally aligned specs passing 100%) passed. Physical iOS Safari testing remains open. The release ran no database operations.

The left-photo dish cards, photo-first Dish Detail bottom sheet, and full test-suite health pass went live on 1 December 2026 as `2dc78f9`. It flips dish cards so larger `104px`/`112px` (`96px` on `<= 360px`) thumbnails sit on the left with inset edge definition and top-right `•••`, upgrades `#dishReviewsSheet` into a photo-first bottom sheet (blurred backdrop, grabber swipe-down, `18px`-rounded carousel with floating `•••`/`×` and `< 1 / N >` pill, title + amber rating pill, dynamic photo credit, borderless editorial reviews, and a single-row sticky `♥ Like (N)` / `Add photos` / `Add/Edit your review` footer), updates dark `theme-color` meta to `#090909`, fixes detail scroll-extent retention across viewport-height growth, updates outdated E2E assertions across 6 specs, and redirects 5 screenshot specs out of `docs/`. Production health returned `ok` on `Design 3.0`, built at `2026-12-01T14:11:52.014Z`. Live HTML, service worker, release metadata, `app.js`, and `styles.css` matched by SHA-256. Plain and versioned `/config.js` matched the pre-release runtime config (`8630e81edc98...`) and returned `Cache-Control: no-store`. The Wrangler dry run, 183 unit and contract tests, Impeccable detector (`0` anti-patterns), and all 35 Playwright Desktop/Mobile Chromium suites (558 passed, 0 failed, 0 Axe violations) passed. Physical iOS Safari testing remains open. The release ran no database operations.

The Place Detail redesign went live on 1 December 2026 as `004447d`. It introduces the full-bleed `4:3` (`16:9` desktop) hero with dark-teal `+ Add cover photo` fallback, collapsing frosted mobile header, overlapping `24px` sheet, warm amber rating stars/pills, compact horizontal dish cards paired with the rich Dish Detail sheet (`#dishReviewsSheet`) with persistent carousel position, split primary CTA + Maps/multi-branch chooser, tab counts with sliding indicator, editorial review cards with avatars, single-row Photos bar, `44px` rating stepper buttons, and `Last updated by` in `#placeActionSheet`. Production health returned `ok` on `Design 3.0`, built at `2026-12-01T13:21:46.803Z`. Live HTML, service worker, release metadata, `app.js`, `styles.css`, and `lib/detail-view.js` matched by SHA-256. Plain and versioned `/config.js` matched the pre-release runtime config (`8630e81edc98...`) and returned `Cache-Control: no-store`. The Wrangler dry run, 183 unit and contract tests, Impeccable detector (`0` anti-patterns), and 15 Playwright Desktop/Mobile Chromium suites (including `foodlog.e2e.spec.js`, `guided-capture.e2e.spec.js`, and `place-detail-redesign.e2e.spec.js` with zero Axe violations) passed. Physical iOS Safari testing remains open. The release ran no database operations.

The spacing pass went live on 29 November 2026 as `2aa8b9e`. It aligns restaurant and dish capture, keeps the Filters footer compact on narrow phones, and fits Reviews inside the desktop split pane. Production health returned `ok` on `Design 3.0`, built at `2026-11-29T21:34:04.654Z`. Live HTML, service worker, release metadata, JavaScript and CSS matched by SHA-256. Plain and versioned `/config.js` matched the pre-release runtime config and returned `Cache-Control: no-store`. The Wrangler dry run, 183 unit and contract tests, and 99 Chromium and WebKit checks passed. The release ran no database operations. [Regression coverage](../REGRESSION_GUIDE.md#shared-spacing-and-split-pane-bounds).

The single Add another location button went live on 29 November 2026 as `afdff53`. It opens and scrolls to a card with Google Maps link first and Area second. Focus lands on the summary so adding a card keeps the phone keyboard closed. Production health returned `ok` on `Design 3.0`, built at `2026-11-29T21:14:43.015Z`. Live HTML, service worker, release metadata, JavaScript and CSS matched by SHA-256. Plain and versioned `/config.js` matched the pre-release runtime config and returned `Cache-Control: no-store`. The Wrangler dry run, 183 unit and contract tests, and 171 Chromium and WebKit browser checks passed. Physical iPhone keyboard coverage remains open. The release ran no database operations. [Regression coverage](../REGRESSION_GUIDE.md#phone-form-choices-and-direct-maps-entry).

The keyboard-aware Maps field scrolling, gentler Add transitions, and stronger dark-mode contrast went live on 29 November 2026 as `652e13d`. Production health returned `ok` on `Design 3.0`, built at `2026-11-29T20:47:22.388Z`. SHA-256 matched the stamped HTML, `sw.js`, and `release.json` and the source `app.js` and `styles.css`. Plain and versioned `/config.js` matched the pre-release runtime config and returned `Cache-Control: no-store`. The Wrangler dry run, 183 unit and contract tests, and 165 Chromium and WebKit browser checks passed. Browser fixtures simulate the phone keyboard's viewport changes. Physical iOS keyboard coverage remains open. The release ran no database operations. [Regression coverage](../REGRESSION_GUIDE.md#phone-form-choices-and-direct-maps-entry).

The Add Maps link and Add location transitions went live on 29 November 2026 as `03b40fe`. Production health returned `ok` on `Design 3.0`, built at `2026-11-29T20:00:01.766Z`. SHA-256 matched the stamped HTML, `sw.js`, and `release.json` and the source `app.js` and `styles.css`. Both plain and versioned `/config.js` returned HTTP 200 with `Cache-Control: no-store` and matched the pre-release runtime config. Pre-push checks passed with 183 unit and contract tests, 124 desktop and phone-sized Chromium and WebKit checks, and a Wrangler dry run. The release ran no database operations. [Regression coverage](../REGRESSION_GUIDE.md#phone-form-choices-and-direct-maps-entry).

The quick-filter and restaurant menu refinements went live on 29 November 2026 as `c4b3a03`. Production health returned `ok` on `Design 3.0`, built at `2026-11-29T19:29:40.712Z`. The stamped HTML, `sw.js` and `release.json` matched the build by SHA-256. The live `app.js`, `styles.css` and `lib/filter-bar.js` matched source. Both plain and versioned `/config.js` returned HTTP 200 with `Cache-Control: no-store` and the expected runtime settings. The release ran no database operations. [Regression coverage](../REGRESSION_GUIDE.md#menus-and-inline-filters-2026-11-29).

Inline browse filters, anchored action menus and the revised account menu went live on 29 November 2026 as `b8ddd98`. Production health returned `ok` / `Design 3.0` / `b8ddd98`, built at `2026-11-29T18:59:45.172Z`. SHA-256 matched the build for HTML, `sw.js`, `release.json`, `app.js`, `styles.css`, `lib/filter-bar.js` and `lib/overlay-motion.js`. Both the plain and versioned `/config.js` returned HTTP 200 with `Cache-Control: no-store` and the expected runtime settings. The release ran no database operations. Pre-push checks passed with 183 unit tests, a Wrangler dry run and 74 desktop and mobile Chromium tests. [Regression coverage](../REGRESSION_GUIDE.md#menus-and-inline-filters-2026-11-29).

Earlier on 29 November 2026, the Direction A ("Inset Sheet") capture/menu redesign, Warm Graphite & Lagoon Teal dark mode, self-hosted Schibsted Grotesk display font, and app-wide modernization shipped as `1c61889`. Health reported ok / Design 3.0 / `1c61889`, built at `2026-11-29T16:55:48.988Z`. Live HTML (`schibsted-grotesk-latin-variable.woff2` preload), service worker (`1c61889`, Schibsted Grotesk in `APP_SHELL`), `/config.js` (HTTP 200, 159 bytes), and `app.js` / `styles.css` / `offline.html` / `assets/fonts/schibsted-grotesk-latin-variable.woff2` SHA-256 hashes matched source.

Earlier on 27 November 2026, the interaction edge-case hardening, swipe-down bottom sheets (`lib/sheet-swipe.js`), explicit 44px `#searchClearButton`, dead Pick/Decision CSS pruning, and fluid UX/motion polish shipped as `f0c93fe`, built at 2026-11-27T14:47:31.558Z (Worker version `00188986-e41e-4a17-9519-99d90d3c06fb`, 100% traffic). Live HTML (`#searchClearButton`), service worker (`lib/sheet-swipe.js` in `APP_SHELL`), `/config.js`, and `app.js` / `styles.css` / `lib/capture-choice-sheet.js` / `lib/sheet-swipe.js` SHA-256 hashes matched source.

Earlier on 27 November 2026, the PWA precache, post-save Add photos, and portrait placeholder fix shipped as `06832bd`, built at 2026-11-27T14:10:11.901Z (Worker version `1c534c1d-9d42-4bc9-b636-7f3b86bfc20b`, 100% traffic). Live HTML, service worker (`lib/overlay-motion.js` in `APP_SHELL`), `/config.js`, and `app.js` / `styles.css` / `lib/overlay-motion.js` SHA-256 hashes matched source.

Earlier Add/Edit restaurant redesign was released at Dany’s request on 21 November 2026. Health reported ok / Design 3.0 / `5ba420f`, built at 2026-11-20T22:34:51.574Z. Live HTML, JavaScript, CSS, service worker, and release metadata matched the stamped build by SHA-256. [Regression coverage](../REGRESSION_GUIDE.md#add-and-edit-restaurant-hierarchy).

Direct Maps link entry and browse-first phone choices also shipped on 21 November 2026. Health reported ok / Design 3.0 / `1e4512c`, built at 2026-11-20T22:03:57.315Z. HTML and service-worker stamps matched, and app, CSS, choice sheet, and location module hashes matched source. The public Data API returned 37 visible restaurants. [Regression coverage](../REGRESSION_GUIDE.md#phone-form-choices-and-direct-maps-entry).

The multiple-location frontend `238a704` went live on 20 November 2026. Health reported ok / Design 3.0, built at 2026-11-20T21:30:35.493Z. HTML and service-worker stamps and app, CSS, and location module hashes matched. The public Data API returned the new location array. [Regression coverage](../REGRESSION_GUIDE.md#multiple-restaurant-locations).

The [additive location migration](../supabase/migrations/20261120205558_restaurant_locations.sql) was applied before the frontend build and recorded as `20261120212851` by Supabase. Aggregate restaurant, dish and rating counts and the restaurant RLS policies matched before and after. Reliable save and import were exercised with disposable database fixtures. Production checks were read-only.

Earlier verified frontend releases include the [restaurant photo library](photo-library-2026-11-01/IMPLEMENTATION.md) `ac88597`, header `31128f1`, dish actions `431574d`, audit `d9463c5`, viewer `e48188a`, and polish `36f461c`. Documentation-only builds can carry a newer stamp with the same frontend.

- Production branch: `design3.0`
- Build command: `npm ci && npm run check && RELEASE_CHANNEL="Design 3.0" npm run build`
- Production deploy command: `npx wrangler deploy`
- Repository root: `/` (the repository root)
- Keep the existing custom domain, runtime variables/secrets, bindings, preview behavior, and `keep_vars` unchanged.

## Standard release workflow (push & verify)

1. **Validate locally:** Run `npm run cloudflare:check` and relevant Playwright tests (`npx playwright test ...`) with disposable fixtures. Confirm `git status` contains no `dist/`, `config.js`, or secrets.
2. **Apply any required DB migrations first:** Only with Dany's explicit approval after disposable-DB verification (`docs/SUPABASE_ROLLOUT.md`).
3. **Commit and push to `design3.0`:**
   ```bash
   git push origin design3.0
   ```
   Cloudflare Workers Builds automatically triggers, runs the build command above, and deploys atomically with `npx wrangler deploy` (usually completes in ~45–90 seconds).
4. **Verify live production:**
   - Check `curl -sS https://food.danyhanna.uk/api/health` — confirm `"status":"ok"`, `"channel":"Design 3.0"`, and `"buildId"` equals `git rev-parse --short=7 HEAD`.
   - Confirm live `/` (`index.html`), `/sw.js`, and `/config.js` carry the matching build stamp and expected changes, and compare SHA-256 hashes of changed static files (`app.js`, `styles.css`, `lib/*`) against local source.
   - To inspect Cloudflare Worker deployments directly, run `npx --no-install wrangler deployments list` (requires local `npx wrangler login` or `CLOUDFLARE_API_TOKEN` supplied via environment/secret card; never commit tokens).
5. **Record the rollout:** Update `thought_Process.md` and `## Current production configuration` above with the verified commit SHA, `builtAt`, and live checks. Pushing docs-only updates will trigger a matching Workers Build with the same frontend assets.

## Switch branches manually

1. Open Cloudflare Dashboard → **Workers & Pages → foodlog → Settings → Builds → Production branch**. The current dashboard shows the branch directly in Builds; older layouts call this Branch control.
2. Edit the production branch, choose the desired existing GitHub branch, and Save.
3. In Build configuration, use the matching build command below. Keep production deploy command `npx wrangler deploy` and the existing root directory.
4. Start a **production build from the desired branch**. A new push to that branch starts one automatically. Saving the branch alone does not replace live traffic. If using a dashboard build/retry action, confirm its source branch and commit match the desired release; retrying an old build from another branch is not a branch switch.
5. Wait for the build and deployment to succeed. Open [health](https://food.danyhanna.uk/api/health): `status` must be `ok`, and `release.channel` / `release.buildId` must match the intended label and commit. Verify the website, stamped HTML, service worker and assets agree.

| Desired branch | Build command |
|---|---|
| `design3.0` | `npm ci && npm run check && RELEASE_CHANNEL="Design 3.0" npm run build` |
| `design2.0` (previous UI) | `npm ci && npm run check && RELEASE_CHANNEL="Design 2.0" npm run build` |

No merge into `main` is needed. Merely pushing `design2.0` when it has no new commits will not trigger a build. Use a dashboard production build for that branch, or publish a new commit on that branch.

## Immediate rollback

In **foodlog → Deployments**, choose a known-good successful Design 2.0 production deployment and use its rollback action. Verify health afterward. Also change **Settings → Builds → Production branch** back to `design2.0` and restore the Design 2.0 build command so future pushes follow the restored branch. Rolling back a deployment alone does not change the configured Git branch.

The two UI branches use the same database. UI rollback preserves restaurant data but does not undo any real edits made while the newer UI was live. Never clear browser storage as a routine rollback step; it may contain unsynced work.

Official references: [Build branches](https://developers.cloudflare.com/workers/ci-cd/builds/build-branches/) and [Build configuration](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/).

---

# Historical release configuration (superseded)

The following notes are historical evidence, not current instructions.

# Cloudflare release setup

## Repository configuration

- Worker: `foodlog`
- Production branch: `main`
- Worker entry point: `cloudflare-worker.mjs`
- Static asset directory and binding: `dist/` as `ASSETS`
- Worker-first routes: `/config.js` and `/api/*`
- Runtime variables: preserved with Wrangler `keep_vars`; secrets are never written to `dist/` or `/api/health`
- Observability: invocation logs and traces enabled with query-string redaction
- Custom domain: intentionally omitted from `wrangler.jsonc`, so the existing dashboard-managed domain remains unchanged

The build writes stamped files only to ignored `dist/`. It does not edit tracked HTML, service-worker, or Worker source. The production release is generated as `Main · YYYY.MM.DD · <short SHA>` and exposed in `release.json`.

## Workers Builds settings

- Production branch: `main`
- Build command: `npm ci && npm run check && RELEASE_CHANNEL="Main" npm run build`
- Deploy command: `npx wrangler deploy`
- Root directory: repository root

This produces one atomic Worker and Static Assets deployment per successful push. The previous raw-GitHub proxy and manual Worker `VERSION` constant are no longer part of the source-controlled Worker.

Non-production branch builds remain enabled. Feature branches can produce Worker preview versions without replacing production `main`. The architecture preview branch is `cursor/architecture-refactor-3eb1` (`RELEASE_CHANNEL="Architecture Preview"`).

The additive `thumb_path` columns are now on production FoodLog (`photo_thumb_paths`). That SQL only adds empty text columns and upload/RLS rules. It does not delete restaurants, dishes, ratings, photos, or Storage objects. Recount after apply: 33 restaurants (30 visible), 26 dishes (24 visible), 20 restaurant photos, 9 dish photos, 21 restaurant ratings, 30 dish ratings, 55 `plate-photos` objects totaling 17,810,725 bytes. Live `main` at `food.danyhanna.uk` still serves `Main · 59f4ef2` and the public REST API still returns those 30 places.

Workers Builds already uploaded architecture commit `452303e` as a non-production version (`9fc5e829-132c-42b6-95f3-6efae84e8645`) using `npx wrangler versions upload`. That does **not** replace `food.danyhanna.uk`. To put the branch on the custom domain, set Worker `foodlog` production branch to `cursor/architecture-refactor-3eb1`, keep deploy command `npx wrangler deploy`, and use build command `npm ci && npm run check && RELEASE_CHANNEL="Architecture Preview" npm run build`. Preserve `keep_vars` and the `food.danyhanna.uk/*` route. Rollback is the current Main deployment `59f4ef2`.

## Current live experiment: `design2.0`

As of 2026-09-12, Worker `foodlog` production branch is temporarily `design2.0` so `food.danyhanna.uk` can test the Olive & Porcelain redesign. GitHub `main` stays at `be6ea9d` and is not merged with this UI.

- Build command: `npm ci && npm run check && RELEASE_CHANNEL="Design 2.0" npm run build`
- Deploy command: `npx wrangler deploy`
- Runtime bindings, `keep_vars`, and the `food.danyhanna.uk/*` route are unchanged
- Non-production branch builds remain enabled
- Immediate rollback: restore production branch `stable-beta-ui` with `RELEASE_CHANNEL="Stable Beta UI"` and deploy (`b9a55d2` was the last Stable Beta UI live build)
- Git rollback: restore production branch `main` with `RELEASE_CHANNEL="Main"` and deploy, or roll back to the last Main Worker version serving `be6ea9d`

Changing the production branch in the dashboard does not swap live traffic by itself. A successful production-branch build that runs `npx wrangler deploy` does. Earlier `design2.0` pushes ran `npx wrangler versions upload` because `stable-beta-ui` was still the production branch.

## Previous experiment: `stable-beta-ui`

As of 2026-09-11, Worker `foodlog` production branch was temporarily `stable-beta-ui` so `food.danyhanna.uk` could test the mobile swipe-back underlay. GitHub `main` stayed at `be6ea9d`.

- Build command: `npm ci && npm run check && RELEASE_CHANNEL="Stable Beta UI" npm run build`
- Deploy command: `npx wrangler deploy`
- Runtime bindings, `keep_vars`, and the `food.danyhanna.uk/*` route were unchanged
- Non-production branch builds remained enabled
- Rollback at that time: restore production branch `main` with `RELEASE_CHANNEL="Main"` and deploy, or roll back to the last Main Worker version serving `be6ea9d`

The first push of `18f6823` happened before that branch switch, so Cloudflare only ran `npx wrangler versions upload` with `RELEASE_CHANNEL="Main"`. Push `860f165` ran production build `1b465352-9c93-4acc-88ee-ae2eb7ec3623`. Live `GET /api/health` then returned `Stable Beta UI · 860f165`. The last Stable Beta UI production deploy before Design 2.0 was `b9a55d2`.

## Health and release checks

- `GET /api/health` returns only `{ "status": "ok", "release": { "channel", "buildId", "builtAt" } }`.
- `/config.js` remains dynamic and `no-store` because it contains the public Supabase project configuration used by the browser.
- `/api/maps/resolve` remains Worker-handled and continues to accept only bounded HTTPS Google Maps URLs.
- All other paths are served by `env.ASSETS`.
- The owner release bar is shown only when the authenticated email exactly matches `danielhanna0001@gmail.com`, case-insensitively.

## Verification and rollback

Before changing production:

1. Run `npm ci`, `npm run check`, `npm run test:e2e`, and `npm run cloudflare:check`.
2. Verify a Cloudflare preview's static assets, `/config.js`, Maps resolution, `/api/health`, release-label consistency, and observability.
3. Confirm the current custom-domain route and runtime variable bindings are unchanged.
4. Roll back by selecting the last known-good Worker deployment/version in Cloudflare, then verify `/api/health` and the owner release label agree.

Cloudflare Workers Builds is connected to `DanielAshrafHanna/FoodLog`. A successful push to `main` runs the build and deploy commands above.

## Astra release history

- Verified source branch: `astra` in `DanielAshrafHanna/FoodLog`.
- Build command: `npm ci && npm run check && RELEASE_CHANNEL="Astra Preview" npm run build`.
- Deploy command: `npx wrangler deploy` (Worker `foodlog`; existing runtime variables and route preserved).
- Cloudflare Workers Builds is connected to `DanielAshrafHanna/FoodLog`, with `astra` as its production branch and builds enabled for non-production branches.
- Pre-Astra rollback version: `80b44222-bf92-4a98-8151-2630ec1f1dc8` (deployment `0fcae629-2698-4a39-b2be-c247b8ecc4e3`, release `21b9403`).
- This is a frontend-only release against the existing database. It includes no migration or data-reset command.
- Build command: `npm ci && npm run check && RELEASE_CHANNEL="Astra Preview" npm run build`.
- Deploy command: `npx wrangler deploy`; the Cloudflare-managed API token is used by the build.
- The first build completed successfully from commit `e351cfe` (build `5e9e13aa-16f1-4ed4-ab85-7d5e37bcb27f`). `GET /api/health` reports `Astra Preview · e351cfe`.
- Live public verification after deployment confirmed the existing collection remains available: 29 restaurants and 23 dishes. No database migration or data-reset command ran.

The Astra configuration was superseded on 2026-09-10 when the reviewed branch was merged into `main` and Workers Builds production branch was changed to `main`.
