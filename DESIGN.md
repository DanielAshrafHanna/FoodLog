---
name: FoodLog — Light Porcelain & Teal / Dark Warm Graphite & Lagoon Teal
description: A calm, editorial shared dining journal with stable motion, inset sheets, and direct navigation.
colors:
  canvas: "#f7f8f8"
  surface: "#ffffff"
  dark-teal: "#073d4a"
  dusty-taupe: "#a78c76"
  turquoise-surf: "#1ea1c2"
  turquoise-text: "#09768f"
  ink: "#142f38"
  quiet-ink: "#52676e"
  hairline: "#dce5e7"
  selection: "#e5f1f3"
  warm-surface: "#f4eee9"
  warm-text: "#765c48"
  dark-canvas: "#090909"
  dark-surface: "#282624"
  dark-surface-soft: "#33312f"
  dark-menu: "#30302f"
  dark-selection: "#403c38"
  dark-text: "#f8f5f0"
  dark-muted: "#cbc5bd"
  dark-accent: "#7cc4d2"
  dark-accent-text: "#8fd0dc"
  rating-amber: "#d97706"
  rating-amber-ink: "#9a4e04"
  dark-rating: "#f5b959"
  dark-viewer: "#0b0a09"
  danger: "#a13e34"
  dark-danger: "#f0a496"
typography:
  display:
    fontFamily: "Schibsted Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(2rem, 4vw, 4rem)"
    fontWeight: 700
    lineHeight: 0.96
  headline:
    fontFamily: "Schibsted Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(1.875rem, 3.2vw, 3rem)"
    fontWeight: 700
    lineHeight: 0.96
  title:
    fontFamily: "Schibsted Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.1875rem"
    fontWeight: 700
    lineHeight: 1.05
  body:
    fontFamily: "Atkinson Hyperlegible Next, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "Atkinson Hyperlegible Next, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 650
    lineHeight: 1.2
rounded:
  small: "8px"
  compact: "10px"
  control: "12px"
  sheet-control: "14px"
  group: "16px"
  surface: "18px"
  sheet: "28px"
  pill: "999px"
spacing:
  xsmall: "4px"
  small: "8px"
  medium: "12px"
  large: "16px"
  xlarge: "24px"
  xxlarge: "32px"
  display: "48px"
components:
  button-primary:
    backgroundColor: "{colors.dark-teal}"
    textColor: "{colors.surface}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "44px"
  button-secondary:
    backgroundColor: "#ffffff"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "0 14px"
    height: "44px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "44px"
  ticket:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "14px"
---

# Design System: FoodLog — White, Teal & Taupe

## Capture form refinements

- Start both forms at Restaurant name. Mark this field Required and give it a subtle 5% accent surface tint. Reserve the stronger outline for actual focus. Keep mobile opening keyboard-free and desktop focus on Restaurant name. Use one persistent Save restaurant action.

- Put the Locations group and Cuisine after the name, then compact visit-intent choices in Add. Visited opens the optional personal rating and review beneath the choice. Not visited hides those fields while keeping draft values. Edit shows a collapsed personal review row with the current rating when available. One flat More details area contains price, playlists, private Bookmark for Add, shared description, and photos.
- Keep the first Google Maps link visible in the optional Locations group as a flat field (no nested card or `Apply details` preview box). Use a URL keyboard, link glyph, full-width input, and short visible help. Full Google Maps URLs save directly; `maps.app.goo.gl` short links silently expand in place via `/api/maps/resolve` (3.5s redirect deadline) so desktop Map pins receive `@lat,lng`, with one quiet 44px `Retry link` action on failure. Keep Save independent of link checking and clear stale responses when the URL changes or capture closes. Lookup menus stay inside the capture body's visible bounds so they cannot cover the persistent footer.
- Price sits directly inside More details, without a second disclosure. It uses named radio choices with visible numeric ranges and one shared Approximate EGP per person hint: Quick bite 0–450, Casual 450–1,200, Treat 1,200–2,000, Splurge 2,000+. Use two columns on phones, four where space allows, and tabular numerals. Carry names and ranges through restaurant metadata and price filters. Metadata tags show only the name, range, and EGP; keep the per-person explanation in the form. Keep the stored legacy tier codes. New entries default to the separate 44px Not sure yet radio below the four tiles; it clears a chosen tier and stores an empty string. Never assign a guessed price or rewrite existing bands.
- Playlist selection uses an alphabetically ordered, bounded checkbox list with search, selected-name/count feedback, Clear selection, and explicit Add new. Keep rows stable on toggle, 48px minimum height, and all selections through filtering. New choices save with the restaurant; exact normalized names reuse existing choices. Supporting help sits outside labels with aria-describedby.
- Visit intent records the current person's name automatically. Do not offer free-text people attribution. Keep earlier saved visit names readable and unchanged through edits/drafts; shared visit status still includes reviews and dishes.
- Location and cuisine use editable comboboxes with top-layer option menus. Show the complete matching dataset inside a bounded, natively scrollable list; do not truncate the available records. Preserve touch panning, keyboard active-option scrolling, Escape dismissal, visible clear controls, and the explicit duplicate-recovery choice.
- Search preferred names and registered Arabic/English aliases. Rank exact, prefix, substring, alias, and typo suggestions; show multiple useful close matches and city context where known. Announce result counts without moving the form while typing.
- Missing entries use a separate Add action followed by an inline name preview, existing-match choices, Create new, and Keep searching. Never preselect creation for Enter or accept unconfirmed free text on Save. Optional fields can stay blank. Confirmation survives a full-form draft and resets when its identity changes or a quick dialog is reopened.
- The restaurant footer is Save only at every width. Dish keeps Save, Save & add another, and Continue (Add my review / Add photos). Close remains in the header. Restored and locally saved drafts use one compact status strip above the fields: document icon, bold state, short recovery detail, and the adjacent Discard draft action. It must not resemble a labeled input or compete with the save footer. Preserve draft recovery and repeat entry.
- A dish editor opens from its restaurant and returns to that restaurant on completion or close; repeat entry stays in the editor.

## Overview

The [2026-10-03 UI/UX audit](docs/UI_UX_AUDIT_2026-10-03.md) records research, implemented quality-of-life improvements, validation, and remaining device checks. Own-review rows have visible actions plus optional hold/right-click, recoverable Trash with guarded Undo, and restaurant-review drafts scoped to account/place/tab. Draft recovery includes explicit Discard and warns when the cached saved review changed. The intentional page zoom lock stays at Dany’s request.

**Creative North Star: "White, Teal & Taupe"**

FoodLog feels like a well-made restaurant journal: white ceramic pages, dark teal structure, tonal selection surfaces, taupe opinion regions, and editorial type for the places and meals people want to remember. The interface stays calm so restaurant photography, names, and shared memories carry the experience.

The product is used repeatedly on phones while people decide where to eat and add memories at the table. Navigation, capture, and return transitions must therefore feel stable, interruptible, and familiar. Returning from a restaurant keeps the live Places list, its scroll position, and carousel state instead of visually rebuilding the screen.

**Key Characteristics:**

- A compact desktop rail keeps List, Map, search, and Add restaurant immediately available. Phones use a focused list with one labeled creation action.
- Restaurant rows pair substantial photography or a matching initials region with a strong name, unboxed metadata, and an inline rating.
- Tonal teal surfaces identify selection and grouped controls; white and deep teal keep content quiet.
- Food photography and friend opinions carry the detail view.
- Dark teal anchors the light theme. Dark mode pairs a near-black canvas with raised graphite surfaces, ivory text, and lagoon teal focus cues.
- Light and dark themes preserve the same hierarchy and component character.

## Colors

The light palette keeps white reading surfaces with dark teal structure and warm taupe support. Dark mode separates charcoal cards and menus from a near-black canvas and uses brighter text for both labels and supporting copy.

### Primary

- **Dark Teal** (`#073D4A`): primary light-theme actions, selected filters, navigation, and account identity. White text provides 11.83:1 contrast.
- **Turquoise Surf** (`#1EA1C2`): light-theme accent. Use `#09768F` for small accent text and light-theme focus rings. Dark mode uses lagoon teal (`#8FD0DC`) for focus and links, and ivory (`#F3EFE9`) for primary actions.

### Secondary

- **Warm Amber Ratings** (`#D97706` stars, `#9A4E04` AA-safe score ink on `#FEF6E7` in light mode; `#F5B959` in dark mode): anchors restaurant and dish ratings across cards, detail summaries, and histograms (superseding earlier dusty-taupe ratings).
- **Dusty Taupe** (`#A78C76`): subtle warmth in supporting accents and pale warm surfaces (`#F4EEE9`, `#765C48` contrast text on white).

### Neutral

