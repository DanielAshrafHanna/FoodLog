import { expect, test } from "@playwright/test";

async function boot(page, path = "/") {
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.hostname !== "127.0.0.1") return route.abort();
    if (url.pathname === "/config.js") {
      return route.fulfill({ contentType: "application/javascript", body: "window.PLATE_LOG_CONFIG = {};" });
    }
    return route.continue();
  });
  await page.addInitScript(() => {
    if (sessionStorage.getItem("desktop-browse-fixture")) return;
    sessionStorage.setItem("desktop-browse-fixture", "1");
    localStorage.setItem("plate-log-data-v1", JSON.stringify(Array.from({ length: 18 }, (_, index) => ({
      id: `grid-${index}`,
      name: `Test Kitchen ${index}`,
      cuisine: "Lebanese",
      location: "Maadi",
      price: "$$",
      photos: [],
      ratings: [],
      dishes: index === 8 ? Array.from({ length: 12 }, (_, dish) => ({
        id: `grid-dish-${dish}`, name: `Dish ${dish}`, photos: [], ratings: []
      })) : [],
      updatedAt: 100 - index
    }))));
  });
  await page.goto(path);
  await expect(page.locator(".restaurant-row")).toHaveCount(18);
}

test("defaults to a responsive photo grid and remembers Split across reloads", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 840 });
  await boot(page);
  const nav = page.getByRole("navigation", { name: "Primary" });
  const grid = nav.getByRole("button", { name: "Grid" });
  const split = nav.getByRole("button", { name: "Split" });
  const columns = () => page.locator("#restaurantList").evaluate(list =>
    getComputedStyle(list).gridTemplateColumns.split(" ").length
  );
  await expect(grid).toHaveAttribute("aria-current", "page");
  await expect(page.locator("#detailPanel")).toBeHidden();
  await expect.poll(columns).toBe(3);
  const photo = await page.locator(".restaurant-ticket-media").first().boundingBox();
  expect(photo.width).toBeGreaterThan(380);
  expect(photo.width / photo.height).toBeCloseTo(1.6, 1);

  await page.setViewportSize({ width: 1600, height: 900 });
  await expect.poll(columns).toBe(4);
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect.poll(columns).toBe(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1024);

  await split.click();
  await expect(page.locator("#detailPanel")).toBeVisible();
  await expect(page.getByRole("button", { name: "Close place details" })).toHaveCount(0);
  await page.reload();
  await expect(split).toHaveAttribute("aria-current", "page");
  for (const width of [981, 1024]) {
    await page.setViewportSize({ width, height: 768 });
    const sections = await page.locator("#journalSectionSwitch").boundingBox();
    const visits = await page.locator("#visitFilter").boundingBox();
    expect(sections.x + sections.width).toBeLessThanOrEqual(visits.x);
    await expect(page.locator("#visitFilter .visit-chip-count").first()).toBeVisible();
  }
  const splitPhoto = await page.locator(".restaurant-ticket-media").first().boundingBox();
  expect(splitPhoto.width).toBeGreaterThanOrEqual(160);
  const paneScroll = await page.locator(".list-panel").evaluate(list => {
    list.scrollTop = 260;
    return [list.scrollTop, document.querySelector("#detailPanel").scrollTop, window.scrollY];
  });
  expect(paneScroll).toEqual([260, 0, 0]);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(nav).toBeHidden();
  await expect(page.locator("html")).not.toHaveClass(/desktop-(split|grid)-view/);
  await expect(page.locator("#detailPanel")).toBeHidden();
  await expect(page.locator("#mobileFloatingDock")).toBeVisible();
});

