---
name: FoodLog Design 4.1 — Food First
description: A photo-led dining journal where food leads, friends' words follow, and controls stay quiet.
colors:
  canvas: "#f8f7f4"
  surface: "#ffffff"
  panel-soft: "#f1f2ee"
  dark-teal: "#103f47"
  dusty-taupe: "#a78c76"
  turquoise-surf: "#1ea1c2"
  turquoise-text: "#09768f"
  ink: "#202321"
  quiet-ink: "#52635e"
  placeholder: "#53676c"
  hairline: "#e2e5de"
  selection: "#e5efec"
  warm-surface: "#f4eee9"
  warm-text: "#765c48"
  dark-canvas: "#141513"
  dark-surface: "#222524"
  dark-surface-soft: "#2d3130"
  dark-menu: "#2d3130"
  dark-selection: "#383e3c"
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
  dialog-title:
    fontFamily: "Schibsted Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.15
  card-title:
    fontFamily: "Schibsted Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: 1.15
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
  caption:
    fontFamily: "Atkinson Hyperlegible Next, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 500
    lineHeight: 1.35
  keycap:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1
rounded:
  micro: "6px"
  small: "8px"
  compact: "10px"
  control: "12px"
  sheet-control: "14px"
  group: "16px"
  surface: "18px"
  modal: "24px"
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

# FoodLog Design 4.1: food first

**Intent.** For friends deciding where to eat, FoodLog should feel appetising, calm and certain, so the first thing they notice is the food.

This file describes the current look. It is a default, not a limit: a design request may replace any of it. Only the quality floor and the guarantees in [project memory](thought_Process.md) are fixed.

## Principles

1. **Food leads.** The photo is the card. Text sits on it.
2. **Friends' words come second.** Quote a real note wherever there is room.
3. **Controls stay quiet.** One row of choices. Fill is for the main action only.
4. **Vary the rhythm.** One lead, then alternate one pair and one wide photo. Avoid grids of identical cards.
5. **Show less, larger.** Remove a label, border or badge before shrinking it.

## Layout

| Surface | Current design |
|---|---|
| Phone feed | Default Grid view: photos with 10px outer gutters, 8px gaps and 16px corners (lead 84vw, wide 60vw, pairs 54vw, smooth monotonic scrims, dark 1px inner rims across photo and cover cards, gently darkened 6-tone covers with symmetrical 10px frosted camera/bookmark controls and `Not visited`/`Not ordered` fallback when metadata is empty). Lead and wide review quotes carry a `2px` warm amber left bar with upright text. Normal view: borderless inset single-column cards with uncluttered 88px (76px at 320px) thumbnail/cover, top-right card bookmark, name, score, meta, consistent `Not visited`/`Not ordered` status on every row, and `2px` amber-accented quote. |
| Dish search | Replace the quote with the first highlighted match. Show a frosted dark-glass count pill (`44px` hit target) on photo cards for additional matches that opens a scrollable dish picker. In Normal and Split, wrap the count below long names. |
| Phone controls | 60px header plus safe area blended seamlessly into the page canvas at rest (adding a crisp hairline + subtle shadow only when scrolled) with a calm tonal account avatar. Transform-only underline on the dining mode beside Sort, keeping the Sort label visible alongside compact filtered counts from 360px up. Tint active filters teal and mark the start of playlists with a stack icon. Switch Grid or Normal view from the Account menu (with unified recessed-track segmented controls and a danger-tinted Sign out icon/row) or Settings & sync. Popovers swallow outside-dismiss taps so they never click through to underlying cards. Fade overflowing rail edges cleanly before sticky actions. Leave 88px plus safe area below the feed for the floating rounded-pill navigation bar (elevated opaque `Feed | Saved` pill with borderless tonal teal sliding selection, `700` vs `500` weight hierarchy, CSS-filled active icons, plain muted tabular `Saved` count with accessible `"Saved, N places"` label, beside a matching `52px` primary-fill `Add` pill, circular icon alone below 360px, grounded over a restrained bottom edge fade). Toasts float above the pill on a quiet inverted surface with inline Undo on Saved removal. |
| Desktop Grid | 264px cards, 16px gaps, 14px corners, two-by-two lead; soft-filled search pill and quiet borderless browse/filter triggers that tint teal only when active, with right-edge overflow fade before tonal `Update order`. |
| Desktop Split | Borderless inset list cards with calm teal selection tint and frosted cover camera and bookmark icons sized to 44px hit targets beside the Place page. |
| Place page | Photo with a prominent name, smaller proportional score and facts (and centered `+ Add cover photo` pill on no-photo stoneware covers); photo-only parallax with fully opaque text and a hero that grows to fit long names; opaque scrolled header with subtle shadow, amber saved bookmark, and title reveal on phone and desktop; upright featured quote with a `2px` warm amber left bar; visit and Maps; warm inset Good to know note with info icon; matching layers playlist icon; tabs. The floating action carries the primary brand fill (`#103f47` Light / `#e5b259` Dark) so it reads clearly over bright plates and dark photos. On phones it shrinks to a 44px icon on downward scroll and regains its label on upward scroll or at the end. Keyboard focus and reduced motion keep the label. Only the selected filter has a tinted background. |
| Dishes & Reviews | Dishes share the feed rhythm (10px gaps, 16px corners) with translucent glass verdict chips over photos (matching 4-point sparkle `Must order` filter and badge) and inset rows with a teal utensil tile for no-photo dishes. Photo cards grow to fit long names, with 22px titles on wide cards and 17px on pairs. Photos use square crops with wrapping captions underneath, and the Photo Viewer stays dark obsidian/graphite (`#111211` footer) edge-to-edge in both themes. Reviews, Settings, and Dish Detail use borderless inset cards, warm tonal avatars, and sentence-case section labels. |
| Editor & filter sheets | The Filters sheet includes playlist and visit or order status. On phones, label each choice beside its value and pin actions within the visible viewport with a soft scroll fade above sticky footers. Warm porcelain or graphite sheets with borderless inset cards, soft filled fields, unified recessed-track segmented controls with borderless elevated thumbs, filled toggle switches in both OFF and ON states, and primary CTAs (deep teal `#103f47` in light mode, burnished Kintsugi gold `#e5b259` in dark mode). Add/Edit Restaurant manages photos solely from the top Live Cover card (`Camera | Gallery`, frosted one-tap `Remove`, and a compact top filmstrip for 2+ photos); Add/Edit Dish also leads with a Live Cover card. |
| Map | Fills the window, muted tiles, teal pins. |

