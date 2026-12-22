# Project Agent Rules

These rules apply to work in this repository.

1. Begin every user-facing progress update and final response with **Dany,**.
2. Keep what people can do; change how it looks freely.
   - **Fixed:** the guarantees in `thought_Process.md` (data, access, privacy, navigation, reliability), the quality floor in `DESIGN.md`, and the performance limits below. Removing a feature needs Dany's approval.
   - **Free:** layout, hierarchy, styling, motion, wording, and where a control sits. A design request authorizes changing any design default, including ones recorded as approved, as long as every action stays reachable. Do not ask permission for each one. Update the entry afterwards.
   - Tests that describe an old look are not guarantees. Update them with the design. First confirm the failure is not a real regression, and never loosen a test about data, access, focus, contrast, overflow or gestures to make it pass.
3. Before changing the app, read `thought_Process.md`, and `DESIGN.md` for visual work. Search the archives only when a reason is unclear. Archives explain the past; they do not limit new work.
4. Use disposable fixtures and mocked remote responses for local automated tests; never write test records to production. Run relevant checks and fix failures introduced by the requested change without pausing for approval.
5. For implementation tasks, continue through implementation, relevant validation, and fixes needed to make the requested behavior work. Stop when the behavior works and relevant checks pass, or when a product decision or external action requires Dany's input.
6. Get explicit approval before destructive or irreversible operations, production data or schema changes, access or permission changes, and publishing or deployment unless Dany's request already authorizes the action.

## Pushing & deploying to production

- **Source of truth & target:** GitHub `DanielAshrafHanna/FoodLog` branch `design3.0` → Cloudflare Workers Builds → Worker `foodlog` (`https://food.danyhanna.uk`). Never push to production without Dany's approval in the current task. Design 4.0 lives on `design4.0-food-first`; it goes live only when Dany approves merging it into `design3.0`.
- **Pre-push verification:** Run `npm run cloudflare:check` (syntax checks, Vitest unit/contract suite, `dist/` build, and `wrangler deploy --dry-run`) plus relevant Playwright E2E specs (`npx playwright test ...`) using disposable fixtures only. Never commit `dist/`, `config.js`, `build-id.txt`, or secrets.
- **Deploy trigger:** Commit cleanly on `design3.0` and run `git push origin design3.0`. Cloudflare Workers Builds automatically runs `npm ci && npm run check && RELEASE_CHANNEL="Design 3.0" npm run build` and deploys via `npx wrangler deploy`, preserving the dashboard custom domain and runtime secrets (`keep_vars: true` in `wrangler.jsonc`). Do not manually edit a Worker `VERSION` or commit `dist/`.
- **Post-push verification:** Wait ~60s for Workers Builds to finish, then verify live production independently from Git:
  1. `GET https://food.danyhanna.uk/api/health` returns `status: "ok"`, `channel: "Design 3.0"`, and `buildId` matching the pushed 7-char commit SHA.
  2. Live stamped `index.html`, `sw.js`, dynamic `/config.js`, and SHA-256 hashes of changed assets (`app.js`, `styles.css`, `lib/*`) match local source.
  3. If direct Cloudflare CLI verification/rollback is needed (`npx wrangler whoami` / `npx wrangler deployments list`), use existing Wrangler auth or ask Dany for a Cloudflare API token via `request_secret` (`delivery: "file"`). Never print or store tokens in repo files.
- **Database migrations:** Test additive SQL migrations in a disposable database first, get Dany's explicit approval before touching production Supabase, and apply migrations before pushing dependent frontend changes (`docs/SUPABASE_ROLLOUT.md`).
- **Record & rollback:** Record verified releases in `thought_Process.md` and `docs/CLOUDFLARE_RELEASES.md` (note: docs-only pushes also trigger a Workers Build with identical frontend assets). See `docs/CLOUDFLARE_RELEASES.md` for manual branch switches and immediate rollbacks.

## Performance invariants (enforced in `tests/performance-guardrails.test.js` & `tests/render-performance.e2e.spec.js`)

- **Bundling & SW (Wave 1):** Keep `app.js` bundled in `build.mjs`, copy only referenced `RUNTIME_ASSETS` into `dist/` (never master `-source.png` files), and keep `?v=${BUILD_ID}` shell scripts/styles cache-first in `sw.js` (while bypassing `/config.js` and OAuth callbacks).
- **No root `:has()` storms (Wave 2):** Never add `html:has(...)` or `body:has(...)` selectors in `styles.css` or `design4.css`. Use synchronous event-driven classes (like `body.has-floating-chrome-blocker`), keep `.restaurant-row, .dish-card { contain: layout style; }`, and preserve mobile `.restaurant-row { content-visibility: visible; }` (`NAV-07`).
- **O(1) hot paths (Wave 3):** Keep indexed lookup canonicalization, memoized search haystacks/fingerprints, and keyed DOM reconciliation — avoid O(N²) scans inside `render()` or filter loops.
- **No boot waterfalls (Wave 4):** Keep non-OAuth public collection prefetch overlapped ahead of `getSession()` / access resolution (`bootPrefetch` / `fetchRestaurantCollection`), and never await full remote data inside `onAuthStateChange`.

## Styles

- Put new styles in `design4.css`. The build places `styles.css` in `@layer legacy`, so `design4.css` wins at any specificity. Do not add `!important` or stack selectors to win.
- Remove legacy rules from `styles.css` only in a separate, tested step.
- For a visual change, look at phone and desktop in both themes, at 320px, with a long name, a missing photo and a pale photo.

## Maintaining project memory

- `thought_Process.md` holds what is true now and why, split into guarantees and design defaults. Label every new entry as one or the other. If it is about appearance, it is a default.
- Edit the current entry in place. Do not append a competing version or keep a trail of supersession notes; Git and `docs/history/` hold the past.
- Update it in the same work as a lasting decision or material risk. Routine edits need no entry. Never mark something live without evidence.
- Keep it under 200 lines and 20 KB, with at most ten history items. Put hashes, test counts and release evidence in `docs/CLOUDFLARE_RELEASES.md` or a report.
- Before pruning, keep safety limits, compatibility needs, deliberate removals and open risks. When sources disagree, check the code and dates, and say what you could not resolve.
- After memory-only edits, check links and the diff. Never store secrets, private user data or private reasoning.
