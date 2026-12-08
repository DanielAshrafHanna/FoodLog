import { test, expect } from "@playwright/test";

const SAMPLE_SVG_DATA_URI = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="#c77d4e"/></svg>')}`;

function makeFixture(count = 12) {
  return Array.from({ length: count }, (_, index) => {
    const n = index + 1;
    return {
      id: `std-place-${n}`,
      name: `Bistro ${String(n).padStart(2, "0")}`,
      journalSection: "dine_in",
      location: n % 2 === 0 ? "Zamalek" : "Maadi",
      cuisine: n % 3 === 0 ? "Italian" : "Mediterranean",
      price: "$$",
      playlists: ["Dinner"],
      visited: ["Dany"],
      wantToGo: n <= 4,
      notes: "",
      maps: "",
      photos: [
        {
          id: `std-photo-${n}`,
          photo: SAMPLE_SVG_DATA_URI,
          thumb: SAMPLE_SVG_DATA_URI,
          isCover: true,
          updatedAt: 1000 - n
        }
      ],
      ratings: [
        { email: "you", name: "Dany", rating: 4.5, notes: `Great spot #${n}`, updatedAt: 1000 - n }
      ],
      dishes: [
        {
          id: `std-dish-${n}`,
          name: `Signature Plate ${n}`,
          verdict: "must_order",
          ratings: [{ email: "you", name: "Dany", rating: 5, notes: "Delicious.", updatedAt: 1000 - n }],
          likedBy: [],
          likes: [],
          photos: [],
          updatedAt: 1000 - n
        }
      ],
      updatedAt: 1000 - n
    };
  });
}

async function seed(page, fixture = makeFixture(4)) {
  await page.route("**/config.js*", (route) =>
    route.fulfill({ contentType: "application/javascript", body: "window.PLATE_LOG_CONFIG = {};" })
  );
  await page.addInitScript((data) => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem("plate-log-data-v1", JSON.stringify(data));
    localStorage.setItem("foodlog-detail-swipe-hint-seen-v1", "1");
    const wantIds = data.filter((item) => item.wantToGo).map((item) => item.id);
    if (wantIds.length) {
      localStorage.setItem("foodlog-bookmarks-v1", JSON.stringify(wantIds));
    }
  }, fixture);
  await page.goto("/");
  await expect(page.locator(".restaurant-row")).toHaveCount(fixture.length);
}

