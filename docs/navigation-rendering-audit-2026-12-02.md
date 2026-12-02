# FoodLog navigation and rendering audit

2 December 2026 · Verified against production baseline `805ca0e` and deployed as `d79eeba`.

The main defects were in the handoffs between screens. Opening or closing a place could change the feed underneath it. A background refresh could replace a focused control or leave new photo credits out of the rendered view. Editors and the photo viewer could outlive the place that opened them, so their original destination needed to stay explicit throughout the interaction.

## Scope

The audit covered cold and cached entry, shared links, Feed and Saved, search and sort, playlists, the desktop List and Map switch, Place Detail and its tabs, nested choice and action menus, capture forms and drafts, photo uploads, the library, and the viewer and review sheet. It exercised Back and Forward, rapid taps and gesture interruption, live updates, keyboard focus, light and dark themes, reduced motion, narrow portrait, short landscape, and desktop split view. Automated writes used local fixtures or mocked Cloud responses.

## Findings and fixes

| Priority | Finding | Implemented behavior |
| --- | --- | --- |
| High | A phone link to a place outside the saved cache could lose `?place=` during startup and open the wrong view. App Back could leave FoodLog when the user arrived from another site. | Keep the linked place selected through the first authoritative load and show its loading state while the record is pending. An app-created drawer uses its previous Feed entry. Back on an incoming link returns to Feed in the current entry. |
| High | Native Back could leave the gallery open over Feed. An inward drag could re-grab a closing drawer after the browser had already moved to the Feed URL. | Close the departed place’s read-only overlays and invalidate their pending focus callbacks. Native Back finishes its committed dismissal. App-initiated drags keep the reversible gesture. The next tap on an uncovered row can open it once the return settles. |
| High | A dish form could stay open through browser navigation and then resolve its draft or save against a different restaurant. A slow photo handoff could attach to a reopened editor. | Bind dish capture, duplicate checks, review, details, photo contributions, and draft recovery to the original restaurant. Keep Make it a dish tied to the opening form and wait for its source photo before creating the dish. Photo mutations keep their original destination if the viewer closes during a request. |
| Medium | Update order opened a new 52px row on phones. The last feed card could move during drawer navigation because hiding the dock removed its bottom clearance and the list gap. | Use the existing playlist row for Update order. Keep the count and sort on the visit row and keep applied filters in their own scrollable rail. Maintain the underlying feed’s geometry across drawer open and close. Restore the chosen row, or Search when the keyboard shortcut initiates the return. |
| Medium | At 320px, the visit and sort toolbar could wrap unexpectedly, email sign-in reached past its card padding, and the search hint clipped. A guest sign-in control could stay focusable behind Place Detail. | Fit sorting beside visit status at the narrowest width, constrain sign-in actions to their card, and use a shorter search hint. Make the covered guest card inert with the rest of the feed. |
| Medium | Realtime Browse edits rebuilt a focused row’s button and image. Photos updates rebuilt unchanged tiles, and a credit change on an existing photo could be missed. | Reconcile cards, detail tabs, photo groups and tiles by identity. Include actual photo sources and attribution in render fingerprints. Preserve surviving nodes, focus and loaded media. The same Dish Detail carousel stays mounted through review-only updates. |
| Medium | Action menus could retain old coordinates after resize. In a searchable filter menu, arrow or caret keys could be interpreted as list navigation, and Shift+Tab could miss Search. | Reposition against the current visual viewport while open. Measure the menu at its untransformed size. Keep the Search field’s native caret movement and make the handoff between Search and the result list explicit. |
| Medium | A filled restaurant editor could drop from scroll position 688px to 187px on the first closing frame. Expanded Dish Detail could collapse while exiting. | Retain their content and scroll through the exit. Apply the same cleanup timing to review forms and place photo confirmation. The logical close, draft handling and focus restoration still happen at dismissal. |
| Medium | Photo confirmation and image errors could shrink the viewer stage. Review filtering could reset the horizontal pill rail and lose its focused button. Some WebKit runs showed the viewer shifting sideways by up to 6px. | Position the confirmation and image error over the gallery; keep its established geometry and make covered controls inert. Keep review filters mounted with the current scroll and focus. Fit the dialog to its available viewport and scroll the filmstrip without moving its ancestors. |

## Verification

- `npm run cloudflare:check` passed 187 unit and contract tests, the production-format build, and the Worker dry run. The Impeccable layout scan returned no findings.
- The full desktop and phone Chromium run passed 596 checks with 36 configured skips. The focused Desktop Safari and iPhone 13 WebKit run passed 105 checks with five configured skips across navigation, menus, photo library and render stability. Both runs had zero failures. The final search hint and playlist wrapper markup received a narrow-width smoke check.
- Compared the feed’s first card with and without a pending sort. In the 24-place fixture the root scroll stayed at 6352px before, during, and after opening the last card in Chromium and WebKit. Also checked cold links with and without an unrelated cache, Back with a viewer open, and a queued next tap during drawer dismissal.
- Reproduced the route and rendering defects in a local copy of `805ca0e` whose assets matched production. In paired fixtures, Back from a cached shared link returned to the preceding entry on `805ca0e` and to FoodLog's feed on the candidate. A dish editor opened on one place and taken through browser Back to another saved to the newly selected place on `805ca0e` and to the original place on the candidate.
- Checked focused Browse buttons and images, Photos tiles and tabs, and Dish Detail carousels during mocked realtime updates. Both Chromium and WebKit retained the unchanged nodes and displayed the new attribution on a photo with the same ID.
- Sampled the restaurant editor before close and on the first Chromium exit frames at a 390px phone layout. Its 688px scroll offset and 709px height held while the sheet translated. Expanded Dish Detail held its 400px scroll offset during exit. The tested WebKit configuration used immediate native dismissal.
- Checked review, score-only, unrated, and place photos with the same stage, arrow, filmstrip and footer measurements. Exercised nested Escape, focus return, photo Trash confirmation, orientation/viewport changes and targeted Axe checks.

Physical Safari and Android gesture feel, hardware keyboard and assistive technology behavior, and installed PWA viewport behavior require device testing. Browser automation and a Cloudflare dry run provide local evidence. [Release verification](CLOUDFLARE_RELEASES.md#current-production-configuration).

## Implementation references

- Preserve one history entry per user drill-down and restore previous state during traversal. [MDN History API guide](https://developer.mozilla.org/en-US/docs/Web/API/History_API/Working_with_the_History_API)
- Keep screens still during asynchronous changes and avoid layout work on each animation frame. [web.dev on layout shifts](https://web.dev/articles/optimize-cls) · [web.dev on layout thrashing](https://web.dev/articles/avoid-large-complex-layouts-and-layout-thrashing)
- Contain focus inside the active dialog and return it to a meaningful control. [WAI dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) · [WAI keyboard guidance](https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/) · [WCAG 2.2 focus visibility](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum)

See [regression coverage](../REGRESSION_GUIDE.md#navigation-rendering-and-overlay-continuity--2026-12-02) and the [previous photo viewer release](CLOUDFLARE_RELEASES.md#current-production-configuration).
