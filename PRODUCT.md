# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

FoodLog is primarily for Dany and a small group of friends who regularly collect restaurants they want to try, remember places they enjoyed, and compare opinions after eating together. Visitors may browse the shared collection without signing in. Approved editors maintain the collection, and a superuser manages access and data administration.

## Product Purpose

FoodLog is a shared memory and decision tool for eating out. It keeps restaurant plans, visits, dishes, photos, ratings, and personal reviews together so the group can remember what was good and decide where to go next. Success means adding an experience is quick, everyone can find useful context later, and choosing the next restaurant requires less back-and-forth.

## Positioning

Unlike a generic map bookmark list or a public review site, FoodLog combines a trusted friend group's restaurant list, dish-level opinions, individual ratings, photos, playlists, and shared decision-making in one private-to-edit but public-to-browse journal.

## Operating Context

- Friends add restaurants before or after a visit and attach location, cuisine, price, links, photos, dishes, ratings, and notes.
- Location/cuisine selection searches preferred names and aliases, offers familiar cuisine choices, and requires explicit confirmation to create a missing shared entry. Both fields stay optional; no owner-only creation restriction is added.
- Lookup identity uses conservative case/spacing/Unicode equality and registered aliases. Fuzzy matches are suggestions, never automatic merges. Production spelling changes and uncertain geographic/category merges require a reviewed mapping.
- The group browses through search, filters, sorting, playlists, list view, and map view.
- People record individual restaurant and dish opinions, mark places they want to visit, and share direct links.
- Approved editors authenticate through Supabase. The superuser handles approvals, imports, exports, and administration.
- The product runs as a responsive website and installable PWA, commonly used on phones while discussing where to eat.

## Capabilities and Constraints

Restaurant prices are approximate EGP per person: Quick bite 0–450, Casual 450–1,200, Treat 1,200–2,000, and Splurge 2,000+. Existing price tiers retain their stored codes. New restaurants start with “Not sure yet”; an unspecified price has no price tag and can be selected again to clear a tier. The restaurant form has no manual Visited by picker: Visited/Mark as visited records the current person's display name; earlier visit names stay saved. This history is not an account-linked attendance system.

- Preserve restaurants, dishes, photos, ratings, reviews, visited/liked state, Bookmarks, playlists, search, filters, sorting, list/map views, deep links, realtime sync, approval workflows, themes, import/export, admin controls, and PWA behavior.
- The implementation remains vanilla HTML, CSS, and JavaScript with Supabase and a Cloudflare Worker.
- Production data, schema, storage, and deployment stay untouched until local and isolated staging verification is complete and Dany explicitly approves production rollout.
- Removing a feature or something people can do needs Dany's explicit approval. Moving, restyling or regrouping it during a design request does not, as long as it stays reachable.
- Destructive content actions must be recoverable through an indefinite Trash system. Storage files associated with trashed content are retained.
- Dany explicitly removed “Pick Our Next Place” and group voting on 2026-09-11. Keep restaurant browsing, playlists, and contextual reviews; old picker links fall back to Places. Do not restore the removed workflow without a new explicit request.

## Brand Commitments

