# FoodLog project memory

Updated 2026-12-30. Savour (Design 4.1) is live from branch `design3.0` at `fa322ee`. The branch name and the "Design 3.0" health label are only deployment settings.

## How to read this file

Every entry is one of two kinds. Treat them differently.

- **Guarantee.** Protects data, access, privacy, navigation or reliability. Keep it. Changing one needs Dany's explicit approval.
- **Design default.** The current look, layout, motion or wording. Change it freely when a design request calls for it, then update the entry. It is a starting point, never a reason to refuse or water down a redesign.

If an entry has no label, or an old document disagrees, data and access statements are guarantees and appearance statements are defaults. Archives are history, not rules: [through 2026-12-22](docs/history/thought_Process-through-2026-12-22.md), [through 2026-10-13](docs/history/thought_Process-through-2026-10-13.md).

Keep this file under 200 lines and 20 KB. Record what is true now and why. Test counts, hashes and release evidence belong in [release notes](docs/CLOUDFLARE_RELEASES.md).

## Purpose

FoodLog is Dany and friends' food journal. Anyone can browse; approved people edit. It should feel appetising, calm and certain, and the first thing people notice is the food.

## Guarantees

### Platform and releases

- **BASE-01 Stack.** Vanilla HTML, CSS and JS with Supabase and a Cloudflare Worker. Profiling in December 2026 showed a framework or Wasm rewrite would add weight without fixing a real problem. Prefer small `lib/*.js` modules.
- **BASE-02 Releases.** Production deploys from `design3.0` through Workers Builds. Check first, get approval, then verify live. [Runbook](docs/CLOUDFLARE_RELEASES.md).
- **BASE-03 Compatibility.** Keep `plate-log-*` storage keys, internal `wantgo`/`been` values, record IDs, URLs and legacy photo or name data. Visible labels can change; stored identities cannot. Old `?view=pick` links open Places.

### Access and content

- **DATA-01 Sign-in is not approval.** Guests and waiting accounts browse. Approval gates edits and RLS enforces it. Cached state never grants permission. Google and email sign-in both stay available, and a privacy link stays on the home page for Google verification. Where they sit is a design default.
- **DATA-02 Descriptions and opinions stay separate.** Authored reviews need a rating. Editing one kind of content preserves the others and other people's reviews. Drafts belong to one account and one parent.
- **DATA-03 Deletion is recoverable.** Trash keeps originals, relationships and files. Own-review Undo lasts ten seconds and pauses while focused. Offline deletion of cloud reviews is blocked. Unknown storage files are not garbage.
- **DATA-04 Retry without loss or duplicates.** Operations use stable IDs and receipts. Public cache, Saved, pending changes and drafts are separate per editor. Never confirm a save before it persists, and keep failed forms open.
- **DATA-07 Production data stays on known addresses.** The app blocks the production database unless the page origin exactly matches `PRODUCTION_DATA_ORIGINS` in `app.js`. It holds only the live site. A side-by-side preview needs Dany's approval, its full address added there, and removal after release; edits on it are real.
- **DATA-05 Imports are deliberate.** Preview, duplicate review, explicit destination, safe merge.
- **DATA-06 Never guess identities.** Likes belong to accounts; typed names stay Earlier likes. Preserve historical visit names exactly. Saved is private.

### Navigation and gestures

