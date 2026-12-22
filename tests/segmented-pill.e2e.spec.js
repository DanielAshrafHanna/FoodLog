import { test, expect } from "@playwright/test";
import axe from "axe-core";

const FIXTURE = [
  {
    id: "seg-dine-1",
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
    ratings: [{ email: "you@example.com", name: "Dany", rating: 4.5, notes: "Great.", updatedAt: 300 }],
    dishes: [],
    updatedAt: 500
  },
  {
    id: "seg-order-1",
    name: "Cairo Smash",
    journalSection: "order_in",
    isFastFood: true,
    orderChannels: [{ kind: "talabat", label: "Talabat", value: "https://www.talabat.com/egypt/cairo-smash" }],
    orderedBy: ["Dany"],
    location: "",
    cuisine: "Burgers",
    price: "$",
    playlists: [],
    visited: [],
    notes: "",
    maps: "",
    photos: [],
    ratings: [{ email: "you@example.com", name: "Dany", rating: 5, notes: "Hot.", updatedAt: 420 }],
    dishes: [],
    updatedAt: 450
  },
  {
    id: "seg-order-2",
    name: "Nile Crumb",
    journalSection: "order_in",
    isFastFood: false,
    orderChannels: [{ kind: "phone", label: "Hotline", value: "19991" }],
    orderedBy: [],
    location: "",
    cuisine: "Bakery",
    price: "$",
    playlists: [],
    visited: [],
    notes: "",
    maps: "",
    photos: [],
    ratings: [],
    dishes: [],
    updatedAt: 400
  }
];

async function seedApp(page, { theme = "light", bookmarks = ["seg-dine-1", "seg-order-1"] } = {}) {
  await page.route("**/config.js*", (route) =>
    route.fulfill({ contentType: "application/javascript", body: "window.PLATE_LOG_CONFIG = {};" })
  );
  await page.addInitScript(({ data, initialTheme, savedIds }) => {
    localStorage.setItem("plate-log-data-v1", JSON.stringify(data));
    localStorage.setItem("plate-log-want-to-go-v1", JSON.stringify(savedIds));
    localStorage.setItem("plate-log-theme", initialTheme);
  }, { data: FIXTURE, initialTheme: theme, savedIds: bookmarks });
  await page.goto("/");
  await expect(page.locator("#visitFilter")).toHaveAttribute("data-segmented-enhanced", "true");
}

async function dispatchDrag(page, selector, fromX, toX, y, { cancel = false, steps = 6 } = {}) {
  await page.evaluate(({ sel, x0, x1, py, shouldCancel, stepCount }) => {
    const el = document.querySelector(sel);
    if (!el) throw new Error(`Missing ${sel}`);
    const mk = (type, x) => new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: x,
      clientY: py,
      pointerId: 7,
      pointerType: "touch",
      button: 0,
      isPrimary: true
    });
    el.dispatchEvent(mk("pointerdown", x0));
    for (let i = 1; i <= stepCount; i += 1) {
      const xi = x0 + ((x1 - x0) * i) / stepCount;
      el.dispatchEvent(mk("pointermove", xi));
    }
    el.dispatchEvent(mk(shouldCancel ? "pointercancel" : "pointerup", x1));
  }, { sel: selector, x0: fromX, x1: toX, py: y, shouldCancel: cancel, stepCount: steps });
}

