import { test, expect } from "@playwright/test";

const MIXED_DATA = [
  {
    id: "place-dinein-hailong",
    name: "Hailong",
    journalSection: "dine_in",
    location: "New Cairo",
    cuisine: "Chinese",
    price: "$$",
    playlists: ["Friday night", "Sit down"],
    visited: ["Dany", "Mina"],
    notes: "Book ahead on weekends.",
    maps: "https://maps.google.com/?q=30.05,31.34",
    photos: [],
    ratings: [
      { email: "you@example.com", name: "Dany", rating: 4.5, notes: "Great dim sum.", updatedAt: 300 }
    ],
    dishes: [
      {
        id: "dish-hailong-1",
        name: "Sizzling Eggplant",
        verdict: "must_order",
        ratings: [{ email: "you@example.com", name: "Dany", rating: 4.5, notes: "Smoky glaze.", updatedAt: 280 }],
        likedBy: [],
        likes: [],
        photos: [],
        updatedAt: 280
      }
    ],
    updatedAt: 500
  },
  {
    id: "place-order-smash",
    name: "Cairo Smash",
    journalSection: "order_in",
    isFastFood: true,
    orderChannels: [
      { kind: "talabat", label: "Talabat", value: "https://www.talabat.com/egypt/cairo-smash" },
      { kind: "phone", label: "Hotline", value: "19991" }
    ],
    orderedBy: ["Dany"],
    location: "",
    cuisine: "Burgers",
    price: "$",
    playlists: ["Friday night"],
    visited: [],
    notes: "Ask for sauce on the side so fries stay crisp.",
    maps: "",
    photos: [],
    ratings: [
      { email: "you@example.com", name: "Dany", rating: 5, notes: "Arrives hot every time.", updatedAt: 420 }
    ],
    dishes: [
      {
        id: "dish-smash-1",
        name: "Double Smash Burger",
        verdict: "must_order",
        ratings: [{ email: "you@example.com", name: "Dany", rating: 5, notes: "Crisp lacy edges.", updatedAt: 410 }],
        likedBy: [],
        likes: [],
        photos: [],
        updatedAt: 410
      }
    ],
    updatedAt: 450
  },
  {
    id: "place-order-bakery",
    name: "Nile Crumb Bakery",
    journalSection: "order_in",
    isFastFood: false,
    orderChannels: [
      { kind: "whatsapp", label: "WhatsApp", value: "https://wa.me/201001234567" }
    ],
    orderedBy: [],
    location: "",
    cuisine: "Bakery",
    price: "$$",
    playlists: [],
    visited: [],
    notes: "Order celebration boxes 24h ahead.",
    maps: "",
    photos: [],
    ratings: [],
    dishes: [],
    updatedAt: 400
  }
];

async function boot(page, { data = MIXED_DATA, theme = "light", url = "/" } = {}) {
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort()
  );
  await page.goto("/");
  await page.evaluate(({ data, theme }) => {
    localStorage.clear();
    localStorage.setItem("plate-log-desktop-layout-v1", "split");
    sessionStorage.clear();
    localStorage.setItem("plate-log-data-v1", JSON.stringify(data));
    localStorage.setItem("foodlog-detail-swipe-hint-seen-v1", "1");
    localStorage.setItem("plate-log-theme", theme);
  }, { data, theme });
  await page.goto(url);
}