- **NAV-02 Return context.** Opening a place pushes history; filters and Dine in / Order in replace it. Back, Forward and shared links restore row, focus, scroll and carousel position. OAuth callbacks bypass browse URL rewriting. A stalled map asset must release the loading state and allow retry or a return to the list.
- **NAV-03 The phone drawer is interruptible.** Transform and opacity only, with a live covered feed and swipe-back. A committed close ignores new grabs so the next tap lands on the feed. The left 24px always belongs to Back, even over an own review.
- **NAV-04 Reuse nodes.** Keyed reconciliation keeps images, focus and gestures alive through background updates. New containers that hold images must be listed in `lib/detail-view.js`.
- **NAV-05 No background shuffling.** Remote changes keep surviving order; Update order accepts the new one. Never hide fresh data.
- **NAV-07 WebKit scrolling.** Phone restaurant rows keep `content-visibility: visible` because hidden content caused blank rows. Only later photo dishes defer rendering, with minimum height reserved and deep scrolling tested.
- **NAV-08 Accessible zoom.** Dany approved replacing the old pinch-zoom lock on 2026-12-28. Keep `index.html` viewport pinch-zoomable (no `user-scalable=no` or `maximum-scale=1`, no global non-passive `touchstart`/`touchmove`/`wheel` lock) and rely on `touch-action: manipulation` on interactive controls so accidental double-tap zoom stays prevented while satisfying WCAG 1.4.4.
- **NAV-09 Taps are never swallowed.** Suppress only the click that follows a hold or swipe, and expire that suppression quickly.
- **NAV-10 Stable startup.** Loading states share the final geometry. Editor controls stay disabled until approval resolves.

### Forms, catalog and photos

- **FORM-01 Add restaurant.** Only the name is required. Name and Maps link are separate fields; Dany rejected merging them. No keyboard on open. Drafts and a sticky Save stay. Saving opens the new place on Dishes.
- **FORM-02 Optional answers.** Changing Visited to Not visited keeps hidden answers and asks before saving them. Price codes stay `$` to `$$$$`; the EGP bands are 0-450, 450-1,200, 1,200-2,000 and 2,000+.
- **FORM-03 Maps links.** Full links save directly. Short links expand in the background and never block Save.
- **FORM-04 Duplicates warn.** Suggestions never merge or delete anything.
- **FORM-05 Catalog identity.** New locations and cuisines need explicit creation. Renames keep IDs and aliases.
- **FORM-06 Playlists.** Membership is an array, so commas are safe. Rename, Trash and Restore keep members.
- **FORM-08 Several locations.** Branches share one journal. The first location stays in the legacy fields.
- **PHOTO-01 Upload recovery.** Selected files persist before upload and restore only to the matching form.
- **PHOTO-03 Small copies.** 480px copies support originals. Main-photo choice updates every surface. No paid transforms.
- **UI-10 and UI-11 Data.** Dish verdicts are `must_order`, `solid` or `skip`. Each place has one home section, Dine in or Order in. An order is never invented from a visit.

### Quality floor

Text contrast of 4.5:1, 44px touch targets, visible focus, keyboard paths, reduced motion, light and dark themes, no sideways page scroll from 320px. Performance limits are listed in [AGENTS.md](AGENTS.md).

## Design defaults

Current look: [DESIGN.md](DESIGN.md). All of these can change with a design request.

