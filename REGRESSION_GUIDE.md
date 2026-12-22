# Plate Log — Regression Guide

Read this **before changing** `app.js` auth logic, `sw.js`, or OAuth-related boot code. It records bugs that were fixed, why they broke, and what not to reintroduce.

**Maintainers:** update this file whenever you fix a production bug or change auth/SW/deploy behavior. Cursor is configured (`.cursor/rules/regression-guide.mdc`) to read and update this guide in those sessions.

**Architecture overview:** [`HOW_IT_WORKS.md`](HOW_IT_WORKS.md)

**Current production deploy:** see docs/CLOUDFLARE_RELEASES.md for the configured Git integration and automatic release metadata. Verify the live stamped assets and health response after a release.

**Restaurant prices and visits (2026-10-04):** `tests/restaurant-preferences.e2e.spec.js` covers all four EGP-per-person bands, legacy tier persistence/filter URLs, verbatim historical visit names, older draft recovery, automatic attribution for Visited without a review/dish, keyboard selection, and 320px light/dark accessibility. Keep the legacy price codes and `visited[]` data intact; do not parse saved names by commas when editing. The manual people picker is intentionally removed.

---

**Dish image continuity (2026-11-03):** `tests/restaurant-image-continuity.e2e.spec.js` guards loaded image/card/track identity, decode readiness, focused image controls and carousel position through the first fresh-review update, in both themes on a phone layout. Real photo removal still updates the carousel/viewer. Unit coverage in `navigation-stability.test.js` also verifies permission attributes update without recreating media. [Root cause/evidence](plans/restaurant-image-flicker-2026-11-03/IMPLEMENTATION.md).

**Navigation performance (2026-11-03):** `tests/render-performance.e2e.spec.js` guards batched carousel restore, unchanged-vs-real catalog updates, and zoom/pan reclamping on resize. Keep NAV-03/04/07/09/10: cached swipe width must update on resize; carousel restoration preserves fractional offsets and controls; real lookup changes repaint and deliberate map filters refit even when matching IDs are unchanged. `tests/gallery-behavior.test.js` checks no repeated viewport reads/zoom-chrome writes during pan. [Evidence/limits](plans/render-motion-audit-2026-11-03/IMPLEMENTATION.md).

**Startup, style, render & SW guardrails (2026-12-08):** `tests/performance-guardrails.test.js` (runs in `npm run check` and every Cloudflare Workers Build) enforces all four `ba64a2d` optimization waves: `build.mjs` `esbuild` bundling + referenced-only `RUNTIME_ASSETS`, cache-first `BUILD_ID`-stamped SW assets (excluding `/config.js` and OAuth), zero root `html:has()`/`body:has()` selectors in `styles.css` + card `contain: layout style`, and fast O(1) lookups/fuzzy matching/fingerprinting at 500 places. `tests/render-performance.e2e.spec.js` also verifies Wave 4 non-OAuth public collection prefetch overlaps ahead of slow `getSession()`.

**Swipe-back first-tap & gesture continuity (2026-12-08):** `tests/restaurant-taps.e2e.spec.js` and `tests/sheet-swipe.test.js` guard against swallowed first taps after swipe-back or native Back: `html.is-detail-closing .detail-panel` must keep `pointer-events: none` and `startDetailSwipe()` must guard `detailCloseCommitted`; post-close no-click tap rescue extends `450ms` past close settle and ignores 1-frame programmatic `restoreBrowsePosition()` scrolls; `sectionSwipe` and `lib/sheet-swipe.js` auto-expire click suppression; `closeMobileDetail()` sets `detailCloseCommitted` before `history.back()` (`history.length > 1`).

**Browse hierarchy (2026-11-03):** `tests/browse-controls.e2e.spec.js` checks 320/390/1024/1440px, light/dark, readable 44px controls, a single 44px horizontally scrolling feedback strip, anchored result count, keyboard reveal/recovery and independent playlist/Bookmark behavior. `startup-stability` guards equal toolbar height before/after application boot; existing playlist, navigation, cold-filter and Update order suites retain their behavioral coverage. Keep the strip height and result-list top unchanged across filter and pending-order updates. Preserve all capabilities and existing reset/URL meanings; [spacing follow-up](docs/browse-spacing-2026-11-03/IMPLEMENTATION.md). [Design evidence](docs/browse-controls-2026-11-03/IMPLEMENTATION.md).

## Pre-ship checklist (auth / PWA)

- [ ] `readAuthCallbackFromUrl()` returns an error **only** when `error` or `error_description` is in the URL — **not** when only `?code=` is present (success redirect).
- [ ] OAuth `code` stays in the URL until `getSession()` runs; strip params **after** session exchange.
- [ ] Do **not** `await` Supabase auth calls inside `onAuthStateChange` (use `setTimeout(..., 0)`); boot calls `getSession()` once.
- [ ] Service worker **does not** intercept OAuth return navigations (query **or** hash: `code`, `error`, `access_token`).
- [ ] `sw.js` matches `url.pathname.endsWith("/config.js")` — never put `?v=` in a pathname check (build must not stamp `config.js` inside `sw.js`).
- [ ] `getAuthRedirectUrl()` returns `window.location.origin` (not a hardcoded URL that can mismatch the live site).
- [ ] Supabase Dashboard: **Allow new users to sign up** enabled (otherwise `#error=signup_disabled`).
- [ ] After an authorized release, verify Cloudflare serves the feature commit through automatic release metadata, stamped assets, and `/api/health`. The current build produces `dist/`; do not manually bump a Worker VERSION or commit generated dist assets. See docs/CLOUDFLARE_RELEASES.md.

---

## Stable git tags (rollback)

| Tag | Use when |
|-----|----------|
| `stable-1.0` | Last known-good before major UI polish |
| `stable-2.0` | Auth/PWA/mobile fixes after 1.0 regressions |
| `stable-3.0` | Editor admin, pending approvals (early OAuth work; auth still evolved after this tag) |
| `stable-3.1` | OAuth PKCE + pending sync + collapsible Sync + regression guide |
| `stable-3.2` | Map view, location/cuisine lookups, richer client search |

**Known-good auth + pending flow (May 2026):** `main` at or after `7781ab7` / `0e5cd13` (OAuth `?code=` fix). For Worker `VERSION`, use the short hash of the commit that contains the **feature** (HTML/JS/CSS), not only an old tag.

```powershell
git log --oneline -15
git show stable-3.0
git switch -c restore-<name> <tag-or-commit>
```

---

## Auth & OAuth

### 1. Success `?code=` shown as “Sign-in failed” (critical)

| | |
|--|--|
| **Commits** | `7781ab7`, deploy `0e5cd13` |
| **Symptom** | Approved and new users see **Sign-in failed** right after Google; session never starts |
| **Cause** | `readAuthCallbackFromUrl()` treated *any* auth URL (including `?code=...`) as failure and boot exited before `getSession()` |
| **Fix** | Return an error only when `error` or `error_description` is present |
| **Do not regress** | `if (code \|\| error) return { error: "failed" }` — **code means success** |

### 2. OAuth code removed before PKCE exchange

| | |
|--|--|
| **Commits** | `28386f1` |
| **Symptom** | Google redirect returns but user stays logged out |
| **Cause** | `stripAuthParamsFromUrl()` ran in `boot()` **before** `exchangeCodeForSession` / `getSession()` |
| **Fix** | Exchange session first, then strip `code` / hash from URL |
| **Do not regress** | Cleaning `?code=` from the URL at the start of `boot()` |

### 3. `onAuthStateChange` + `getSession` deadlock / slow sign-in

| | |
|--|--|
| **Commits** | `58b7670`, `862d8f2` |
| **Symptom** | Stuck on “Finishing Google sign-in…” for a long time or forever |
| **Cause** | `await` inside `onAuthStateChange` while boot also `await`s `getSession()` |
| **Fix** | Defer auth listener work with `setTimeout`; single boot path; don’t await full `loadRemoteData()` before showing signed-in state |
| **Do not regress** | `async (event, session) => { await refreshAccess(); await getSession(); }` on the listener |

### 4. Double PKCE code exchange

| | |
|--|--|
| **Commits** | `7781ab7` (removed fallback) |
| **Symptom** | Intermittent “invalid grant” / code already used |
| **Cause** | `getSession()` (with `detectSessionInUrl`) exchanged the code, then `exchangeCodeForSession(code)` ran again |
| **Fix** | On `?code=`, use **only** `getSession()` once; no second manual exchange |
| **Do not regress** | Calling both `getSession()` and `exchangeCodeForSession()` for the same redirect |

### 5. OAuth errors only in URL hash (`#error=...`)

| | |
|--|--|
| **Commits** | `f5e2611` |
| **Symptom** | `signup_disabled` stuck in address bar; generic failure message |
| **Cause** | Parser only read `window.location.search`, not `location.hash` |
| **Fix** | `authParamsFromUrl()` reads query **and** hash; strip hash errors after handling |
| **Do not regress** | Only checking `searchParams` for OAuth callback |

### 6. Supabase sign-ups disabled

| | |
|--|--|
| **Symptom** | `#error=access_denied&error_code=signup_disabled` |
| **Cause** | Dashboard: “Allow new users to sign up” off — first Google login is a sign-up |
| **Fix** | Enable sign-ups in Supabase; edit access still gated by `approved_users` |
| **Do not regress** | Assuming OAuth login does not create `auth.users` rows |

### 7. Hardcoded production redirect URL

| | |
|--|--|
| **Commits** | `82bf764` area |
| **Symptom** | OAuth works on one host only or fails locally |
| **Cause** | `redirectTo` pointed at fixed `https://food.danyhanna.uk` while app ran elsewhere |
| **Fix** | `getAuthRedirectUrl()` → `window.location.origin` |
| **Do not regress** | Hardcoding redirect URL unless Worker and Supabase URLs are updated together |

---

## Production deploy (Historical — superseded by Workers Builds / `dist/`)

> **Note:** The manual raw-GitHub proxy + Worker `VERSION` process below is preserved as historical context for older regressions (§8–§10). Current production deploys atomically via Cloudflare Workers Builds from `design3.0` (`dist/` + `env.ASSETS`). Follow [`docs/CLOUDFLARE_RELEASES.md`](docs/CLOUDFLARE_RELEASES.md) for current releases and rollbacks.

Production previously used **two separate systems**. Pushing to GitHub updated the source of truth; the **Cloudflare Worker** proxied files from GitHub raw until `VERSION` was bumped manually.

```mermaid
flowchart LR
  GitPush[git push branch] --> GitHub[GitHub raw files]
  GitHub -->|"fetch path?v=VERSION"| Worker[Worker foodlog]
  Worker --> Browser[food.danyhanna.uk]
  Worker --> Config["/config.js from secrets"]
```