## Text on photos

Use `--d4-scrim` behind overlaid text, white names, `--d4-on-photo-quiet` for facts and `--d4-score` for scores. Anchor text to the bottom. Extend a soft gradient behind wrapping text on photo cards. Leave covers plain. Test with a pale photo: the scrim has to carry contrast by itself.

## Covers without a photo

Use one of six deep food tones, fixed per place, with the base tone kept brightest and a subtle darkened radial perimeter (`--cover-bg`), a dark-mode `1px` inner rim, and a faint cropped line drawing that scales down on narrow phone pairs. White text and the amber score must both reach 4.5:1. Editors get a camera button. Avoid pale or empty boxes: they read as missing content.

## Type and color

Schibsted Grotesk for names, titles, scores, prices and quotes. Atkinson Hyperlegible Next for everything read or typed; its slashed zero looks like code in prices, so prices use Schibsted. Name and score sizes are 22px and 17px on standard cards, 17px and 14px on phone pairs, up to 36px and 26px on phone leads, and 48px and 36px on desktop leads.

Warm porcelain or graphite surfaces, deep teal or burnished Kintsugi gold primary actions, amber only for ratings and matches. Use the transparent Savour Kintsugi stoneware emblem paired with the `Schibsted Grotesk` wordmark over the canvas-matched header.

## Motion

One memorable moment: the tapped photo grows into the place page on both phone and desktop Grid, interpolating corner radius cleanly. On the Place page, the photo glides subtly on scroll as the sticky title reveals. Selectors glide without bounce. Likes, bookmarks and stars may spring. Keyboard use and reduced motion skip travel.

## Quality floor

- 4.5:1 text contrast, 3:1 for large text and meaningful graphics.
- 44px touch targets, visible focus, real labels, keyboard paths.
- No sideways page scroll from 320px. Long names wrap; they are never cut.
- Loading, empty, error, disabled and permission states in both themes.
- Gestures always have a visible alternative.

## Working in the CSS

Write new styles in `design4.css`. The build wraps `styles.css` in `@layer legacy`, so a plain selector in `design4.css` always wins, including over legacy hover and active states. Restate those states when you replace a component. Avoid `!important`: important rules inside a layer beat important rules outside it.

Older detail: [Design 3 rules](docs/history/DESIGN-through-2026-12-22.md) and `.impeccable/design-full.md`. Both are history.