test("Grid drawer keeps focus and scroll through Escape and browser history", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 840 });
  await boot(page);
  const opener = page.locator('[data-id="grid-8"] .restaurant-card-open');
  await opener.scrollIntoViewIfNeeded();
  const scrollY = await page.evaluate(() => window.scrollY);
  const drawer = page.getByRole("dialog", { name: "Place details" });
  await opener.press("Enter");
  await expect(drawer.getByRole("heading", { name: "Test Kitchen 8" })).toBeVisible();
  await expect(drawer).toBeFocused();
  await expect(page).toHaveURL(/place=grid-8/);
  expect(await opener.evaluate(element => Boolean(element.closest("[inert]")))).toBe(true);
  await page.keyboard.press("Tab");
  expect(await drawer.evaluate(element => element.contains(document.activeElement))).toBe(true);
  await drawer.evaluate(element => { element.scrollTop = 420; });
  await expect(drawer.getByRole("button", { name: "Close place details" })).toBeInViewport();
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  await expect(opener).toBeFocused();
  await expect(page).not.toHaveURL(/place=/);
  expect(Math.abs(await page.evaluate(() => window.scrollY) - scrollY)).toBeLessThanOrEqual(1);

  await page.goForward();
  await expect(drawer.getByRole("heading", { name: "Test Kitchen 8" })).toBeVisible();
  await page.locator("#desktopDetailScrim").click({ position: { x: 40, y: 100 } });
  await expect(opener).toBeFocused();
  await page.goForward();
  await expect(drawer).toBeVisible();
  await page.goBack();
  await expect(opener).toBeFocused();
});

test("desktop deep links close to Grid and advanced filters stay reachable", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 820 });
  await boot(page, "/?place=grid-3");
  const drawer = page.getByRole("dialog", { name: "Place details" });
  await expect(drawer.getByRole("heading", { name: "Test Kitchen 3" })).toBeVisible();
  const entryCount = await page.evaluate(() => history.length);
  await drawer.getByRole("button", { name: "Close place details" }).click();
  await expect(page).not.toHaveURL(/place=/);
  expect(await page.evaluate(() => history.length)).toBe(entryCount);
  await page.getByRole("button", { name: "Open filters" }).click();
  await expect(page.getByRole("dialog", { name: "Filters & sorting" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /Needs details/ })).toBeVisible();
});

test("moving the open place to Trash returns to Grid", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 820 });
  await boot(page);
  const row = page.locator('[data-id="grid-3"]');
  await row.locator(".restaurant-card-open").click();
  const drawer = page.getByRole("dialog", { name: "Place details" });
  await drawer.getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("button", { name: "Edit restaurant details", exact: true }).click();
  const editor = page.locator("#restaurantModal");
  await editor.locator("#restaurantDangerDetails > button").click();
  await editor.getByRole("button", { name: "Move to Trash", exact: true }).click();
  await page.getByRole("dialog", { name: "Move restaurant to Trash" }).getByRole("button", { name: "Move to Trash", exact: true }).click();
  await expect(drawer).toHaveCount(0);
  await expect(row).toHaveCount(0);
  await expect(page).not.toHaveURL(/place=/);
  await expect(page.locator(".restaurant-row")).toHaveCount(17);
});

test("Grid drawer opens without right-edge overshoot and fades scrim smoothly on close", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 820 });
  await boot(page);
  const opener = page.locator('[data-id="grid-1"] .restaurant-card-open');
  await opener.click();
  const drawer = page.locator("#detailPanel");
  await expect(drawer).toHaveAttribute("role", "dialog");

  const minTx = await page.evaluate(() => new Promise(resolve => {
    let min = Infinity;
    const end = performance.now() + 280;
    function tick() {
      const m = getComputedStyle(document.querySelector("#detailPanel")).transform;
      if (m && m !== "none") min = Math.min(min, new DOMMatrixReadOnly(m).m41);
      if (performance.now() < end) requestAnimationFrame(tick);
      else resolve(min);
    }
    requestAnimationFrame(tick);
  }));
  // Critically damped drawer easing must never overshoot past x=0 and expose a right-edge gap.
  expect(minTx).toBeGreaterThanOrEqual(-0.5);

  await page.locator('[data-action="close-desktop-detail"]').click();
  await expect(page.locator("#desktopDetailScrim")).toHaveAttribute("hidden", "");
  const scrimStyle = await page.evaluate(() => {
    const scrim = document.querySelector("#desktopDetailScrim");
    const cs = getComputedStyle(scrim);
    return {
      transitionBehavior: cs.transitionBehavior,
      backdropFilter: cs.backdropFilter
    };
  });
  expect(scrimStyle.backdropFilter).toBe("none");
  if (await page.evaluate(() => CSS.supports("transition-behavior", "allow-discrete"))) {
    expect(scrimStyle.transitionBehavior).toContain("allow-discrete");
  }
});