test.describe("2026 UX, CWV & Native Motion Standards", () => {
  test("prioritizes only the first visible feed photo and detail hero for LCP", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 820 });
    await seed(page, makeFixture(4));

    const mediaAttrs = async () => page.locator(".restaurant-row .restaurant-ticket-media img").evaluateAll((imgs) =>
      imgs.map((img) => ({
        loading: img.getAttribute("loading"),
        fetchpriority: img.getAttribute("fetchpriority")
      }))
    );

    const initial = await mediaAttrs();
    expect(initial[0]).toEqual({ loading: null, fetchpriority: "high" });
    expect(initial.slice(1)).toEqual([
      { loading: "lazy", fetchpriority: null },
      { loading: "lazy", fetchpriority: null },
      { loading: "lazy", fetchpriority: null }
    ]);

    // Detail hero must also prioritize LCP without lazy loading.
    await page.locator(".restaurant-card-open").first().click();
    const heroImg = page.locator(".detail-hero-media img, .detail-hero img").first();
    await expect(heroImg).toHaveAttribute("fetchpriority", "high");
    await expect(heroImg).not.toHaveAttribute("loading", "lazy");
    await page.keyboard.press("Escape");
    await expect(page.locator("#detailPanel")).toBeHidden();

    // Filtering moves Bistro 02 to #1 and upgrades its image priority in-place.
    await page.locator("#searchInput").fill("Bistro 02");
    await expect(page.locator(".restaurant-row")).toHaveCount(1);
    expect(await mediaAttrs()).toEqual([{ loading: null, fetchpriority: "high" }]);
  });

  test("anchored menus compute trigger-relative transform-origin and return focus cleanly", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seed(page, makeFixture(3));

    // Right-aligned mobile sort trigger should hinge near the right edge of #filterChoiceMenu.
    await page.locator("#mobileSortButton").click();
    const sortMenu = page.locator("#filterChoiceMenu");
    await expect(sortMenu).toBeVisible();
    const sortOrigin = await sortMenu.evaluate((el) => ({
      x: parseFloat(el.style.getPropertyValue("--menu-origin-x")),
      y: parseFloat(el.style.getPropertyValue("--menu-origin-y")),
      width: el.offsetWidth
    }));
    expect(sortOrigin.x).toBeGreaterThan(sortOrigin.width * 0.5);
    expect(sortOrigin.y).toBe(0);
    // Second tap on #mobileSortButton must toggle-close #filterChoiceMenu instead of reopening it.
    await page.locator("#mobileSortButton").click();
    await expect(sortMenu).toBeHidden();

    // Open place detail -> open Dish ••• menu -> verify dynamic origin and focus return on Escape.
    await page.locator(".restaurant-row .restaurant-card-open").first().click();
    await expect(page.locator("#detailPanel")).toBeVisible();
    const dishMore = page.locator(".dish-more-action").first();
    await dishMore.click();
    const dishSheet = page.locator("#dishActionSheet");
    await expect(dishSheet).toHaveAttribute("open", "");
    const dishOrigin = await dishSheet.evaluate((el) => ({
      x: el.style.getPropertyValue("--menu-origin-x").trim(),
      y: el.style.getPropertyValue("--menu-origin-y").trim()
    }));
    expect(dishOrigin.x).toMatch(/^\d+px$/);
    expect(dishOrigin.y).toMatch(/^\d+px$/);
    await page.keyboard.press("Escape");
    await expect(dishSheet).not.toHaveAttribute("open");
    await expect(dishMore).toBeFocused();
  });

  test("mobile #detailFab springs #dishModal and #restaurantRatingModal cleanly while honoring keyboard & reduced motion", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seed(page, makeFixture(2));

    await page.locator(".restaurant-row .restaurant-card-open").first().click();
    const fab = page.locator("#detailFab");
    await expect(fab).toBeVisible();

    // Dishes tab -> Add dish springs from #detailFab
    const dishModal = page.locator("#dishModal");
    await fab.click();
    await expect(dishModal).toHaveAttribute("open", "");
    await expect(dishModal).toHaveAttribute("data-add-motion", /^(from-button|ready)$/);
    await page.locator("#closeDishModal").click();
    await expect(dishModal).not.toHaveAttribute("open");

    // Immediate next tap reopens cleanly (no stuck inert/motion state)
    await fab.click();
    await expect(dishModal).toHaveAttribute("open", "");
    await page.keyboard.press("Escape");
    await expect(dishModal).not.toHaveAttribute("open");

    // Keyboard activation must skip spring motion
    await fab.focus();
    await page.keyboard.press("Enter");
    await expect(dishModal).toHaveAttribute("open", "");
    await expect(dishModal).not.toHaveAttribute("data-add-motion");
    await page.keyboard.press("Escape");

    // Reviews tab -> Edit/Write review springs from #detailFab
    await page.locator("#detail-tab-reviews").click();
    await expect(fab).toBeVisible();
    const ratingModal = page.locator("#restaurantRatingModal");
    await fab.click();
    await expect(ratingModal).toHaveAttribute("open", "");
    await expect(ratingModal).toHaveAttribute("data-add-motion", /^(from-button|ready)$/);
    await page.locator("#closeRestaurantRatingModal").click();
    await expect(ratingModal).not.toHaveAttribute("open");

    // Reduced motion must skip spring motion
    await page.emulateMedia({ reducedMotion: "reduce" });
    await fab.click();
    await expect(ratingModal).toHaveAttribute("open", "");
    await expect(ratingModal).not.toHaveAttribute("data-add-motion");
  });

  test("mobile Feed and Saved dock tabs preserve scroll across switches and scroll to top on active re-tap", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 700 });
    await seed(page, makeFixture(14));

    await page.evaluate(() => window.scrollTo(0, 420));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThanOrEqual(350);
    const feedScrollY = await page.evaluate(() => window.scrollY);

    // Switch to Saved -> starts at top of Saved
    await page.locator("#mobileDockSavedButton").click();
    await expect(page.locator("#mobileDockSavedButton")).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);

    // Switch back to Feed -> restores saved Feed scroll offset
    await page.locator("#mobileDockFeedButton").click();
    await expect(page.locator("#mobileDockFeedButton")).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThanOrEqual(feedScrollY - 40);

    // Tapping already-active Feed scrolls smoothly back to top
    await page.locator("#mobileDockFeedButton").click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThanOrEqual(5);
  });

  test("Share place uses native navigator.share on coarse-pointer mobile without window.prompt", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      window.__shareCalls = [];
      window.__promptCalls = 0;
      window.prompt = () => {
        window.__promptCalls += 1;
        return null;
      };
      const origMatchMedia = window.matchMedia.bind(window);
      window.matchMedia = (query) => {
        if (query === "(pointer: coarse)") {
          return {
            matches: true,
            media: query,
            onchange: null,
            addListener() {},
            removeListener() {},
            addEventListener() {},
            removeEventListener() {},
            dispatchEvent() { return false; }
          };
        }
        return origMatchMedia(query);
      };
      Object.defineProperty(navigator, "share", {
        configurable: true,
        value: async (payload) => {
          window.__shareCalls.push(payload);
        }
      });
    });
    await seed(page, makeFixture(2));

    await page.locator(".restaurant-row .restaurant-card-open").first().click();
    await page.locator('[data-action="open-place-actions"]').first().click();
    await page.locator("#placeActionShare").click();

    await expect.poll(() => page.evaluate(() => window.__shareCalls.length)).toBe(1);
    const shareCall = await page.evaluate(() => window.__shareCalls[0]);
    expect(shareCall.title).toBe("Bistro 01");
    expect(shareCall.url).toContain("?place=std-place-1");
    expect(await page.evaluate(() => window.__promptCalls)).toBe(0);
  });

  test("second-pass hardening: Discard draft throws no InvalidStateError, Escape resets Add modal, and copy fallback never traps floating chrome", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await seed(page, makeFixture(2));

    // 1. Escape in #restaurantModal runs closeRestaurantModal (clears data-add-motion and saves draft).
    await page.locator("#dockAddButton").click();
    const restaurantModal = page.locator("#restaurantModal");
    await expect(restaurantModal).toHaveAttribute("open", "");
    await page.locator("#nameInput").fill("Draft via Escape");
    await page.keyboard.press("Escape");
    await expect(restaurantModal).not.toHaveAttribute("open");
    await expect(restaurantModal).not.toHaveAttribute("data-add-motion");
    await page.locator("#dockAddButton").click();
    await expect(page.locator("#nameInput")).toHaveValue("Draft via Escape");
    await page.keyboard.press("Escape");

    // 2. Discard draft inside open #restaurantRatingModal reloads cleanly with zero InvalidStateError.
    await page.locator(".restaurant-row .restaurant-card-open").first().click();
    await page.locator("#detail-tab-reviews").click();
    await page.locator("#detailFab").click();
    const ratingModal = page.locator("#restaurantRatingModal");
    await expect(ratingModal).toHaveAttribute("open", "");
    const notes = page.locator("#restaurantRatingNotesInput");
    await notes.fill("Temporary unsaved edit");
    await expect(page.locator("#discardRestaurantReviewDraft")).toBeVisible();
    await page.locator("#discardRestaurantReviewDraft").click();
    await expect(ratingModal).toHaveAttribute("open", "");
    await expect(notes).toHaveValue("Great spot #1");
    await page.keyboard.press("Escape");

    // 3. Share clipboard fallback without navigator.share / clipboard must not strand body.has-floating-chrome-blocker.
    await page.evaluate(() => {
      Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
    });
    await page.locator('[data-action="open-place-actions"]').first().click();
    await page.locator("#placeActionShare").click();
    await expect(page.locator("#placeActionSheet")).not.toHaveAttribute("open");
    await expect.poll(() => page.evaluate(() => document.body.classList.contains("has-floating-chrome-blocker"))).toBe(false);

    expect(errors).toEqual([]);
  });

  test("Hybrid browse design: underline Dine in / Order in indicator and decluttered photo cards across 320px, 390px, and 1280px", async ({ page }) => {
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      await seed(page, makeFixture(3));

      // 1. Underline section indicator tracks active tab cleanly.
      const dineInTab = page.locator('#journalSectionSwitch [data-section="dine_in"]');
      const orderInTab = page.locator('#journalSectionSwitch [data-section="order_in"]');
      const indicator = page.locator("#journalSectionIndicator");
      await expect(indicator).toBeVisible();
      const dineMetrics = await page.evaluate(() => {
        const tab = document.querySelector('#journalSectionSwitch [data-section="dine_in"]').getBoundingClientRect();
        const ind = document.querySelector("#journalSectionIndicator").getBoundingClientRect();
        return { dx: Math.abs(ind.left - tab.left), dw: Math.abs(ind.width - tab.width), overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth };
      });
      expect(dineMetrics.dx).toBeLessThanOrEqual(2);
      expect(dineMetrics.dw).toBeLessThanOrEqual(2);
      expect(dineMetrics.overflowX).toBe(0);

      // 2. Cards keep only Bookmark on the photo and show Name + ★ score (count) + footer visit status.
      const firstCard = page.locator(".restaurant-row").first();
      await expect(firstCard.locator(".card-media-visit")).toHaveCount(0);
      await expect(firstCard.locator(".card-media-rating")).toHaveCount(0);
      await expect(firstCard.locator(".rating-badge")).toBeVisible();
      await expect(firstCard.locator(".rating-badge")).toContainText("4.5");
      await expect(firstCard.locator(".rating-badge-sub")).toHaveText("(1)");
      await expect(firstCard.locator(".card-footer-visit")).toBeVisible();
      await expect(firstCard.locator(".card-footer-visit")).toContainText("Visited");

      // 3. Switching to Order in moves underline indicator under Order in without overflow.
      await orderInTab.click();
      await expect(orderInTab).toHaveAttribute("aria-pressed", "true");
      await expect.poll(async () => page.evaluate(() => {
        const tab = document.querySelector('#journalSectionSwitch [data-section="order_in"]').getBoundingClientRect();
        const ind = document.querySelector("#journalSectionIndicator").getBoundingClientRect();
        return Math.abs(ind.left - tab.left) + Math.abs(ind.width - tab.width);
      })).toBeLessThanOrEqual(3);
    }
  });
});