test.describe("Sticky-resistance segmented pill selectors", () => {
  test("repeated journal switches stay in one browser history entry", async ({ page, isMobile }) => {
    await page.route("**/previous-page", route => route.fulfill({ body: "Previous page", contentType: "text/html" }));
    await page.goto("/previous-page");
    await seedApp(page);

    const dineIn = page.locator('#journalSectionSwitch [data-section="dine_in"]');
    const orderIn = page.locator('#journalSectionSwitch [data-section="order_in"]');
    for (const section of [orderIn, dineIn, orderIn, dineIn, orderIn]) {
      await section.click();
      await expect(section).toHaveAttribute("aria-pressed", "true");
    }
    await expect(page).toHaveURL(/section=order-in/);

    if (isMobile) {
      await page.locator('.restaurant-row[data-id="seg-order-1"] .restaurant-card-open').click();
      await expect(page).toHaveURL(/place=seg-order-1/);
      await page.goBack();
      await expect(page).not.toHaveURL(/place=/);
      await expect(orderIn).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator("body")).not.toHaveClass(/mobile-detail-view/);
    }

    await page.goBack();
    await expect(page).toHaveURL(/\/previous-page$/);
    await page.goForward();
    await expect(page).toHaveURL(/section=order-in/);
    await expect(orderIn).toHaveAttribute("aria-pressed", "true");
  });

  test("phone 390px: drags preview with clipped overlay, commit once on release, and cancel cleanly", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedApp(page);

    // Journal section uses underline tabs with sliding indicator (not a filled pill bar).
    const orderTab = page.locator('#journalSectionSwitch [data-section="order_in"]');
    await orderTab.click();
    await expect(orderTab).toHaveAttribute("aria-pressed", "true");
    await expect(page).toHaveURL(/section=order-in/);

    // The visit filter drags as a pill on desktop; on phones it is part of a scrolling rail.
    await page.setViewportSize({ width: 1100, height: 844 });
    // Start dragging #visitFilter from All -> Ordered and inspect mid-drag clipped overlay before release.
    const visitEl = page.locator("#visitFilter");
    const allBtn = visitEl.locator('[data-visit="all"]');
    const orderedBtn = visitEl.locator('[data-visit="been"]');
    const allBox = await allBtn.boundingBox();
    const orderedBox = await orderedBtn.boundingBox();

    const midState = await page.evaluate(({ x0, x1, py }) => {
      const track = document.querySelector("#visitFilter");
      const ordered = track.querySelector('[data-visit="been"]');
      let clicksDuringDrag = 0;
      const listener = () => { clicksDuringDrag += 1; };
      ordered.addEventListener("click", listener);

      const mk = (type, x) => new PointerEvent(type, {
        bubbles: true, cancelable: true, clientX: x, clientY: py,
        pointerId: 11, pointerType: "touch", button: 0, isPrimary: true
      });
      track.dispatchEvent(mk("pointerdown", x0));
      track.dispatchEvent(mk("pointermove", x0 + 16));
      track.dispatchEvent(mk("pointermove", x1));

      const overlay = track.querySelector(".seg-pill-overlay");
      const snap = {
        isDragging: track.classList.contains("is-seg-dragging"),
        isAnimating: track.classList.contains("is-seg-animating"),
        overlayVisible: overlay ? getComputedStyle(overlay).visibility === "visible" : false,
        overlayClip: overlay?.style.clipPath || "",
        orderedPressedBeforeRelease: ordered.getAttribute("aria-pressed"),
        clicksDuringDrag
      };

      track.dispatchEvent(mk("pointerup", x1));
      const clicksAfterRelease = clicksDuringDrag;
      ordered.removeEventListener("click", listener);
      return { ...snap, clicksAfterRelease };
    }, {
      x0: allBox.x + allBox.width / 2,
      x1: orderedBox.x + orderedBox.width / 2,
      py: allBox.y + allBox.height / 2
    });

    expect(midState.isDragging).toBe(true);
    expect(midState.isAnimating).toBe(true);
    expect(midState.overlayVisible).toBe(true);
    expect(midState.overlayClip).toContain("inset(");
    expect(midState.orderedPressedBeforeRelease).toBe("false");
    expect(midState.clicksDuringDrag).toBe(0);
    expect(midState.clicksAfterRelease).toBe(1);
    await expect(orderedBtn).toHaveAttribute("aria-pressed", "true");

    // Reset back to All, then verify bounded outer-edge pull on #visitFilter
    await allBtn.click();
    await expect(allBtn).toHaveAttribute("aria-pressed", "true");

    const edgePullCheck = await page.evaluate(({ x0, x1, py }) => {
      const track = document.querySelector("#visitFilter");
      const thumb = track.querySelector(".seg-pill-thumb");
      const trackRect = track.getBoundingClientRect();
      const mk = (type, x) => new PointerEvent(type, {
        bubbles: true, cancelable: true, clientX: x, clientY: py,
        pointerId: 12, pointerType: "touch", button: 0, isPrimary: true
      });
      track.dispatchEvent(mk("pointerdown", x0));
      track.dispatchEvent(mk("pointermove", x0 - 150));
      const leftPullX = thumb.getBoundingClientRect().left - trackRect.left;
      track.dispatchEvent(mk("pointermove", x1));
      track.dispatchEvent(mk("pointerup", x1));
      return { leftPullX };
    }, {
      x0: allBox.x + allBox.width / 2,
      x1: orderedBox.x + orderedBox.width / 2,
      py: allBox.y + allBox.height / 2
    });

    expect(edgePullCheck.leftPullX).toBeGreaterThanOrEqual(-22);
    expect(edgePullCheck.leftPullX).toBeLessThan(0);
    await expect(orderedBtn).toHaveAttribute("aria-pressed", "true");

    await page.setViewportSize({ width: 390, height: 844 });
    const backToFeed = page.getByRole("button", { name: "Back to places", exact: true });
    if (await backToFeed.isVisible()) await backToFeed.click();
    await expect(page.locator("#mobileDockFeedButton")).toBeVisible();
    // Drag #mobileDockNav Feed -> Saved and cancel mid-drag: zero commits
    const feedBox = await page.locator("#mobileDockFeedButton").boundingBox();
    const savedBox = await page.locator("#mobileDockSavedButton").boundingBox();
    await dispatchDrag(
      page,
      "#mobileDockNav",
      feedBox.x + feedBox.width / 2,
      savedBox.x + savedBox.width / 2,
      feedBox.y + feedBox.height / 2,
      { cancel: true }
    );
    await expect(page.locator("#mobileDockFeedButton")).toHaveAttribute("aria-pressed", "true");

    // Drag #mobileDockNav Feed -> Saved and release: commits cleanly once
    await dispatchDrag(
      page,
      "#mobileDockNav",
      feedBox.x + feedBox.width / 2,
      savedBox.x + savedBox.width / 2,
      feedBox.y + feedBox.height / 2
    );
    // Wait for drag release settle, then tap Saved -> Feed via real pointer tap and verify full jelly spring
    await page.waitForTimeout(350);
    await page.evaluate(() => {
      const dock = document.querySelector("#mobileDockNav");
      const thumb = dock.querySelector(".seg-pill-thumb");
      window.__dockTapProbe = { sawAnimating: false, minScaleY: 1, maxWidthRatio: 1 };
      const baseW = document.querySelector("#mobileDockFeedButton").getBoundingClientRect().width;
      const start = performance.now();
      const probe = () => {
        if (dock.classList.contains("is-seg-animating")) window.__dockTapProbe.sawAnimating = true;
        const m = thumb.style.transform.match(/scaleY\(([0-9.]+)\)/);
        if (m) window.__dockTapProbe.minScaleY = Math.min(window.__dockTapProbe.minScaleY, Number(m[1]));
        const w = parseFloat(thumb.style.width) || baseW;
        window.__dockTapProbe.maxWidthRatio = Math.max(window.__dockTapProbe.maxWidthRatio, w / baseW);
        if (performance.now() - start < 260) requestAnimationFrame(probe);
      };
      requestAnimationFrame(probe);
    });
    await page.locator("#mobileDockFeedButton").click();
    await page.waitForTimeout(260);
    const tapFlight = await page.evaluate(() => window.__dockTapProbe);
    expect(tapFlight.sawAnimating).toBe(true);
    expect(tapFlight.minScaleY).toBeLessThan(0.95);
    expect(tapFlight.maxWidthRatio).toBeGreaterThan(1.1);
    await expect(page.locator("#mobileDockFeedButton")).toHaveAttribute("aria-pressed", "true");
  });

  test("320px narrow phone keeps Sort beside the titles and the rail inside the page", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await seedApp(page);
    await page.locator('#journalSectionSwitch [data-section="order_in"]').click();
    await expect(page.locator('#visitFilter [data-visit="want"]')).toContainText("Not ordered");

    const layout = await page.evaluate(() => {
      const overflow = document.documentElement.scrollWidth - window.innerWidth;
      const filterRect = document.querySelector("#visitFilter").getBoundingClientRect();
      const sortRect = document.querySelector("#mobileSortButton").getBoundingClientRect();
      const titleRect = document.querySelector("#journalSectionSwitch").getBoundingClientRect();
      return {
        overflow,
        sortBesideTitles: sortRect.left >= titleRect.right && Math.abs(sortRect.top - titleRect.top) < 10,
        railBelow: filterRect.top >= titleRect.bottom - 1
      };
    });
    expect(layout.overflow).toBeLessThanOrEqual(0);
    expect(layout.sortBesideTitles).toBe(true);
    expect(layout.railBelow).toBe(true);
  });

  test("desktop 1280px: primary nav, account theme selector, and capture form radios glide and commit once", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 820 });
    await seedApp(page);

    // Desktop primary-nav List -> Map drag
    const listBox = await page.locator('nav.primary-nav [data-nav="grid"]').boundingBox();
    const mapBox = await page.locator('nav.primary-nav [data-nav="map"]').boundingBox();
    await dispatchDrag(
      page,
      "nav.primary-nav",
      listBox.x + listBox.width / 2,
      mapBox.x + mapBox.width / 2,
      listBox.y + listBox.height / 2
    );
    await expect(page.locator('nav.primary-nav [data-nav="map"]')).toHaveAttribute("aria-current", "page");

    // Open Account menu -> theme choice selector drag Light -> Dark
    await page.locator("#accountMenuButton").click();
    await expect(page.locator(".theme-choice-group")).toBeVisible();
    const lightBox = await page.locator('.theme-choice[data-theme-choice="light"]').boundingBox();
    const darkBox = await page.locator('.theme-choice[data-theme-choice="dark"]').boundingBox();
    await dispatchDrag(
      page,
      ".theme-choice-group",
      lightBox.x + lightBox.width / 2,
      darkBox.x + darkBox.width / 2,
      lightBox.y + lightBox.height / 2
    );
    await expect(page.locator("html")).toHaveClass(/dark-theme/);
    await page.keyboard.press("Escape");

    // Open Add restaurant modal -> capture intent radio drag Not visited -> Visited
    await page.locator("#quickAddButton").click();
    await expect(page.locator("#restaurantModal")).toBeVisible();
    const wantCard = page.locator('#restaurantIntentFieldset .intent-card').nth(0);
    const beenCard = page.locator('#restaurantIntentFieldset .intent-card').nth(1);
    const wantBox = await wantCard.boundingBox();
    const beenBox = await beenCard.boundingBox();
    await dispatchDrag(
      page,
      "#restaurantIntentFieldset .intent-options",
      wantBox.x + wantBox.width / 2,
      beenBox.x + beenBox.width / 2,
      wantBox.y + wantBox.height / 2
    );
    await expect(page.locator("#visitDetails")).toBeVisible();
  });

  test("reduced motion snaps immediately and Light/Dark pass Axe color-contrast with zero violations", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });

    for (const theme of ["light", "dark"]) {
      await seedApp(page, { theme });
      await page.locator('#journalSectionSwitch [data-section="order_in"]').click();
      await expect(page.locator("#visitFilter")).not.toHaveClass(/is-seg-animating/);

      const violations = await page.evaluate(async (axeSource) => {
        if (!window.axe) eval(axeSource);
        const res = await window.axe.run(
          { include: [["#journalSectionSwitch"], ["#visitFilter"], ["#mobileDockNav"], [".restaurant-row"]] },
          { runOnly: { type: "rule", values: ["color-contrast", "button-name", "aria-valid-attr-value", "duplicate-id"] } }
        );
        return res.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) }));
      }, axe.source);
      expect(violations, `Axe violations in ${theme} mode`).toEqual([]);
    }
  });
});
