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

<!-- impeccable:design-map -->
Name: FoodLog — Light Porcelain & Teal / Dark Warm Graphite & Lagoon Teal
Colors: primary: dark-teal #073d4a; secondary: dusty-taupe #a78c76; tertiary: danger #a13e34; neutral: canvas #f7f8f8; primary: turquoise-surf #1ea1c2; primary: dark-accent #7cc4d2 (+15 more in the sidecar)
Fonts: Schibsted Grotesk (display, headline, title); Atkinson Hyperlegible Next (body, label)
Spacing: xsmall 4px, small 8px, medium 12px, large 16px, xlarge 24px, xxlarge 32px, display 48px
Radius: small 8px, compact 10px, control 12px, sheet-control 14px, group 16px, surface 18px, sheet 28px, pill 999px
North Star: "White, Teal & Taupe"
Rules:
- The Menu Voice Rule. Labels state what people can do.
- The Pass Surface Rule. Card elevation replaces enclosing borders.
Don't:
- Don't imitate aged paper, handwritten notebooks, receipt printers, or novelty restaurant decor.
- Don't use a generic metric-dashboard hero or equal card grid.
- Don't hide editing, Saved, reviews, or playlist membership behind long press.
- Don't animate frequent navigation or keyboard-driven actions.
- Don't permanently remove shared content or associated media from the interface.
Do:
- Do show real restaurant and dish photography as the primary visual material.
- Do keep every existing workflow findable within the redesigned shell.
- Do reserve turquoise for action/focus and taupe for warmth; retain white reading surfaces and explicit semantic error colors.
- Do provide complete loading, empty, error, disabled, and permission states.
- Do keep gesture shortcuts optional and pair them with visible controls.
Map: docs/UI_UX_AUDIT_2026-10-03.md
Map: assets/fonts/schibsted-grotesk-latin-variable.woff2
Map: thought_Process.md
Map: docs/gallery-reviews-2026-11-01/IMPLEMENTATION.md
Map: docs/gallery-dismiss-2026-11-01/IMPLEMENTATION.md
Map: docs/restaurant-header-2026-10-31/IMPLEMENTATION.md
Map: docs/compact-restaurant-2026-11-01/IMPLEMENTATION.md
Map: docs/place-tabs-2026-11-01/IMPLEMENTATION.md
Full: .impeccable/design-full.md (read a section when you need its detail)


## Browse and detail polish · 2026-12-12

Keep the Dany’s Palate artwork and the existing light and dark palettes. The mobile header fits the wordmark, search and account button on one line. Tonal playlist and visit selections give the primary actions more emphasis. The list-plus icon creates a playlist. A plain plus adds a place.

On restaurant pages, reserve a 66px action area plus the bottom safe inset when a contribution action is available. Keep that area outside the scrollable content. Use the full rating once above small review sets and show written counts below. The price range stays together where space permits. Multiple playlists expand from their count.
