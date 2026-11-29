import { describe, expect, it } from "vitest";
import { anchorPosition, filterChipLabel } from "../lib/filter-bar.js";

const viewport = { viewportWidth: 390, viewportHeight: 664 };

describe("anchored menu placement", () => {
  it("opens below and right-aligned to a small trigger when it fits", () => {
    const anchor = { left: 330, right: 374, top: 100, bottom: 144 };
    expect(anchorPosition({ anchor, width: 300, height: 200, ...viewport })).toEqual({ left: 74, top: 152, placement: "below" });
  });

  it("flips above when the space below is too short", () => {
    const anchor = { left: 20, right: 64, top: 560, bottom: 604 };
    expect(anchorPosition({ anchor, width: 260, height: 220, ...viewport, align: "start" })).toMatchObject({ left: 20, top: 332, placement: "above" });
  });

  it("stays inside the viewport margins when neither side fits", () => {
    const anchor = { left: 0, right: 380, top: 300, bottom: 340 };
    const placed = anchorPosition({ anchor, width: 360, height: 600, ...viewport });
    expect(placed.left).toBe(390 - 360 - 12);
    expect(placed.top).toBe(664 - 600 - 12);
  });

  it("anchors tall rows at their middle and reads DOMRect-like getters", () => {
    class Rect { get left() { return 16; } get right() { return 374; } get top() { return 342; } get bottom() { return 672; } }
    const placed = anchorPosition({ anchor: new Rect(), width: 300, height: 185, ...viewport });
    expect(Number.isFinite(placed.left)).toBe(true);
    expect(placed.left).toBe(74);
    expect(placed.top).toBe(507 - 8 - 185);
  });
});

describe("filter chip labels", () => {
  const filters = {
    sort: { key: "sort", label: "Sort", defaultValue: "recent" },
    location: { key: "location", label: "Area", defaultValue: "all" },
    price: { key: "price", label: "Price", defaultValue: "all" },
    rating: { key: "rating", label: "Rating", defaultValue: "0" }
  };

  it("names the category until a filter is set", () => {
    expect(filterChipLabel(filters.location, "all", "All locations")).toBe("Area");
    expect(filterChipLabel(filters.price, "all", "All prices")).toBe("Price");
    expect(filterChipLabel(filters.rating, "0", "Any rating")).toBe("Rating");
  });

  it("shows the chosen value compactly", () => {
    expect(filterChipLabel(filters.location, "Maadi", "Maadi")).toBe("Maadi");
    expect(filterChipLabel(filters.price, "$$", "Casual · 450–1,200 EGP")).toBe("Casual");
    expect(filterChipLabel(filters.rating, "4.5", "4.5+")).toBe("4.5+ rating");
  });

  it("always shows the current sort order", () => {
    expect(filterChipLabel(filters.sort, "recent", "Recent")).toBe("Recent");
    expect(filterChipLabel(filters.sort, "rating", "Top rated")).toBe("Top rated");
  });
});