### What each layer does

| Layer | What updates on `git push` | What it controls |
|-------|----------------------------|------------------|
| **GitHub `main`** | Yes — `app.js`, `index.html`, `styles.css`, `sw.js`, etc. | Latest app code on the branch |
| **`npm run build:deploy`** | Only if you run it and **commit** the result | `?v=<hash>` on `styles.css` / `app.js` / `config.js` in `index.html`; `BUILD_ID` in `sw.js` (browser + PWA cache names) |
| **Worker `VERSION`** | **No** — lives in Cloudflare until you change it | Query string on the Worker’s GitHub fetch: `raw.../main/app.js?v=VERSION`; also the **edge cache key** in the live dashboard Worker (`cache.match` uses that URL) |

### Why `VERSION` exists

The Worker does not read files from your laptop. It proxies from:

`https://raw.githubusercontent.com/DanielAshrafHanna/FoodLog/<ref>{path}?v={VERSION}`

`<ref>` is usually `main`. For a temporary frontend preview it can be a branch, using `refs/heads/<branch>` when the branch name contains slashes.

`VERSION` is a **cache-buster**, not a git pin. GitHub always serves the tip of `main`; the `?v=` query forces the Worker (and its edge cache) to treat a new deploy as a new asset.

If you push new `app.js` to GitHub but leave `VERSION` at an old value (e.g. `9a8d378`):

1. The Worker’s **edge cache** may still return the old response (cache key includes `?v=VERSION`).
2. Browsers that already have old HTML may still request old `app.js?v=...` links inside that HTML.

So: **`git push` ≠ live site updated** until `VERSION` matches the deploy you intend and stamped HTML is on `main`.

### `VERSION` vs stamps in `index.html` / `sw.js`

Both use the same idea (short git hash) but apply at different hops:

| Mechanism | Where | Purpose |
|-----------|--------|---------|
| `VERSION` in Worker | Cloudflare | Invalidate Worker edge cache + upstream fetch for proxied assets |
| `app.js?v=…`, `styles.css?v=…` in `index.html` | GitHub (via `build:deploy`) | Browser requests the right asset after it receives HTML |
| `BUILD_ID` in `sw.js` | GitHub (via `build:deploy`) | PWA cache name `plate-log-cache-{BUILD_ID}`; new deploy = new SW cache bucket |

You need **both** for reliable releases: stamps help the browser; `VERSION` helps the Worker stop serving a cached copy of an older `main` fetch.

`build.mjs` sets the stamp hash from `git rev-parse --short HEAD` automatically when you run `npm run build:deploy`. That does **not** update Cloudflare — nothing in the repo deploys the Worker today.

### When you must touch Cloudflare

| Situation | Action |
|-----------|--------|
| First deploy / `VERSION` still an old hash | Set `const VERSION = "<short-hash>";` (or `env` equivalent) and **Deploy** |
| Routine release after HTML/JS/CSS change | Bump `VERSION` to the feature commit hash and **Deploy** |
| `VERSION` already correct (e.g. `c0cb9a7`) and only Supabase/DB changed | **No** Worker change |
| Live Worker already matches repo intent | **Do not** replace Worker code just because `cloudflare-worker.mjs` changed — see below |

### Live Worker vs repo template

The Worker in the **Cloudflare dashboard** may differ from [`cloudflare-worker.mjs`](cloudflare-worker.mjs) (e.g. edge `caches.default`, `configResponse()`, `/config.example.js`, stricter `no-cache` on HTML). That is fine.

- **Do not** paste the simpler repo file over a working dashboard Worker unless you intend to change behavior.
- **Do** keep `VERSION` in sync with the release you want users to get.
- Optional: periodically copy dashboard → repo so the template stays accurate.

### Release checklist (manual process today)

1. Commit and push feature changes to `main`.
2. `npm run build:deploy` (sets stamps from current `HEAD`).
3. Commit and push `index.html` and `sw.js` if they changed.
4. Note short hash: `git rev-parse --short HEAD` (use the commit that contains the **feature + stamps**, or the feature commit if stamps are in a follow-up commit — Worker `VERSION` should match the deploy you want cached).
5. In **Workers & Pages → foodlog**: set `VERSION` to that hash and **Deploy** (only if it changed).
6. Verify in a **private/incognito** window (List/Map, collapsible Sync, etc.).
7. If a device still shows old UI: DevTools → Application → **Unregister** service worker → hard refresh.

**Do not confuse** Cloudflare’s deployment ID (e.g. `f035f6e0` next to “Active”) with `VERSION` — they are unrelated.

### Temporary frontend preview (same production Supabase)

The UX branch `cursor/ux-flow-improvements-ee5a` does **not** need a new Supabase project or Preview Branch. `/config.js` still comes from the Worker’s existing `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` bindings.

To test that frontend on `food.danyhanna.uk` without merging to `main`:

1. Stamp and push the feature branch (`npm run build:deploy`, commit `index.html` / `sw.js`).
2. In the live `foodlog` Worker, set:
   - `REPO` to `https://raw.githubusercontent.com/DanielAshrafHanna/FoodLog/refs/heads/cursor/ux-flow-improvements-ee5a`
   - `VERSION` to the stamp (`d650d45` for this preview)
3. Deploy the Worker. Inherit the existing Supabase bindings; do not create a second database.
4. Hard-refresh or unregister the service worker if a phone still shows the old shell.

This replaces the public UI until you roll it back. New places, dishes, ratings, and **Mark as visited** writes go to production Supabase and stay there after the UI is restored.

Rollback is a Worker switch, not a `git push` of `main`:

```js
const REPO = "https://raw.githubusercontent.com/DanielAshrafHanna/FoodLog/main";
const VERSION = "954c4aa";
```

Then Deploy. GitHub `main` can stay untouched the whole time. Pushing `main` alone does not restore the live site.

### Automation (not set up yet)

`VERSION` is manual because there is no `.github/workflows` and no `wrangler deploy` on push. To automate later:

- GitHub Action on `push` to `main`: run `build:deploy`, inject `VERSION` from `git rev-parse --short HEAD`, `wrangler deploy` with `CLOUDFLARE_API_TOKEN`; or
- Store `VERSION` in a Worker env var and update it via API on each push; or
- Move to **Cloudflare Pages** (git-connected build) and reduce the proxy Worker’s role.

Until then, document every release hash in commit messages and bump `VERSION` in the checklist above.

### Do not regress (deploy)

- Assuming **`git push` alone** updates production, including pushing `main` to undo a branch preview.
- Bumping stamps in `index.html` but **not** bumping Worker `VERSION` when the live Worker caches by `?v=VERSION`.
- Replacing a **working dashboard Worker** with the repo template without a reason.
- Putting `?v=` on `config.js` **inside `sw.js`** pathname checks (see §9).
- Precaching `index.html` in `sw.js` (removed — HTML navigations must stay fresh after `VERSION` bumps).

---

## Service worker & deploy

### 8. SW serves cached page on OAuth return

| | |
|--|--|
| **Commits** | `dfa2cba`, `862d8f2` |
| **Symptom** | “Local only” / static HTML after Google; `app.js` never runs |
| **Cause** | SW `networkFirst` on navigate returned stale shell; hash callbacks not bypassed |
| **Fix** | Skip SW for navigate when URL has OAuth `code`, `error`, or `access_token` (query or hash) |
| **Do not regress** | Caching navigations that include `?code=` |

### 9. Broken `config.js` path in `sw.js`

| | |
|--|--|
| **Commits** | `862d8f2`, `build.mjs` split `stampSw` / `stampHtml` |
| **Symptom** | Supabase never loads; sync stays “Connecting…” / local-only behavior |
| **Cause** | `build.mjs` replaced `config.js` inside `sw.js` comments/checks → invalid `pathname.endsWith("/config.js?v=...")` |
| **Fix** | Only stamp `config.js?v=` in `index.html`; SW uses `pathname.endsWith("/config.js")` |
| **Do not regress** | Running the HTML stamp regex on `sw.js` |

### 10. Worker `VERSION` not bumped after git push