- White (`#FFFFFF`) remains the main light-mode content surface. Cool near-white (`#F7F8F8`) subtly separates the page canvas from white cards and dialogs.
- Light primary text is deep ink (`#142F38`); supporting text is slate teal (`#52676E`). Selection uses a pale teal wash (`#E5F1F3`).
- Dark mode uses a near-black canvas (`#090909`), warm graphite cards (`#282624`) and lifted controls (`#33312F`). Menus use almost-opaque charcoal (`#30302F`), with ivory text (`#F8F5F0`) and brighter secondary labels (`#CBC5BD`). Keep field borders (`#969087`) distinct from the control surface.
- Red remains reserved for error/destructive actions. Brand colors never replace semantic labels, icons, or pressed/selected indicators.

**Color dosage:** White and quiet surfaces carry reading; dark teal anchors actions; turquoise identifies focus/selection; taupe adds warmth to supporting content. Neither theme fills every control with a saturated color. The supplied logos retain their original artwork and their existing theme-specific visibility.

## Typography

**Display Font:** Self-hosted variable **Schibsted Grotesk** (`assets/fonts/schibsted-grotesk-latin-variable.woff2`, with `ui-sans-serif, system-ui, sans-serif` fallbacks; supersedes Helvetica/Arial).

**Body Font:** Self-hosted variable **Atkinson Hyperlegible Next** (with system sans-serif fallback).

**Label Font:** Atkinson Hyperlegible Next, with a **12px minimum floor** on readable badges, counts, and micro-labels.

**Numerals & Price Ranges:** Schibsted Grotesk geometric numerals on price pills, capture choices, counters, and score badges (avoiding slashed technical zeros).

**Character:** Schibsted Grotesk gives restaurant names, headings, and numeric counters a crisp editorial voice; Atkinson keeps metadata, reviews, and controls highly legible.

### Hierarchy

- **Display** (700, responsive and capped below `4rem`, compact line-height): page thesis and empty-state moments only. `.hero-panel` stays hidden once the journal has any active place.
- **Headline** (700, responsive `1.5rem-2.25rem`): restaurant and picker titles.
- **Title** (650, `1rem-1.25rem`): list rows, dishes, and dialog sections.
- **Body** (400-500, `0.9375rem-1rem`, generous line-height): descriptions and reviews, capped near 70 characters.
- **Label** (650, `0.75rem-0.875rem`): controls and metadata in sentence case.

**The Menu Voice Rule.** Labels state what people can do. Decorative uppercase, fake ticket numbers, and poetic microcopy are not part of the system.

## Layout

Desktop uses a compact horizontal header followed by a two-zone workspace: a scannable restaurant list and a persistent detail stage. Dense information is separated by space and single hairlines rather than nested cards.

Mobile collapses to one focused column with a sticky search+filter top rail and a **floating glass bottom dock** (`Feed` | `Saved`) paired with a circular `52px` `+` FAB (for approved editors and local-only mode) at the lower right above safe-area insets. Place Detail uses a single context-aware lower-right floating action button (`#detailFab`: `Add dish` / `Write review` or `Edit review` / `Add photos`). Map stays on the desktop rail; desktop also supports `/` (focus search) and `n` (Add restaurant). Phones show the restaurant list when a desktop Map preference or link is restored, while retaining that preference for wider windows. Selecting a place opens a full-screen detail state with a collapsing frosted sticky header, visible Back action, horizontal tab swipes (`Dishes ↔ Reviews ↔ Photos` and Photos `All ↔ Place ↔ Dishes`), and preserved list position. Destructive/trash actions use a styled FoodLog confirmation sheet (`#confirmDialog`, never raw `window.confirm()`), and place photo uploads pass through a preview/confirm sheet (`#placePhotoConfirmModal`). All viewport-filling states use dynamic viewport units and safe-area padding (`viewport-fit=cover`). Page zoom lock remains intentional (`NAV-08`: `minimum-scale=1`, `maximum-scale=1`, `user-scalable=no`); pinch remains inside the photo gallery and desktop Map.

The spacing system follows a 4px base with 8, 12, 16, 24, 32, and 48px steps. Information within one task stays tight; unrelated tasks receive clear separation.

- Align capture titles, fields, and footer actions to the same inline inset. Use 16px up to 680px and 24px above it. Give visible dish fields 16px between groups. The dish footer fits inside the dialog even on short screens.
- Start Dishes, Reviews, and Photos 16px below the tab bar. Size Reviews to the detail pane. In desktop split view, the inline photo grid uses 144px minimum tracks so a medium-width pane can show three tiles without changing the phone grid.
- At 360px and below, the Filters footer stacks equally sized buttons with a 12px gap. Each button remains at least 48px high. Keep quick-filter focus indicators inside the chips so the scrolling rail does not clip them.

## Elevation & Depth

Light canvas and empty media use restrained ceramic grain; content controls and photographs stay smooth. Restaurant entries are separate rounded cards with a tonal selected state (2026-11-01). Dish score, author, and optional opinion share one taupe reading region, without an enclosing dish card or extra shadow. Dark mode uses a raised teal opinion region and no grain or gradient. Depth communicates interaction and nesting. This October 31 refinement supersedes the earlier flat light-canvas treatment; supplied branding, photo sizes and content order remain.

**The Pass Surface Rule.** Card elevation replaces enclosing borders. Never stack a prominent outline and a shadow on a resting card.

## Shapes

Corners follow the nesting: 18px content surfaces, 16px sheets and dialogs, 12px controls and thumbnails, and smaller photo corners inside cards. Small state chips may be pill-shaped because they are compact controls, not containers.

## Components

### Buttons

- **Shape:** tactile 12px corners with a minimum 44px target, including conditional Retry link.
- **Primary:** Dark Teal with white text in light mode; Turquoise Surf with deep teal text in dark mode. Reserve the solid accent for one main task in the visible surface. Desktop header Add restaurant is secondary beside the open detail; the phone list retains its primary Add restaurant action. Detail uses Open in Maps as primary, or Add dish when no Maps link exists. Photo contributions and More stay secondary/tertiary. Dialog Save is primary; repeat entry is secondary.
- **Hover / Focus:** small tonal shift, visible two-layer focus ring, and exact transform/color transitions. Hover fills and lifts apply only for fine pointers so a tap does not leave a sticky hover.
- **Active:** subtle `scale(0.98)` feedback over 120ms. Keyboard activation is not animated.

### Chips

- **Style:** quiet Stone background with Ink text.
- **State (2026-10-25):** selected filter/playlist chips and desktop destinations use a pale teal surface, readable ink, boundary, and bottom inset indicator. Reserve solid accent fills for task actions. This supersedes the October 12 saturated selected-chip treatment. Keep pressed/current semantics, counts, focus, and native scrolling. Taupe remains reserved for warmth and rating cues.
- **Visit status:** All / Not visited / Visited chips sit in the list header. They combine with search, playlist, location, cuisine, price, rating, and the personal Bookmarks filter. A Visited place can still stay in Bookmarks for a return visit.
- **Bookmarks:** approved editors (and local-only mode) get a separate Bookmarks chip that shows only the current user's saved places. It is private, independent of shared Visited / Not visited status, and can be combined with those chips. Signed-out visitors do not see it.
- **Applied filters:** active search, location, cuisine, price, rating, visit-status, and Bookmarks criteria appear as dismissible chips near the results. Removing one chip clears only that criterion. Sort is not treated as a filter.
- **Playlist counts:** a playlist chip keeps its full membership count. When search or another filter narrows the visible list, the rail states “shown of total” and offers a visible 44px Show all action that clears only narrowing criteria while preserving the selected playlist and sort order.
- **Playlist chips:** exclusive filter chips that use the same pressed state as visit chips. They are not a tablist; they filter the same ticket list. The Filters control keeps its visible “Filters” label at narrow widths.
- **Selection look (2026-11-01):** Visit status is a segmented control: a tinted 12px track with a raised panel-colored segment for the current choice. Playlist chips and Bookmarks are hairline pills; the selected one gets an accent border and soft accent fill. Nothing uses the old pressed-in bottom shadow. Chip labels are 14px. Below 981px, Bookmarks shows a bookmark icon and its count, and its accessible name stays “Show bookmarked places”.
- **Page gutter (2026-11-01):** the logo, search, title, chips, counts, playlist row and list share one edge: 24px on desktop, 16px at ≤980px, 12px at ≤360px. The list count sits at the row's end. The playlist count is hidden until filters narrow the list, when it becomes Show all; its space stays reserved.

### Cards / Containers