- Product name: FoodLog.
- App icon: Dany's supplied portrait-only artwork (October 12, 2026) remains the browser and installed-app logo.
- Website header: Dany's supplied Dany’s Palate wordmarks replace the portrait and FoodLog text, with separate artwork for light and dark mode. Preserve both supplied artworks.
- Current design: Design 4.0, food first. See [DESIGN.md](DESIGN.md).
- Voice is direct, warm, and functional. Controls use plain verbs and error messages explain recovery.
- The interface should feel like a contemporary shared dining journal, not a generic analytics dashboard.
- Both light and dark themes remain supported. Dany’s October 12 palette uses White, Dark Teal (#073D4A), Dusty Taupe (#A78C76), and Turquoise Surf (#1EA1C2), with accessible derived tones and separate semantic status colors.

## Evidence on Hand

- The repository contains a working production interface and real product copy in `index.html`, `styles.css`, and `app.js`.
- `REGRESSION_GUIDE.md` records behavior that must remain intact, particularly OAuth/PKCE callback handling, service-worker behavior, version stamping, mobile layout, ratings, bookmarks, and playlists.
- `supabase-schema.sql` documents the current database, RLS, triggers, and storage model.
- The production collection already contains real restaurants, dishes, ratings, reviews, photos, playlists, and editor accounts. That content must never be copied into local fixtures or visual mockups without explicit permission.

## Product Principles

1. Protect shared memories before optimizing convenience.
2. Make the next useful action visible and reveal advanced controls through clearly labeled disclosures.
3. Preserve each friend's opinion instead of flattening the group into one score.
4. Keep browsing fast and welcoming while making editing deliberate and accountable.
5. Prefer recoverable, logged changes over irreversible operations.

## Accessibility & Inclusion

Core workflows must be operable with keyboard, touch, and assistive technology. Visible labels, focus states, reduced-motion support, clear contrast, 44px minimum touch targets, and responsive layouts are required. Gesture shortcuts may supplement but never replace visible controls.

The owner account can manage location/cuisine labels in Settings. Renaming retains old aliases and stable IDs; deleting removes an entry from suggestions while retaining saved associations and offering Restore. Ordinary editors cannot invoke catalog administration. Dany explicitly confirmed New Cairo/tagamo3/tagamoo3 equivalence on 2026-10-03; these now share New Cairo, including the existing typo New cauro. Other ambiguous names remain separate.


## Dish capture and contributions

Add dish follows the restaurant form: name first, optional More details, persistent Save, and Save & add another. Preserve rating, review, earlier liked-by names, camera/library selection, drafts, and recoverable Trash. Approved contributors can add/edit their review and add photos using visible controls on each dish; dish managers open More for Edit dish details (a dedicated name-only dialog) and whole-dish Trash, including all its photos and reviews; long press remains an alternative. Personal review Trash stays in the review editor and review actions. Add photos opens a photo-only dialog and never modifies reviews or their drafts. A device-storage failure attempts direct photo upload from the live selection; a failed upload keeps Retry available and clearly explains when no reload recovery copy exists.


## Account access

Viewing remains public. Signed-out visitors can use Google or email from the sign-in dialog. Desktop also shows both above the journal; phones show one Sign in button there. Creating an email account confirms the address before sign-in when the provider requires it. Authentication never grants editing by itself: the existing approved_users check and owner approval remain authoritative. Unapproved accounts can browse and check approval from the visible status strip.


## Account-owned dish likes

Dish creation and detail editing have no editable Liked by field. A separate card row lets approved people add/remove their own like, shows the group’s names and initials, and opens a non-modal people panel. Likes do not require a review or dish ownership and never change ratings/photos. Earlier text names remain visible as Earlier likes; do not guess account matches or erase them. Account reactions use the additive dish_likes migration, applied to production on 2026-10-03 with Dany’s explicit approval; existing table contents and approval policies were verified unchanged. Existing owner approval stays authoritative. Cloud reactions require a connection; device-only mode persists one local identity.

## Restaurant browsing and creation navigation

On phones the Dany’s Palate wordmark, search and account menu share one row. Dine in and Order in act as the page title, with visit status and playlists in one rail below. Approved editors and local users have a Feed / Saved dock and a separate Add restaurant button. Place details keep contribution actions below the scrolling content. Browser history, swipe, filters, scroll positions and drafts survive navigation. Desktop defaults to Grid with a detail drawer and remembers Grid or Split. Map remains available on desktop.

Saved is private. In Saved, playlist and visit counts reflect only saved places in the current section. Shared playlist membership and visit status do not change. Browse cards show the price tier. Details and filters include the EGP range. Open the playlist count on a place to see all its memberships.

## Playlist creation

Approved cloud editors and local-only editors can create a playlist from the list-plus icon on the playlist rail using a name-only New playlist dialog. An empty playlist is a saved destination, survives reload, and becomes selected without changing other browse filters. Add restaurant inherits the selected playlist; existing restaurants can join through Edit restaurant. Empty local playlists support the existing rename, Trash, and Restore workflow.

Creation trims and collapses whitespace, checks Unicode compatibility/case/spacing equivalents, reserves filter names, and directs names already in Trash to restoration. Failed saves retain the entered name for retry. The existing cloud approval policies remain authoritative; no new permissions or migration is required. Restaurant-array exports keep their existing format and omit standalone empty playlist catalogs.

## Menu dismissal and dish capture sizing

Menus have one accessible header X; footers contain task actions rather than duplicate Cancel/Close controls. Inline Cancel rename still exits its Settings subtask. Add dish fits its content, expands up to the viewport limit, and scrolls optional details while retaining Save dish and Save & add another. Existing draft recovery, approval requirements, and upload retry behavior remain.

## Restaurant capture and visit context

Add restaurant starts with the required name, followed by an optional Locations group, Cuisine, and visit status. The optional Google Maps link stays separate from the name. Full links save directly and short links expand in the background. Failed checks retain the URL and offer Retry link without blocking Save. Opening Edit displays the saved link without starting a check. Choosing Visited in Add reveals personal rating and review. Switching to Not visited preserves unsaved opinions and requires an explicit decision before saving them. Edit starts at the name and shows the personal review in a collapsed row. Shared price, playlists, description, photos, and the Add to Saved choice are under More details. Existing-place editing preserves historical visits and other people's content. Private saves remain available on the restaurant page.

Add another location opens a branch inside Locations and brings it into view. Enter a Google Maps link, an area, or both. The phone keyboard opens when a text field receives focus. Saved secondary branches appear as expandable rows in Edit. The restaurant page shows a chooser for multiple locations or Maps links. Search and the location filter include every named area. Desktop Map shows pins for links with coordinates and narrows them by the selected area. Reviews, dishes, photos, and visit status belong to the restaurant.

On narrow screens, Location, Cuisine, and Playlists open a focused sheet with choices ready to browse. Tapping Search opens the keyboard and keeps results within the visible area. Selected lookup values and playlist membership remain visible after returning to the form. New names still need explicit creation, and dismissing a lookup keeps the last selected value.

Playlist membership uses searchable checkbox rows and explicit creation, preserving selection through filtering. Exact case/Unicode/spacing-equivalent names reuse the existing choice. New choices save with the restaurant; empty-playlist creation remains on the rail. Membership and drafts use arrays so commas inside names never split an entry.

## Dish opinions in photo viewing

While paging through the Photos library or a dish’s photos, the image, arrows and filmstrip stay in position. The same compact footer shows the active photo’s name and credit. The dish name opens the dish from the library. Rated dishes show a Reviews button with the group average and rating count. Tap Reviews or swipe up on the unzoomed photo to read full notes, scores and the dish verdict in the reviews sheet. Score-only entries remain readable, and unrated dishes and place photos have no review panel. Swipe down on the image to dismiss the viewer. The reviews sheet scrolls on its own and returns focus to Reviews when dismissed. [Photo viewer decision](thought_Process.md) · [Regression coverage](REGRESSION_GUIDE.md#photo-viewer-review-context).

The November 1 density refinement keeps the large restaurant photo while tightening its identity, facts and rating/review row. Desktop list cards size to their content rather than the image dimensions; the section bar spans the detail panel and pins flush while scrolling. All existing review, Maps, Bookmark, More, photo and navigation behavior remains. [Decision and validation](docs/compact-restaurant-2026-11-01/IMPLEMENTATION.md).

## Place page

A place opens on Dishes, or on Reviews when it has reviews and no dishes. A tab someone chooses is kept for that place during the session. Dishes, Reviews and Photos are real tabs with keyboard support; switching keeps the scroll position and adds no history entry. This is a journal of tried dishes, not a full menu, and dish prices are never inferred. Ratings include score-only entries; written reviews are counted separately. Originals stay complete in the photo viewer.

Appearance lives in [DESIGN.md](DESIGN.md). Earlier dated layout notes are in the [archive](docs/history/PRODUCT-through-2026-12-22.md).
