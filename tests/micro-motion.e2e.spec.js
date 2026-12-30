import { test, expect } from "@playwright/test";

const FIXTURE = [
  {
    id: "mm-place-1",
    name: "Hailong",
    journalSection: "dine_in",
    location: "New Cairo",
    cuisine: "Chinese",
    price: "$$",
    playlists: ["Friday night"],
    visited: ["Dany"],
    notes: "",
    maps: "https://maps.google.com/?q=30.05,31.34",
    photos: [],
    ratings: [
      { email: "you", name: "Dany", rating: 4.5, notes: "Great dim sum.", updatedAt: 300 },
      { email: "maya@example.com", name: "Maya", rating: 5, notes: "Loved the noodles.", updatedAt: 290 },
      { email: "jano@example.com", name: "Jano", rating: 4, notes: "", updatedAt: 270 }
    ],
    dishes: [
      {
        id: "mm-dish-1",
        name: "Sizzling Eggplant",
        verdict: "",
        ratings: [
          { email: "you", name: "Dany", rating: 4.5, notes: "Smoky glaze.", updatedAt: 280 },
          { email: "maya@example.com", name: "Maya", rating: 5, notes: "Best dish here.", updatedAt: 275 },
          { email: "jano@example.com", name: "Jano", rating: 4, notes: "", updatedAt: 260 }
        ],
        likedBy: [],
        likes: [],
        photos: [],
        updatedAt: 280
      },
      {
        id: "mm-dish-2",
        name: "Biangbiang Noodles",
        verdict: "must_order",
        ratings: [{ email: "you", name: "Dany", rating: 5, notes: "Chewy and fragrant.", updatedAt: 270 }],
        likedBy: [],
        likes: [],
        photos: [],
        updatedAt: 270
      }
    ],
    updatedAt: 500
  }
];

async function seed(page) {
  await page.route("**/config.js*", (route) =>
    route.fulfill({ contentType: "application/javascript", body: "window.PLATE_LOG_CONFIG = {};" })
  );
  await page.addInitScript((data) => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem("plate-log-data-v1", JSON.stringify(data));
    localStorage.setItem("foodlog-detail-swipe-hint-seen-v1", "1");
  }, FIXTURE);
  await page.goto("/");
  await expect(page.locator(".restaurant-row")).toHaveCount(1);
}