- **Corner Style:** each restaurant card uses an 18px corner (2026-11-01; previously one list corner with square shared row edges), dish cards use 16px, photos inset by 12px use 4px corners, and recessed reviews use 6px corners. Outer trays have broader 24–28px corners.
- **Background:** White and pale teal in light mode; deep and elevated teal in dark mode.
- **Shadow Strategy:** restaurant cards stay flat (no shadow); the selected card gets an accent border and soft accent fill instead of the earlier charcoal inset accent (2026-11-01). Menus, sheets, and dialogs use restrained elevation.
- **Border:** each restaurant card has its own hairline outline and 18px radius, 12px apart (2026-11-01). Dish trays, dish cards, and review summaries stay borderless; keyboard focus remains explicit.
- **Media:** use real stored restaurant and dish photography. Missing photos reserve the same 16:9 / 44% space with a warm sand/graphite staggered dotted texture, centered utensil badge, and symmetrical bottom-left `+ Add photo` pill (leaving the card center clear to tap, superseding the older initials fallback).

### Inputs / Fields

- **Style:** visible label above a solid tonal field, 12px corners, and no placeholder-as-label. Restaurant Place uses “Place name…”; dish uses “Dish name…”. Never use a real restaurant or dish name as the hint.
- **Focus:** Deep turquoise ring in light mode and Turquoise Surf in dark mode. The ring stays at least 3:1 against the canvas.
- **Error / Disabled:** contextual text below the field; disabled state preserves readable contrast.
- **Duplicate prevention:** restaurant name and location are checked against similar existing places while typing and against a fresh cloud list before Save. Possible matches appear in an inline warning with an Open existing action and an explicit separate-place confirmation; the warning never silently blocks legitimate branches or namesakes.
- **Offline recovery:** a restaurant saved while cloud access is unavailable remains visible with an Unsynced marker and a plain recovery instruction. Restoring cloud data must preserve that local record until an editor reviews and saves it.

### Navigation

Navigation work is owned by a cancellable intent shared by drawer opening, closing, history, and swipe callbacks. A newer intent invalidates earlier timers/frames and retargets interrupted drawer motion from its current position. Outgoing detail scroll, visible content anchor, and photo positions are captured before navigation; hidden retained trees cannot overwrite those positions.

After a phone dismissal commits, uncovered restaurant rows accept the next gesture during the 180ms settle. Queue that choice until the closing history return completes, then open it once; do not require a second tap. During active drag or a cancelled/interrupted close, the underlay stays inert. Header controls remain covered until return.

Background data refreshes keep the selected detail even if it no longer matches list filters. Explicit desktop browse changes can select another matching place; removing the open place returns phones to Places with an explanation. Mobile section order stays fixed for the current rendered place, and incoming changes preserve the visible item. Selected-place detail updates wait until drawer/carousel gestures finish. Unchanged cards stay attached rather than being removed and reinserted.

Map content/width updates retain the camera; first display and deliberate filter changes fit the visible pins. Recent/top-rated/A–Z use stable ID ties. Background changes refresh row content while retaining existing row order; new matches append and removed matches disappear. The reserved Update order control accepts the latest sorting. Explicit filter/search/sort changes and user-requested Refresh also accept current ordering. Saved and linked location/cuisine filters survive cold cloud loading, including aliases; unknown values remain clearable no-results filters. Playlist centering respects reduced motion.

Desktop navigation sits in the horizontal header. Active destinations use the same quiet tonal selection state as filters. List and Map remain the desktop destinations. The phone restaurant list has one floating Add restaurant action, rather than a Places dock. Its theme-aware primary surface, plus icon, and explicit label use the existing design vocabulary. It hides during input focus, dialogs, popovers, and restaurant details; readers without editing access have neither the action nor reserved dock space. The list reserves 92px plus the safe-area inset when the action is available so the final row remains clear. Restaurant detail uses a compact, visibly styled Back control. Opening a place on a phone slides the opaque restaurant page in from the right over the live, dimmed Places list using the existing 180ms drawer settle. The overlay sits below the fixed header so a strip of Places remains visible. Distance and velocity thresholds, interrupted-swipe handling, transform/opacity settling, and an immediate reduced-motion path remain. Returning restores the prior list scroll position and carousel state. Editors see Add dish beside the dish heading.

### Visit status

A place is **Visited** when it has an active restaurant rating, a visited-by name, or an active dish. Otherwise it is **Not visited**. List rows and the detail title show that status with both a label and a distinct color/icon treatment. Editors can mark a Not visited place as Visited without opening Edit. **Bookmarks** is a separate per-user collection; the Bookmarks chip filters to that personal set. A bookmarked row shows one small, flat bookmark lozenge beside visit status, using a warm tint and the universal bookmark glyph instead of the older purple button.

### Restaurant row

