import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

const SAMPLE_DATA = [
  {
    id: "place-hailong",
    name: "Hailong",
    location: "Madenet Nasr",
    cuisine: "Chinese",
    price: "$$",
    playlists: ["Asian", "John's Picks"],
    visited: ["Dany", "Mina"],
    notes: "Credit cards accepted · Ask for Engy",
    maps: "https://maps.google.com/?q=30.05,31.34",
    photos: [
      {
        id: "p1",
        photo: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='640' height='400'%3E%3Crect width='640' height='400' fill='%230b434e'/%3E%3C/svg%3E",
        isCover: true
      }
    ],
    ratings: [
      { email: "you@example.com", name: "Dany", rating: 5, notes: "Authentic home-style cooking.", updatedAt: 100 }
    ],
    dishes: [
      {
        id: "dish-eggplant",
        name: "Sizzling Eggplant",
        verdict: "must_order",
        ratings: [{ email: "you@example.com", name: "Dany", rating: 4.5, notes: "Sweet smoky glaze.", updatedAt: 90 }],
        likedBy: [],
        likes: [],
        photos: [],
        updatedAt: 90
      },
      {
        id: "dish-tofu",
        name: "Hot Tofu",
        verdict: "solid",
        ratings: [{ email: "you@example.com", name: "Dany", rating: 4, notes: "Portion was small.", updatedAt: 80 }],
        likedBy: [],
        likes: [],
        photos: [],
        updatedAt: 80
      },
      {
        id: "dish-salad",
        name: "Cucumber Salad",
        verdict: "skip",
        ratings: [{ email: "you@example.com", name: "Dany", rating: 2.5, notes: "Too salty.", updatedAt: 70 }],
        likedBy: [],
        likes: [],
        photos: [],
        updatedAt: 70
      }
    ],
    updatedAt: 300
  },
  {
    id: "place-dainties",
    name: "Dainties",
    location: "New Cairo",
    cuisine: "",
    price: "$",
    playlists: ["John's Picks"],
    visited: [],
    notes: "",
    maps: "",
    photos: [],
    ratings: [],
    dishes: [],
    updatedAt: 200
  }
];

async function boot(page, theme = "light") {
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort()
  );
  await page.goto("/");
  await page.evaluate(({ data, theme }) => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem("plate-log-data-v1", JSON.stringify(data));
    localStorage.setItem("foodlog-detail-swipe-hint-seen-v1", "1");
    localStorage.setItem("plate-log-theme", theme);
  }, { data: SAMPLE_DATA, theme });
  await page.reload();
  await expect(page.locator(".restaurant-row")).toHaveCount(2);
}