test.describe("Order in section — desktop & mobile UX", () => {
  test("separates Dine in and Order in, filters Fast food, shows Must order dish highlight, and launches channels", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 860 });
    await boot(page);

    // Dine in shows only dine-in restaurants
    await expect(page.locator('#journalSectionSwitch [data-section="dine_in"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".restaurant-row")).toHaveCount(1);
    await expect(page.locator(".restaurant-row h3")).toHaveText(["Hailong"]);

    // Switch to Order in
    await page.locator('#journalSectionSwitch [data-section="order_in"]').click();
    await expect(page).toHaveURL(/section=order-in/);
    await expect(page.locator('#journalSectionSwitch [data-section="order_in"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".restaurant-row")).toHaveCount(2);
    await expect(page.locator(".restaurant-row h3")).toHaveText(["Cairo Smash", "Nile Crumb Bakery"]);

    // Visit status labels adapt to Ordered / Not ordered
    await expect(page.locator('#visitFilter [data-visit="want"] .visit-chip-label')).toHaveText("Not ordered");
    await expect(page.locator('#visitFilter [data-visit="been"] .visit-chip-label')).toHaveText("Ordered");

    // Area filter hidden, Fast food chip shown
    await expect(page.locator('#filterBar [data-filter-chip="location"]')).toBeHidden();
    await expect(page.locator("#fastFoodChipButton")).toBeVisible();

    // Must order dish highlight + Fast food badge on Cairo Smash card
    const smashRow = page.locator('.restaurant-row[data-id="place-order-smash"]');
    await expect(smashRow.locator(".fast-food-badge")).toHaveText("Fast food");
    await expect(smashRow.locator(".card-must-order-line")).toContainText("Must order");
    await expect(smashRow.locator(".card-must-order-line")).toContainText("Double Smash Burger");

    // Detail view for multi-channel ordered spot: How to order chooser + Ordered by facepile
    await expect(page.locator("#detailPanel .detail-people-text")).toHaveText("Ordered by Dany");
    const chooser = page.locator("#detailPanel .restaurant-order-chooser");
    await expect(chooser).toBeVisible();
    await chooser.locator("summary").click();
    await expect(chooser.locator('a[href="https://www.talabat.com/egypt/cairo-smash"]')).toBeVisible();
    await expect(chooser.locator('a[href="tel:19991"]')).toBeVisible();

    // Detail view for single-channel un-ordered spot: Log order & rate + WhatsApp CTA
    await page.locator('.restaurant-row[data-id="place-order-bakery"] .restaurant-card-open').click();
    await expect(page.locator('#detailPanel [data-action="write-restaurant-rating"]')).toContainText("Log order & rate");
    await expect(page.locator('#detailPanel a[href="https://wa.me/201001234567"]')).toBeVisible();

    // Fast food filter narrows to Cairo Smash only
    await page.locator("#fastFoodChipButton").click();
    await expect(page.locator(".restaurant-row")).toHaveCount(1);
    await expect(page.locator(".restaurant-row h3")).toHaveText(["Cairo Smash"]);
    await page.locator("#fastFoodChipButton").click();
    await expect(page.locator(".restaurant-row")).toHaveCount(2);

    // Cross-section search recovery from Order in finds Dine in place
    await page.locator("#searchInput").fill("Hailong");
    await expect(page.locator('[data-switch-section-search="dine_in"]')).toContainText("See 1 match in Dine in");
    const historyLength = await page.evaluate(() => history.length);
    await page.locator('[data-switch-section-search="dine_in"]').click();
    await expect(page.locator('#journalSectionSwitch [data-section="dine_in"]')).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => history.length)).toBe(historyLength);
    await expect(page.locator(".restaurant-row")).toHaveCount(1);
    await expect(page.locator(".restaurant-row h3")).toHaveText(["Hailong"]);
  });

  test("creates an Order in place with auto-detected channels and moves a Dine in place truthfully (DATA-06)", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 860 });
    await boot(page, { url: "/?section=order-in" });

    // Create new Order in place
    await page.locator("#quickAddButton").click();
    await expect(page.locator("#modalTitle")).toHaveText("Add order-in place");
    await expect(page.locator("#restaurantLocationsSection")).toBeHidden();
    await expect(page.locator("#restaurantOrderChannelsSection")).toBeVisible();
    await expect(page.locator("#restaurantFastFoodRow")).toBeVisible();

    await page.locator("#nameInput").fill("Elmenus Chicken");
    const firstChannelValue = page.locator("#orderChannelsList .order-channel-value").first();
    await firstChannelValue.fill("https://www.elmenus.com/cairo/chicken");
    await expect(page.locator("#orderChannelsList .order-channel-kind").first()).toHaveValue("elmenus");
    await expect(page.locator("#addOrderChannelButton")).toBeVisible();
    await page.locator("#addOrderChannelButton").click();
    await page.locator("#orderChannelsList .order-channel-value").nth(1).fill("16777");
    await expect(page.locator("#orderChannelsList .order-channel-kind").nth(1)).toHaveValue("phone");
    await page.locator("#restaurantFastFood").check();
    await page.locator("#saveRestaurantButton").click();
    await expect(page.locator("#restaurantModal")).toBeHidden();
    await expect(page.locator("#detailPanel h2")).toHaveText("Elmenus Chicken");
    const backBtn = page.getByRole("button", { name: "Back to places" });
    if (await backBtn.isVisible()) await backBtn.click();

    await expect(page.locator(".restaurant-row h3", { hasText: "Elmenus Chicken" })).toBeVisible();

    // Move visited Dine-in place Hailong -> Order in: stays Not ordered (DATA-06)
    await page.locator('#journalSectionSwitch [data-section="dine_in"]').click();
    await expect(page.locator("#detailPanel h2")).toHaveText("Hailong");
    await page.locator('#detailPanel [data-action="open-place-actions"]').click();
    await page.locator("#placeActionEdit").click();
    await page.locator('#restaurantForm input[name="restaurantSection"][value="order_in"]').check({ force: true });
    await page.locator("#saveRestaurantButton").click();

    await expect(page.locator('#journalSectionSwitch [data-section="order_in"]')).toHaveAttribute("aria-pressed", "true");
    const movedRow = page.locator('.restaurant-row[data-id="place-dinein-hailong"]');
    await expect(movedRow).toBeVisible();
    await expect(movedRow.locator(".card-footer-visit")).toContainText("Not ordered");
  });

  test("resolves cold ?place=<id> deep link into Order in and fits 320px/390px mobile dock without overflow", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await boot(page, { url: "/?place=place-order-smash" });

    // Cold link opens Order in detail directly
    await expect(page.locator("#detailPanel h2")).toHaveText("Cairo Smash");
    await expect(page.locator('#detailPanel .restaurant-order-chooser')).toBeVisible();

    // Go back to Browse list on 320px phone
    await page.locator('#detailPanel [data-action="back-to-list"]').click();
    await expect(page.locator('#journalSectionSwitch [data-section="order_in"]')).toHaveAttribute("aria-pressed", "true");

    const metrics = await page.evaluate(() => {
      const docOverflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
      const switchRect = document.querySelector("#journalSectionSwitch").getBoundingClientRect();
      const dineInRect = document.querySelector('#journalSectionSwitch [data-section="dine_in"]').getBoundingClientRect();
      const orderInRect = document.querySelector('#journalSectionSwitch [data-section="order_in"]').getBoundingClientRect();
      const dockRect = document.querySelector("#mobileFloatingDock").getBoundingClientRect();
      return {
        docOverflow,
        switchWidth: switchRect.width,
        dineInHeight: dineInRect.height,
        orderInHeight: orderInRect.height,
        dockRight: dockRect.right
      };
    });
    expect(metrics.docOverflow).toBeLessThanOrEqual(0);
    expect(metrics.dineInHeight).toBeGreaterThanOrEqual(44);
    expect(metrics.orderInHeight).toBeGreaterThanOrEqual(44);
    expect(metrics.dockRight).toBeLessThanOrEqual(320);

    // Saved empty state in Order in stays scoped cleanly
    await page.locator("#mobileDockSavedButton").click();
    await expect(page.locator(".empty-state--saved h3")).toHaveText("No saved places in Order in");
    await page.locator('[data-browse-recovery="saved"]').click();
    await expect(page.locator(".restaurant-row")).toHaveCount(2);
  });

  test("empty Order in section never selects a Dine in place on desktop", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 860 });
    await boot(page, { data: [MIXED_DATA[0]] });

    await page.locator('#journalSectionSwitch [data-section="order_in"]').click();
    await expect(page.locator(".empty-state--section h3")).toHaveText("No order-in spots yet");
    await expect(page.locator("#detailPanel")).not.toContainText("Hailong");
  });

  test("cross-section duplicate Open existing switches to the matching section and Log order & rate records ordered_by", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 860 });
    await boot(page, { url: "/?section=order-in" });

    // Typing a Dine in place name in Order in capture warns with section label and Open existing switches cleanly
    await page.locator("#quickAddButton").click();
    await page.locator("#nameInput").fill("Hailong");
    await expect(page.locator("#restaurantDuplicateWarning")).toBeVisible();
    await expect(page.locator("#restaurantDuplicateList")).toContainText("Dine in");
    await page.locator('#restaurantDuplicateList [data-duplicate-open-id="place-dinein-hailong"]').click();
    await expect(page.locator('#journalSectionSwitch [data-section="dine_in"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#detailPanel h2")).toHaveText("Hailong");

    // Log order & rate on un-ordered Order in place records orderedBy and flips pill to Ordered
    await page.locator('#journalSectionSwitch [data-section="order_in"]').click();
    await page.locator('.restaurant-row[data-id="place-order-bakery"] .restaurant-card-open').click();
    await expect(page.locator('#detailPanel .visit-pill')).toContainText("Not ordered");
    await page.locator('#detailPanel [data-action="write-restaurant-rating"]').click();
    await expect(page.locator("#restaurantRatingTitle")).toHaveText("Log order & review");
    await page.locator("#restaurantRatingIncrease").click();
    await page.locator("#restaurantRatingIncrease").click();
    await page.locator("#restaurantRatingNotesInput").fill("Box arrived spotless.");
    await page.locator('#restaurantRatingForm button[type="submit"]').click();
    await expect(page.locator("#detailPanel .visit-pill")).toContainText("Ordered");
    await expect(page.locator("#detailPanel .detail-people-text")).toContainText("Ordered by");
  });

  for (const theme of ["light", "dark"]) {
    test(`passes Axe color-contrast in Order in (${theme} theme)`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await boot(page, { theme, url: "/?section=order-in" });
      await page.addScriptTag({ path: "node_modules/axe-core/axe.min.js" });
      const violations = await page.evaluate(async () => {
        const res = await window.axe.run(document.querySelector("main"), { runOnly: ["color-contrast"] });
        return res.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.html) }));
      });
      expect(violations).toEqual([]);
    });
  }
});
