import { describe, expect, it } from "vitest";
import {
  detectOrderChannelKind,
  highlightedOrderDish,
  journalSectionLabel,
  journalSectionUrlParam,
  normalizeJournalSection,
  normalizeOrderChannels,
  orderChannelActionLabel,
  orderChannelDisplayName,
  orderChannelHref,
  validateOrderChannelInput
} from "../lib/order-channels.js";
import {
  restaurantIsFastFood,
  restaurantIsOrderIn,
  restaurantNeedsDetails,
  restaurantSection,
  restaurantVisitStatus,
  validateImportPayload
} from "../lib/foodlog-core.js";
import {
  browseQueryValues,
  browseSnapshot,
  shouldPushBrowseSnapshot,
  snapshotsEqual
} from "../lib/navigation.js";
import {
  restaurantDetailFingerprint,
  restaurantFilterFingerprint,
  restaurantRowFingerprint
} from "../lib/render-list.js";

describe("order-channels and Order in domain helpers", () => {
  it("normalizes journal sections and URL params cleanly", () => {
    expect(normalizeJournalSection("")).toBe("dine_in");
    expect(normalizeJournalSection("dine_in")).toBe("dine_in");
    expect(normalizeJournalSection("order_in")).toBe("order_in");
    expect(normalizeJournalSection("order-in")).toBe("order_in");
    expect(normalizeJournalSection("online")).toBe("order_in");
    expect(journalSectionUrlParam("dine_in")).toBe("");
    expect(journalSectionUrlParam("order_in")).toBe("order-in");
    expect(journalSectionLabel("dine_in")).toBe("Dine in");
    expect(journalSectionLabel("order_in")).toBe("Order in");
  });

  it("auto-detects Egyptian delivery platforms, WhatsApp, Instagram, hotlines, and websites", () => {
    expect(detectOrderChannelKind("https://www.talabat.com/egypt/restaurant/123")).toBe("talabat");
    expect(detectOrderChannelKind("elmenus.com/cairo/burger-place")).toBe("elmenus");
    expect(detectOrderChannelKind("https://www.breadfast.com/store")).toBe("breadfast");
    expect(detectOrderChannelKind("https://instashop.com/en-eg/shop")).toBe("instashop");
    expect(detectOrderChannelKind("https://wa.me/201001234567")).toBe("whatsapp");
    expect(detectOrderChannelKind("@cairo_smash")).toBe("instagram");
    expect(detectOrderChannelKind("https://instagram.com/cairo_smash")).toBe("instagram");
    expect(detectOrderChannelKind("19991")).toBe("phone");
    expect(detectOrderChannelKind("+20 100 123 4567")).toBe("phone");
    expect(detectOrderChannelKind("order.example.com")).toBe("website");
  });

  it("validates, normalizes, and labels ordering channels safely", () => {
    const talabat = validateOrderChannelInput({ kind: "auto", value: "talabat.com/egypt/place" });
    expect(talabat.valid).toBe(true);
    expect(talabat.channel).toEqual({
      kind: "talabat",
      label: "Talabat",
      value: "https://talabat.com/egypt/place"
    });
    expect(orderChannelActionLabel(talabat.channel)).toBe("Order on Talabat");
    expect(orderChannelHref(talabat.channel)).toBe("https://talabat.com/egypt/place");

    const hotline = validateOrderChannelInput({ kind: "auto", value: "19991" });
    expect(hotline.valid).toBe(true);
    expect(hotline.channel).toEqual({ kind: "phone", label: "Hotline", value: "19991" });
    expect(orderChannelHref(hotline.channel)).toBe("tel:19991");
    expect(orderChannelActionLabel(hotline.channel)).toBe("Call 19991");
    expect(orderChannelDisplayName(hotline.channel)).toBe("Hotline · 19991");

    const ig = validateOrderChannelInput({ kind: "instagram", value: "@smash_kitchen" });
    expect(ig.valid).toBe(true);
    expect(ig.channel?.value).toBe("https://instagram.com/smash_kitchen");
    expect(orderChannelActionLabel(ig.channel)).toBe("Open Instagram");

    const wa = validateOrderChannelInput({ kind: "whatsapp", value: "+20 100 123 4567" });
    expect(wa.valid).toBe(true);
    expect(wa.channel?.value).toBe("https://wa.me/201001234567");
    expect(orderChannelActionLabel(wa.channel)).toBe("Message on WhatsApp");

    const unsafe = validateOrderChannelInput({ kind: "website", value: "javascript:alert(1)" });
    expect(unsafe.valid).toBe(false);

    const deduped = normalizeOrderChannels([
      { kind: "phone", label: "Hotline", value: "19991" },
      { kind: "phone", label: "Duplicate", value: "19991" },
      { kind: "talabat", value: "https://talabat.com/egypt/x" },
      { kind: "website", value: "javascript:alert(1)" }
    ]);
    expect(deduped).toHaveLength(2);
    expect(deduped[0].value).toBe("19991");
    expect(deduped[1].kind).toBe("talabat");
  });

  it("picks the highlighted Must order dish deterministically", () => {
    const place = {
      dishes: [
        { id: "d1", name: "Regular Fries", verdict: "solid", ratings: [{ rating: 5 }] },
        { id: "d2", name: "Double Smash", verdict: "must_order", ratings: [{ rating: 4.5 }], likes: [{ userId: "u1" }] },
        { id: "d3", name: "Crispy Chicken", verdict: "must_order", ratings: [{ rating: 4.5 }, { rating: 4.5 }] },
        { id: "d4", name: "Deleted Star", verdict: "must_order", deletedAt: "2026-12-01", ratings: [{ rating: 5 }] }
      ]
    };
    expect(highlightedOrderDish(place)).toEqual({
      id: "d3",
      name: "Crispy Chicken",
      verdict: "must_order"
    });
    expect(highlightedOrderDish({ dishes: [{ id: "d1", name: "Fries", verdict: "solid" }] })).toBeNull();
  });

  it("keeps Order in order history truthful and independent of Dine in visits (DATA-06)", () => {
    const movedFromDineIn = {
      name: "Burger Joint",
      journalSection: "order_in",
      visited: ["Dany"],
      ratings: [{ rating: 4.5 }],
      dishes: [{ name: "Double Smash" }],
      orderedBy: []
    };
    expect(restaurantSection(movedFromDineIn)).toBe("order_in");
    expect(restaurantIsOrderIn(movedFromDineIn)).toBe(true);
    expect(restaurantVisitStatus(movedFromDineIn)).toBe("want");

    const orderedPlace = { ...movedFromDineIn, orderedBy: ["Dany"] };
    expect(restaurantVisitStatus(orderedPlace)).toBe("been");

    expect(restaurantNeedsDetails({ journalSection: "order_in", cuisine: "Burgers", orderChannels: [] })).toBe(true);
    expect(restaurantNeedsDetails({
      journalSection: "order_in",
      cuisine: "Burgers",
      orderChannels: [{ kind: "phone", label: "Hotline", value: "19991" }]
    })).toBe(false);
    expect(restaurantIsFastFood({ isFastFood: true })).toBe(true);
  });

  it("wires section and fastFood into navigation snapshots and fingerprints", () => {
    expect(browseQueryValues({ section: "order_in", fastFood: true, location: "Maadi", view: "map" })).toEqual({
      q: "",
      location: "",
      cuisine: "",
      price: "",
      rating: "",
      playlist: "",
      visit: "",
      wantgo: "",
      fastfood: "1",
      sort: "",
      section: "order-in",
      view: "",
      place: ""
    });

    const dineInSnap = browseSnapshot({ selectedId: "a", section: "dine_in", activeSurface: "places" });
    const orderInSnap = browseSnapshot({ selectedId: "b", section: "order_in", activeSurface: "map" });
    const dineInMap = browseSnapshot({ selectedId: "a", section: "dine_in", activeSurface: "map" });
    expect(orderInSnap.activeSurface).toBe("places");
    expect(snapshotsEqual(dineInSnap, orderInSnap)).toBe(false);
    expect(shouldPushBrowseSnapshot(dineInSnap, orderInSnap)).toBe(false);
    expect(shouldPushBrowseSnapshot(dineInMap, orderInSnap)).toBe(false);
    expect(shouldPushBrowseSnapshot(orderInSnap, dineInMap)).toBe(false);
    expect(shouldPushBrowseSnapshot(orderInSnap, dineInMap, { push: true })).toBe(true);

    const rowA = restaurantRowFingerprint({ id: "1", name: "Smash", journalSection: "order_in" }, { highlightDish: "" });
    const rowB = restaurantRowFingerprint({ id: "1", name: "Smash", journalSection: "order_in" }, { highlightDish: "d1:Double Smash:must_order" });
    expect(rowA).not.toBe(rowB);

    const detailA = restaurantDetailFingerprint({ id: "1", name: "Smash", journalSection: "order_in", orderChannels: [] });
    const detailB = restaurantDetailFingerprint({ id: "1", name: "Smash", journalSection: "order_in", orderChannels: [{ kind: "phone", label: "Hotline", value: "19991" }] });
    expect(detailA).not.toBe(detailB);

    const filterA = restaurantFilterFingerprint([{ id: "1", name: "Smash", journalSection: "order_in", isFastFood: false }]);
    const filterB = restaurantFilterFingerprint([{ id: "1", name: "Smash", journalSection: "order_in", isFastFood: true }]);
    expect(filterA).not.toBe(filterB);
  });

  it("validates Order in fields on import payloads", () => {
    const valid = validateImportPayload([{
      name: "Smash Lab",
      journalSection: "order_in",
      isFastFood: true,
      orderChannels: [{ kind: "phone", label: "Hotline", value: "19991" }],
      orderedBy: ["Dany"]
    }]);
    expect(valid.valid).toBe(true);

    const invalid = validateImportPayload([{
      name: "Bad Link",
      journalSection: "order_in",
      orderChannels: [{ kind: "website", value: "javascript:alert(1)" }]
    }]);
    expect(invalid.valid).toBe(false);
  });
});