test("dish tags (Must order / Solid / Skip) render, filter, quick-toggle, and pass Axe contrast in light and dark", async ({ page }) => {
  for (const theme of ["light", "dark"]) {
    await boot(page, theme);
    await page.locator('.restaurant-row[data-id="place-hailong"]').click();
    const detail = page.locator("#detailPanel");

    await expect(detail.locator('.dish-card[data-dish-id="dish-eggplant"] .dish-verdict-badge--must_order')).toHaveText("Must order");
    await expect(detail.locator('.dish-card[data-dish-id="dish-tofu"] .dish-verdict-badge--solid')).toHaveText("Solid");
    await expect(detail.locator('.dish-card[data-dish-id="dish-salad"] .dish-verdict-badge--skip')).toHaveText("Skip");

    // Filter by Must order
    const mustOrderBtn = detail.locator('[data-dish-filter="must_order"]');
    await expect(mustOrderBtn).toBeVisible();
    await mustOrderBtn.click();
    await expect(detail.locator(".dish-card")).toHaveCount(1);
    await expect(detail.locator('.dish-card[data-dish-id="dish-eggplant"]')).toBeVisible();

    // Reset back to All
    await detail.locator('[data-dish-filter="all"]').click();
    await expect(detail.locator(".dish-card")).toHaveCount(3);

    // Quick-toggle verdict in Dish Detail sheet preserves focus & persists across reload
    await detail.locator('.dish-card[data-dish-id="dish-tofu"] [data-action="open-dish-reviews"]').click();
    const sheet = page.locator("#dishReviewsSheet");
    await expect(sheet).toBeVisible();
    await expect(sheet.locator(".dish-sheet-verdict-label")).toHaveText("Dish tag");
    const mustChip = sheet.locator('[data-action="quick-dish-verdict"][data-verdict="must_order"]');
    await mustChip.focus();
    await mustChip.click();
    await expect(mustChip).toHaveAttribute("aria-pressed", "true");
    await expect(mustChip).toBeFocused();
    await page.locator("#closeDishReviewsSheet").click();
    await expect(detail.locator('.dish-card[data-dish-id="dish-tofu"] .dish-verdict-badge--must_order')).toHaveText("Must order");

    if (theme === "light") {
      await page.reload();
      await expect(detail.locator('.dish-card[data-dish-id="dish-tofu"] .dish-verdict-badge--must_order')).toHaveText("Must order");
    }

    // Measure the visible panel once the sheet exit and drawer dimming settle.
    await expect(sheet).toBeHidden();
    await page.evaluate(() => Promise.all(document.getAnimations()
      .filter(animation => animation.timeline === document.timeline && animation.effect?.getTiming().iterations !== Infinity)
      .map(animation => animation.finished.catch(() => {}))));
    // Axe contrast check on badges
    await page.addScriptTag({ path: "node_modules/axe-core/axe.min.js" });
    const violations = await page.evaluate(async () => {
      const results = await window.axe.run(document.querySelector("#detail-dishes-panel"), {
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] }
      });
      return results.violations.filter((v) => ["serious", "critical"].includes(v.impact)).map((v) => ({ id: v.id, nodes: v.nodes.map(node => [node.target, node.failureSummary]) }));
    });
    expect(violations).toEqual([]);
  }
});

