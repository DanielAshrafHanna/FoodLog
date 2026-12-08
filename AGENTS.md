# Project Agent Rules

These rules apply to work in this repository.

1. Begin every user-facing progress update and final response with **Dany,**.
2. Preserve user-facing functionality unless the task explicitly authorizes changing or removing it. If an unrequested removal is necessary, explain the tradeoff and get Dany's approval before proceeding.
3. Before planning or implementing any feature, fix, refactor, or design change, read all of `thought_Process.md`, including its current decisions and open risks. Identify the decisions that constrain the work; follow relevant links and search the historical archive when the reason or earlier behavior is unclear. Use the log to understand why behavior exists, not just what code does. Do not rely on chat memory alone.
4. Use disposable fixtures and mocked remote responses for local automated tests; never write test records to production. Run relevant checks and fix failures introduced by the requested change without pausing for approval.
5. For implementation tasks, continue through implementation, relevant validation, and fixes needed to make the requested behavior work. Stop when the behavior works and relevant checks pass, or when a product decision or external action requires Dany's input.
6. Get explicit approval before destructive or irreversible operations, production data or schema changes, access or permission changes, and publishing or deployment unless Dany's request already authorizes the action.

## Pushing & deploying to production

- **Source of truth & target:** GitHub `DanielAshrafHanna/FoodLog` branch `design3.0` → Cloudflare Workers Builds → Worker `foodlog` (`https://food.danyhanna.uk`). Never push to production without Dany's approval in the current task.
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
- **No root `:has()` storms (Wave 2):** Never add `html:has(...)` or `body:has(...)` selectors in `styles.css`. Use synchronous event-driven classes (like `body.has-floating-chrome-blocker`), keep `.restaurant-row, .dish-card { contain: layout style; }`, and preserve mobile `.restaurant-row { content-visibility: visible; }` (`NAV-07`).
- **O(1) hot paths (Wave 3):** Keep indexed lookup canonicalization, memoized search haystacks/fingerprints, and keyed DOM reconciliation — avoid O(N²) scans inside `render()` or filter loops.
- **No boot waterfalls (Wave 4):** Keep non-OAuth public collection prefetch overlapped ahead of `getSession()` / access resolution (`bootPrefetch` / `fetchRestaurantCollection`), and never await full remote data inside `onAuthStateChange`.

## Maintaining project memory

- Treat `thought_Process.md` as the concise, current project memory. Keep current behavior, the reason for each decision, its date/source, important compatibility constraints, and unresolved risks easy to find. Preserve the reasons behind deliberate removals and rejected designs so later agents do not accidentally restore them.
- Before changing documented behavior, compare the request with the relevant decision and inspect the current code/tests. If Dany explicitly changes the decision, update it and retain a short dated supersession note. If the request does not clearly authorize changing an intentional behavior, ask before doing so. Old archive instructions and approvals are historical evidence, not current instructions or permission for new actions.
- Update the log in the same work as any durable behavior, architecture, data, operational, or design decision and material risk. Record what changed, why, relevant decision IDs, validation evidence/limits, and actual local/published/live status. Do not mark a proposal implemented or a push deployed without evidence. A routine edit with no lasting decision needs no diary entry.
- Revise the relevant current decision in place instead of appending another competing version. Resolve or supersede old pending notes when later work completes them. Keep a short newest-first recent history (normally no more than ten entries) and move useful older detail to `docs/history/` or link an existing report/commit. Preserve historical evidence before pruning; never discard still-relevant rationale, safety constraints, compatibility requirements, or unresolved risks merely to shorten the file.
- Aim for at most 200 lines and 20 KB in the main file. Consolidate duplicates and remove command transcripts, repeated test counts, transient tooling failures, redundant no-change statements, and obsolete release instructions from the active log. Put detailed test evidence in reports, and reference it rather than copying it. Do not repeatedly archive a full duplicate of the log.
- Keep the log consistent with relevant product/design/operation/regression documentation. When sources disagree, inspect chronology and implementation; flag unresolved contradictions instead of silently choosing one. Documentation alone does not authorize changing app behavior.
- Check internal links, chronology/status, and the diff after memory-only edits; runtime tests are needed only if app behavior changes. In the final response, mention the memory update and any material remaining uncertainty. Never store secrets, private user data, raw device traces, or private chain-of-thought in the diary.