| | |
|--|--|
| **Symptom** | Fixes on GitHub but old `app.js` / **old `index.html`** in production (e.g. no List/Map toggle, Sync panel not collapsible) |
| **Cause** | Two-path deploy: GitHub has new files but Worker still uses old `?v=VERSION` in its fetch URL **and** edge `cache.match` key; browser/PWA may also cache old HTML/JS |
| **Fix** | Full checklist: [Production deploy](#production-deploy-github-vs-cloudflare-worker) — `build:deploy`, push stamps, set `VERSION` to the release short hash, Deploy Worker, incognito test, unregister SW if needed |
| **Do not regress** | Assuming push alone updates the live site; only updating dashboard Worker when `VERSION` was already correct for that release; precaching `index.html` in `sw.js` |

---

## Pending approval & database

### 11. Pending list empty though users exist in Supabase Auth

| | |
|--|--|
| **Commits** | `67de67b` (`supabase-migration-auth-pending-sync.sql`) |
| **Symptom** | Users in Auth dashboard, empty “Last sign in”, not in Pending approval |
| **Cause** | `pending_approvals` only filled when browser finished PKCE; account created earlier |
| **Fix** | Trigger on `auth.users` INSERT → `pending_approvals`; backfill SQL in migration |
| **Do not regress** | Relying only on client `registerPendingApproval()` after session |

### 12. Pending upsert / RLS on repeat sign-in

| | |
|--|--|
| **Commits** | `f5e2611` |
| **Symptom** | First sign-in works; later attempts don’t refresh pending row |
| **Cause** | Blind `upsert` vs RLS SELECT requirement |
| **Fix** | Select then `update` or `insert`; owner policies in `supabase-migration-pending-owner-insert.sql` |

### 13. Approval check case sensitivity

| | |
|--|--|
| **Commits** | `supabase-migration-approval.sql`, email normalize trigger |
| **Symptom** | Approved in DB but app shows “Waiting for approval” |
| **Cause** | Mixed-case email in `approved_users` vs lowercase from Google |
| **Fix** | `.eq('email', email.toLowerCase())` + `normalize_approved_user_email` trigger |
| **Do not regress** | `.ilike` without normalized storage, or comparing raw mixed case |

---

## Symptom → first place to look

| User sees | Check |
|-----------|--------|
| **Sign-in failed** (right after Google) | §1 `readAuthCallbackFromUrl`, §2 strip order, §4 double exchange |
| **Finishing Google sign-in…** forever | §3 auth listener deadlock |
| **Local only** / 0 places after redirect | §8 SW bypass, §9 config path, §10 / [deploy](#production-deploy-github-vs-cloudflare-worker) |
| **Fix on GitHub, old UI in production** | [deploy](#production-deploy-github-vs-cloudflare-worker) — `VERSION`, stamps, SW unregister |
| `#signup_disabled` in URL | §6 Supabase sign-ups |
| User in Auth, not in Pending | §11 auth trigger migration applied? |
| Approved in panel, still can’t edit | §13 email lowercase / `approved_users` row |

---

## Migrations (apply once per project)

Run in order on an existing FoodLog Supabase project (idempotent files are safe to re-run where noted):

1. `supabase-schema.sql` — new project only  
2. `supabase-migration-approval.sql`  
3. `supabase-migration-improvements.sql`  
4. `supabase-migration-pending-approvals.sql`  
5. `supabase-migration-pending-owner-insert.sql`  
6. `supabase-migration-auth-pending-sync.sql`  
7. `supabase-migration-lookups.sql` — `locations` / `cuisines` tables + sync trigger  
8. `supabase-migration-search.sql` — `search_vector` GIN index (name, location, cuisine, notes)  
9. `supabase-migration-editor-profiles.sql` — display names for “Last updated by” (public read)  
10. `supabase-migration-editor-profiles-auth-sync.sql` — sync names from Supabase Auth (`auth.users`) into `editor_profiles`  
11. `supabase-migration-playlists.sql` — playlists table + `restaurants.playlist` column  
12. `supabase-migration-playlists-manage.sql` — update/delete RLS so editors can rename/delete playlists  
13. `supabase-migration-restaurant-ratings.sql` — per-user `restaurant_ratings` table (one rating per user per restaurant; public read, own-row write)  
14. `supabase-migration-multiple-playlists.sql` — adds `restaurants.playlists text[]` + backfills from the legacy `restaurants.playlist` column  
15. `supabase-migration-restaurant-want-to-go.sql` — per-user private `restaurant_want_to_go` bookmarks (own-row read; approved-only write)
16. `supabase-migration-dish-ratings.sql` — per-user `dish_ratings` table (one rating + review per user per dish; public read, own-row write)

---

## UI (non-auth)

### 14. White screenshots (Safari / macOS)

| | |
|--|--|
| **Symptom** | Screenshot of the page is blank white |
| **Cause** | `backdrop-filter` on large panels (glass effect) — Safari compositor bug |
| **Fix** | Use solid `var(--panel)` backgrounds on sidebar/cards; no `backdrop-filter` on main layout. Modal/lightbox backdrops use opaque rgba only. |
| **Do not regress** | Re-adding `backdrop-filter` on `.sidebar`, `.hero-panel`, `.restaurant-list`, `.detail-panel` |

### 15. Scroll stuck in Sync panel

| | |
|--|--|
| **Symptom** | Wheel/trackpad over Sync / Approved list does not scroll the page at list end |
| **Cause** | Sidebar `overflow-y: auto` + `overscroll-behavior: contain` on `.approved-list` trapped scroll |
| **Fix** | Sidebar scrolls with the page (`overflow: visible`, `align-self: start`); lists use `overscroll-behavior: auto` |
| **Do not regress** | `height: calc(100vh - …)` + `overflow-y: auto` on `.sidebar`; `overscroll-behavior: contain` on admin lists |

### 16. Collapsible Sync panel

| | |
|--|--|
| **Commits** | `95c58c7` (requires Worker `VERSION` bump or live site keeps old HTML without `#syncPanelToggle`) |
| **Behavior** | Collapsed by default — header shows **Sync** + status; tap to expand auth, admin, retry. State saved in `localStorage` key `plate-log-sync-open-v1`. Mobile “Sign in” expands the panel automatically. |
| **Do not regress** | Putting required auth controls only inside the collapsed body without expanding when `requireEditor()` / mobile sign-in needs them |

### 17. Page self-scrolls to the top

| | |
|--|--|
| **Commits** | `0264f40` |
| **Symptom** | While browsing (especially on mobile) the page jumps back to the top on its own |
| **Cause** | `renderPlaylistFilter()` called `element.scrollIntoView()` on the active playlist chip on **every** render, which scrolls every ancestor incl. the page; `window.addEventListener("resize", render)` fired on every mobile URL-bar show/hide (height-only change), re-rendering mid-scroll |
| **Fix** | `scrollActivePlaylistChipIntoView()` sets the strip's `scrollLeft` (horizontal only, never the page); recentre only when the active playlist changes (`lastCenteredPlaylist`); resize handler is debounced and ignores height-only changes |
| **Do not regress** | Calling `scrollIntoView()` on the chip strip; re-rendering on raw `resize`; recentring the strip on every render |

### 18. "Visited by" / "Liked by" selects multiple names

Historical picker bug: both manual people fields have since been removed. The stable chip-toggle rule still applies to playlists.

| | |
|--|--|
| **Commits** | `0264f40` |
| **Symptom** | Tapping one name in the people picker selects two or more |
| **Cause** | `renderPeoplePicker()` rebuilt `container.innerHTML` on every toggle; the reflow under the finger let a single tap (or touch ghost click) land on a neighbouring chip |
| **Fix** | Build chips once with real DOM nodes; toggle the `.active` class on the tapped chip via one delegated listener; derive the hidden input from `.picker-chip.active`. No innerHTML rebuild on toggle |
| **Do not regress** | Re-rendering the whole picker inside the chip click handler |

### 19. Per-user restaurant ratings

| | |
|--|--|
| **Behavior** | Each approved editor stores ONE rating per restaurant in `restaurant_ratings` (`0.5–5`). "No rating" = no row. The list badge, compact detail score, "Top rated" sort, and snapshot avg all use the **average** of individual ratings; unrated places show "–"/"No rating" and only appear under a min-rating filter when the minimum is "Any". The edit form's "Your rating" select writes only the current user's row (upsert, or delete when set to "No rating"). The old `restaurants.rating` column is no longer read or written (left in place, defaults to 0). |
| **Migration** | `supabase-migration-restaurant-ratings.sql` (public read; insert/update/delete gated to the row whose `rater_email` matches the JWT email **and** is in `approved_users`). The **owner** (`danielhanna0001@gmail.com`) also has "Owner can update/delete any rating" policies (RLS policies are OR'd) so admin can moderate. The detail view shows a per-row `×` remove button only when `isSuperuser()`. Requires a Worker `VERSION` bump or the live HTML keeps the old single-rating field. |
| **Do not regress** | Reading/writing `restaurants.rating` for the headline number; letting a user write another user's rating row; treating a `0`/absent rating as a real score instead of "No rating" |

### 19a. Per-user Bookmarks (table `restaurant_want_to_go`)

| | |
|--|--|
| **Behavior** | Saved is private to the approved editor. The photo bookmark, place header and row menu control the same setting. Guest and waiting accounts have no private controls. Both the phone dock and desktop filter use Saved. Playlist and visit counts in Saved include only saved matches in the section. Keep shared playlists selectable at zero matches. Returning to Feed restores the shared counts. The stored wantgo URL and per-user table remain compatible. |
| **Migration** | `supabase-migration-restaurant-want-to-go.sql` — `restaurant_want_to_go(restaurant_id, user_email)` with **private SELECT** (`lower(user_email) = lower(jwt email)`); insert/update/delete require the same email match **and** membership in `approved_users`. Unlike ratings, there is **no public read** and no owner moderation policy in v1. Embedded in `loadRemoteData()` as `restaurant_want_to_go(user_email, updated_at)`; parsed as `wantToGo: Boolean(restaurant.restaurant_want_to_go?.length)`. Realtime subscribes to `restaurant_want_to_go`. Requires running the SQL migration in Supabase before deploy. |
| **Do not regress** | Public SELECT on `restaurant_want_to_go` (would leak other users' bookmarks); showing the pill/button when `!state.canEdit && canUseSupabase`; reading another user's rows client-side; storing want-to-go on the `restaurants` row instead of the per-user table; pairing two "Want to…" labels for visit status and bookmarks |

### 19b. Per-user dish ratings and reviews

| | |
|--|--|
| **Behavior** | Each approved editor stores ONE rating (`0.5–5`) and review (`notes`) per dish in `dish_ratings`. Compact dish cards show the name, **average** score and review count, and one named opinion clamped to two lines beside a thumbnail. Tapping the card opens Dish Detail, where **Rate dish** or **Edit review** opens the review-only form for the signed-in editor. Saving upserts only that editor's `dish_ratings` row and preserves dish metadata. Moving a review to Trash is explicit and recoverable. The dish edit form's **Your rating** / **Your review** fields remain compatible and also write only the current user's row. Dish metadata (name, photo, liked by) stays on the `dishes` row. The legacy `dishes.rating` / `dishes.notes` columns are no longer read or written by the app (left in place; backfilled into `dish_ratings` as `legacy@import`). |
| **Migration** | `supabase-migration-dish-ratings.sql` (public read; insert/update/delete gated to own email + `approved_users`; owner can update/delete any row). Embedded in `loadRemoteData()` as `dishes(..., dish_ratings(...))`. Realtime subscribes to `dish_ratings`. Requires running the SQL migration in Supabase before deploy. |
| **Do not regress** | Reading/writing `dishes.rating` or `dishes.notes` for headline dish scores/reviews; letting a user write another user's dish rating row; hiding review creation behind dish metadata editing; rendering the full review list on the dish card (causes overlap/crowding); horizontal flex on `.dish-rating-row-head` that puts stars on the same line as names in narrow cards |

### 20. Multiple playlists per restaurant

| | |
|--|--|
| **Behavior** | A restaurant can belong to several playlists. Stored in `restaurants.playlists text[]`; the legacy `restaurants.playlist` column is kept and written as `playlists[0]` for older cached clients. The Add/Edit form uses a chip multi-select (the playlist widget formerly also used for "Visited by"). A restaurant matches a playlist chip when the name is `includes()`-ed in its array; "Unsorted" = empty array. Counts/`playlistPlaceCount` count membership (a place in N playlists adds to all N chips, but the "All places" count stays = number of restaurants). Rename/delete update each affected restaurant's array (`array_replace`/`array_remove` semantics, done client-side per row). |
| **Migration** | `supabase-migration-multiple-playlists.sql`. Requires a Worker `VERSION` bump. |
| **Do not regress** | Reading `restaurant.playlist` (singular) in the app for membership/display; using `.eq("playlist", name)` for rename/delete; deriving playlist option lists with `uniqueValues("playlist")` instead of `dataPlaylistNames()` (the array helper). |

### 20a. Playlist rename creating a second playlist

| | |
|--|--|
| **Symptom** | Saving a new name in Manage playlist left the original chip in place and added another playlist. |
| **Cause** | `rename_foodlog_playlist` updated restaurant memberships first, so `restaurants_sync_lookups` inserted the new name while the old catalog row still existed. Contributor RLS could also skip restaurants the current editor does not own. Local rename then called `loadLookups()`, which merged the still-remote old name with the new local name. |
| **Fix** | Rename the `playlists` row first, then rewrite every membership as `SECURITY DEFINER`. Local rename updates lookup names in place and does not re-merge stale remote catalog rows. |
| **Do not regress** | Updating restaurants before the catalog row; keeping playlist RPCs as invoker so contributor RLS silently skips members; calling `loadLookups()` after a local-only rename/trash. |

### 21. Chip picker phantom first-chip hover + × button centering

| | |
|--|--|
| **Symptom** | Hovering any chip in "Visited by"/"Playlists"/"Liked by" also highlighted the first chip; the × close/remove buttons looked off-center. |
| **Cause** | The pickers were wrapped in `<label>`. Hovering a `<label>` also applies `:hover` to its first labelable control — here the first chip `<button>`. The × buttons used a font glyph whose metrics aren't vertically centered by `line-height`. |
| **Fix** | The three pickers use `<div class="form-field">` + `<span class="field-label">` (no `<label>`). All × buttons render an SVG cross (`.x-icon`, two `<line>`s in a 24×24 viewBox) which is symmetric, plus `pointer-events: none` so clicks hit the button. The delegated detail-panel handler resolves the actioned element via `closest("[data-action]")` so clicks on the inner `<svg>` still work. |
| **Do not regress** | Wrapping a chip multi-select (or any control group whose first focusable child shouldn't be label-associated) in a `<label>`; using a `×`/`&times;` glyph for close buttons and relying on `line-height` to center it. |

**Star rendering:** display + edit pickers stack `.stars-empty` and `.stars-fill` in one CSS grid cell (same glyph string in both) so filled stars align with empty stars on mobile — do **not** use separate `::before` + absolutely positioned `<i>` overlays (they drift on iOS). Fill width = `rating * 20%`. Pickers (`#ratingStarsRow`, `#dishRatingStarsRow`) snap via tap/slide on the track (`touch-action: none`, pointer capture). Restaurant allows **none** + **Clear**; dish requires 0.5–5. No half-star tofu glyphs (`⯨`).

### 22. Mobile layout refactor (settings dialog + filter bottom sheet + action row)

| | |
|--|--|
| **Behavior** | Progressive disclosure: the inline filter grid is gone. The header has a settings **gear** (`#settingsButton`) next to the theme toggle; sync/admin/auth + export-import live inside `#settingsModal`. A compact **action row** (`.action-row`) holds the search pill (`#searchInput`, `flex:1`) + **Filter** button (`#filterButton`) whose orange badge (`#filterBadge`) shows the count of active filters (location≠all, cuisine≠all, price≠all, rating≠0, sort≠recent) via `updateFilterBadge()` called from `render()`. Location/Cuisine/Price/Min.Rating + a new **Sort By** select (`#sortFilter`) live in the `#filterSheet` bottom sheet with Clear All / Apply Filters. List header (`.list-header`, outside `#listLayout` so it survives map view) has icon `data-view` buttons + a `#listCountValue` places counter. |
| **Key wiring** | Filter selects keep their **original IDs**, so the existing `[locationFilter,cuisineFilter,priceFilter,ratingFilter]` `input` listeners + `renderFilters()` still target them unchanged. The old `data-sort`/`data-view` chip buttons were replaced; `#sortFilter` writes `state.sort` then `saveFilterPrefs()`+`render()`, and `loadFilterPrefs()` mirrors `state.sort` back into the select. `data-view` icon buttons still drive `setPanelView()`. Sign-in flows (`requireEditor()`, `#mobileSignInButton`) call `openSettings({expandSync,focusEmail})` instead of scrolling to a sidebar panel. Dialogs are native `<dialog>` (Esc + `::backdrop`); backdrop click closes via `event.target === dialog`. |
| **Do not regress** | Renaming/duplicating `#searchInput`, `#locationFilter`, `#cuisineFilter`, `#priceFilter`, `#ratingFilter`, `#syncPanel`, `#syncStatus`, `#syncDetail`, `#googleSignInButton`, `#authForm`, `#signOutButton`, `#adminPanel`, `#exportButton`, `#importInput` (IDs are the contract for existing logic + RLS-gated admin); leaving sync/auth controls only in the collapsed sync body without `openSettings({expandSync:true})` when a sign-in is required; computing the badge from anything other than the five active-filter conditions; putting the view toggle inside `#listLayout` (it must stay visible in map view). Requires a Worker `VERSION` bump or the live HTML keeps the old sidebar filter grid. |

### 23. Service worker photo cache vs Supabase APIs

| | |
|--|--|
| **Symptom** | Photos refetch on every visit, or auth/REST calls get cached. |
| **Cause** | `sw.js` used to skip every `supabase.co` request, including public photo files. A blanket cache of `supabase.co` would also trap OAuth and PostgREST. |
| **Fix** | Cache-first only `GET` `/storage/v1/object/public/plate-photos/` in `plate-log-photos-v1` (300 entries, LRU). All other `supabase.co` requests still bypass the worker. Photo cache survives app-shell cache name changes. |
| **Do not regress** | Caching `/auth/v1`, `/rest/v1`, or Storage upload/signed URLs; deleting `plate-log-photos-v1` on activate; intercepting OAuth navigations. |

### 24. In-app Back must not strip OAuth or leave the site from a place page

| | |
|--|--|
| **Symptom** | Phone back from a restaurant exits the site, or OAuth `?code=` is stripped before `getSession()`. |
| **Cause** | Browse state used `replaceState` only, so there was no history entry for a place or surface. A naive `popstate` handler can also rewrite the OAuth return URL. `saveFilterPrefs()` also called `replaceState` for the new Map/Pick URL before the surface `pushState`, so Back left the site. |
| **Fix** | `pushState` when mobile detail opens or the user explicitly chooses a different browse surface. `popstate` restores the snapshot from `history.state` or the URL. Filter edits, Dine in / Order in switches, and auth param stripping use `replaceState`. The history handler no-ops while OAuth params are present. |
| **Do not regress** | Stripping `?code=` before `getSession()`; `await`ing auth inside `onAuthStateChange`; treating `?code=` as an error; intercepting OAuth navigations in `sw.js`; calling `saveFilterPrefs()` / `replaceState` for a Map or Pick change before `pushState`. |

Switch sections several times, including from the cross-section search prompt. Keep the active section in the URL and preserve the search. Browser Back skips the toggles and Forward restores the latest selected section. Opening a place on mobile still creates one Back step to its section. A section switch can hide and restore the desktop Map within the same entry. [Browser regression](tests/segmented-pill.e2e.spec.js).

### 25. Mobile Safari restaurant queue rendering

| | |
|--|--|
| **Symptom** | Place and playlist counts are correct, but the restaurant queue is a blank, collapsed panel on iPhone. |
| **Cause** | WebKit can retain stale zero-height layout for long lists whose rows use `content-visibility: auto`. |
| **Fix** | At the phone/tablet breakpoint, restaurant rows use `content-visibility: visible`; desktop keeps the large-list optimization. |
| **Do not regress** | Applying `content-visibility: auto` to `.restaurant-row` at widths up to 980px, or reintroducing an inner mobile list scroller. |

### 26. Targeted render fingerprints must include ratings, photos, and filters

| | |
|--|--|
| **Symptom** | Edited ratings, dish reviews, photo trash, and visit filters look saved in memory but the visible list/detail stay stale. |
| **Cause** | `render()` skipped detail/list when `restaurant.updatedAt` and `submitting.size` looked unchanged. Visit filters could also skip `renderList()`, leaving old tickets on screen. |
| **Fix** | Detail fingerprints include ratings, dishes, and photo removals. List/detail paint when filters change. Local rating and photo-trash writes bump `updatedAt`. |
| **Do not regress** | Skipping `renderDetail()` / `renderList()` on rating, photo, or filter changes because the fingerprint only watched `updatedAt`. |

### 27. Restaurant photo library and Make it a dish (2026-11-01, live `ac88597`)

| | |
|--|--|
| **Risk** | Offline PWA misses the new module; a place photo disappears before its dish copy exists; another person's photo is re-attributed; the main photo vanishes; legacy dish photos collide in the library. |
| **Contract** | `lib/photo-library.js` is listed in `sw.js` `APP_SHELL` beside `lib/photo-gallery.js`. Library keys include the dish id (`dish:<dishId>:<photoId>`) because legacy dish photos share the id `legacy`. Make it a dish is offered only for place photos uploaded by the signed-in editor (or local-only mode). The original moves to recoverable Trash only after `persistPhotoQueue` commits the dish copy; `sourcePhotoId` is stored in the IndexedDB queue record so this also works when the upload resumes in a later session. The main place photo is never moved. A failed move keeps the original. [Decision](docs/photo-library-2026-11-01/IMPLEMENTATION.md). |
| **Do not regress** | Trashing the source photo before the dish photo commits; offering Make it a dish on other people's photos; moving the main photo; keying library entries by photo id alone; dropping the module from the app shell. |

---

### Photo viewer review context

- `tests/gallery-behavior.test.js` covers safe authored text, resetting review state per photo, score-only entries and the surviving photo after removal.
- `tests/photo-library.e2e.spec.js` covers library and direct dish entry, average/count, verdict, full short and long notes, deleted reviews, credit, and light/dark contrast. Paging across rated, score-only, unrated and place photos must preserve stage, arrow, filmstrip and footer geometry. The View dish action stays anchored across dish photos.
- Tap or activate Reviews with the keyboard to open the sheet. At normal zoom, a committed upward photo swipe opens the same sheet on release. Short or canceled swipes, horizontal paging, zoomed panning and unrated photos leave the sheet closed. Its body scrolls independently and the underlying viewer stays inert. Escape dismisses the sheet first and restores focus to Reviews.
- During a downward image drag, header/image/footer must share the same translation and the shell must stay opaque. Short/cancelled drags return home; a committed distance/flick exits before close and restores library focus. Re-grab during exit without a jump, reverse upward beyond the threshold without a late close, then reopen with no stale transform. Pinch cancels dismissal; zoomed drags pan, review gestures scroll, and Trash confirmation blocks new dismiss gestures. Reduced motion follows the finger but skips release travel. `tests/photo-library.e2e.spec.js` covers these with real WAAPI and native phone touch input; physical Safari/Android feel remains a manual check. [Fix/evidence](docs/gallery-dismiss-2026-11-01/IMPLEMENTATION.md).

## When you fix a new bug

1. Add a row to the matching section above (symptom, cause, fix, **do not regress**).  
2. Note the git commit hash.  
3. If it’s a release checkpoint, consider a new `stable-x.x` tag and one line in [`HOW_IT_WORKS.md`](HOW_IT_WORKS.md) stable table.
# Location/cuisine identity regression

- Run `npm run check` and `npx playwright test tests/lookup-selection.e2e.spec.js` for aliases, short/unmatched entries, deliberate creation, keyboard behavior, both-theme contrast, draft confirmation, normalized filtering and large-list search.
- Existing full-suite capture/quick metadata/import/Maps tests remain required. New text alone must not save as a shared entry; Create new is explicit and Keep searching returns focus.
- Run `supabase/tests/lookup_catalog_local.sql` only in a disposable local database after the canonical lookup migration. Check simultaneous equivalent creation in two sessions; verify one ID/label. Never create production fixtures.
- On a physical phone, check scrolling, visible results above the keyboard, creation-panel focus, and Escape/back recovery. With a screen reader, check names, result counts, active choices and error/confirmation speech. Emulated viewports and automated accessibility checks do not replace these checks.

Catalog maintenance regressions: Clear Location/Cuisine must retain focus and draft values with suggestions closed; Escape/outside taps must dismiss an open menu without leaving Add restaurant. Owner Settings must show both catalog kinds, usage, edit, confirmed deletion and Restore; a failed write keeps the form retryable. Non-owner RPCs must fail even with a forged email claim. Retired curated defaults must not reappear in search. New Cairo/tagamo3 must resolve to one identity offline and online. Run `lookup_management_local.sql` only against its disposable auth/schema fixture.


## Dish capture and first photo save

- Confirm name-only capture, collapsed/expanded More details, draft restore, half-star ratings, camera/library photos, duplicates, edit/Trash, and Save & add another on desktop and phone. At 320px, Save dish and Save & add another span the footer, each at least 48px high; there is no footer dismissal.
- Simulate device quota failure: selecting once and saving should upload directly. Simulate upload failure too: entry/review remain saved, preview stays selected, and Retry attaches the photo without duplicates.
- Delay and invalidate the picker File after its first read: immediate Save must include the entire selected batch, with no stale IndexedDB items left after completion. Test per-ID write ordering and removal after pending writes.
- Verify Rate dish / Edit review and Add photos in Dish Detail open their contribution dialogs directly, with guest restrictions intact. Use disposable fixtures and mocked remote responses only.


## Dish card tap and swipe dismissal

- Tap a dish thumbnail, snippet or card padding to open Dish Detail. Activate the title with the keyboard. More opens its own menu, and dismissing Dish Detail returns focus to the title.
- On a phone, drag down from the sheet header or from the body at scroll top, including the photo. The card follows the finger while the backdrop fades. A short drag returns to rest. A committed drag plays one exit and closes the dialog. Keep upward review scrolling and horizontal photo paging available.
- [Place Detail browser tests](tests/place-detail-redesign.e2e.spec.js) cover card taps and use mobile Chromium touch input to verify short and committed drags, the backdrop, and focus return.

## Dish action menu and photo-only contribution

- Add photos must show camera/library selection and no review checkbox or rating fields. Saving photos leaves saved reviews and review drafts unchanged.
- More omits duplicate photo/review shortcuts. Edit dish details and Move dish to Trash obey existing contributor/owner permissions; Move your review to Trash appears only with the current user's active review.
- Cancel dish Trash confirmation keeps More open and leaves the record intact. Accepted dish Trash preserves photos and reviews for restore. Review Trash leaves other authors' reviews and the dish intact, with Undo restoring the current user's review.


## Discoverable authentication and email signup

- Email signup previously had no implementation: the sole password form called signInWithPassword. Sign in and Create account now call their distinct Auth methods in a shared account dialog. Settings remains an entry point.
- Google/email entry points are visible above the journal on desktop and phone; phone details retain Google. Verify local-only mode hides cloud entry points, successful sign-in hides them, and unapproved sessions show Check approval.
- Verify signup with/without a returned session, email confirmation messaging, unconfirmed-email resend, throttled resend, invalid credentials, provider/network errors, duplicate submission blocking, password visibility/autocomplete, and opener focus. Never persist passwords or test using production signup/email sends.
- Keep the existing PKCE session exchange, current-origin redirects, callback parameter stripping after exchange, SW callback bypass, and asynchronous auth-event handling. Callback errors now surface in the account dialog. Creating a session must still query approved_users; user_metadata cannot grant editing.
- Mocked 320px light/dark accessibility and mobile direct-detail tests cover the new UI. Real Google consent, confirmation email delivery, and physical-device callback completion need a human account check after release.


## Focused dish shortcuts

- Edit your review from a card, reviews list, or own-review menu opens only the personal rating/review dialog; it never opens Add dish or Add restaurant. Preserve other authors, photos, details, and review drafts. Close/Escape/save restore a visible logical opener. Lock fields during save.
- Add photos remains photo-only. Camera/library selection, upload recovery, photo attribution, and gallery gestures still work; closing returns to Add photos.
- Edit dish details opens only the name; likes use personal reactions on the dish card. Duplicate validation, cancellation, errors, online update, offline queue and reconnect preserve ratings and photo paths. Remote payload must contain only detail/audit fields. Contributors cannot edit or trash other users’ dishes.
- Dish More contains one content action: Move dish to Trash. Its header X changes nothing; confirmation includes all photos/reviews. Recover the whole dish from Settings Trash, with content intact and counts refreshed. Personal review deletion is tested through its review editor, not dish More.
- Check narrow-phone light/dark contrast, overflow, aligned detail footer buttons, and touch sizes with disposable fixtures. `tests/dish-shortcuts.e2e.spec.js` covers these flows; existing guided-capture tests cover photos, holds, and whole-dish recovery.

### UX hierarchy and filter disclosure (2026-10-25)

- Filter/playlist/current navigation selections stay quiet but visibly selected in both themes, retaining pressed/current states, counts, keyboard focus, and >=44px targets. Keep square row corners and the current responsive photo-led geometry; previews use filled crops and originals remain complete in the gallery.
- Filters opens with Location, Cuisine, and Price. Rating & sort opens using keyboard/touch; its summary updates immediately. Reopen with non-default rating/sort and confirm the disclosure is open and values retained. Reset restores defaults/results; URL/saved choices retain their existing meaning. `tests/ux-hierarchy.e2e.spec.js` covers these transitions.
- Detail Maps is primary; without Maps, Add dish is primary. Desktop global Add stays secondary; phone list Add stays primary. More still opens all contextual actions. Dish review/photo shortcuts remain visible and open their separate forms. Photos section jump appears for existing restaurant photos; an empty photo section still accepts contributions.


### Account-owned dish likes

- Add dish and Edit dish details must have no editable person/liked-by input. Existing name drafts and earlier liked-by arrays survive saves. Restaurant visit intent now records the current person automatically; its manual people picker was removed on 2026-10-04 while retaining earlier names.
- Approved contributors can react to someone else’s dish without gaining dish edit/Trash permissions. New/unapproved accounts cannot react; forged user metadata cannot grant approval.
- Repeat Like without duplicates; Unlike affects only the signed-in person. Ratings, reviews, photo paths, earlier names, and other people’s reactions stay intact.
- Names/initials and counts update, with the current person first. See everyone supports touch, keyboard, Escape, Close, and bounded scrolling in both themes at 320px.
- Check connection errors, response timeout, double taps, device storage failure, and unavailable migration. Never claim a cloud write succeeded without confirmation.
- Trash/restore the whole dish and its restaurant; active reactions return and unlike history remains stored.
- Export retains likes; cloud import retains them as earlier names without fabricating account reactions.
- SQL verification: run `supabase/tests/dish_likes_local.sql` only against a dedicated empty local database. It rolls back all DDL and fixtures. Never run it on production.

### Desktop Grid, Split, and Map

- Open a fresh desktop session at 1024px, 1366px and 1600px. Grid is the default, uses two, three and four columns respectively, and reserves the same 16:10 slot for photo and imageless cards. The first visible photo remains eager.
- Open a Grid card partway down the list. Keyboard focus enters the drawer. Close, Escape, the backdrop and browser Back each close it, restore card focus and preserve the grid scroll. Forward restores the same place. A shared place link closes to Grid without leaving FoodLog.
- Select Split and reload. Verify its saved preference, the 168px thumbnails and independent list and detail scrolling. The desktop Filters button still opens all advanced filters. Verify Map navigation separately. [Browser checks](tests/desktop-browse.e2e.spec.js).

### Desktop Browse and mobile restaurant creation

- Rendering stability: run `tests/navigation-stability.test.js` and `tests/navigation-stability.e2e.spec.js`. Rapid browser Back→Forward must retain the Forward screen/URL and permit another Back. Browser Back→another restaurant→return must retain final detail scroll/photo position.
- Mocked realtime changes must keep the open place when it drops out of filters, preserve first-review section order and a visible dish when review text above it grows, and defer selected detail repaint until a photo gesture ends. Removing the open place must return phones to Places. Desktop explicit browse changes still select matching detail and update the URL.
- An unchanged refresh plus the tested idle window must preserve list/detail nodes without child-node mutations. Map width/content changes retain a user camera; deliberate filter changes can refit. Playlist scrolling must use `auto` under reduced motion. Keep fresh row content with deterministic sorting ties, but retain presented order on background changes. New matches append; removed matches disappear. Update order, manual Refresh, and deliberate browse changes accept current sorting. The count/control slot must not shift layout. Cold-cloud URL/saved location and cuisine values, including Arabic aliases, survive option loading; unknown linked values remain clearable rather than expanding to All.
- Include `lib/detail-view.js` in the built and precached shell. These checks use disposable local data/mocked remote responses; emulated Chromium does not establish physical Safari/Android frame-rate performance.

- Phone list: Feed and Saved use the bottom dock, and approved editors and local journals get one labeled Add restaurant action. Signed-out or waiting accounts retain visible sign-in and approval access without an empty dock.
- Add opens the restaurant form directly; cancellation restores focus and retains the existing draft. Hide the floating action during typing, dialogs, popovers, photo viewers, and restaurant details. Contextual Add dish/review/photo controls remain available.
- At 320px in both themes, the creation target is at least 48px high and stays inside 16px edge margins plus safe-area insets. The last restaurant can scroll fully above it.
- Back, history, swipe, deep links, selected restaurant, filters, scroll restoration, and record contents must remain unchanged. Desktop retains Grid / Split / Map; phones show a usable list when restoring a Map preference/link and desktop Map resumes after resizing wider.
- Automated coverage: `tests/navigation-actions.e2e.spec.js` plus existing navigation, auth, creation, and lookup suites; all cloud behavior uses mocks.

### Navigation, rendering and overlay continuity · 2026-12-02

- `tests/navigation-stability.e2e.spec.js` checks cold shared links, a stale unrelated cache, incoming-link Back, native Back over a gallery, and dish editor ownership when browser history changes. Native Back finishes its committed close. App-initiated swipe still supports a re-grab. A fresh tap on an uncovered row waits for the committed return.
- `tests/navigation-actions.e2e.spec.js` checks bottom-of-feed scroll and dock clearance through the entire drawer cycle. The Search shortcut returns to an interactive search field after the drawer closes. `tests/browse-controls.e2e.spec.js` checks Update order and keyboard reachability while preserving the feed’s position.
- `tests/render-stability.e2e.spec.js` checks identity of a loaded Browse image, focused row action, existing Photos tile, active tab, and Dish Detail carousel during updates. A contributor change for the same photo ID must update the accessible name. Content removal must still remove the correct item.
- `tests/render-performance.e2e.spec.js` checks that search updates matching rows without rewriting unchanged Visit status controls. Keep their labels and counts current when switching journal sections or when place data changes.
- `tests/menus-and-filters.e2e.spec.js` checks viewport-aware anchored menus and keyboard search. `tests/restaurant-form.e2e.spec.js` guards the scrolled capture sheet’s closing frame and draft on reopen. Leave outgoing content present until native dialog exit has settled.
- `tests/photo-library.e2e.spec.js` and `tests/gallery-behavior.test.js` check stable viewer geometry, review rail scrolling, explicit focus handoff, and stale asynchronous work. A pending Make it a dish transfer belongs to the editor that requested it. Cover and Trash transactions retain their originating photo and place. [Audit and evidence](docs/navigation-rendering-audit-2026-12-02.md).

### Supplied FoodLog logo (2026-10-04)

- The browser tab, Apple icon, and PWA icons use the portrait-only artwork. Keep the PNG favicon links ahead of the legacy icon fallback.
- Keep both header wordmarks precached and preserve their sizing and artwork, including the dark wordmark's transparent exterior. The page serves lossless WebP copies and the original PNGs remain available as source assets.
- Keep manifest sizes consistent with the actual PNGs, maskable artwork inside its safe circle, and every active precache file present in dist. The branding contract in tests/safety-contracts.test.js checks the active references and icon dimensions. Installed icon refresh timing is controlled by the browser/OS.

### Playlist creation and empty playlists (2026-10-04)

- Keep the 44px + outside the horizontal chip scroller at the Playlist rail's trailing edge. Approved cloud editors/local-only mode can create; signed-out and waiting accounts retain public browsing without creation access. Existing filters, sort, navigation, and restaurant records remain intact.
- New playlist contains one visibly labeled name field, associated help/status, Create playlist, and a header X. Verify Enter, Escape, contained keyboard focus, X return to +, success focus on the new chip, repeat-submission prevention, and dismissal blocking while pending. Failed network/device-storage writes keep the typed name and enable retry.
- Save an empty playlist, reload, and retain the selected chip and empty destination. Add restaurant inherits its membership; existing restaurant editing can add membership. Local empty rename/Trash/Restore must survive reload and preserve unrelated catalog entries.
- Reject blank/overlong names, normalized Unicode compatibility/case/spacing duplicates, reserved filter names, and names in Trash. Cloud mocks must verify the fresh catalog check before insertion, access/account changes, exact-key conflict, timeout/offline/retry, and insertion of only the new catalog row without restaurant writes.
- Keep local `foodlog-playlists-v1` separate from `foodlog-cloud-playlists-v1`; failed local persistence must not show an unsaved playlist as created. Restaurant-array export remains unchanged and omits standalone empty playlist catalogs.
- At 320px in both themes, Create playlist spans the footer and is at least 48px high. Keep its header X available and remove redundant Cancel. Check dialog containment at 515px as well; use a small floating-point tolerance for rendered geometry assertions. Preserve the existing typography, warm light/charcoal dark surfaces, and bronze focus treatment.
- Run `npm run check`, `npm run build`, and `npx playwright test tests/playlist-creation.e2e.spec.js tests/navigation-actions.e2e.spec.js` with disposable data and mocked Supabase responses. Capture evidence is in `docs/audit-screenshots/2026-10-04/playlist-create-*.png` and `playlist-rail-phone-light.png`.
- Exact-key database uniqueness does not make normalized creation atomic across simultaneous case/spacing variants. Live authenticated writes and physical-device keyboard/focus behavior remain unverified; do not create production test fixtures. Any server-side normalized constraint requires a separate reviewed mapping and schema approval.

### Single dismissal and content-sized dish menu (2026-10-04)

- Check header X icons and accessible names in photo contribution, gallery, dish details/review, restaurant review, playlists, quick metadata, Likes, and action sheets. No footer Cancel/Close remains; retain inline Cancel rename in Settings. X/Escape must use the existing close, focus-return, and draft handlers; pending playlist submission blocks both.
- Add dish must fit collapsed content at 320/390/515/1280px in both themes. No empty status strip may remain below its footer. Expand More details, scroll to photos, and keep the save controls in view; long/error/draft states may increase the height up to the viewport cap. Await accordion transitions before geometry checks.
- Retain Save & add another, camera/library choice, validation, draft reopening, and upload recovery. Import X cancels the pending import preview without importing data. Use disposable fixtures and mocked cloud responses.

### Behavior-preserving source cleanup (2026-10-04)

- Capture section construction and field expansion share helpers. Preserve section IDs, control nodes, inert/expanded state, focus, validation, and draft behavior when changing them. Empty guide methods have been removed; dish `go` still opens optional details when required.
- Source RPC checks must follow the current reliable-save path, while legacy migration contracts remain checked separately. A module-private function with no callers can be removed; public exports, data compatibility, dynamic selectors, and fallback paths need separate evidence before removal.
- CSS pruning must respect selector, property, value, priority, and conditional scope. The October 4 cleanup matched all computed styles, geometry, and form topology across 112 disposable local states before/after; run the full browser suite after further cleanup.

### Add restaurant visit states and flat details

- Not visited must hide/inert personal rating/review; Visited reveals them without opening More details. Shared description/photos remain usable before a visit. One More details disclosure exposes price, playlists, Bookmark, description, and photos without Plan it / Remember the visit submenus.
- Switch states after entering an opinion, close/Escape/reload, and recover it unchanged. Save must not silently drop the hidden opinion or mark a contradictory Not visited entry as visited. Keep the existing rating-required review validation and preserve rating-only drafts without a name.
- Untouched Bookmarks follow intent; explicit and recovered choices survive state changes. Existing-place editing retains other authors, photos, stored visit names, and playlist membership; private Bookmarks stay available on the restaurant page.
- Select multiple playlists, filter/clear search, Clear selection, create an explicit new name, and resume the draft. Keep comma-containing names as one array entry, inherit the selected browse playlist, reuse normalized equivalents, and reject reserved/local-Trash names. Enter must not accidentally save the restaurant.
- Empty and long catalogs must explain the next action and keep every match reachable inside a native bounded list. Toggling must not move adjacent rows. At 320/390/515/1280px, both themes/states need readable labels, keyboard access, >=44px targets, no horizontal overflow, and persistent Save. See tests/restaurant-form.e2e.spec.js and docs/RESTAURANT_FORM_UX_2026-10-04.md.

### Nested scrolling (2026-10-04)

- With long playlist/location/cuisine catalogs, scroll inside each list, then continue downward at the bottom and upward at the top. The surrounding Add restaurant form must move without closing, changing selections, or losing the draft. Wheel input and native mobile touch swipes are covered in `tests/scroll-chaining.e2e.spec.js` with disposable local fixtures and blocked non-local traffic.
- Keep background-page position fixed while the form is open. Ordinary desktop restaurant/detail panels and Settings catalog lists permit native ancestor chaining; full-screen mobile details, outer sheets/dialogs, horizontal galleries, and page zoom restrictions retain their boundaries.
- Run the scroll suite alongside `lookup-selection`, `restaurant-form`, `navigation-actions`, and mocked `lookup-management` browser suites. Verify physical Safari/iOS and Android before claiming device coverage; Chromium mobile emulation does not establish it.

### Visible Google Maps capture (2026-10-06)

- The first Google Maps link must be visible in the Locations group immediately after Restaurant name in Add/Edit restaurant. The group explains that location details are optional. The full-width input, helper, URL keyboard, and 48px input fit 320/390/515/1280px in light/dark themes. Newly entered complete URLs preview after a pause or blur, with explicit keyboard-accessible Apply details. Failure reveals a 44px Retry link action. Check debouncing, stale-response cancellation, close/success cleanup, and the accessible input label.
- Check a full URL, preview before applying, preserve typed name/location, save/reload the URL, and close/reopen a URL-only draft. Short-link failures must allow retry and manual saving. Changing the URL or closing/resetting the form invalidates older pending results and previews. Maps remains optional and does not block a name-only save.
- A location/cuisine popup must stay above Save; clicking Save with an unconfirmed lookup still runs normal validation. Preserve top-layer menus and wheel/touch edge handoff.
- Run `npm run check`, `npm run build`, and `npm run test:e2e -- tests/maps-capture.e2e.spec.js tests/restaurant-form.e2e.spec.js tests/lookup-selection.e2e.spec.js tests/scroll-chaining.e2e.spec.js` with disposable fixtures and mocked link resolution. See docs/MAPS_CAPTURE_UX_2026-10-06.md for research and evidence.

### Add restaurant audit corrections — 2026-10-06

- A name-only save stores empty price and renders no price tag. All four explicit tiers still save/filter with their original codes. Not sure yet clears a tier; restored drafts and edits preserve existing price choices and other records.
- Before any reload, verify All/Not visited/Visited, playlist/Unsorted, and Bookmark counts after a local save. The mocked cloud test holds the post-save remote reload to verify optimistic counts and the empty price RPC payload.
- Check Maps automatic preview while a lookup is open: the menu must stay anchored and above Save. No partial or unrelated URL should reach the resolver; edits clear previews and cancel older work.

### Restaurant tap and hold ownership

- After holding a row or opening its context menu, dismiss the menu and tap the same or another restaurant once: detail must open on that first fresh tap. A cancelled hold may produce no trailing click; it must not leave a flag that eats the next gesture.
- Enter/Space activation after menu dismissal must work. The original hold-generated row click must remain suppressed so the hold does not also open detail.
- Scroll, blur, pointer cancellation, a second pointer and removal of the held row cancel a pending menu. Normal short touches with small finger movement, post-scroll taps, and a touch during mocked row refresh retain first-tap activation.

- Swipe Back, then tap a revealed restaurant before the 180ms closing settle ends. That single tap must open the chosen place after history returns, with no duplicate history entry; Back and Forward must still work. Also check settled taps at 250ms/650ms, interrupted/cancelled swipes, and reduced motion. Use native coordinate input without waiting for locator actionability, which otherwise hides this timing defect.

### Startup presentation

- Delay app JavaScript: the empty-journal hero is hidden in the initial HTML. Delay session, approval, and collection responses independently: approved editors never see temporary guest/waiting access panels, and an unresolved collection never looks empty.
- After resolution, real guests retain Google/email, pending accounts retain approval status/Check approval, and a confirmed empty collection retains the introductory hero. Failed auth ends loading; access errors still offer retry. No cached permission may grant editing before verification.
- `tests/startup-stability.e2e.spec.js` uses delayed mocked responses and disposable rows; `tests/restaurant-taps.e2e.spec.js` covers first taps during/after swipe closure and history return.
- Guest startup requests photo thumbnail paths in the collection read. On older schemas, retry only after a recognized optional-column error, omit the missing columns, and show the original photos when thumbnails are unavailable.
- Block app.js and check the initial playlist/count slots and four responsive photo-region loading rows. The first application render reuses one All places chip, removes placeholders when cached/remote rows arrive, and never leaves duplicate disabled chips. Approved accounts keep Add/Bookmarks slots through startup; those controls must be disabled before real approval and enabled immediately afterward, without waiting for restaurant reads. Confirmed guests/waiting accounts retain their existing restricted UI.
- A real first service-worker install/claim must leave a matching document's timeOrigin unchanged. Unit checks cover older documents (one reload), legacy worker timeout, message-port release replies, and a controller replaced during the handshake. Preserve OAuth callback bypass and network-first document loading. The build emits modulepreloads for the eager graph, excluding dynamic imports.

### 2026-10-25 restaurant menu regression contract

- `tests/restaurant-menu.e2e.spec.js` uses mocked remote responses and disposable records only. Verify dishes-first order with and without ratings at desktop/phone widths, including 320px, light/dark themes, full-width photo-led dishes, complete gallery/review access and accurate score-only versus written-review counts.
- Section jumps focus H3 headings clear of sticky Back/section controls; the current-section indicator follows jumps and scrolling. Empty photos retain upload access without an irrelevant navigation choice.
- Scroll a desktop place, select an unseen place, and check its title starts in view. Return to the first place and retain its prior position. Keep existing Back/Forward, deep dish-search, fractional carousel, unchanged-node and realtime-update tests.
- Keep all existing personal review/photo/name shortcuts, permission boundaries, likes, attribution, Trash and draft recovery tests. A compact preview omits timestamps and empty-like filler; full review timestamps and all authored content remain available.


### Photo-led restaurant presentation (local revision, 2026-10-26)

- `tests/photo-led-layout.e2e.spec.js` serves a licensed real photo with fabricated records and blocks external traffic. Verify full-width landscape list photos on phones, substantial side-by-side photos on desktop, no blank image borders, full wrapping names, and identical media-region geometry/placement with centered initials when photos are absent. Check 320/390/515/1024/1440px and both themes.
- Dish photos precede full-width score/opinion content; contribution/like controls follow. Verify photo pagination, unchanged original source and contain fitting in the gallery, complete credit/reviews, focus return, and no oversized empty dish-photo region. Responsive sizes must allow full image candidates when small copies are insufficient.
- Keep the existing navigation, gesture, saved-position, permission, photo-recovery, review, likes, drafts and Trash suites. Original photo files, data/schema and production records must remain untouched.


### Organized restaurant header and dish actions (local, 2026-10-26)

- `tests/restaurant-organization.e2e.spec.js` reproduces the sparse, no-photo review state with fabricated local records. Check the grouped Bookmark/More utility controls, full-width facts, absence of a blank Maps slot, aligned Review/Photos and Like/Edit details rows, and clear touch targets in both themes. Preserve review/photo/name-only forms and their exact focus return.
- A pressed bookmark icon keeps its explicit Add/Remove accessible name and tooltip. More opens the existing restaurant action sheet and returns focus. No content or capability is hidden by these layout changes.
- Check 320/390/515/980/1024/1440px overflow, long names/people, missing metadata, and large photo cards. Section jumps must keep headings below the shorter sticky navigation while updating the current indicator. Empty review text stays readable without a dashed container; keep one separator at section transitions.

### Compact restaurant header and desktop density — 2026-11-01 (local)

- `tests/photo-led-layout.e2e.spec.js` checks both themes: inline score/count in a ≤56px row, ≥44px review controls, editing/focus return, unchanged Maps destination, large hero and compact phone information. Desktop photos must not inflate list rows; missing-photo geometry remains consistent.
- After scrolling the desktop detail, the section bar must meet its top/side inner borders with no exposed photo strip. Verify all three selected tab views and stable bar placement, including short/empty panels (unified tabs supersede the earlier section jumps and reading indicator). Recheck 320/390/980/1024/1440px, long names, no photo, no Maps, unrated places and guest restrictions. Preserve return scroll, carousels, keyboard focus and drawer gestures. [Evidence](docs/compact-restaurant-2026-11-01/IMPLEMENTATION.md).

### Interaction continuity — 2026-12-01

- Toggle All and Top rated several times while the dish tabs are pinned. The scroll offset and focused filter stay fixed as cards reorder. Repeat with Reviews and Photos filters, including shorter results. Expand a long Good to know note with the keyboard and verify its beginning stays in view.
- In Dish Detail, change the review filter after paging to another photo. The carousel node, selected photo, and keyboard focus stay in place. The mobile sheet stays expanded through nearby scroll changes and collapses near the top. Reduced motion skips the height transition.
- On Browse, remove focused filter chips and verify focus moves to a remaining chip or Filters. In a searchable quick menu, verify the no-matches state and immediate reopen by keyboard.
- The local 15-dish Chromium fixture recorded a 700px jump and 14 layout passes across four filter changes before the fix. After the fix, the scroll offset stayed fixed and Chromium recorded seven layout passes in the same run.
- Maps tests cover non-success responses and a shared timeout across redirects. The dish photo, recoverable removal, and likes contracts ran in disposable local PostgreSQL.

### Unified place tabs — 2026-11-01 (local; supersedes review-sheet checks)

- Three `role=tab` controls select one visible/focusable `tabpanel`; no navigation modal/backdrop. Check selected state, Arrow/Home/End, keyboard/reduced motion, rapid switching and stable bar position on short/empty views.
- On phones, swipe left on a dish card or tab bar for the next section and right on a photo tile for the previous one. Verify stationary scroll and tab-bar position, unchanged restaurant history, bounded tab order, cancelled or short drags, and reduced motion. Vertical scroll, photo paging, fresh taps and the left-edge Back gesture remain available. [Browser-level touch coverage](tests/place-detail-redesign.e2e.spec.js).
- Photos opens the full library. Tab clicks, keyboard selection and swipes keep current scroll even for short panels; hero photo-count still scrolls to Photos. Preserve per-place filters, keyed dish/carousel nodes, native image zoom/dismiss/focus, View dish and Make it a dish, main-photo choice, upload/Trash and empty-state contributions. Header score/photo-count use the same views.
- Review edits/drafts/moderation/Undo stay usable without closing the panel. Check live refresh, place changes, browser navigation, dish search and 320px/desktop in both themes. [Evidence](docs/place-tabs-2026-11-01/IMPLEMENTATION.md).


### Dish cards / star contrast — 2026-11-02 (local)

- Each dish has one rounded outer boundary containing its photo, review, actions and likes, including missing-photo, guest and long-name cases. Preserve carousels, More, contribution dialogs and keyed return state.
- Restaurant header has a 12px top gap; sticky tabs still meet panel edges when scrolled. Photo dimensions remain.
- Empty input stars are outlined, selected stars solid; verify half-stars, keyboard/tap/drag, Clear and save in all four rating forms, both themes and narrow phones. Physical Safari remains unverified. [Evidence](docs/dish-cards-2026-11-02/IMPLEMENTATION.md).


### Rendering continuity fixes — 2026-11-02 (local)

- `tests/render-stability.e2e.spec.js`: short Reviews retains deep scroll after realtime refresh and height shrink/growth; scrolling back toward the header stays authoritative. Photos retains its exact focused node on refresh. A saved dish main photo becomes the first visibly selected card image.
- Hold/fail optional Likes: primary collection appears, known Likes remain, and newer generations/account responses win. Preserve confirmed own reactions and the existing real-access gate.
- Hold/fail the next original: old bitmap is hidden, management is disabled, Next/Previous and Close work, stale load/decode/error callbacks do not win. Rapid Next/Close/reopen cannot retain old paging animation or clear the reopened image.
- Re-run existing recovery tests for picker expiry, full batches, IndexedDB failure/retry, interrupted uploads, confirmation-before-insert and lost responses. No production writes. [Evidence](plans/render-motion-audit-2026-11-02/IMPLEMENTATION.md).

## Popup continuity (3 November 2026)

`tests/overlay-polish.e2e.spec.js` covers compact card fit at 320/390/1024/1440px in both themes, 44px controls during entry, menu alignment/placement, accessibility, immediate keyboard/reduced motion, the immediate-close fallback, and rapid close/reopen without stale input resets. `tests/overlay-motion.test.js` covers delayed visual cleanup ownership. Native logical close must remain synchronous; closed animated surfaces must leave the focus/accessibility tree immediately. Flush any pending playlist reset before filling a reopened editor. Never defer upload queues, draft persistence, permission checks or save acknowledgement behind an animation. Preserve the existing capture fields, reviewer ownership and confirmation/Trash behavior. [Decision/evidence](docs/popup-polish-2026-11-03/IMPLEMENTATION.md).

## Multiple restaurant locations

- Add or edit a restaurant with an area-only branch and a Maps-only branch. Verify draft restoration, explicit new-area confirmation, independent link checks, removal and promotion of the next branch, and single-link behavior after returning to one location.
- Check that the detail chooser opens each saved link, an in-app data refresh keeps the chooser open and retains focus, secondary areas match search and filters, and the desktop Map shows a pin per coordinate-bearing branch. The location filter should keep only pins in its area.
- Run `npm run test:e2e -- tests/restaurant-locations.e2e.spec.js tests/maps-capture.e2e.spec.js tests/lookup-selection.e2e.spec.js`. Use disposable database fixtures to check the additive migration, idempotent saves, batch import, older payloads that omit branches, and contributor RLS.

## Phone form choices and direct Maps entry

- At phone widths, opening Location, Cuisine, or Playlists focuses Close or Done. Search stays optional. A shorter, offset visual viewport keeps the sheet visible with an internally scrolling results list. Dismissing a lookup returns focus and keeps its original value. Creation still requires confirmation, and playlist selection survives search, Done, and draft recovery.
- Add another location opens and scrolls to one new card and focuses its summary. Tab reaches Google Maps link first, followed by Area. Save two links with blank areas and reopen both from the restaurant. The same flow supports named branches, removal, and independent link checking.
- On phones, adding the card keeps the keyboard closed. Tap the URL field and verify its label and input stay above the keyboard when the viewport shrinks or shifts. Tap to add again while a URL is focused. Paste a complete primary Maps URL and immediately add a location. One tap must open the new card and keep it visible when the first link's preview arrives. Check Chromium and WebKit on desktop and phone sizes. Keyboard activation, reduced motion, and draft or Edit restoration skip the reveal.
- Run `tests/capture-choice-sheet.e2e.spec.js` for narrow layout, touch scrolling, and focus. Keep the wide anchored-menu tests for keyboard navigation and scroll handoff. Simulated viewport changes cover geometry; actual keyboard behavior still needs physical-device checks.

## Add and Edit restaurant hierarchy

- On phones, tap the floating Add button. The surface stretches and rebounds once as the full-size form fades in. Type a name, then tap between Dine in and Order in. The pill moves without a blue flash or a replay of the opening motion. Keyboard focus stays visible.
- Tap Close or swipe the Add sheet down from its handle. On browsers with top-layer exit support, Close returns to the Add button and a committed swipe continues the same return from the finger’s release position. A short or reversed drag settles the sheet back open. The first tap on Add can reopen the draft during the exit. Unsupported browsers, an obscured Add button, keyboard activation, and reduced motion use their existing dismissals. Save still opens Place Detail. Covered in [micro-motion](tests/micro-motion.e2e.spec.js) and [restaurant form](tests/restaurant-form.e2e.spec.js).
- Scroll to the bottom of Add, close it, then open an existing restaurant in Edit. Confirm Edit opens with the name visible, the saved Google Maps link does not open a preview by itself, and the review and saved secondary branches are collapsed. A name-only edit must retain their values. The review and branches must open with pointer or keyboard activation. Add with Visited must continue to open the review automatically.
- Try saving a collapsed branch with an invalid URL. The branch opens, the error appears beside the URL and is tied to it with `aria-describedby`, and focus moves to the field. Correct the URL and save with the other values intact. Also check that a blank restaurant name directs focus to the name.

## PWA precache, post-save photos, and icon placeholders (2026-11-27, live `06832bd`)

- Every eager `./lib/*.js` module imported by `app.js` or `index.html` must be listed in `sw.js` `APP_SHELL` (including `lib/overlay-motion.js`); `tests/safety-contracts.test.js` enforces this automatically so offline boots never miss a static import.
- Post-save `#successAddPhotos` must select the newly saved restaurant, open mobile detail (`<= 980px`) with history push, switch to the unified Photos tab, and invoke `#photoLibraryInput.click()` synchronously under the click gesture (never targeting the removed `#restaurantPhotoInput`). Covered by `tests/restaurant-form.e2e.spec.js`.
- `#sharedGallery` and `#photoLightbox` placeholders in `index.html` must use the precached `/icons/foodlog-portrait-192.png`, not the legacy `/icons/icon-192.png`.
- Run `tests/restaurant-form.e2e.spec.js`, `tests/restaurant-locations.e2e.spec.js`, and the Maps, capture choice, lookup, and scroll chaining regression suites with local fixture data.

## Menus and inline filters (2026-11-29)

- **Symptom fixed:** prices and scores rendered as "1 , 200" and "4 . 3". **Cause:** `font-variant-numeric: tabular-nums` on Schibsted Grotesk gives commas, points and "1" a full digit width. **Fix:** proportional numerals for price/score/count text in the 2026-11-29 layer of `styles.css`. **Do not regress:** don't put `tabular-nums` on Schibsted Grotesk inline text; `tests/menus-and-filters.e2e.spec.js` asserts it.
- **Symptom fixed during build:** a long-pressed row opened its menu at the top-left corner. **Cause:** object spread of a `DOMRect` drops its prototype getters (`left`/`right`), so the position became `NaN`. **Fix:** `anchorPosition()` copies the edges explicitly. **Do not regress:** never spread a `DOMRect`; `tests/filter-bar.test.js` covers getter-based rects.
- Inline filter chips must keep writing through `#locationFilter`, `#cuisineFilter`, `#priceFilter`, `#ratingFilter` and `#sortFilter` and dispatching `change`. Do not create a second filter state: saved prefs, URLs, the applied-filter strip ("Remove … filter" chips) and the Filters sheet depend on these selects.
- Place, dish and review menus stay native modal `<dialog>`s (focus return, Escape, backdrop dismiss and existing IDs/labels such as "Close place actions", "Share place" and "Edit restaurant details"). They're positioned by `openAnchoredMenuDialog()` at every width; the old phone bottom-sheet swipe binding was removed on purpose.
- Focus the restaurant action invoker before `showModal()` so WebKit can restore it after pointer dismissal. Cancel pending focus callbacks on close and reopen. When Edit opens the restaurant form, focus belongs to that form. Run `npx playwright install webkit` once, then `FOODLOG_TEST_WEBKIT=1 npm run test:e2e -- tests/menus-and-filters.e2e.spec.js` for desktop and phone-sized Chromium and WebKit coverage.
- Quick-filter edge fades follow horizontal overflow. Verify both scroll ends and resizing to a width where all chips fit. Keyboard focus may scroll a chip into view after its menu opens. Keep the menu anchored while the chip is visible. The list, visible count, and Filters footer share one set of matches during a render. Playlist normalization can change the selection during that render, so its count must use the new selection. The map calculates matches after its asynchronous loader completes.
- Theme: no saved `plate-log-theme` means Auto (device). The inline boot script in `index.html` already treats a missing key that way; keep both in sync.
- `lib/filter-bar.js` is an eager module and must stay in `sw.js` `APP_SHELL`.
- The unchanged production source at `6ce92b2` had 10 Chromium E2E failures in the local baseline. They were `foodlog.e2e.spec.js:569` and `:729` (both projects), `guided-capture.e2e.spec.js:392` (both) and `:187` (mobile), `render-stability.e2e.spec.js:5` (both) and `foodlog.e2e.spec.js:1193` (mobile).
- The local refinement ran the full suite with the opt-in WebKit projects. It passed 542 cases and reproduced the same ten baseline failures with matching error headings.

## Shared spacing and split-pane bounds

- At 320px, Filters has two equally sized stacked actions with the same 48px minimum target and 12px gap. The footer must leave the controls enough room to scroll. Quick-filter focus indicators stay inside the chips at both ends of the rail.
- At widths just above the split-view breakpoint, review text, scores, and actions stay inside the restaurant detail pane. Dishes, Reviews, and Photos use the same 16px top inset below the tabs.
- Restaurant and dish capture use the same header, field, and footer insets at each width. Check a short landscape viewport with a long place name and verify the dish dialog still contains its entire footer.


## Compact browsing and place actions · 2026-12-12

- At 390 × 844, keep search beside the wordmark, align the playlist rail with the cards and start the first card within 200px on the default editor feed. At 320px retain three rows and keep the sort action beside visit status.
- Check Grid and Split with search and visit filters. Keep the result position stable when applied filters appear. At 981px both journal sections must remain reachable.
- With multiple memberships, expand the playlist count using the keyboard. Check that the Dishes, Reviews and Photos actions sit below the visible scroll area and retain their focus and motion behavior.
- Coverage lives in [browse controls](tests/browse-controls.e2e.spec.js), [journal flows](tests/foodlog.e2e.spec.js) and [phone layout](tests/ux-upgrade-2026-12-02.e2e.spec.js).

## Shared devices and save recovery · 2026-12-12

- Create an offline restaurant in an approved fixture account. Emit three partial updates for another restaurant. Check one pending entry and stable counts. Sign out and refresh as another editor during an outage. Neither guest nor second editor sees the first editor’s private flags or pending work. Return as the original editor and verify recovery. See [account tests](tests/auth-access.e2e.spec.js).
- When initial refresh fails, a bookmark tap must report that nothing changed. When device storage rejects a restaurant, retain form contents. Retry creates exactly one place. See [restaurant form](tests/restaurant-form.e2e.spec.js).
- Verify a pending dish edit leaves its prior published name available to guests. Check [dish shortcuts](tests/dish-shortcuts.e2e.spec.js).
- Cross-section suggestions must predict the destination count under the same filters. Reset stays in Saved. Short queries clear from the field. After returning from a match, recall or forget recent terms. See [browse controls](tests/browse-controls.e2e.spec.js) and [navigation](tests/navigation-actions.e2e.spec.js).

## Menu and photo review · 2026-12-12

- Use disposable images. Check one photo and a selection wider than the phone. Inspect the full frame, change the selected photo, remove it and verify the remaining image and upload count. Removing the last photo must focus Choose photos. Cancel must leave the library unchanged.
- Mix in a non-image or an image above 20 MB. Identify the invalid item, keep the other photos and disable submission until the selection is valid. At 320px, verify a multilingual destination and both footer buttons fit.
- Check keyboard focus, contrast, dismissal and viewport bounds in the account, place, dish and filter menus. See [photo review tests](tests/ux-upgrade-2026-12-02.e2e.spec.js) and [menu coverage](tests/menus-and-filters.e2e.spec.js).

## Design 4.0 · 2026-12-22 (local, `design4.0-food-first`)

Earlier entries about card shape, spacing, control placement, pill bounce or thumbnail size describe Design 3 and no longer apply. Their data, focus, gesture and scroll rules still do.

| Symptom | Cause | Do not regress |
|---|---|---|
| Swiping from the left edge over your own review did nothing | Own-review cards were excluded from swipe-back at every position | The first 24px always starts Back. Buttons and links are still excluded. |
| Add cover photo could not be clicked | The name overlay covered it | Overlays on photos use `pointer-events: none`, with their own buttons re-enabled. |
| Page scrolled sideways by 4px at 320px | Full-bleed margins assumed a 16px gutter | Phone `.content` keeps a fixed 16px gutter that matches the negative margins. |
| Hero photo reloaded after a rating change | The hero was replaced as one block | Keep `.detail-hero` and `.detail-hero-copy` in the reconcile lists in `lib/detail-view.js`. |
| Opening photo looked squashed | Uneven scaling from a portrait tile | `carryCoverIntoDetail()` scales evenly and animates a clip. |
| Text left a card with a long name or no photo | Fixed card heights | Names wrap in full; [Design 4 tests](tests/design4.e2e.spec.js) check that text stays inside. |
| Page shifted sideways while new cards appeared | Cards slide in by 14px and the feed has no side margin | Phone `.restaurant-list` keeps `overflow-x: clip`. |

Coverage: [layout and quote rules](tests/mixed-layout.test.js), [browser behavior](tests/design4.e2e.spec.js).