- **D4-01 Food first (2026-12-22, Dany approved relaxing NAV-01, NAV-06, UI-03, UI-04, UI-05, UI-07, UI-12, UI-13 and sign-in placement).** The earlier interface was polished but gave controls more attention than food: a guest saw 357px of controls before a photo on a 664px phone, and all 41 cards looked alike.
- **D4-02 Mixed feed.** `orderForMixedFeed()` and `mixedLayout()` in `lib/render-list.js` promote the first photo-bearing place into the lead slot in Grid view when the newest entry has no photo, then alternate one pair with one wide photo when available (keeping every other place in order and never leaving a hole). Names lead smaller scores consistently across lead, wide, and pair cards; pair tiles and Normal rows use 480px thumbnails so high-DPR phones avoid full-res downloads, while the lead photo loads eagerly with `fetchpriority="high"`. Photo cards use smooth monotonic scrims (no mid-card dark band) and share the dark-mode `1px` inner rim with cover tiles. Browse cards omit internal `Needs details` badges (which remain in Filters). Truncated card quotes stay upright with a `2px` warm amber left bar and clamp only the quote text so friend attribution stays visible underneath. Phone Grid uses 10px outside gutters and 8px gaps; paired phone cards keep the first location or order channel when available, show `Not visited`/`Not ordered` only when the entire visible metadata line is empty, and leave full facts to the place page. Places without a photo become quiet stoneware cover tiles in the same grid: muted obsidian/espresso/slate tones (`coverTone()`) with subtle top-right studio sheen and a delicate hairline golden kintsugi S-curve echoing the Savour emblem. Dishes without photos stay as rows. Uniform search cards show the first matching dish in place of the quote, and the dish picker shows the restaurant name with amber match highlights. Desktop Grid uses a two-by-two lead. Split keeps list rows with `44px` hit targets on cover camera and bookmark controls.
- **D4-03 Friends' words.** `featuredReview()` picks the newest readable note for wide cards and the place page.
- **D4-04 Place page.** Name, score and facts sit on the photo, with space for wrapped names below the controls, parallax confined to the photo and an opaque scrolled nav bar that reveals the place title on both phone and desktop. Then an upright featured quote with a `2px` warm amber left bar, who visited, Maps, a warm inset Good to know note and tabs. Dishes use the same mixed layout with photo cards that grow for long names, quiet menu circles and teal utensil tiles for no-photo dishes; Reviews and Dish Detail use borderless inset cards with warm tonal avatars. Reviews opens first when a place has reviews and no dishes; a chosen tab is kept unless a dish search needs to reveal its match. Photos show the full dish name below each square image. The shared action floats at the lower right with a 44px target. On phones, scrolling down reduces it to its icon. Scrolling up, keyboard focus, reduced motion and the end of the list keep the label visible. The last item scrolls clear. If a deep scroll would hide the entire next list, show its start below the sticky tabs. Returning directly restores the previous position unless the user scrolled back to the hero.
- **D4-05 Phone controls.** Below a 60px header with a calm tonal account avatar, the active section has a sliding underline beside Sort (keeping the Sort label visible alongside compact filtered counts from 360px up); Grid / Normal view (`plate-log-mobile-layout-v1`) lives inside the Account menu (with high-contrast dark active segments and a separated danger-tinted Sign out) and Settings & sync. Popovers (`#filterChoiceMenu`, `#accountMenu`) swallow outside-dismiss clicks so taps never pass through to underlying cards. Visit status and playlists share a 44px rail with teal selections and a stack icon before playlists. Both choices also appear in Filters on all screens. Reset clears both in Filters and in empty results. The summary reset retains the playlist. Switching sections, searching or applying changed sheet filters starts phone results at the top. Fades mark hidden chips and clear both sticky actions.
- **D4-10 Phone dock.** Feed and Saved sit inside a floating rounded-pill navigation bar (solid opaque elevated surface with hairline border, no `backdrop-filter`, over a subtle bottom edge fade) paired beside a matching `52px` rounded-pill Add action. Feed and Saved use higher-separation tonal teal sliding selection (`700` vs `500` weight, CSS-filled active icons with synced `18px` mirror SVGs) and a plain muted tabular Saved counter with an accessible `"Saved, N places"` label, while Add carries the primary fill (circular icon alone below 360px). Toasts float above the pill on a quiet inverted surface with inline Undo on Saved removal. Switching tabs restores scroll for the same filters and layout. View feed does the same from empty Saved. When a search misses in Saved but matches in Feed, offer those results with the search and filters intact. The dock returns when Android dismisses the search keyboard (clearing the focus ring visually), and tapping search clear `×` does not reopen a closed phone keyboard.
- **D4-06 Guest entry.** Phones show one slim line with Sign in, which opens both methods. Desktop keeps both buttons in one line.
- **D4-07 Motion.** Selectors glide without bounce. Section underline (`translate3d` + `scaleX`), dock indicator, directional peer-feed transitions (`animateFeedTransition`), and floating action use transform-only updates. Elastic motion (likes, bookmarks, count bumps, chips, `#detailFab` morphs) compiles spring physics into CSS `linear()` via `lib/micro-motion.js` for GPU WAAPI. Opening photos scale evenly with corner-radius interpolation alongside `.detail-sheet` entrance; Place heroes use CSS Scroll-Driven parallax with `--d4-hero-scroll` fallback; collapsed accordions use `content-visibility: hidden`; boot skeletons match lead + pair geometry; and `lib/haptics.js` adds restrained cross-platform touch haptics (Android `navigator.vibrate()` + transient dialog-aware iOS 17.4+ switch tick, silent on mouse/keyboard/reduced motion, controlled via Settings & sync `plate-log-haptics-v1`).
- **D4-08 Layered CSS.** The build puts `styles.css` in `@layer legacy` and appends `design4.css` unlayered. New rules win at any specificity. This replaces years of selector stacking.
- **D4-09 Hybrid editor, sheets & full-surface consistency.** Modals, filter sheets, Dish Detail, Reviews, Mobile Normal cards, and Desktop Split rows share borderless inset cards, soft filled inputs, frosted photo controls, and primary form actions (deep ceramic teal `#103F47` in Light mode, burnished Kintsugi gold `#E5B259` with `#17140F` ink in Dark mode, paired with deep ceramic teal `#1B363C` selections). Dark surfaces use neutral graphite with warm text. Empty tabs share one layout. Home and restaurant add controls share a softer ceramic teal surface with selected dish, review and photo filters. Desktop Grid uses a soft-filled search pill and quiet borderless filter/playlist triggers. Add/Edit Restaurant manages photos solely on its top Live Cover (`data-cover` stoneware tone or chosen photo + `Camera | Gallery` + frosted `Remove` + compact top filmstrip for 2+ photos, with no bottom duplicate in More details) while keeping Name and Maps link separate (`FORM-01`); Add/Edit Dish also leads with a Live Cover card.
- **Brand & identity (2026-12-30).** Visible app name is **Savour** paired with the Kintsugi S-curve stoneware plate (`assets/savour-kintsugi-plate.webp` transparent header emblem + `icons/savour-kintsugi-*.png` full-bleed `#141513` app icons and safe-zone maskables) and `Schibsted Grotesk` wordmark; internal `plate-log-*` storage keys, Worker name, and URLs stay unchanged (`BASE-03`).
- **Kept from Design 3.** Warm porcelain and graphite, deep teal, amber ratings, Schibsted Grotesk and Atkinson Hyperlegible Next, bottom sheets, anchored menus, the photo viewer and the Dish Detail sheet.