test.describe("App-wide tactile micro-motion", () => {
  test("phone Add springs from the button and releases taps and drafts on close", async ({ page, context, browserName, isMobile }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seed(page);
    const add = page.locator("#dockAddButton");
    const dialog = page.locator("#restaurantModal");
    const name = page.locator("#nameInput");
    const addBox = await add.boundingBox();
    const addCenter = { x: addBox.x + addBox.width / 2, y: addBox.y + addBox.height / 2 };
    const tapAdd = () => isMobile
      ? page.touchscreen.tap(addCenter.x, addCenter.y)
      : page.mouse.click(addCenter.x, addCenter.y);
    await dialog.evaluate((sheet, { x, y }) => {
      window.addSheetTransitions = [];
      sheet.addEventListener("animationstart", event => {
        if (event.target !== sheet || !["restaurant-add-grow", "restaurant-add-return"].includes(event.animationName)) return;
        const close = sheet.querySelector("#closeRestaurantModal");
        const animations = sheet.getAnimations({ subtree: true });
        const animation = animations.find(entry => entry.animationName === event.animationName);
        const stretch = animations.find(entry => entry.animationName === "restaurant-add-stretch");
        window.addSheetTransitions.push({
          open: sheet.open,
          addIsTappable: Boolean(document.elementFromPoint(x, y)?.closest("#dockAddButton")),
          backdropOpacity: Number(getComputedStyle(sheet, "::backdrop").opacity),
          closeHeight: close.getBoundingClientRect().height,
          duration: animation?.effect.getTiming().duration,
          transforms: animation?.effect.getKeyframes().map(frame => frame.transform),
          stretchEasing: stretch?.effect.getKeyframes()[0]?.easing
        });
      });
    }, addCenter);

    await tapAdd();
    await expect(dialog).toHaveAttribute("open", "");
    await expect(name).not.toBeFocused();
    const transitions = () => page.evaluate(() => window.addSheetTransitions);
    await expect.poll(transitions).toHaveLength(1);
    const [opening] = await transitions();
    expect(opening.open).toBe(true);
    expect(opening.closeHeight).toBeGreaterThanOrEqual(44);
    expect(opening.transforms[0]).toMatch(/translate\(-[\d.]+px, -[\d.]+px\) scale\(0\./);
    expect(opening.stretchEasing).toMatch(/1\.08|1\.56/);
    expect(opening.transforms.at(-1)).toMatch(/^translate\(0px(?:, 0px)?\) scale\(1\)$/);

    await name.fill("Draft from Add motion");
    await dialog.locator("#closeRestaurantModal").click();
    await expect(dialog).not.toHaveAttribute("open");
    const supportsReturn = await page.evaluate(() => CSS.supports("overlay", "auto"));
    await expect.poll(transitions).toHaveLength(supportsReturn ? 2 : 1);
    if (supportsReturn) {
      const [, closing] = await transitions();
      expect(closing.open).toBe(false);
      expect(closing.addIsTappable).toBe(true);
      expect(closing.duration).toBe(220);
      expect(closing.transforms.at(-1)).toBe(opening.transforms[0]);
    }
    await tapAdd();
    await expect(name).toHaveValue("Draft from Add motion");

    await dialog.evaluate(sheet => Promise.allSettled(sheet.getAnimations({ subtree: true }).map(animation => animation.finished)));
    const handle = dialog.locator(".sheet-handle");
    const releaseDistance = 160;
    if (browserName === "chromium" && isMobile) {
      const { x, y, width, height } = await handle.boundingBox();
      const touch = { x: Math.round(x + width / 2), y: Math.round(y + height / 2) };
      const session = await context.newCDPSession(page);
      await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [touch] });
      for (let distance = 20; distance <= releaseDistance; distance += 20) {
        await session.send("Input.dispatchTouchEvent", {
          type: "touchMove", touchPoints: [{ ...touch, y: touch.y + distance }]
        });
      }
      await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await session.detach();
    } else {
      await handle.evaluate((handle, releaseDistance) => {
        const rect = handle.getBoundingClientRect();
        for (const [type, distance] of [["pointerdown", 0], ["pointermove", releaseDistance], ["pointerup", releaseDistance]]) {
          handle.dispatchEvent(new PointerEvent(type, {
            bubbles: true, button: 0, pointerId: 21, pointerType: "touch", isPrimary: true,
            clientX: rect.left + rect.width / 2, clientY: rect.top + distance
          }));
        }
      }, releaseDistance);
    }
    await expect(dialog).not.toHaveAttribute("open");
    const returns = async () => (await transitions()).filter(entry => !entry.open);
    await expect.poll(returns).toHaveLength(supportsReturn ? 2 : 0);
    if (supportsReturn) {
      const swipeClose = (await returns()).at(-1);
      const start = await page.evaluate(transform => {
        const matrix = new DOMMatrixReadOnly(transform);
        return [matrix.a, matrix.d, matrix.e, matrix.f];
      }, swipeClose.transforms[0]);
      expect(start).toEqual([1, 1, 0, releaseDistance]);
      expect(swipeClose.transforms.at(-1)).toBe(opening.transforms[0]);
      expect(swipeClose.addIsTappable).toBe(true);
      if (isMobile) expect(swipeClose.backdropOpacity).toBeGreaterThan(0);
    }
    await tapAdd();
    await expect(name).toHaveValue("Draft from Add motion");
    await page.keyboard.press("Escape");

    await add.focus();
    await page.keyboard.press("Enter");
    await expect(dialog).toHaveAttribute("open", "");
    await expect(dialog).not.toHaveAttribute("data-add-motion");
    await page.keyboard.press("Escape");

    await page.emulateMedia({ reducedMotion: "reduce" });
    await add.click();
    await expect(dialog).toHaveAttribute("open", "");
    await expect(dialog).not.toHaveAttribute("data-add-motion");
  });

  test("switching sections after typing gives pill feedback without a tap highlight or entrance replay", async ({ page, isMobile }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seed(page);
    await page.locator("#dockAddButton").click();
    const dialog = page.locator("#restaurantModal");
    await dialog.evaluate(sheet => Promise.allSettled(sheet.getAnimations({ subtree: true }).map(animation => animation.finished)));
    const name = page.locator("#nameInput");
    await name.pressSequentially("Fixture draft");
    const choices = page.locator(".section-choice-options");
    const orderIn = choices.locator("label").filter({ hasText: "Order in" });
    if (isMobile) await orderIn.tap();
    else await orderIn.click();
    await expect(orderIn.locator("input")).toBeChecked();
    await expect(name).toHaveValue("Fixture draft");
    expect(await dialog.evaluate(sheet => new Promise(resolve => requestAnimationFrame(() => {
      resolve(sheet.getAnimations({ subtree: true }).some(animation => animation.animationName === "restaurant-add-grow"));
    })))).toBe(false);
    expect(await orderIn.locator("input").evaluate(input => getComputedStyle(input).webkitTapHighlightColor)).toBe("rgba(0, 0, 0, 0)");
  });

  test("mobile bookmark pops card icon + dock count, toast swipes away, and #detailFab morphs cleanly across tabs", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seed(page);

    // 1. Bookmark from card -> updates dock count + opens swipeable toast
    await page.locator('[data-action="card-toggle-want"]').first().click();
    await expect(page.locator("#mobileDockSavedCount")).toHaveText("1");
    await expect(page.locator("#toast")).toHaveClass(/is-open/);

    // 2. Swipe toast downward to dismiss cleanly
    const toastBox = await page.locator("#toast").boundingBox();
    await page.evaluate(({ x, y0, y1 }) => {
      const el = document.querySelector("#toast");
      const mk = (type, y) => new PointerEvent(type, {
        bubbles: true, cancelable: true, clientX: x, clientY: y,
        pointerId: 33, pointerType: "touch", button: 0, isPrimary: true
      });
      el.dispatchEvent(mk("pointerdown", y0));
      el.dispatchEvent(mk("pointermove", y0 + 12));
      el.dispatchEvent(mk("pointermove", y1));
      el.dispatchEvent(mk("pointerup", y1));
    }, { x: toastBox.x + toastBox.width / 2, y0: toastBox.y + toastBox.height / 2, y1: toastBox.y + toastBox.height / 2 + 44 });
    await expect(page.locator("#toast")).not.toHaveClass(/is-open/);

    // 3. Open place detail -> switch Dishes -> Reviews -> Photos and verify #detailFab morphs & cleans inline width
    await page.locator(".restaurant-row .restaurant-card-open").first().click();
    await expect(page.locator("#detailFab")).toBeVisible();
    await expect(page.locator("#detailFabLabel")).toHaveText("Add dish");

    await page.locator('.detail-section-nav [data-section="reviews"]').click();
    await expect(page.locator("#detailFabLabel")).toHaveText("Edit review");
    await page.waitForTimeout(380);
    const settledInlineWidth = await page.evaluate(() => document.querySelector("#detailFab").style.width);
    expect(settledInlineWidth).toBe("");

    await page.locator('.detail-section-nav [data-section="photos"]').click();
    await expect(page.locator("#detailFabLabel")).toHaveText("Add photos");
  });

  test("star rating drag updates smoothly, jelly switches toggle cleanly, and dish like & verdict work without errors", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seed(page);

    // Filter sheet switch toggle
    await page.locator("#filterButton").click();
    await expect(page.locator("#filterSheet")).toBeVisible();
    const needsDetails = page.locator("#needsDetailsFilter");
    await needsDetails.click();
    await expect(needsDetails).toBeChecked();
    await page.locator("#closeFilterSheet").click();

    // Open Place Detail -> open Dish Detail -> quick verdict + heart like
    await page.locator(".restaurant-row .restaurant-card-open").first().click();
    await page.locator(".dish-card .dish-card-open").first().click();
    await expect(page.locator("#dishReviewsSheet")).toBeVisible();

    const mustOrderBtn = page.locator('#dishReviewsSheet [data-action="quick-dish-verdict"][data-verdict="must_order"]');
    await mustOrderBtn.click();
    await expect(mustOrderBtn).toHaveAttribute("aria-pressed", "true");

    const likeBtn = page.locator('#dishReviewsSheet [data-action="toggle-dish-like"]').first();
    await likeBtn.click();
    await expect(likeBtn).toHaveClass(/is-liked/);

    // Open Edit Review -> drag star rating slider to 5.0
    await page.locator("#dishReviewsWriteButton").click();
    await expect(page.locator("#dishReviewModal")).toBeVisible();
    const track = page.locator("#dishReviewStarsRow");
    const box = await track.boundingBox();
    await page.evaluate(({ x0, x1, y }) => {
      const el = document.querySelector("#dishReviewStarsRow");
      const mk = (type, x) => new PointerEvent(type, {
        bubbles: true, cancelable: true, clientX: x, clientY: y,
        pointerId: 44, pointerType: "touch", button: 0, isPrimary: true
      });
      el.dispatchEvent(mk("pointerdown", x0));
      el.dispatchEvent(mk("pointermove", x1));
      el.dispatchEvent(mk("pointerup", x1));
    }, { x0: box.x + box.width * 0.5, x1: box.x + box.width * 0.96, y: box.y + box.height / 2 });
    await expect(page.locator("#dishReviewRatingReadout")).toHaveText("5 / 5");
  });

  test("jelly segmented pills cover All|Must order|Top rated, review filters, verdict pickers, and playlist rail cleanly", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seed(page);

    // 1. Playlist rail (#playlistSwitcher) glides on tap without hijacking horizontal scroll
    const playlistTrack = page.locator("#playlistSwitcher");
    await expect(playlistTrack).toHaveAttribute("data-segmented-enhanced", "true");
    const touchAction = await playlistTrack.evaluate((el) => getComputedStyle(el).touchAction);
    expect(touchAction).toContain("pan-x");
    await playlistTrack.locator('.playlist-chip[data-playlist="Friday night"]').click();
    await expect(playlistTrack.locator('.playlist-chip[data-playlist="Friday night"]')).toHaveClass(/active/);
    await playlistTrack.locator('.playlist-chip[data-playlist="all"]').click();

    // 2. Place Detail -> Dishes filter bar (All | Must order | Top rated) supports jelly drag & tap without triggering detail swipe
    await page.locator(".restaurant-row .restaurant-card-open").first().click();
    const dishFilterTrack = page.locator("#detailPanel .dishes-filter-pills");
    await expect(dishFilterTrack).toHaveAttribute("data-segmented-enhanced", "true");
    await expect.poll(async () => (await page.locator("#detailPanel").boundingBox())?.x ?? 999).toBeLessThanOrEqual(1);
    const allBox = await dishFilterTrack.locator('[data-dish-filter="all"]').boundingBox();
    const mustBox = await dishFilterTrack.locator('[data-dish-filter="must_order"]').boundingBox();
    await page.evaluate(({ x0, x1, y }) => {
      const el = document.querySelector("#detailPanel .dishes-filter-pills");
      const mk = (type, x) => new PointerEvent(type, {
        bubbles: true, cancelable: true, clientX: x, clientY: y,
        pointerId: 55, pointerType: "touch", button: 0, isPrimary: true
      });
      el.dispatchEvent(mk("pointerdown", x0));
      el.dispatchEvent(mk("pointermove", (x0 + x1) / 2));
      el.dispatchEvent(mk("pointermove", x1));
      el.dispatchEvent(mk("pointerup", x1));
    }, { x0: allBox.x + allBox.width / 2, x1: mustBox.x + mustBox.width / 2, y: allBox.y + allBox.height / 2 });
    await expect(dishFilterTrack.locator('[data-dish-filter="must_order"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#detailPanel .dish-card")).toHaveCount(1);
    await dishFilterTrack.locator('[data-dish-filter="top"]').click();
    await expect(dishFilterTrack.locator('[data-dish-filter="top"]')).toHaveAttribute("aria-pressed", "true");

    // 3. Place Detail -> Reviews filter bar (All | Written | Recent | Highest) stays single-row & jelly-enhanced even at 320px
    await page.locator('.detail-section-nav [data-section="reviews"]').click();
    const reviewFilterTrack = page.locator("#restaurantReviewsSummary .review-filter-pills");
    await expect(reviewFilterTrack).toHaveAttribute("data-segmented-enhanced", "true");
    await reviewFilterTrack.locator('[data-review-filter="written"]').click();
    await expect(reviewFilterTrack.locator('[data-review-filter="written"]')).toHaveAttribute("aria-pressed", "true");
    await page.setViewportSize({ width: 320, height: 640 });
    const singleRow = await reviewFilterTrack.evaluate((el) => {
      const tops = [...el.querySelectorAll(".review-filter-pill")].map((b) => Math.round(b.getBoundingClientRect().top));
      return Math.max(...tops) - Math.min(...tops) <= 2 && el.getBoundingClientRect().right <= window.innerWidth + 1;
    });
    expect(singleRow).toBe(true);
    await page.setViewportSize({ width: 390, height: 844 });

    // 4. Dish Detail -> verdict bar (Must order | Solid | Skip) shows/glides/hides tonal semantic jelly pill + review filter pill
    await page.locator('.detail-section-nav [data-section="dishes"]').click();
    await dishFilterTrack.locator('[data-dish-filter="all"]').click();
    await page.locator('.dish-card[data-dish-id="mm-dish-1"] .dish-card-open').click();
    await expect(page.locator("#dishReviewsSheet")).toBeVisible();

    const verdictBar = page.locator("#dishReviewsSheet .dish-sheet-verdict-bar");
    await expect(verdictBar).toHaveAttribute("data-segmented-enhanced", "true");
    const thumb = verdictBar.locator("> .seg-pill-thumb");
    await expect(thumb).toBeHidden();

    await verdictBar.locator('[data-verdict="must_order"]').click();
    await expect(thumb).toBeVisible();
    await verdictBar.locator('[data-verdict="solid"]').click();
    await expect(verdictBar.locator('[data-verdict="solid"]')).toHaveAttribute("aria-pressed", "true");
    await expect(thumb).toBeVisible();
    await verdictBar.locator('[data-verdict="solid"]').click();
    await expect(thumb).toBeHidden();

    const dishReviewFilter = page.locator("#dishReviewsSheet .review-filter-pills");
    await expect(dishReviewFilter).toHaveAttribute("data-segmented-enhanced", "true");
    await dishReviewFilter.locator('[data-review-filter="written"]').click();
    await expect(dishReviewFilter.locator('[data-review-filter="written"]')).toHaveAttribute("aria-pressed", "true");
  });

  test("secondary phone modals (Settings, Trash, New playlist) dock as rounded bottom sheets and swipe down to dismiss", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seed(page);

    const swipeSheetDown = async (dialogSel) => {
      const handleBox = await page.locator(`${dialogSel} .sheet-handle`).boundingBox();
      expect(handleBox).toBeTruthy();
      await page.evaluate(({ sel, x, y0, y1 }) => {
        const handle = document.querySelector(`${sel} .sheet-handle`);
        const mk = (type, y) => new PointerEvent(type, {
          bubbles: true, cancelable: true, clientX: x, clientY: y,
          pointerId: 77, pointerType: "touch", button: 0, isPrimary: true
        });
        handle.dispatchEvent(mk("pointerdown", y0));
        handle.dispatchEvent(mk("pointermove", y0 + 20));
        handle.dispatchEvent(mk("pointermove", y1));
        handle.dispatchEvent(mk("pointerup", y1));
      }, { sel: dialogSel, x: handleBox.x + handleBox.width / 2, y0: handleBox.y + handleBox.height / 2, y1: handleBox.y + 180 });
    };

    // 1. Settings bottom sheet
    await page.locator("#accountMenuButton").click();
    await page.locator("#settingsButton").click();
    await expect(page.locator("#settingsModal")).toBeVisible();
    await expect(page.locator("#settingsModal .sheet-handle")).toBeVisible();
    const settingsBox = await page.locator("#settingsModal").boundingBox();
    expect(settingsBox.y + settingsBox.height).toBeGreaterThanOrEqual(840);
    await swipeSheetDown("#settingsModal");
    await expect(page.locator("#settingsModal")).toBeHidden();

    // 2. Trash bottom sheet (eyebrow above title + swipe dismiss)
    await page.locator("#accountMenuButton").click();
    await page.locator("#trashButton").click();
    await expect(page.locator("#trashModal")).toBeVisible();
    const eyebrowAboveTitle = await page.evaluate(() => {
      const eyebrow = document.querySelector("#trashModal .modal-header .eyebrow").getBoundingClientRect();
      const title = document.querySelector("#trashTitle").getBoundingClientRect();
      return eyebrow.bottom <= title.top + 2;
    });
    expect(eyebrowAboveTitle).toBe(true);
    await swipeSheetDown("#trashModal");
    await expect(page.locator("#trashModal")).toBeHidden();

    // 3. New playlist bottom sheet
    await page.locator("#createPlaylistButton").click();
    await expect(page.locator("#playlistCreateModal")).toBeVisible();
    await swipeSheetDown("#playlistCreateModal");
    await expect(page.locator("#playlistCreateModal")).toBeHidden();
  });

  test("haptic feedback fires on touch saves/switches, stays silent for mouse, and respects the Settings toggle at 320px", async ({ page, isMobile }) => {
    await page.setViewportSize({ width: 320, height: 668 });
    await page.addInitScript(() => {
      window.__vibrateLog = [];
      navigator.vibrate = (pattern) => {
        window.__vibrateLog.push(pattern);
        return true;
      };
    });
    await seed(page);

    if (isMobile) {
      // 1. Touch tap on bookmark fires a light tick (10ms)
      await page.locator('[data-action="card-toggle-want"]').first().tap();
      await expect.poll(() => page.evaluate(() => window.__vibrateLog.length)).toBeGreaterThanOrEqual(1);
      expect(await page.evaluate(() => window.__vibrateLog.at(-1))).toBe(10);

      // 2. Touch tap on Order in section fires a crisp selection tick (6ms)
      await page.waitForTimeout(35);
      await page.locator('.journal-section-tab[data-section="order_in"]').tap();
      expect(await page.evaluate(() => window.__vibrateLog.at(-1))).toBe(6);

      // 3. Mouse click stays silent even on a touch-capable browser
      const countAfterTouch = await page.evaluate(() => window.__vibrateLog.length);
      await page.waitForTimeout(35);
      await page.locator('.journal-section-tab[data-section="dine_in"]').click();
      expect(await page.evaluate(() => window.__vibrateLog.length)).toBe(countAfterTouch);
    } else {
      // Desktop mouse clicks must never vibrate
      await page.locator('[data-action="card-toggle-want"]').first().click();
      await page.locator('.journal-section-tab[data-section="order_in"]').click();
      expect(await page.evaluate(() => window.__vibrateLog.length)).toBe(0);
    }

    // 4. Open Settings & sync -> check Haptic feedback row geometry at 320px (light + dark)
    const activate = (locator) => (isMobile ? locator.tap() : locator.click());
    await activate(page.locator("#accountMenuButton"));
    await activate(page.locator("#settingsButton"));
    const hapticsRow = page.locator("#settingsHapticsRow");
    const hapticsToggle = page.locator("#hapticsToggle");
    await expect(hapticsRow).toBeVisible();
    await expect(hapticsToggle).toBeChecked();

    const lightMetrics = await page.evaluate(() => {
      const row = document.querySelector("#settingsHapticsRow").getBoundingClientRect();
      const modal = document.querySelector("#settingsModal .modal-card");
      return {
        height: row.height,
        modalScrollOverflow: modal.scrollWidth - modal.clientWidth,
        pageOverflow: document.documentElement.scrollWidth - window.innerWidth
      };
    });
    expect(lightMetrics.height).toBeGreaterThanOrEqual(44);
    expect(lightMetrics.modalScrollOverflow).toBeLessThanOrEqual(1);
    expect(lightMetrics.pageOverflow).toBeLessThanOrEqual(1);

    // Toggle haptics OFF -> stays silent and persists "off"
    const countBeforeOff = await page.evaluate(() => window.__vibrateLog.length);
    await page.waitForTimeout(35);
    await activate(hapticsRow);
    await expect(hapticsToggle).not.toBeChecked();
    expect(await page.evaluate(() => localStorage.getItem("plate-log-haptics-v1"))).toBe("off");
    expect(await page.evaluate(() => window.__vibrateLog.length)).toBe(countBeforeOff);

    // Close settings and verify interactions stay silent while OFF
    await activate(page.locator("#closeSettingsModal"));
    await page.waitForTimeout(35);
    await activate(page.locator('.journal-section-tab[data-section="order_in"]'));
    expect(await page.evaluate(() => window.__vibrateLog.length)).toBe(countBeforeOff);

    // Re-open in dark mode and toggle back ON -> persists "on" and confirms with success pattern on touch
    await page.evaluate(() => document.documentElement.classList.add("dark-theme"));
    await activate(page.locator("#accountMenuButton"));
    await activate(page.locator("#settingsButton"));
    await expect(hapticsRow).toBeVisible();
    const darkOverflow = await page.evaluate(() => {
      const modal = document.querySelector("#settingsModal .modal-card");
      return modal.scrollWidth - modal.clientWidth;
    });
    expect(darkOverflow).toBeLessThanOrEqual(1);

    await page.waitForTimeout(35);
    await activate(hapticsRow);
    await expect(hapticsToggle).toBeChecked();
    expect(await page.evaluate(() => localStorage.getItem("plate-log-haptics-v1"))).toBe("on");
    if (isMobile) {
      expect(await page.evaluate(() => window.__vibrateLog.at(-1))).toEqual([10, 42, 14]);
    } else {
      expect(await page.evaluate(() => window.__vibrateLog.length)).toBe(0);
    }
  });
});