test("non-fullscreen Add restaurant bottom sheet, floating dock, context detail FAB, imageless texture, and no dice button", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await boot(page, "light");

  // No dice / Pick for me anywhere
  await expect(page.getByText(/pick for me/i)).toHaveCount(0);

  // Dock with a labeled Add action
  await expect(page.locator("#mobileFloatingDock")).toBeVisible();
  await expect(page.locator("#mobileDockFeedButton")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#dockAddButton")).toBeVisible();
  const fabBox = await page.locator("#dockAddButton").boundingBox();
  expect(fabBox.width).toBeGreaterThanOrEqual(48);
  await expect(page.locator("#dockAddButton .mobile-create-label")).toBeVisible();
  expect(fabBox.height).toBeCloseTo(52, 0);

  // No duplicate top Bookmarks/filter bar on phones; Saved lives in dock, Filters live in Search bar
  await expect(page.locator("#filterBar")).toBeHidden();
  await expect(page.locator("#filterButton")).toBeVisible();
  await expect(page.locator("#mobileSortButton")).toBeVisible();

  // Section titles share a row with Sort; visit status and playlists share one rail below
  const firstPlaylistBox = await page.locator("#playlistSwitcher .playlist-chip:visible").first().boundingBox();
  const searchBox = await page.locator(".top-search").boundingBox();
  const brand = await page.locator(".brand-wordmark").boundingBox();
  const firstCard = await page.locator(".restaurant-row").first().boundingBox();
  expect(firstCard.x).toBe(10);
  expect(firstCard.width).toBe(370);
  expect(firstCard.y).toBeLessThan(200);
  expect(brand.x + brand.width).toBeLessThanOrEqual(searchBox.x);
  expect(Math.abs(brand.y + brand.height / 2 - searchBox.y - searchBox.height / 2)).toBeLessThan(3);
  const visitBox = await page.locator("#visitFilter").boundingBox();
  const sortBox = await page.locator("#mobileSortButton").boundingBox();
  expect(visitBox.width).toBeLessThan(260);
  const section = await page.locator("#journalSectionSwitch").boundingBox();
  expect(Math.abs(sortBox.y - section.y)).toBeLessThanOrEqual(8);
  expect(section.x + section.width).toBeLessThanOrEqual(sortBox.x);
  expect(Math.abs(firstPlaylistBox.y - visitBox.y)).toBeLessThanOrEqual(8);

  // Tapping All / Not visited / Visited on phones causes ZERO layout shift, ZERO redundant chips, and ZERO filter badge
  const listYBefore = (await page.locator("#restaurantList").boundingBox()).y;
  await page.locator('#visitFilter [data-visit="want"]').click();
  await expect(page.locator(".restaurant-row")).toHaveCount(1);
  expect((await page.locator("#restaurantList").boundingBox()).y).toBe(listYBefore);
  await expect(page.locator("#appliedFilters .applied-filter-chip")).toHaveCount(0);
  await expect(page.locator("#filterBadge")).toHaveClass(/is-unavailable/);
  await page.locator('#visitFilter [data-visit="all"]').click();
  await expect(page.locator(".restaurant-row")).toHaveCount(2);
  expect((await page.locator("#restaurantList").boundingBox()).y).toBe(listYBefore);

  // Full-bleed card photo fills the 16:9 media frame with zero dead strip below it
  const photoCard = page.locator('.restaurant-row[data-id="place-hailong"]');
  const mediaBox = await photoCard.locator(".restaurant-ticket-media").boundingBox();
  const imgBox = await photoCard.locator(".restaurant-ticket-media > img").boundingBox();
  expect(Math.abs(imgBox.height - mediaBox.height)).toBeLessThanOrEqual(1);

  // Imageless place is a colored cover with, clean photo surface (only Bookmark), footer Not visited status, and quick "+ Add photo" button
  const imagelessCard = page.locator('.restaurant-row[data-id="place-dainties"]');
  await expect(imagelessCard).toHaveAttribute("data-cover", /^[0-5]$/);
  await expect(imagelessCard.locator(".place-illustration svg")).toBeVisible();
  await expect(imagelessCard.locator(".card-media-visit")).toHaveCount(0);
  await expect(imagelessCard.locator(".card-media-rating")).toHaveCount(0);
  await expect(imagelessCard.locator(".card-footer-visit")).toContainText("Not visited");
  await expect(imagelessCard.locator('[data-action="quick-add-photo"]')).toBeVisible();

  // Unvisited Place Detail: crisp 48px Log visit & rate button (never stretched vertically!)
  await imagelessCard.click();
  const logVisitBtn = page.locator("#detailPanel .detail-primary-cta");
  await expect(logVisitBtn).toBeVisible();
  const logVisitBox = await logVisitBtn.boundingBox();
  expect(logVisitBox.height).toBeGreaterThanOrEqual(44);
  expect(logVisitBox.height).toBeLessThanOrEqual(56);
  await page.getByRole("button", { name: "Back to places" }).click();
  await page.waitForTimeout(250);

  // Add restaurant bottom sheet opens at opacity 1 and does NOT cover full screen on phone
  await page.locator("#dockAddButton").click();
  const modal = page.locator("#restaurantModal");
  await expect(modal).toBeVisible();
  await expect.poll(() => modal.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  await expect(modal.locator(".sheet-handle")).toBeVisible();
  await expect(modal.locator("#modalTitle")).toBeVisible();
  const cardBox = await page.locator("#restaurantForm").boundingBox();
  expect(cardBox.height).toBeLessThan(844 * 0.9);
  expect(cardBox.y).toBeGreaterThan(40);
  await page.locator("#closeRestaurantModal").click();
  await expect(modal).toBeHidden();

  // Visited Place Detail: no redundant top Add dish button; sleek 48px full-width Maps button + floating Add dish capsule
  await page.locator('.restaurant-row[data-id="place-hailong"]').click();
  await expect(page.locator("#detailPanel .detail-primary-cta")).toHaveCount(0);
  const mapsBtn = page.locator("#detailPanel .detail-maps-btn--full");
  await expect(mapsBtn).toBeVisible();
  const mapsBtnBox = await mapsBtn.boundingBox();
  expect(mapsBtnBox.height).toBeGreaterThanOrEqual(44);
  expect(mapsBtnBox.height).toBeLessThanOrEqual(54);
  expect(mapsBtnBox.width).toBeGreaterThan(120);

  const detailFab = page.locator("#detailFab");
  await expect(detailFab).toBeVisible();
  await expect(detailFab).toContainText("Add dish");
  const fabHitId = await detailFab.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return hit?.closest("#detailFab")?.id ?? hit?.id ?? hit?.className ?? "";
  });
  expect(fabHitId).toBe("detailFab");
  const expectClearAction = async () => {
    await expect.poll(() => page.locator("#detailPanel").evaluate(panel => {
      const action = document.querySelector("#detailFab").getBoundingClientRect();
      const content = panel.querySelector('[role="tabpanel"]:not([hidden])');
      const remaining = panel.scrollHeight - panel.clientHeight - panel.scrollTop;
      return {
        fullHeight: panel.getBoundingClientRect().top + panel.clientTop + panel.clientHeight >= innerHeight - 1,
        bottomRight: Math.abs(innerWidth - action.right - 16) <= 1 && Math.abs(innerHeight - action.bottom - 16) <= 1,
        touchTarget: action.height >= 44 && action.width >= 44,
        lastItemClear: content.getBoundingClientRect().bottom - remaining <= action.top
      };
    })).toEqual({ fullHeight: true, bottomRight: true, touchTarget: true, lastItemClear: true });
  };
  await expectClearAction();
  const memberships = page.locator(".detail-playlists");
  await memberships.locator("summary").click();
  await expect(memberships).toContainText("John's Picks");
  await expect(memberships.locator(".detail-chip").first()).toBeVisible();
  await memberships.locator("summary").click();

  // Add dish bottom sheet opens visibly at opacity 1
  await detailFab.click();
  const dishModal = page.locator("#dishModal");
  await expect(dishModal).toBeVisible();
  await expect.poll(() => dishModal.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  const dishBox = await page.locator("#dishForm").boundingBox();
  expect(dishBox.height).toBeLessThan(844 * 0.9);
  await page.locator("#closeDishModal").click();
  await expect(dishModal).toBeHidden();

  await page.locator("#detail-tab-reviews").click();
  await expect(detailFab).toContainText("Write review");
  await expectClearAction();
  await detailFab.click();
  const ratingModal = page.locator("#restaurantRatingModal");
  await expect(ratingModal).toBeVisible();
  await expect.poll(() => ratingModal.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  await page.locator("#closeRestaurantRatingModal").click();
  await expect(ratingModal).toBeHidden();

  await page.locator("#detail-tab-photos").click();
  await expect(detailFab).toContainText("Add photos");
  await expectClearAction();
});

test("styled confirm sheet, place photo preview/confirm, desktop / & n shortcuts, and 12px badge floor", async ({ page }, testInfo) => {
  await boot(page, "dark");
  const isDesktop = !testInfo.project.name.includes("mobile");

  // Desktop keyboard shortcuts: "/" focuses search, "n" opens Add restaurant (ignored inside inputs)
  if (isDesktop) {
    await page.keyboard.press("/");
    await expect(page.locator("#searchInput")).toBeFocused();
    await page.keyboard.type("n");
    await expect(page.locator("#restaurantModal")).toBeHidden();
    await page.locator("#searchClearButton").click();
    await page.locator("#searchInput").evaluate((el) => el.blur());
    await page.keyboard.press("n");
    await expect(page.locator("#restaurantModal")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#restaurantModal")).toBeHidden();
  }

  // Place photo preview & confirm sheet: selecting photos opens preview, allows removing/cancelling without upload, then uploads on confirm
  const pngBuffer = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    "base64"
  );
  await page.locator('.restaurant-row[data-id="place-hailong"] .restaurant-card-open').click();
  await page.locator("#detail-tab-photos").click();
  await page.locator("#photoLibraryInput").setInputFiles([
    { name: "room-1.png", mimeType: "image/png", buffer: pngBuffer },
    { name: "room-2.png", mimeType: "image/png", buffer: pngBuffer }
  ]);
  const confirmPhotoModal = page.locator("#placePhotoConfirmModal");
  await expect(confirmPhotoModal).toBeVisible();
  await expect(confirmPhotoModal.locator(".pending-photo-item")).toHaveCount(2);
  await confirmPhotoModal.locator(".pending-photo-remove").first().click();
  await expect(confirmPhotoModal.locator(".pending-photo-item")).toHaveCount(1);
  await expect(confirmPhotoModal.locator("#submitPlacePhotoConfirm")).toContainText("Upload 1 photo");
  await confirmPhotoModal.locator("#cancelPlacePhotoConfirm").click();
  await expect(confirmPhotoModal).toBeHidden();
  await expect(page.locator("#photoLibrary .library-tile")).toHaveCount(1);

  // Confirm upload actually adds the photo
  await page.locator("#photoLibraryInput").setInputFiles([
    { name: "room-3.png", mimeType: "image/png", buffer: pngBuffer }
  ]);
  await expect(confirmPhotoModal).toBeVisible();
  await confirmPhotoModal.locator("#submitPlacePhotoConfirm").click();
  await expect(confirmPhotoModal).toBeHidden();
  await expect(page.locator("#photoLibrary .library-tile")).toHaveCount(2);

  // Readable micro-badges respect >= 12px typography floor
  await page.locator("#detail-tab-dishes").click();
  const verdictFontSize = await page.locator(".dish-verdict-badge").first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(verdictFontSize).toBeGreaterThanOrEqual(12);
});

test("photo review fits a narrow phone, changes selection and removes only the displayed photo", async ({page}) => {
  await page.setViewportSize({width:320, height:568});
  await boot(page, "dark");
  const name = "七区 中国穆斯林餐厅 · Alexandria waterfront";
  await page.evaluate(name => {
    const data = JSON.parse(localStorage.getItem("plate-log-data-v1"));
    data.find(item => item.id === "place-hailong").name = name;
    localStorage.setItem("plate-log-data-v1", JSON.stringify(data));
  }, name);
  await page.reload();
  await page.locator('[data-id="place-hailong"] .restaurant-card-open').click();
  await page.locator("#detail-tab-photos").click();
  const buffer = await readFile("tests/fixtures/photography/salad-anna-pelzer.jpg");
  const file = n => ({name:"shot-"+n+".jpg",mimeType:"image/jpeg",buffer});
  await page.locator("#photoLibraryInput").setInputFiles([file(1),file(2)]);
  const dialog = page.getByRole("dialog",{name:"Photos for "+name});
  await expect(dialog).toBeVisible();
  await dialog.locator("#placePhotoConfirmMoreInput").setInputFiles({
    name:"notes.txt",mimeType:"text/plain",buffer:Buffer.from("not a photo")
  });
  await expect(dialog.locator("#placePhotoConfirmStatus")).toContainText("Photo 3");
  await expect(dialog.locator("#submitPlacePhotoConfirm")).toBeDisabled();
  await dialog.getByRole("button",{name:"Remove photo 3"}).click();
  await expect(dialog.locator("#submitPlacePhotoConfirm")).toBeEnabled();
  await expect(dialog.locator("#placePhotoConfirmStatus")).toBeEmpty();
  await dialog.getByRole("button",{name:"Preview photo 2"}).click();
  await expect(dialog.locator("#photoReviewImage")).toHaveAttribute("alt","shot-2.jpg");
  await dialog.locator("#photoReviewFit").click();
  await expect(dialog.locator("#photoReviewImage")).toHaveCSS("object-fit","contain");
  await dialog.getByRole("button",{name:"Remove photo 2"}).click();
  await expect(dialog.locator("#photoReviewImage")).toHaveAttribute("alt","shot-1.jpg");
  await dialog.getByRole("button",{name:"Remove photo 1"}).click();
  await expect(dialog.locator("#submitPlacePhotoConfirm")).toBeDisabled();
  const choose = dialog.getByRole("button",{name:"Choose photos"});
  await expect(choose).toBeFocused();
  const [picker] = await Promise.all([page.waitForEvent("filechooser"),choose.click()]);
  await picker.setFiles(Array.from({length:8},(_,i)=>file(i)));
  await expect(dialog.locator("#submitPlacePhotoConfirm")).toHaveText("Upload 8 photos");
  const buttons = await dialog.locator(".confirm-dialog-actions button").evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()));
  expect(buttons[0].top).toBeCloseTo(buttons[1].top);
  expect(buttons[1].right).toBeLessThanOrEqual(320);
  expect(buttons[1].bottom).toBeLessThanOrEqual(568);
  await dialog.locator("#cancelPlacePhotoConfirm").click();
  await expect(dialog).toBeHidden();
  await expect(page.locator("#photoLibrary .library-tile")).toHaveCount(1);
});