## Removed on purpose

Ask before bringing these back, because Dany removed them as product choices: Pick our next place and group voting, the visit recap, phone Map, the post-save "What next?" screen, dish long-press, the Maps link preview card.

## Open risks

- **RISK-01 Playlists.** Simultaneous creation of the same cloud playlist name is not atomic. Restaurant exports omit empty playlists.
- **RISK-02 Review concurrency.** Draft checks are not database locks.
- **RISK-03 Devices.** The feed, Filters and place view had a physical Android Chrome check with local fixtures. Physical iPhone checks remain open.
- **RISK-04 Advisor findings.** Public counts and owner-guarded catalog functions are deliberate. Leaked-password protection was last recorded as off.
- **RISK-07 Shared devices.** Per-editor separation does not encrypt browser storage.
- **RISK-08 Photo quality.** Large photos make weak covers obvious. On 2026-12-22 the first live card was a portrait, and Hailong's cover had a brown bar that appears to be part of the file. Choosing covers is Dany's call.
- **RISK-09 Map coverage.** Only 3 of 42 live places had coordinates in their link; 19 had short links. Filling them in changes production data and needs approval.
- **RISK-10 Legacy CSS.** `styles.css` is down to ~14,946 lines after Pass 1 (`850` lines), Pass 2 (`690` lines), and Pass 3 (`4,387` lines / `66.7 KB` source, `-34.2 KB` minified `dist/styles.css`: `38` dead rules, `44` dead branches, `1,035` shadowed declarations, `108` shadowed rules, `45` unused CSS vars), with further legacy-vs-Design-4 consolidation still available in future tested passes.

## Recent history