The restaurant list item is the signature component. It combines an editorial title, a Visited or Not visited capsule, one shared media region containing a filled photo preview or centered initials, cuisine/location/playlist/price/dish metadata, the group score, and bookmark status. List rows remain a single selection target. The selected restaurant has a direct Bookmark toggle beside its title, with the existing More path retained. Each row is its own rounded card (18px radius, 1px hairline, 12px gap; Dany's choice on 2026-11-01, superseding the October 26 shared list surface with separators), keeping 44px interaction targets. Metadata retains its grouped text/icons and stored values; list metadata uses unboxed labels to reduce repeated control-like outlines (2026-10-25). Detail facts are unboxed, with playlists/people in a separate supporting group. Bookmark status uses a smaller 26 × 24px flat lozenge beside the visit capsule; it participates in the title layout and never floats over the rating or metadata. The rating is clean inline text with no filled tile. The selected card gains an accent border and a soft accent fill.

Dany approved filled thumbnail crops after rejecting whitespace around the larger contain-fit frames (2026-10-25/26). Restaurant previews now fill their media region with centered cover fitting, preserving proportions. Original images remain unchanged and open complete in the contain-fit gallery. See Restaurant list spacing for responsive composition. Editors can mark any active restaurant-gallery image as the main photo through a visible gallery control. That choice changes only the list thumbnail reference: it never moves, replaces, or deletes the original image. When no main photo is chosen, the list keeps the established fallback order of newest restaurant photo, then the first available dish photo, then restaurant initials.

### Shared photo galleries

Keep each dish as one shared entry with separate friend reviews. Photo contributions do not require a rating. Show the contributor with the active photo, preserve unknown attribution for legacy images, and pair swipe/arrow shortcuts with visible previous/next buttons. Changing the cover never removes the previous image. Stack photo and dish content vertically.

Restaurant and dish photos use one full-screen viewer. The November 1 review refinement supersedes the earlier same-day always-dark treatment: a smooth theme-aware canvas and raised controls frame the complete contain-fit photograph, with title, zoom and Close above. Below the photo, a rated dish shows its name, group average/count and a clearly attributed review preview. A native disclosure reveals full authored text and all ratings; score-only entries do not invent prose. For a single review, show Read full review only when the two-line preview actually overflows after layout; recheck on resize and font loading. Multiple ratings retain Read all reviews; expanded disclosures say Show less. Place photos and unrated dishes reserve no review region. The bounded, keyboard-focusable reader scrolls independently so captions/actions and image gestures remain available. Text is selectable and authored strings are rendered safely as text. Review author/score is distinct from photographer credit. Context refreshes on photo navigation and clears on close; reading arrow keys are not hijacked for photo paging.

Counter/credit and compact inline controls remain below. November 1 feedback supersedes the icon-over-label tiles: use 16px icons, 14px labels, transparent resting controls and at least 44px targets. View dish is a quiet text-style navigation action beside the caption, separate from photo management; retain it because contributing/editing and Like still live on the dish. Management stays in this viewer: Set as main / Main photo (place photos), Make it a dish (own place photos; copy commits before a non-main original moves to recoverable Trash), and permission-aware Trash, with the full accessible name Move to Trash. Confirmation buttons retain their stronger existing treatment. Confirmation remains inline and recoverable. Swipe down at normal zoom, pinch, double-tap, ctrl-wheel, keyboard, explicit zoom, originals, zoom reset, focus return and reduced motion remain (PHOTO-02). Semantic danger colors adapt to the current theme. [Review-viewer rationale and validation](docs/gallery-reviews-2026-11-01/IMPLEMENTATION.md); [earlier viewer audit](docs/ui-refresh-2026-11-01/AUDIT.md).

The November 1 gesture correction replaces image-only translation and panel fading: drag the entire opaque viewer shell, including header, photo, reader and commands. Lock downward intent on the image region; preserve horizontal paging and zoomed panning. Distance or a deliberate downward flick commits dismissal, while an upward reversal cancels it. A short/cancelled drag settles home; a committed drag carries the panel offscreen before closing. Use a 280ms, critically damped transform animation with recent release velocity, reading its current presentation transform when re-grabbed. New gestures, navigation, saves and close cancel stale completion handlers. Reduced motion retains direct dragging and skips release travel. Review scrolling and Trash confirmation cannot start dismissal. [Decision and evidence](docs/gallery-dismiss-2026-11-01/IMPLEMENTATION.md).


### Motion

- Press feedback completes in 120ms. Anchored menus enter and dismiss in 180ms. Touch sheets settle in 220ms. The restaurant drawer remains 180ms.
- Native dialogs enter with a restrained 8px rise-and-fade over 250ms. They close immediately through the native dialog path so focus restoration, Escape dismissal, and subsequent actions are never held behind an outgoing top-layer animation. Translation keeps every touch target at full size throughout entry.
- Disclosure panels expand and collapse over 250ms using intrinsic grid height, paired content opacity/blur, and a rotating chevron. Collapsed content is inert so visual and assistive states stay aligned.
- Toasts enter upward over 350ms and leave over 250ms with a small scale and blur. A newer toast always cancels the previous hide cleanup instead of disappearing early.
- Animate transform and opacity. Reserve image and control space before content arrives so refreshes do not move nearby elements.
- Chrome reloads use the same playlist/count slots and responsive photo-region placeholders as the completed list. Loading rows stay still. Add and Bookmarks remain disabled while session/approval is unresolved, then enable for verified editors or disappear for confirmed guests/waiting accounts. Cached places stay visible while fresh data loads; permission placeholders never grant editing.
- Keep stable keyed DOM nodes during filtering, background refresh, detail open, and Back. Entrance effects run only when a surface is newly introduced.
- Menus and sheets restore focus on dismissal. Escape dismisses the active transient surface. Gestures stay interruptible and reduced motion resolves immediately without decorative movement.

### Creation and reviews

FoodLog has one Add restaurant entry on the browsing surface: the top rail on desktop and a labeled floating pill on the mobile restaurant list. Restaurant pages contain the contextual actions for adding a dish, adding or editing the current person's restaurant rating, and opening a dish's shared reviews. This keeps creation predictable and keeps every review attached to the place or dish it describes.

Restaurant Place / Details / Memories and dish Dish / Your take / Photos can be opened in any order. Save still requires a name and the existing field checks. A required empty name uses the product summary (`Restaurant name is required.` / `Dish name is required.`), not the browser’s generic required wording. Type mismatches still use the field’s native messtone. Bottom sheets contain overscroll so the page behind does not move; reduced motion skips the sheet slide-up, ticket-badge rotation, and press scale. On phones, scroll-padding keeps focused controls clear of the sticky rail and the available creation action.

Dany selected dishes first on 2026-10-25, superseding the earlier conditional phone order and ratings-first desktop order. The photo-led revision on 2026-10-26 supersedes compact dish comparison after Dany rejected its crowded small-photo composition. Every restaurant now shows a full-width main photograph (compact initials when absent), grouped identity/facts, restaurant score and Maps/More, then Dishes / Restaurant reviews / Photos as separate tab views, with supporting description/update/access content after these sections. Empty states stay compact and retain contribution actions. The order stays fixed when new reviews arrive.

The home-screen and document name is FoodLog. Table Notes remains the journal subtitle and design-system name.

Search, playlist, visit, location, cuisine, price, rating, and sort already write to the URL. History writing skips OAuth callback URLs so `?code=` stays until `getSession()`.

### Restaurant queue and no-photo detail

Restaurant entries follow the shared photo/initials composition under Restaurant list spacing. Bookmark status follows the visit capsule; ratings stay beside names and playlist membership remains in metadata. The selected card shows an accent border and tonal fill. On October 31 Dany rejected the small restaurant detail photo and scattered header text. Retain the restored full-width 16:9 cover photograph (180px minimum, 320px cap) and responsive image candidates. November 1 feedback replaces the bulky information/footer treatment: a 24px wrapping name shares its row with trailing Bookmark/More, followed by quiet visit status, facts and supporting playlists/people. A single compact row holds inline score/count and the text-style review action, with no filled cells or vertical divider. Maps remains primary below, without an empty slot when absent. Initials retain a compact 64px region; that narrower identity keeps utilities on its second row to leave the name room. The smooth 12px boundary still connects image and information. This supersedes the 26px name and divided tonal rating footer from October 31, while retaining that release's rejection of the small hero. Dishes stays first and directly reachable; preserve full labels, permissions, quick-add facts, main-photo selection, originals and node/scroll retention. [Photo restoration](docs/restaurant-header-2026-10-31/IMPLEMENTATION.md); [compact header and desktop density](docs/compact-restaurant-2026-11-01/IMPLEMENTATION.md).

## Do's and Don'ts

### Do:

- **Do** show real restaurant and dish photography as the primary visual material.
- **Do** keep every existing workflow findable within the redesigned shell.
- **Do** reserve turquoise for action/focus and taupe for warmth; retain white reading surfaces and explicit semantic error colors.
- **Do** provide complete loading, empty, error, disabled, and permission states.
- **Do** keep gesture shortcuts optional and pair them with visible controls.

### Don't:

- **Don't** imitate aged paper, handwritten notebooks, receipt printers, or novelty restaurant decor.
- **Don't** use a generic metric-dashboard hero or equal card grid.
- **Don't** hide editing, Bookmarks, reviews, or playlist membership behind long press. Playlist membership is edited in Edit restaurant; rename and Trash stay on the playlist rail.
- **Don't** animate frequent navigation or keyboard-driven actions.
- **Don't** permanently remove shared content or associated media from the interface.

## Restaurant rating and photo actions

- Keep personal review access in one 53px reading/action row with the inline restaurant score/count. The score and text-style review action each retain at least 44px targets; the repeated Restaurant label is visually hidden but the score's accessible name remains Read restaurant ratings and reviews. November 1 supersedes the two divided tonal cells and the earlier 12px-gap arrangement. Review editing opens the existing rating dialog independently of metadata permissions. Name/status share the identity group; borderless Bookmark/More icons occupy one trailing utility group with 44px targets, explicit names and tooltips. Facts use the full header width; playlists/people support them beneath. Maps is primary when present; its space collapses when absent. The Dishes / Restaurant reviews / Photos control bar is a 44px row with 14px labels and an opaque surface spanning the panel's inner edges. Desktop panel top padding is zero; spacing belongs to the header, preventing content from peeking above the stuck bar. Use a shared 16px gutter (12px at ≤360px) and 64px desktop heading scroll margin. Keep mobile safe-area/Back offsets. Dishes/Reviews/Photos follow the unified tab contract below, replacing scroll tracking. Photos remains present with a zero count and contribution guidance when empty. Score totals include score-only entries, separately from written-review counts. Never mix restaurant and dish ratings. Mobile Back retains the place name and first-use swipe hint.
- Restaurant photo tiles are borderless square images in a tight grid with no controls on or under them. The Photos tab immediately shows the complete place/dish library, with All / Place / Dishes counts, dish grouping and Add photos. There is no preview/See all step or library popup. Dish tiles show the dish icon and name on a bottom scrim; the main photo shows a Main photo badge; credits live in the viewer caption and accessible name. With more than one photo, the quiet "N photos" hero pill selects this same view. Full-screen images remain dialogs. The unified tabs supersede the earlier November 1 six-tile preview and modal library; tile/data rules remain. [Current decision](docs/place-tabs-2026-11-01/IMPLEMENTATION.md); [original library rationale](docs/photo-library-2026-11-01/IMPLEMENTATION.md).

## Dish photo contributions and reviews

- Keep Take photo and Choose photos together in a photo-only dialog. Reviews use the neighboring Add review / Edit your review button; adding photos never changes saved reviews or review drafts.
- The dish More menu contains only Move dish to Trash for authorized dish managers. Its description and confirmation include all photos and reviews and explain whole-dish restoration. Personal review Trash stays in review-specific UI and supports Undo. Edit dish details is a quiet visible card shortcut to a focused name-only dialog.
- Photo-led dish sections lead with the name and quiet More, then a full-width cover-fit photo carousel, then score/count and a named two-line opinion in a full-width reading region. Use 4:3 photos; detail containers ≥600px use 3:2 with a 280px height cap for the desktop split view (November 1 density refinement supersedes 360px). Separate dishes with a 24px grid gap, 16px bottom padding and one hairline; omit the final dish border where the next section already supplies a divider. Empty restaurant reviews use plain supportive text instead of a dashed box. No photo means no blank photo placeholder. Preview credit stays below the image on the reading surface, inset 12px; complete originals/attribution and authored reviews/timestamps remain in the gallery/review sheet. Preview timestamps and empty-like filler stay omitted; account likes and Earlier likes remain separate. The review and its actions share one 12px-radius boundary: the opinion surface continues into an attached compact row of Review, Add photos and Like. Use 16px inline icons, 14px labels, 44px minimum targets, 4px related gaps and inset keyboard focus. Give longer labels more width; allow wrapping on narrow phones. No vertical cell dividers or separate resting button fills; Like retains its selected state. November 1 feedback supersedes the 64–76px stacked icon tiles; detail management remains in More and guests have no empty strip. [Compact-action rationale](docs/compact-actions-2026-11-01/IMPLEMENTATION.md). Dany’s October 31 screenshot feedback supersedes the earlier two-row, tonal-review/underlined-photo-and-details treatment. [Action-panel decision and validation](docs/dish-action-panel-2026-10-31/IMPLEMENTATION.md). Liker names, Earlier likes and errors span the width beneath. Name editing keeps its full accessible label and separate dialog. Keep review prose regular-weight and author identity supporting it. The October 31 opinion region uses 12px corners, 12px vertical/16px horizontal padding and a 4px score-to-author gap; score-only and unreviewed states retain their true content. Score and You badge use readable paired foregrounds in resting/hover states. [Photo-led decision](docs/photo-led-restaurant-2026-10-25/IMPLEMENTATION.md) · [Material refinement and validation](docs/frontend-audit-2026-10-31/IMPLEMENTATION.md).
- Dishes, Restaurant reviews and Photos are now mutually exclusive tab panels (November 1 supersedes the October 31 heading-jump navigation), retaining section headings beneath 24px dish names on phones and 20px dish names on desktop; desktop review previews use 14px prose. Passive empty dish/photo messages use plain left-aligned text, with no dashed upload-style box. Add the first dish remains a full-width tonal button with its existing icon, title and supporting text in a compact two-column layout; heading Add dish and photo contribution remain visible. Full dish review sheets use the same taupe/raised-teal opinion surface, regular-weight prose and readable own-review badges. [Remaining audit refinements](docs/frontend-audit-2026-10-31/REMAINING.md).

## Quick missing restaurant details

- Add location and Add cuisine open a compact single-field dialog with the restaurant name, searchable existing suggestions/aliases, deliberate new-entry confirmation, Cancel, and Save. Reuse the full editor's lookup validation; the full restaurant editor remains available through More.
- Save only the selected field and audit metadata under existing contributor permissions. Keep failures and typed text in the dialog, prevent duplicate submits, and restore focus to the opener or More after saving. Cloud places must be connected and synced for this narrow update; the existing full-editor offline workflow remains available.

### Guided form hierarchy

Restaurant and dish capture share one scrollable form, a compact title with context beneath it, and a persistent primary Save action. Dish name is the only required field; More details reveals rating, review, camera/library photos, and friends. Preserve drafts, duplicate recovery, edit/Trash, and Save & add another. Use equal-width secondary footer actions separated by 12px, with the primary action spanning the row above them.

### Upload progress and personal restaurant reviews

Show photo progress only while a queued save is active or paused. Use one quiet tonal strip with a plain-language state, percentage, completed count, and a native progress element. Keep it beside the selected photo previews and preserve selected previews when an upload pauses.

The focused restaurant rating dialog may include an optional personal review. Keep rating required, review text optional, and identify the signed-in contributor. On the restaurant page, review prose uses the stronger text hierarchy already established for dish reviews; timestamp and identity remain secondary.

### Ceramic surface texture

Use the light ceramic tile on the page canvas, Places list, restaurant detail canvas and existing photo placeholders at its native 144px repeat size. Its marks use current teal/taupe at 16% source opacity; retain the small marks and quiet density. Dish section wrappers do not repeat another texture layer. Keep opaque photo-credit, opinion, navigation, field and dialog surfaces clear; use background layers without overlays or animation. Dark mode remains smooth. Omit texture for print and forced-colors mode, including the more-specific phone drawer selector. This October 31 decision supersedes the stale instruction to texture both themes; the older dark tile remains a retained asset, not an active theme role.

### Shared lookup fields

Location and cuisine use an editable autocomplete that makes existing values visible before someone creates a new one. Keep existing, suggested-match, and create-new choices inside one compact anchored menu; opening and selecting must not resize or scroll the form. Swap helper and selection feedback inside one reserved line, and expand it only when save needs a spelling decision. Use an origin-aware 250ms open and 150ms close with the shared smooth-out easing and a reduced-motion path. Canonicalize exact matches across case, accents, spacing, and punctuation. Open quick-editor menus upward so their actions remain available.

### Restaurant quick capture

Group optional Maps links and areas on one surface. Put one Add another location button at the bottom. It opens and focuses the new card's summary, then scrolls the card into view inside the form. Put Google Maps link first and Area second in both the visual and Tab order. Either field can be blank. Give pointer additions a 280ms fade with a soft ease-out. Keyboard activation and reduced motion use instant scrolling. Restored branches appear immediately. On phones, focusing the URL triggers the keyboard and keeps the label and field visible as the viewport changes. In Edit, summarize saved secondary branches by area or Maps link number and open them when selected. Keep field errors beside the control, open its disclosure if needed, and focus the field.

At up to 680px, Location, Cuisine, and Playlists have full-width field buttons that show their current selection. The native choice sheet opens at the bottom with a distinct heading, search, and one dismissal action. Start focus on Close or Done so browsing can begin without the keyboard. The sheet follows the visible viewport and scrolls results internally. One tap selects an existing lookup and returns focus to the originating field. New values still require confirmation. Playlist choices use checkboxes and Done. Desktop lookup lists keep their anchored top-layer placement, scroll handoff, clear controls, Escape order, and existing motion.

### Search and filter recovery

Filters apply immediately; the footer says Show N places rather than Apply. Location, cuisine, and price appear first; a native Rating & sort disclosure holds minimum rating and sorting. Its summary names the current choices and opens automatically on entry when rating or sort is non-default. Reset preserves its existing semantics. This October 25 hierarchy reduces initial choices without removing any filters. Empty results offer Clear search and Reset filters beside the messtone. Reset filters keeps the chosen playlist and sort; the filter sheet’s Reset filters and sort keeps its broader existing behavior. Dish-name searches explain the match in each result and opening that result scrolls to the first matching dish.

The November 3 browse refinement supersedes the crowded October 31/November 1 arrangement: Bookmarks sits beside the 22px phone / 24px desktop heading; visit status gets a full three-way row on phones. A separately labeled playlist rail uses quiet 44px choices with one tonal selection, unboxed counts, and fixed management/creation targets outside horizontal scrolling. On 3 November Dany requested less reserved whitespace without vertical movement. Use one 44px feedback strip: the visible/total count stays anchored on the left; Show all, Update order and category-labeled removable filters share the remaining native horizontal scroller in DOM/focus order. Unavailable actions occupy no horizontal space; the strip keeps its height at rest, loading, filtered and pending-order states. Bound long chip labels with ellipsis while retaining their full accessible removal names. Reveal focused controls by scrolling this strip horizontally, never the page. This supersedes the earlier full-width filter-only rail and 88px reservation; no filter, reset or ordering capability is removed. [Spacing evidence](docs/browse-spacing-2026-11-03/IMPLEMENTATION.md). Desktop arranges these roles in two columns above aligned list/detail panels. Preserve existing filter/reset, URL, playlist, approval and order-stability behavior. [Research and evidence](docs/browse-controls-2026-11-03/IMPLEMENTATION.md).

### Shared alignment and spacing

Use 8px between related controls, 12–16px between action groups, and 24px between sections. Action sheets use a shared card gap, with Cancel separated from the actions. Keep 44px review action/moderation targets. At narrow widths, restaurant author names wrap on their own line, followed by stars and right-aligned actions; keep review prose selectable. Filter footers stack below 360px. The sticky mobile header shares the detail panel’s 12px inset. Title, visit state, and Bookmark align without individual bottom margins. Undo toasts fit the viewport and keep their action visible.

The October 3 palette update uses warm white/stone in light mode and neutral charcoal in dark mode. Bronze carries ratings and focus; danger keeps its semantic red. Browser theme color follows the palette. On October 12 Dany supplied the black-and-white portrait logo: preserve the artwork and white background in both themes, without cropping or recoloring. Matching browser and installed-app icons use the same artwork on a white canvas; maskable versions keep the artwork within the safe circle. The surrounding interface follows the October 12 white/teal/taupe palette.

Location/cuisine clearing uses a visible Clear label with a 44px minimum target. Clearing retains input focus, closes suggestions and leaves capture open; outside taps and Escape dismiss the menu first. Owner Settings catalog tools use the existing neutral palette, searchable rows, inline rename/confirmation, and stacked actions on narrow phones. Delete removes suggestions and offers Restore; it never cascades into restaurant data.


### Visible dish contributions

Approved contributors see Add review (or Edit your review), Add photos and Like in one attached action strip beneath the dish summary, with no rarely used management cell. A compact continuous surface carries inline icons and full labels, with more width for longer text and stronger review emphasis. The compact 14px label role is an intentional exception to 16px form actions; targets remain at least 44px high. November 1 screenshot feedback supersedes the large stacked icon tiles and vertical dividers; the row shares the opinion surface. Keep the strip in one row at supported phone widths, with wrapping labels and no blank permission slot. Each contribution opens its existing dedicated dialog. More holds dish management for permitted users: Edit dish details, then whole-dish Trash, with an anchored desktop menu and a phone sheet. This October 31 refinement supersedes the earlier two-row/underlined action treatment; on 2026-11-01 Edit details moved from the strip into More (Hick's law: three frequent actions in view, rare ones grouped), with the same permission.


### Account access and signup

Signed-out visitors see Google and email entry points above the journal, with full-width stacked actions on phones; keep a Google shortcut inside phone restaurant details. Use one dedicated account dialog, also reachable from Settings. Google is first, followed by clearly selected Sign in / Create account modes. Email and password have explicit labels, correct autocomplete, password visibility, and an eight-character signup hint. Preserve email on errors; never persist password drafts. Confirmation and errors stay beside the form. Block duplicate requests, provide retry and confirmation resend feedback, and restore opener focus. Explain that new accounts need owner approval before editing. Signed-in, unapproved users see a visible approval status and Check approval; successful signup does not enable edit controls.

The October 31 follow-up presents access as a quiet strip with one lower separator, 14px supporting copy and no surplus bottom margin. Buttons retain 48px targets and the existing phone stacking. The same region still handles guest, waiting, approval-retry and access-error states without changing their actions or startup visibility.

Startup begins with the empty-journal hero hidden; reveal it only after the collection is known to be empty. Wait for restored session and approval results before showing guest/waiting panels, so approved editors do not see transient access prompts. Genuine guest/empty/waiting states and access-error retry remain available. Loading without cached places uses the existing placeholders.


Dish review, photo, and detail dialogs share neutral surfaces, protected focus, explicit context, scrollable viewport-bounded bodies, and visible Close controls. Detail editing has only name and optional liked-by; mobile Save details and Cancel are full-width, with Save first. Preserve existing creation capture and its photo/review recovery. Review/photo close returns to the originating shortcut; a removed dish returns focus to Add dish.


## Dish likes

Place personal preference outside the capture/editor forms. Use a compact row separated by a hairline: a 44px heart-and-text control, filled heart plus Liked state, and grouped initials with names/count and See everyone. Show the current person first in the summary. A native non-modal popover lists actual display names; keep it within the viewport, scroll long lists, and support Close, Escape, and light dismissal. Use existing porcelain/charcoal/bronze tokens, never email addresses as identity badges. Older typed names remain a quiet Earlier likes line, separate from account counts. Pending changes disable only that dish’s reaction; errors offer retry without claiming unconfirmed server state.

### Nested list scrolling (2026-10-04)

Vertical option lists should hand scrolling to their surrounding form or page at either edge. Use native `overscroll-behavior: auto` for playlist choices, catalog-management lists, and ordinary desktop restaurant/detail panels. Keep containment on outer dialogs, capture bodies, sheets, and the full-screen mobile detail view so scrolling does not move content behind them. Keep horizontal gallery/rail behavior and the page zoom lock.

Fixed top-layer location/cuisine popovers need an explicit edge handoff to their nearest scrollable form ancestor: preserve native scrolling inside the list, forward outward wheel/single-finger movement at its edges, and keep positioning tied to ancestor scrolling. Do not turn scroll gestures into selection or dismissal.

### Standalone close and bookmark controls

Menu/dialog close icons and restaurant bookmark marks have no visible border, background tile, or shadow. Close controls retain at least 44px touch targets and keyboard focus indicators. The detail Bookmark icon has no visible box; its accessible label, tooltip and pressed state remain explicit.

### Restaurant list spacing

November 1 desktop density correction: keep the 44% media column and 176px row minimum, but position the photograph inside the stretched media region so its intrinsic dimensions cannot enlarge the row. Let long metadata grow the row naturally; never cap or clip authored names. Desktop names are 20px. Missing-photo initials share the same region. Phone media remains full-width 16:9, up to 320px high. [Evidence](docs/compact-restaurant-2026-11-01/IMPLEMENTATION.md).

Restaurant entries have separate photo and information regions, 18px rounded card corners (2026-11-01; previously square) with the photo clipped to the card, and a 176px minimum. Desktop photos fill 44% of the row beside the information; at ≤980px, landscape 16:9 photos span the row above it (320px height cap). Images have no outer inset or empty contain-fit borders. Information has 16px padding (12px at ≤360px), 8px group gaps, and the score beside the wrapping name. Location/cuisine and price/dishes/playlists retain separate groups. Long text grows without clipping. No-photo rows share the same media width, responsive placement and edge-to-edge treatment, using centered 40px initials. On 2026-10-26 Dany rejected the compact 48–64px exception because it broke consistency; the prior reason was to avoid a large empty area. The current shared region keeps row composition predictable. Loading frames share the responsive photo geometry. Responsive image candidates allow larger sources when the display needs them. This explicitly supersedes the earlier fixed 88–128px contain-fit squares and 200px narrow-row minimum after Dany rejected the empty margins. [Earlier evidence](docs/restaurant-list-photos-2026-10-25/IMPLEMENTATION.md) · [Current decision/validation](docs/photo-led-restaurant-2026-10-25/IMPLEMENTATION.md).

Missing-photo media uses the existing warm `--restaurant-media` surface with light ceramic grain, smooth in dark mode. The initials and geometry remain unchanged; do not substitute invented restaurant photography. Print and forced-colors suppress the placeholder texture even against the row-specific cascade.

### Website wordmark by theme

Light mode uses the supplied Dany’s Palate image in place of the header portrait and FoodLog heading. Preserve the original aspect ratio and artwork; Table Notes retains its existing visibility. Dark mode uses the dark wordmark with a transparent exterior background; the face and lettering remain opaque white. Preserve its aspect ratio. Browser/Apple/PWA icons continue using the portrait-only mark.

### Palette implementation — October 12, 2026

The authoritative CSS palette defines source swatches, maps them to semantic light/dark roles, and feeds restaurant/dish component tokens. Primary hover states have dedicated colors and matched foregrounds; browser theme color, installation canvas, and offline fallback follow the palette. Layout, typography, fixed restaurant spacing, borderless close/bookmark controls, and all product behavior are preserved. Earlier Porcelain/Bronze notes describe prior decisions and do not override this palette.

### Uniform restaurant row shape

All restaurant rows and the outer list use square corners, including the first, last, and single-result rows. List photos meet the row edge; dish photos retain 12px corners. Follow the current photo-region spacing above.

### Shared control and dialog roles — October 12, 2026

- Field values: 16px regular Atkinson, 48px minimum height, 12px corners. Price selectors keep their Helvetica numeral exception. Labels use 14px/650 with 8px related gaps; Restaurant name retains its stronger label and persistent accent outline.
- Dialog titles: 24px/700 Helvetica, 1.2 line-height, -0.02em tracking. Content/restaurant headlines remain separate roles and retain their existing responsive scale.
- Form actions: 48px minimum height, 16px/700 Atkinson, 12px corners, and 12px gaps between peer actions. Wrapped labels can grow naturally. Capture helper notes use an 8px row gap.
- Close controls: uniform 24px SVG boxes and stroke, retained 44px targets, transparent surfaces, and visible keyboard focus. Compact rating-stepper buttons share 12px control corners and 700 weight.
- Phone filters stack at ≤430px so 16px values fit comfortably. Horizontal filter/playlist controls keep native scrolling with matching unobtrusive scrollbar treatment; vertical content scrollbars remain.
- Display text in capture/empty states uses the display token. Existing owner-release metadata may still use its bundled font; installed app/web wordmarks remain supplied image assets.

Shared roles are defined through the `--ui-*` tokens in the authoritative palette block and the final shared-role rules. Preserve role differences: square restaurant rows, pill tags/navigation, 12px fields, 18px dialogs, and borderless close/bookmark marks.

## Unified restaurant views — 2026-11-01

Dany supersedes the Reviews popup and Photos jump. Three real tabs select one visible/focusable panel in the restaurant surface: Dishes, Restaurant reviews and Photos. Keep one selected tab, roving focus and Arrow/Home/End support. Photos shows the complete All/Place/Dishes library immediately, with Add photos and empty states; remove the six-tile preview/See all step and library popup. Header score/photo-count select Reviews/Photos. Preserve the large photograph and compact identity.

Retain selected view and photo filter per place for the session. Dany’s November 1 follow-up supersedes automatic reading-position restoration for tab clicks: Dishes/Reviews/Photos preserve the current scroll position, including keyboard activation. Header score/photo-count shortcuts retain their existing destination scrolling. Local tab switches do not add browser history entries; existing place/filter URLs and Back/Forward remain. Explicit dish search and View dish select Dishes. Keyed cards, images and carousels survive switching/updates. Reviews retain full text, attribution, counts, ordering, permissions, drafts and Undo; Trash can stay in the non-modal review view. Editing and full-screen images remain native dialogs returning to their active view.

All pointer switches use one immediate 160ms, 4px/opacity effect with the existing ease-out curve; cancel prior motion before a new selection. Keyboard/reduced-motion switches are instant. Minimum panel height keeps short/empty views from pulling the pinned bar down. Preserve safe areas, drawer gestures and density rules. [Audit and validation](docs/place-tabs-2026-11-01/IMPLEMENTATION.md).


### Consistent section actions — 2026-11-01 (local)

Dany requested matching Add dish, Add/Edit your review and Add photos controls across the three restaurant tabs. Use the shared `place-section-action` outlined treatment: 44px minimum target, 12px corners, 14px bold labels, 14px horizontal padding, theme-aware panel/ink/border and matching hover/press/focus states. All three are text-only and content-width. This supersedes the conditional primary Add dish and filled Reviews action; Maps and form Save retain their separate emphasis. Keep the native photo input keyboard reachable, permission gates and dedicated contribution workflows.


## Dish cards and rating visibility — 2026-11-02 (local)

Dany requested that each dish’s title, full-width photo, review, contribution row and likes read as one card, following the restaurant list’s visual language. Use an 18px outer border radius, one hairline boundary, panel background and 16px between cards. The response is no longer a separately bordered inset panel; its action row remains compact and connected at the bottom. Photo credit stays beneath the image. Missing photos do not create empty media slots. This supersedes the prior flat dish sections, 24px gaps and separator lines; preserve the large cover crops, full originals, More, permissions, likes and dedicated contribution forms.

Add 12px above the restaurant header/photo as a title margin, preserving photo dimensions, mobile safe areas and the flush pinned tab bar. All four rating inputs use outlined empty stars, solid accent selected stars, a subtle bounded background and a strong focus ring. Preserve half-stars, Clear, keyboard steps, touch/drag and saved rating values. [Evidence](docs/dish-cards-2026-11-02/IMPLEMENTATION.md).


## Rendering continuity — 2026-11-02 (local)

Photo paging hides any prior bitmap while a new original loads, with a stable Loading photo state and disabled image-dependent management/zoom until load/decode succeeds. Next/Previous and Close remain available; failure retains safe navigation. Stale photo events and paging animations cannot affect a newer selection or reopened viewer. Keep full originals, permissions, existing review disclosure and upload recovery.

Tab switches keep current scroll as requested, including through later refreshes and height-only resize. Preserve exact focused photo/review identities, existing Back/Forward and the hero photo shortcut. Primary restaurants render before optional fresh Likes; known reactions remain and late responses cannot replace newer/local/account state. Set as main immediately shows the selected dish cover. [Implementation/validation](plans/render-motion-audit-2026-11-02/IMPLEMENTATION.md).

## Popup surfaces and motion (3 November 2026)

Use compact 460px cards for playlist creation/editing, quick metadata, dish-name editing and account sign-in. The title names the task, the field carries its current value, and Save leads. Playlist Trash is a separate quiet text row below a divider, retaining its recoverable behavior. Other task dialogs share 20px corners, opaque theme surfaces, 24px padding (20px on small screens), consistent header alignment and borderless 44px close targets. Keep the restored restaurant/dish capture structure, drafts and sticky save controls; do not compress their forms into this compact layout.

Action menus use left-aligned rows, clear headers and quiet hover; destructive actions sit last behind a separator. ~~Phone sheets retain their bottom presentation~~ (superseded 2026-11-29: see Menus and inline filters below). The account popover sits 8px below its actual trigger and repositions on resize; theme text aligns with every other row. Keep accessible menu command labels rather than an invalid pressed state on a plain menuitem. Native dialog/Popover focus, dismiss and keyboard handling remain authoritative.

Task dialogs enter with 200ms strong ease-out translation/opacity, without scaling text or touch targets. Compact editors exit in 120ms; only playlist field resets wait for the visual exit, with synchronous flush before a rapid reopen. Persistence, draft saves, permission checks and logical closing never wait on animation. Large form content still disappears immediately to preserve synchronous cleanup, while its backdrop fades. Phone sheets retain 220ms, desktop contextual menus/account 180ms; lookup opening/closing stays 250/150ms. Probe actual dialog lifecycle events before enabling discrete top-layer retention: unsupported browsers close immediately. Closing cards are inert and ARIA-hidden until restored before opening. Keyboard and reduced motion skip overlay travel. Full-screen viewer/drawer gestures are outside this refinement. [Research, captures and validation](docs/popup-polish-2026-11-03/IMPLEMENTATION.md).

The top-right restaurant name in the phone/tablet detail navigation uses 16px Atkinson at weight800 (3 November 2026, Dany). Keep its 48% maximum width, single-line ellipsis and the existing Back target/sticky header geometry. This supersedes the prior 14px phone/700 weight. [Validation and separate OAuth branding status](docs/auth-branding-title-2026-11-03/IMPLEMENTATION.md).


Navigation performance follow-up (3 November 2026): preserve the 180ms drawer, direct transform/opacity drag, live underlay, velocity/reversal, history ownership and photo/scroll return positions. Swipe presentation uses resize-cached width so class/style changes do not trigger synchronous geometry reads during touch handlers. Restore carousels using their batch-measured indices; pan/pinch reuses gesture bounds refreshed on viewport changes, and zoom metadata changes only at its state boundary. Unchanged lookup catalogs retain detail; real catalog/label changes and deliberate map filter changes still repaint/refit. [Measurements and validation](plans/render-motion-audit-2026-11-03/IMPLEMENTATION.md).


Dish photo continuity (3 November 2026): capture authored markup before carousel mounting changes runtime attributes/pagination. Keep the dish-card and unchanged photo carousel attached when reviews, Likes, or permission-aware actions change; reconcile the changed content and card attributes in place. Actual photo changes/removals replace the affected media normally. Keep existing decode/lazy/srcset policy, carousel position, focused image controls and opening motion. [Cause and evidence](plans/restaurant-image-flicker-2026-11-03/IMPLEMENTATION.md).

## Menus and inline filters — 2026-11-29 (Dany approved; supersedes phone action sheets and the browse heading)

Dany chose inline filters with glass place menus and a quieter account menu. The design applies Hick's Law by making frequent actions easy to find and grouping less common ones. [Implementation screenshots](plans/menu-redesign-2026-11-29/shots).

- **Inline filter bar.** The browse heading row is now a horizontally scrolling chip row: Bookmarks, Sort (always shows the current order), Area, Cuisine, Price and Rating. Each chip opens a small anchored single-choice menu (`#filterChoiceMenu`, `menuitemradio`, check mark, search field once a list has 9+ options). Choosing writes the existing `<select>` and fires its `change`, so saved preferences, URLs, the applied-filter strip and the full Filters sheet stay one source of truth. Set chips are filled with the primary action colour. The "Your shared places" heading and the "Playlists" label stay for screen readers only.
- The quick-filter row fades an edge only when more choices extend past that edge. Once the final chip is in view, its label and focus indicator sit clear of the fade. Keyboard scroll padding gives focused chips room without changing the height of the row.
- **Anchored menus.** Place, dish and review menus are compact cards that open beside their control at every width. `anchorPosition()` in `lib/filter-bar.js` places them below and end-aligned, flips above when space runs out, and clamps to 12px margins. Tall anchors such as a held list row use their middle. Light menus use translucent glass with a 24px blur and a solid fallback. Dark menus use nearly opaque charcoal for legibility over photos and cards. The place menu puts Bookmark / Visited / Share in a row of tiles and Edit restaurant details in a list row. A lone tile renders as a row. Destructive actions are red, last and separated, with their consequence stated inline.
- **Account menu.** The avatar alone is the trigger. Items are single-line (Settings & sync, Trash, Refresh journal, Sign out when signed in). Appearance is a visible Light / Dark / Auto choice; Auto clears `plate-log-theme` and follows the device live.
- **Guest strip.** One compact strip: a short title and line, Continue with Google as the single primary action, and Use email as a text action. Waiting accounts keep Check approval.
- **Browse cards.** "Needs details" is an editor to-do shown as a small dot label only to people who can edit. Unrated places show no rating placeholder.
- **Numerals.** Schibsted Grotesk's tabular figures give commas, points and "1" a full digit width ("1 , 200", "4 . 3"), so prices, scores and counts use its proportional default.
- **Brand.** The "Table Notes" subtitle is removed from the header.

## Place Detail redesign — 2026-12-01 (Dany approved, live `4758c74`)

- **Full-bleed hero & collapsing mobile header.** Explicit-height edge-to-edge hero (`clamp(256px, 72vw, 300px)` mobile / `clamp(232px, 26vw, 288px)` desktop) with `> img` positioned `inset: 0` so the photo extends cleanly under the `-24px` rounded sheet with zero dead band, paired with a top-and-bottom gradient scrim, `44px` translucent circular Back (mobile), Bookmark, and More (`•••`) controls, and a bottom-right photo count pill (`bottom: 36px; right: 14px`). On mobile scroll past the title (`IntersectionObserver`), the header transitions to a frosted glass bar with centered truncated place title. Places without a cover photo use a full-bleed dark-teal gradient hero with initials and an editor-only `+ Add cover photo` action (superseding the `64px` no-photo box).
- **Overlapping sheet, disambiguated context, `Good to know` & split action bar.** A `-24px` overlapping rounded sheet (`24px` top radius) holds the full-width title, clickable warm-amber rating summary pill (`★ 4.6 (7)`), visit status pill (`Visited` or editor-tappable `Want to try`), unified middle-dot metadata folding primary cuisine (`Area · PrimaryCuisine · Price`), a disambiguated `Visited by` overlapping avatar facepile visually distinct from extra cuisines/playlists/quick-adds, an expandable 2-line `✦ Good to know` card for `restaurant.notes` (with quiet `Edit` shortcut for editors), and a horizontal split action bar: primary `+ Add dish` (visited) or `Log visit & rate` (unvisited) — using `#073D4A` / `#FFFFFF` in light mode and softened warm off-white `#ECEAE4` / `#16181D` in dark mode — paired with secondary `Maps` (`#252422` fill, `#383633` border, `#7DD3DE` pin in dark mode) or multi-location chooser; guests keep `Open in Maps` as primary.
- **Sticky tabs & warm amber ratings.** `Dishes`, `Reviews`, and `Photos` each show counts (`Dishes 4`, `Reviews 7`, `Photos 7`) with a sliding `2px` indicator (instant on keyboard/reduced motion). On phones, users can swipe across the tab bar or content to move one tab left or right. The selected panel slides in from the side of its tab and the bar stays pinned at the same scroll position. The left edge still supports Back. Filters keep the current scroll and focus when they shorten or reorder results. Expanding Good to know keeps the start of the note in view. Stars use warm amber (`#D97706` light / `#F5B959` dark) with AA-safe numeric ink (`#9A4E04` light on `#FEF6E7`, `#F5B959` dark).
- **Compact dish cards, `Top rated` sort & multi-review Dish Detail sheet.** Dishes render as scannable horizontal split cards with a larger left-aligned photo (`104px` mobile, `96px` on `<= 360px`, `112px` on `>= 540px`, inset edge ring, or muted icon tile) beside title, amber score pill, unified rose like count, 2-line review snippet, and top-right `•••` (plus `All`/`Top rated` filter pills when `>= 3` dishes, where `Top rated` filters `>= 4` and sorts highest average rating first). Tap the dish card to open `#dishReviewsSheet`. The title button also opens it by keyboard, and `•••` opens Edit/Trash. On phones, drag down from the header or from the top of the sheet body, including the photo. A short drag settles back into place. A committed drag slides the sheet offscreen and fades the backdrop in the same exit. `#dishReviewsSheet` features 2-step mobile scroll expansion (`84dvh`→`94dvh`) with a frosted scroll-revealed mini-header (`#dishSheetMiniHeader`), blurred backdrop, grabber swipe-down, `4:3` swipeable photo carousel (floating `•••`/`×`, dots, `1 / N` pill, bottom-left contributor chip hidden for null/legacy photos), unified deduplicated likes facepile synced 1:1 with the compact footer heart (`♥ N`) and `#dishLikesPopover`, adaptive multi-review layout (5-to-1 histogram + `All`/`Written`/`Recent` pills at `>= 3`, `WRITTEN REVIEWS` cards with 4-line clamp + `Read more`, compact `ALSO RATED BY` star-only rows with `+ Add a note`, dashed all-star-only nudge), and adaptive sticky footer (`♥ N`, `Add photo`, high-contrast `Rate dish` or calm tonal `Edit review`).
- **Adaptive Reviews tab, single-row Photos bar & audit footer.** Reviews hides the redundant summary banner at `< 3` ratings (showing `+ Write a review` only when unreviewed; own review uses an inline `Edit` pill beside `•••`) and scales cleanly at `>= 3` ratings with a 2-column average + 5-to-1 amber distribution bar chart, `All`/`Written`/`Recent`/`Highest` pills, elevated written cards (4-line clamp + `Read more`, concise calendar dates without clock times), compact `ALSO RATED BY` star-only rows, and a dashed nudge when all ratings are star-only. Photos puts segmented `All / Place / Dishes` filters and `+ Add` on one row while preserving `#sharedGallery`. `Last updated by` lives in `#placeActionSheet` footer alongside `Add cover photo`.

## Browse polish, non-fullscreen sheets, floating controls & dish tags — 2026-12-02 (Dany approved, live `5933075` / base `5b757cb`)

- **Non-fullscreen capture & review bottom sheets.** On phones (`<=680px`), `#restaurantModal`, `#dishModal`, `#restaurantRatingModal`, `#dishReviewModal`, and `#photoContributionModal` open as bottom-anchored sheets (`max-height: min(84dvh, 720px)`, `28px` top radius) over a blurred backdrop with a top drag handle, `lib/sheet-swipe.js` swipe-down dismissal, and CSS `linear()` spring entry (`@starting-style`). Inside `#restaurantForm`, `Google Maps link` sits flat within the `Locations` inset group (no nested card or `Link details found` confirmation box); full Maps URLs save quietly while `maps.app.goo.gl` short links expand silently in place for map-pin coordinates with non-blocking `Retry link` on failure. Desktop retains centered `540px` `24px`-rounded cards.
- **Floating lower-right controls & clean Place Detail tabs (no duplicate CTAs, no dice).** Phone Browse pairs a frosted glass floating dock (`Feed` | `Saved N`) with a circular `52px` lower-right `+` FAB (`#dockAddButton`), removing the redundant top `Bookmarks` button and mobile `#filterBar` strip so filters live cleanly inside the Search bar (`#filterButton`), playlists sit flush left, and a compact content-width `[ All | Not visited | Visited ]` pill shares one row with the count and `Recent ⇅` sort menu (`#mobileSortButton`). Switching primary on-screen views (`All`/`Not visited`/`Visited`, `Feed`/`Saved`) adds zero filter chips, zero Filter badge count, and zero layout shift; hidden Search/Sheet filters appear in a single-row chip tray with `Reset`. Phone cards show one bookmark control on the media corner (desktop keeps `.want-to-go-mark`). Place Detail keeps a `48px` horizontal action row (full-width tonal `Open in Maps · Area` on visited places or `Log visit & rate` + `Maps` on unvisited places) and uses `#detailFab` as the single primary action per tab (`Add dish`, `Write review` / `Add a note` / `Edit review`, `Add photos`): Photos removes the duplicate top `+ Add` button and renders a full-width 3-column `44px` `All / Place / Dishes` segmented control flush with the photo grid; Reviews removes duplicate top `+ Write a review`, inline `Edit` / `+ Add a note` pills, and the dashed all-star-only nudge box, using a 2-line name+date stack on compact rating rows (`Ratings · N` when no written notes exist, `Also rated by · N` below written reviews) with quiet `•••` / borderless owner-moderation `×`.
- **Dish verdict tags (`Must order` / `Solid` / `Skip`).** Optional per-dish `verdict` renders as WCAG-AA semantic pills beside the score on `.dish-compact-meta` (emerald/teal for `Must order`, warm amber for `Solid`, soft rose for `Skip`), adds a conditional `Must order` filter pill in Dishes, and provides segmented tag pickers in Add/Edit dish, Edit dish details, and 1-tap in-place focus-preserving `Dish tag` chips in `#dishReviewsSheet`.
- **Browse feed & dotted imageless texture.** Unified search + filter pill (`.top-search`), full-width flex playlist rail with `44px` `+` and reserved manage slot, `44px` 3-way segmented visit control, `Price ↑` sort + `Needs details` toggle, and clean 2-line photo-led cards (`16:9` phone media with floating glass `✓ Visited`/`Not visited`, 1-tap bookmark, and `★` rating overlays). Imageless cards and the Place Detail fallback share a warm staggered dot pattern (`--imageless-bg`/`--imageless-dot-*`) with a centered utensil badge and direct `+ Add photo` pill (`44px` touch target).