- **Design default + cleanup · 2026-12-30 Cross-platform Apple-style haptics & CSS Pass 3 live (`fa322ee`, incl. `0603c1b`).** Added `lib/haptics.js` (Android `navigator.vibrate()` + guarded iOS 17.4+ switch tick, silent on mouse/keyboard/reduced motion) with a Settings & sync toggle (`plate-log-haptics-v1`), alongside `4,387` pruned lines from `styles.css`. See [release record](docs/CLOUDFLARE_RELEASES.md).
- **Design default + fix · 2026-12-30 Mobile rail spacing/swipe fix & GPU micro-interactions live (`b5accef`, incl. `f239715` & `618af67`).** Balanced `Dine in` underline-to-rail spacing (`4px → 15px`), restored horizontal touch swipe on `#browseRail`/`#visitFilter` (`touch-action: pan-x pan-y`, `overflow-y: hidden`, removed `.playlist-chip::after` overhang), and added directional rolling `Saved` counter, fanned hero photo stack (`>=2` photos), and GPU `scaleX` upload progress bar. See [release record](docs/CLOUDFLARE_RELEASES.md).
- **Design default · 2026-12-30 Savour rebrand, Kintsugi covers & Gold Dark CTAs live (`32f23a9`, incl. `1421a0d` & `ec4f2a3`).** Rebranded to **Savour** with tactile Kintsugi stoneware icons/header, quiet stoneware + hairline kintsugi no-photo covers, and `#E5B259` Dark CTAs with ceramic teal nav. See [release record](docs/CLOUDFLARE_RELEASES.md).
- **Design default · 2026-12-29 Dark Android PWA chrome & adaptive pre-paint theme-color live (`a148ef2`).** Set `manifest.json` `background_color`/`theme_color` to `#141513` and added `(prefers-color-scheme: dark/light)` initial `theme-color` tags in `index.html`. See [release record](docs/CLOUDFLARE_RELEASES.md).
- **Design default + perf · 2026-12-29 Native GPU motion, fast paths & CSS Pass 2 live (`b9f4474`, incl. `e014386`).** WAAPI `linear()` springs, GPU Scroll-Driven hero parallax, directional feed transitions, `detailOnly` render path, collapsed accordion `content-visibility: hidden`, and 690 lines pruned from `styles.css`. See [release record](docs/CLOUDFLARE_RELEASES.md).
- **Design default · 2026-12-29 Dock hierarchy, scrims, covers, quotes & Split targets live (`a8dfd0e`).** Plain muted `Saved` counter (`"Saved, N places"`), stronger dock selection with filled active icons, smoother scrims, `2px` amber quote bars, `44px` Split hit targets, and transform-only section underline. See [release record](docs/CLOUDFLARE_RELEASES.md).
- **Design default · 2026-12-29 Floating rounded-pill mobile navigation bar live (`2372a32`).** Replaced the edge-to-edge phone dock with a `52px` floating opaque pill (`Feed | Saved`) beside a matching `52px` primary `+ Add` pill over a subtle bottom fade. See [release record](docs/CLOUDFLARE_RELEASES.md).
- **Guarantee + cleanup · 2026-12-28 Accessible zoom & dead CSS Pass 1 live (`0a56d2c`).** Replaced `NAV-08` pinch-zoom lock (`user-scalable=no` + `lib/page-zoom.js`) with `touch-action: manipulation` for WCAG 1.4.4, and pruned 158 dead legacy rules (`850` lines) from `styles.css`. See the [release record](docs/CLOUDFLARE_RELEASES.md).
- **Design default · 2026-12-28 Pixel 5 critique P0–P2 polish live (`f94a31e`).** Photo lead promotion, dynamic `theme-color`, popover click-through guard, review `•••` moderation, inverted toasts with Saved Undo, 480px pair thumbnails + eager LCP lead, and Filters/editor/Place header polish. See [release record](docs/CLOUDFLARE_RELEASES.md).
- **Design default · 2026-12-28 Search picker, captions & map retry live (`d6f3513`).** Compact dish search picker, wrapping photo captions, 320px Normal contrast/wrapping, Saved search recovery and stalled map asset retry. See the [release record](docs/CLOUDFLARE_RELEASES.md).
