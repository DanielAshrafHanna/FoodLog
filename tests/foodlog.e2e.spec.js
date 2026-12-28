import { expect, test } from "@playwright/test";
import { chooseLookup, hasPhoneChoices, useAnchoredChoices } from "./fixtures/capture-choices.js";
import { readFile } from "node:fs/promises";
async function openDishDetails(dialog) {
  const details = dialog.getByRole('button', { name: /More details/ });
  if (await details.getAttribute('aria-expanded') === 'false') await details.click();
}


async function waitForMobileDetailSettle(page) {
  await expect.poll(() => page.locator("#detailPanel").evaluate((element) => {
    const computed = getComputedStyle(element).transform;
    const x = !computed || computed === "none" ? 0 : new DOMMatrixReadOnly(computed).m41;
    return Math.abs(x) < 1 && element.getAnimations().length === 0;
  })).toBe(true);
}

async function saveRestaurantPlace(dialog) {
  await dialog.getByRole("button", { name: "Save restaurant", exact: true }).click();
}

async function clickDetailAction(page, name) {
  const direct = page.locator("#detailPanel").getByRole("button", { name, exact: true });
  if (await direct.isVisible()) {
    await direct.click();
    return;
  }
  await page.locator("#detailPanel").getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("dialog", { name: "Place actions" }).getByRole("button", { name, exact: true }).click();
}

async function chooseTheme(page, name) {
  const back = page.getByRole("button", { name: "Back to places", exact: true });
  if (await back.isVisible()) await back.click();
  await page.getByRole("button", { name: "Open account menu", exact: true }).click();
  const choice = page.getByRole("menuitemradio", { name, exact: true });
  await choice.click();
  await expect(choice).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
}

async function openAccountAction(page, name) {
  const back = page.getByRole("button", { name: "Back to places", exact: true });
  if (await back.isVisible()) await back.click();
  await page.getByRole("button", { name: "Open account menu", exact: true }).click();
  const action = page.getByRole("menuitem", { name, exact: true });
  await expect(action).toBeVisible();
  await action.click();
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("plate-log-desktop-layout-v1", "split");
    sessionStorage.clear();
  });
  await page.reload();
});

test("an approved editor can refresh access without signing in again", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile-chromium", "Mobile editor dock regression.");

  await page.route("**/config.js*", (route) => route.fulfill({
    contentType: "text/javascript",
    body: "window.PLATE_LOG_CONFIG={supabaseUrl:'https://foodlog-test.supabase.co',supabasePublishableKey:'test-key'};"
  }));
  await page.route("**/vendor/supabase-2.110.8.js", (route) => route.fulfill({
    contentType: "text/javascript",
    body: `
      window.__approvedForAccessTest = false;
      window.__approvalErrorForAccessTest = false;
      const session = {
        user: {
          id: 'chantal-user',
          email: 'chantal@example.com',
          user_metadata: { full_name: 'Chantal' },
          app_metadata: { provider: 'google' },
          identities: [{ provider: 'google' }]
        }
      };
      class Query {
        constructor(table) { this.table = table; }
        select() { return this; }
        eq() { return this; }
        is() { return this; }
        in() { return this; }
        not() { return this; }
        order() { return this; }
        limit() { return this; }
        insert() { return this; }
        update() { return this; }
        upsert() { return this; }
        delete() { return this; }
        maybeSingle() {
          if (this.table === 'approved_users') {
            if (window.__approvalErrorForAccessTest) {
              return Promise.resolve({ data: null, error: { message: 'Temporary access lookup failure.' } });
            }
            return Promise.resolve({
              data: window.__approvedForAccessTest ? { email: 'chantal@example.com' } : null,
              error: null
            });
          }
          return Promise.resolve({ data: null, error: null });
        }
        then(resolve, reject) {
          return Promise.resolve({ data: [], error: null }).then(resolve, reject);
        }
      }
      const channel = { on() { return this; }, subscribe() { return this; } };
      const client = {
        auth: {
          getSession: () => Promise.resolve({ data: { session }, error: null }),
          onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
          signOut: () => Promise.resolve({ error: null })
        },
        from: (table) => new Query(table),
        rpc: () => Promise.resolve({ data: [], error: null }),
        channel: () => channel,
        storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: '' } }) }) }
      };
      window.supabase = { createClient: () => client };
    `
  }));

  await page.goto("/?access-refresh-test=1");
  await expect(page.locator("#accountAvatar")).toHaveText("C");
  await expect(page.getByRole("button", { name: "Add restaurant", exact: true })).toHaveCount(0);

  await page.evaluate(() => { window.__approvedForAccessTest = true; });
  await openAccountAction(page, "Refresh log");
  const addPlace = page.getByRole("button", { name: "Add restaurant", exact: true });
  await expect(addPlace).toBeVisible();
  await expect(page.locator("#toast")).toHaveText("Editing access is ready");

  await page.evaluate(() => { window.__playlistBeforeRefresh = document.querySelector('[data-playlist="all"]'); });
  await openAccountAction(page, "Refresh log");
  await expect(page.locator("#toast")).toHaveText("Log is up to date");
  expect(await page.evaluate(() => document.querySelector('[data-playlist="all"]') === window.__playlistBeforeRefresh)).toBe(true);

  await page.evaluate(() => { window.__approvalErrorForAccessTest = true; });
  await openAccountAction(page, "Refresh log");
  await expect(addPlace).toBeVisible();
  await expect(page.locator("#toast")).toHaveText("Refresh could not finish. Check your connection and try again.");
});

test("preserves the places and map navigation", async ({ page }, testInfo) => {
  await expect(page.getByRole("button", { name: "Split", exact: true })).toHaveCount(testInfo.project.name === "mobile-chromium" ? 0 : 1);
  await expect(page.locator(".hero-panel")).toBeHidden();
  await expect(page.getByRole("button", { name: "Pick", exact: true })).toHaveCount(0);
  if (testInfo.project.name === "mobile-chromium") {
    await expect(page.getByRole("button", { name: "Map", exact: true })).toHaveCount(0);
    return;
  }
  await page.getByRole("button", { name: "Map", exact: true }).click();
  await expect(page.locator("#mapPanel")).toBeVisible();
  await expect(page).toHaveURL(/view=map/);
});

test("restores a saved map destination with an accessible list on phones", async ({ page }, testInfo) => {
  await page.route("https://unpkg.com/leaflet@*/**", route => route.abort());
  await page.evaluate(() => {
    localStorage.setItem("plate-log-filters-v1", JSON.stringify({ view: "map" }));
  });
  await page.goto("/");

  if (testInfo.project.name === "mobile-chromium") {
    await expect(page.locator("#mapPanel")).toBeHidden();
    await expect(page.locator("#listLayout")).toBeVisible();
  } else {
    await expect(page.locator("#mapPanel")).toBeVisible();
    await expect(page.locator("#listLayout")).toBeHidden();
    await expect(page.locator("#retryMapButton")).toBeVisible();
    await page.getByRole("button", { name: "Split", exact: true }).click();
  }
  await expect(page.locator(".restaurant-row")).toHaveCount(3);
});

test("moves a restaurant to Trash and restores it without permanent deletion", async ({ page }) => {
  await page.locator(".restaurant-row").first().click();
  await clickDetailAction(page, "Edit restaurant details");
  const editDialog = page.getByRole("dialog", { name: "Edit restaurant" });
  await editDialog.getByText("Trash & restore", { exact: true }).click();
  await page.getByRole("button", { name: "Move to Trash", exact: true }).click();
  await page.locator("#confirmDialogConfirm").click();
  await openAccountAction(page, "Open Trash");
  await expect(page.locator(".trash-item")).toHaveCount(1);
  await page.getByRole("button", { name: "Restore" }).click();
  await expect(page.getByText("Trash is empty.")).toBeVisible();
  await page.getByRole("button", { name: "Close Trash" }).click();
  await expect(page.locator(".restaurant-row")).toHaveCount(3);
});

test("keeps planning actions out of restaurant rows and shows bookmark status", async ({ page }, testInfo) => {
  const firstRestaurant = page.locator(".restaurant-row").first();
  await expect(firstRestaurant.locator('[data-action="toggle-want"]')).toHaveCount(0);
  await expect(firstRestaurant.locator('[data-action="manage-place-playlists"]')).toHaveCount(0);
  await firstRestaurant.click();
  await expect(page.locator("#detailPanel").getByRole("button", { name: "Playlists", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Manage playlists" })).toHaveCount(0);
  await clickDetailAction(page, "Add to Saved");
  if (testInfo.project.name === "mobile-chromium") await page.getByRole("button", { name: "Back to places" }).click();
  await expect(firstRestaurant.locator(".restaurant-ticket-media .card-media-bookmark")).toHaveAttribute("aria-pressed", "true");
  await expect(firstRestaurant.locator(".want-to-go-mark")).toBeHidden();
  await expect(firstRestaurant.locator(".meta-row").first().locator(".playlist, .price, .dishes")).toHaveCount(0);
  await page.waitForTimeout(350); // Let the interrupted drawer/back transition settle before visual capture.
  for (const theme of ["light", "dark"]) {
    await page.evaluate((dark) => document.body.classList.toggle("dark-theme", dark), theme === "dark");
    await page.screenshot({ path: `test-results/places-tags-${testInfo.project.name}-${theme}.png` });
  }

});

test("warns about similar restaurants and requires an explicit separate-place confirmation", async ({ page }) => {
  await page.getByRole("button", { name: "Add restaurant" }).click();
  const dialog = page.getByRole("dialog", { name: "Add restaurant" });
  await dialog.getByLabel("Restaurant name", {exact:true}).fill("Silk Road Restaurant");

  const warning = page.locator("#restaurantDuplicateWarning");
  await expect(warning).toBeVisible();
  await expect(warning.getByText("This place may already be in FoodLog")).toBeVisible();
  await expect(warning.getByText("Silkroad", { exact: true })).toBeVisible();
  await expect(warning.getByRole("button", { name: "Open existing" })).toBeVisible();

  await chooseLookup(page, dialog.locator("#locationSelect"), "Maadi");
  await chooseLookup(page, dialog.locator("#cuisineSelect"), "Korean");
  await saveRestaurantPlace(dialog);
  await expect(dialog).toBeVisible();
  await expect(page.locator("#restaurantErrorSummary")).toContainText("Review the possible duplicate below");

  await dialog.getByLabel("I checked — add this as a separate restaurant anyway.").check();
  await saveRestaurantPlace(dialog);
  await expect(dialog).toBeHidden();
  await expect(page.locator("#detailPanel")).toContainText("Silk Road Restaurant");
  if (await page.locator("body.mobile-detail-view").count()) {
    await page.getByRole("button", { name: "Back to places" }).click();
  }
  await expect(page.locator(".restaurant-row")).toHaveCount(4);
});

test("separates existing lookup choices from new values and resolves likely duplicates", async ({ page }) => {
  await useAnchoredChoices(page);
  await page.getByRole("button", { name: "Add restaurant" }).click();
  const dialog = page.getByRole("dialog", { name: "Add restaurant" });
  await dialog.getByLabel("Restaurant name", {exact:true}).fill("Lookup Safety Table");

  const layoutSnapshot = () => dialog.evaluate((dialogElement) => {
    const scroll = dialogElement.querySelector("#restaurantEditorBody");
    const plan = dialogElement.querySelector("#restaurantMoreDetails");
    return {
      scrollTop: scroll.scrollTop,
      planTop: plan.offsetTop
    };
  });
  const location = dialog.locator("#locationSelect");
  const layoutBeforeOpen = await layoutSnapshot();
  await location.focus();
  await expect(location).toHaveAttribute("aria-expanded", "true");
  await expect(dialog.locator("#locationOptions")).toHaveClass(/is-open/);
  await expect(dialog.getByRole("option", { name: /Maadi Cairo/ })).toBeVisible();
  const layoutAfterOpen = await layoutSnapshot();
  expect(layoutAfterOpen.scrollTop).toBe(layoutBeforeOpen.scrollTop);
  expect(Math.abs(layoutAfterOpen.planTop - layoutBeforeOpen.planTop)).toBeLessThanOrEqual(1);

  await location.fill("Maddi");
  await expect(dialog.getByRole("option", { name: /Maadi Did you mean?/ })).toBeVisible();
  await expect(dialog.getByRole("option", { name: /Add “Maddi” New location/ })).toBeVisible();
  const layoutAfterTyping = await layoutSnapshot();
  expect(layoutAfterTyping.scrollTop).toBe(layoutBeforeOpen.scrollTop);
  expect(Math.abs(layoutAfterTyping.planTop - layoutBeforeOpen.planTop)).toBeLessThanOrEqual(1);
  const suggestion = dialog.locator("#locationMatchStatus");

  await saveRestaurantPlace(dialog);
  await expect(page.locator("#restaurantErrorSummary")).toContainText("Choose Maadi");
  await expect(suggestion).toContainText("Did you mean?");

  await suggestion.getByRole("button", { name: "Maadi", exact: true }).click();
  await expect(location).toHaveValue("Maadi");
  await expect(suggestion).toContainText("Using existing location");

  const cuisine = dialog.locator("#cuisineSelect");
  await cuisine.scrollIntoViewIfNeeded();
  const layoutBeforeCuisine = await layoutSnapshot();
  await cuisine.fill("Levantine");
  const layoutWithCuisineOpen = await layoutSnapshot();
  expect(layoutWithCuisineOpen.scrollTop).toBe(layoutBeforeCuisine.scrollTop);
  expect(Math.abs(layoutWithCuisineOpen.planTop - layoutBeforeCuisine.planTop)).toBeLessThanOrEqual(1);
  const cuisineOptions = dialog.locator("#cuisineOptions");
  await dialog.getByRole("option", { name: /Add “Levantine” New cuisine/ }).click();
  await expect(cuisineOptions).toHaveClass(/is-closing/);
  await expect(cuisineOptions).toBeHidden();
  await dialog.getByRole("button", { name: "Create new cuisine", exact: true }).click();
  await expect(dialog.locator("#cuisineMatchStatus")).toContainText("New cuisine confirmed");
  await expect(dialog.locator("#cuisineMatchStatus")).toBeVisible();
  await expect(dialog.getByRole("button", {name:"Save restaurant", exact:true})).toBeVisible();
  await saveRestaurantPlace(dialog);
  await expect(dialog).toBeHidden();
  await expect(page.locator("#detailPanel")).toContainText("Lookup Safety Table");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("plate-log-data-v1"))
    .find((restaurant) => restaurant.name === "Lookup Safety Table"));
  expect(saved).toMatchObject({ location: "Maadi", cuisine: "Levantine" });
});

test("keeps restaurant essentials together with one persistent save action", async ({ page }) => {
  await page.getByRole("button", { name: "Add restaurant" }).click();
  const dialog = page.locator('#restaurantModal');
  await expect(dialog.locator('#nameInput')).toBeVisible();
  const choiceFields = hasPhoneChoices(page) ? ['[data-lookup-for="locationSelect"]', '[data-lookup-for="cuisineSelect"]'] : ['#locationSelect', '#cuisineSelect'];
  for (const field of choiceFields) await expect(dialog.locator(field)).toBeVisible();
  await expect(dialog.locator('.capture-progress')).toHaveCount(0);
  await expect(dialog.locator('.capture-actions > button:visible')).toHaveText(['Save restaurant']);
  const more = dialog.getByRole('button', {name: /More details/});
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await expect(dialog.locator('#restaurantCoverCameraButton')).toBeVisible();
  await expect(dialog.locator('#restaurantCoverPhotoButton')).toBeVisible();
  await expect(dialog.locator('.restaurant-capture-photos')).toHaveCount(0);
  await more.click();
  await expect(dialog.locator('#notesInput')).toBeVisible();
  await more.click();
  await expect(dialog.locator('#restaurantMoreDetailsPanel')).toHaveJSProperty('inert', true);
});

test("keeps transition polish semantic and touch-size safe", async ({ page }) => {
  await page.getByRole("button", { name: "Add restaurant" }).click();
  const dialog = page.getByRole("dialog", { name: "Add restaurant" });
  await dialog.evaluate(el => Promise.all(el.getAnimations({subtree:true}).map(a => a.finished.catch(() => {}))));
  const closeSize = await dialog.getByRole("button", { name: "Close", exact: true }).evaluate((button) => {
    const rect = button.getBoundingClientRect();
    return { width: rect.width, height: rect.height };
  });
  expect(closeSize.width).toBeGreaterThanOrEqual(44);
  expect(closeSize.height).toBeGreaterThanOrEqual(44);

  await dialog.getByRole("button", { name: /More details/ }).click();
  const moreToggle = dialog.getByRole("button", { name: /More details/ });
  const morePanel = dialog.locator("#restaurantMoreDetailsPanel");
  await expect(moreToggle).toHaveAttribute("aria-expanded", "true");
  await expect(morePanel).toHaveJSProperty("inert", false);
  await expect(dialog.getByLabel(/Add to Saved/)).toBeVisible();
  await expect(dialog.getByRole('button', {name: /Plan it|Remember the visit/})).toHaveCount(0);
  await moreToggle.click();
  await expect(moreToggle).toHaveAttribute("aria-expanded", "false");
  await expect(morePanel).toHaveJSProperty("inert", true);
  await dialog.getByRole("button", { name: "Close", exact: true }).click();

  await page.locator(".restaurant-row").first().click();
  await clickDetailAction(page, "Add to Saved");
  await expect(page.locator("#toast")).toHaveText("Added to Saved");
  await expect(page.locator("#toast")).toBeVisible();
});

test("keeps the Filters label visible on a narrow rail", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const filter = page.locator("#filterButton");
  await expect(filter.getByText("Filters", { exact: true })).toBeVisible();
  await expect(filter).toHaveAccessibleName("Open filters");
});

test("opens Details and Memories before a name, then Save still requires the name", async ({ page }) => {
  await page.getByRole("button", { name: "Add restaurant" }).click();
  const dialog = page.getByRole("dialog", { name: "Add restaurant" });
  await expect(hasPhoneChoices(page) ? dialog.getByRole("button", { name: "Choose location" }) : dialog.getByLabel("Location (optional)")).toBeVisible();
  await dialog.getByRole("button", { name: /More details/ }).click();
  await expect(dialog.locator("#notesInput")).toBeVisible();
  await expect(dialog.locator("#restaurantCoverPhotoButton")).toBeVisible();
  await dialog.getByRole("button", { name: "Save restaurant", exact: true }).click();
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("#restaurantErrorSummary")).toBeVisible();
  await expect(dialog.locator("#restaurantErrorSummary")).toHaveText("Enter the restaurant name.");
  await expect(dialog.getByLabel("Restaurant name", {exact:true})).toHaveAttribute("aria-describedby", "restaurantErrorSummary");
  await expect(dialog.getByLabel("Restaurant name", {exact:true})).toBeFocused();
});

test("captures a name-only restaurant, marks missing details, and bookmarks it by default", async ({ page }, testInfo) => {
  await page.getByRole("button", { name: "Add restaurant" }).click();
  const dialog = page.getByRole("dialog", { name: "Add restaurant" });
  await expect(dialog.getByText("Not visited")).toBeVisible();
  await dialog.getByLabel("Restaurant name", {exact:true}).fill("Quick Capture Cafe");
  await saveRestaurantPlace(dialog);
  await expect(dialog).toBeHidden();
  await expect(page.locator("#toast")).toContainText("Added Quick Capture Cafe");
  await expect(page.locator("#detailPanel")).toContainText("Quick Capture Cafe");
  const back = page.getByRole("button", { name: "Back to places" });
  if (await back.isVisible()) await back.click();

  const row = page.locator(".restaurant-row").filter({ hasText: "Quick Capture Cafe" });
  await expect(row).toBeVisible();
  await expect(row.locator(".needs-details-badge")).toHaveCount(0);
  await expect(row.locator(".restaurant-card-open")).toHaveAccessibleName(/Not visited/);
  await expect(row.locator(".card-media-bookmark")).toHaveAttribute("aria-pressed", "true");
});

test("uses visited intent, quiet Maps URL capture, and accessible half-star controls", async ({ page }) => {
  await page.getByRole("button", { name: "Add restaurant" }).click();
  const dialog = page.getByRole("dialog", { name: "Add restaurant" });
  await dialog.getByRole('radio', { name: 'Visited', exact: true }).check();
  await expect(dialog.getByLabel(/Add to Saved/)).not.toBeChecked();

  await dialog.getByLabel("Google Maps link (optional)").fill(
    "https://www.google.com/maps/place/Cafe+Roma/@30.1,31.2,15z"
  );
  await expect(dialog.locator('#mapsResolvePreview')).toBeHidden();
  await expect(dialog.getByLabel("Restaurant name", {exact:true})).toHaveValue("");

  await dialog.getByRole("button", {name: /More details/}).click();
  await expect(dialog.getByRole("slider", { name: "Your rating", exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Increase restaurant rating by half a star" }).click();
  await expect(dialog.locator("#ratingReadout")).toHaveText("0.5 / 5");
  await dialog.locator("#closeRestaurantModal").click();
});

test("pastes a Google Maps link without showing a preview confirmation card", async ({ page }) => {
  await page.getByRole("button", { name: "Add restaurant" }).click();
  const dialog = page.getByRole("dialog", { name: "Add restaurant" });
  await expect(dialog.getByLabel("Google Maps link (optional)")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Find on Maps" })).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Choose on map" })).toHaveCount(0);
  await expect(dialog.getByLabel("Find a place (optional)")).toHaveCount(0);
  const url = "https://www.google.com/maps/place/Cafe+Roma/@30.1,31.2,15z";
  await dialog.getByLabel("Google Maps link (optional)").fill(url);
  await expect(dialog.locator('#mapsResolvePreview')).toBeHidden();
  await expect(dialog.getByLabel("Google Maps link (optional)")).toHaveValue(url);
});

test("restores and explicitly discards an unsaved restaurant draft", async ({ page }, testInfo) => {
  await page.getByRole("button", { name: "Add restaurant" }).click();
  let dialog = page.getByRole("dialog", { name: "Add restaurant" });
  await dialog.getByLabel("Restaurant name", {exact:true}).fill("Draft Place");
  await dialog.locator("#closeRestaurantModal").click();
  await page.getByRole("button", { name: "Add restaurant" }).click();
  dialog = page.getByRole("dialog", { name: "Add restaurant" });
  const draftNotice = dialog.locator(".draft-notice");
  await expect(draftNotice.getByText("Draft restored")).toBeVisible();
  await expect(draftNotice.getByText("Your unsaved entries are back in the form.")).toBeVisible();
  await expect(dialog.getByLabel("Restaurant name", {exact:true})).toHaveValue("Draft Place");
  await draftNotice.screenshot({ path: testInfo.outputPath("restored-draft-notice.png") });
  await draftNotice.getByRole("button", { name: "Discard draft" }).click();
  await expect(dialog.getByLabel("Restaurant name", {exact:true})).toHaveValue("");
  await expect(draftNotice).toBeHidden();
});

test("warns about duplicate dishes and supports Save & add another", async ({ page }) => {
  await page.locator(".restaurant-row").filter({ hasText: "Silkroad" }).click();
  await page.getByRole("button", { name: "Add dish" }).click();
  const dialog = page.getByRole("dialog", { name: "Add dish" });
  await dialog.getByLabel("Dish name").fill("Wide fried noodles");
  await expect(dialog.getByText("This dish may already be listed")).toBeVisible();
  await dialog.getByRole("button", { name: "Save dish" }).click();
  await expect(dialog.locator("#dishErrorSummary")).toContainText("Review the similar dish");
  await dialog.getByLabel("I checked — save this as a separate dish.").check();
  await openDishDetails(dialog);
  await dialog.getByRole("button", { name: "Save & add another" }).click();
  await expect(dialog.getByText("Dish saved")).toBeVisible();
  await expect(dialog.getByText("Add another dish for the same restaurant.")).toBeVisible();
  await expect(dialog.getByLabel("Dish name")).toHaveValue("");
});

test("keeps camera, library, and half-star dish controls available", async ({ page }) => {
  await page.locator(".restaurant-row").filter({ hasText: "Silkroad" }).click();
  await page.getByRole("button", { name: "Add dish" }).click();
  const dialog = page.getByRole("dialog", { name: "Add dish" });
  await dialog.getByLabel("Dish name").fill("Test plate");
  await openDishDetails(dialog);
  await expect(dialog.getByRole("button", { name: "Take photo" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Choose photo" })).toBeVisible();
  await openDishDetails(dialog);
  await dialog.getByRole("button", { name: "Increase dish rating by half a star" }).click();
  await dialog.getByRole("button", { name: "Increase dish rating by half a star" }).click();
  await expect(dialog.locator("#dishRatingReadout")).toHaveText("1 / 5");
  await dialog.getByRole("button", { name: "Decrease dish rating by half a star" }).click();
  await expect(dialog.locator("#dishRatingReadout")).toHaveText("0.5 / 5");
});

test("shows dishes before empty restaurant ratings on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => {
    localStorage.setItem("plate-log-data-v1", JSON.stringify([{
      id: "empty-ratings-place",
      name: "Noodle Counter",
      location: "Maadi",
      cuisine: "Chinese",
      price: "$$",
      ratings: [],
      maps: "",
      notes: "",
      visited: [],
      playlists: [],
      updatedAt: Date.now(),
      photos: [],
      dishes: [{
        id: "hand-pulled",
        name: "Hand pulled noodles",
        likedBy: [],
        photo: "",
        photoPath: "",
        ratings: []
      }]
    }]));
  });
  await page.goto("/");
  await page.locator(".restaurant-row").click();
  const dishes = page.locator("#detail-dishes-panel");
  const ratings = page.locator(".ratings-breakdown");
  await expect(dishes).toBeVisible();
  await expect(ratings).toHaveCount(0);
  await expect(page.locator(".dish-card").getByRole("heading", { name: "Hand pulled noodles" })).toBeVisible();
});

test("keeps dish creation beside the dish list and opens dish reviews on tap while More opens actions", async ({ page }) => {
  await page.locator(".restaurant-row").filter({ hasText: "Silkroad" }).click();

  const ratings = page.locator(".ratings-breakdown");
  await expect(ratings).toHaveCount(0);
  await expect(page.locator("#detailFab")).toContainText("Add dish");

  const dish = page.locator(".dish-card").filter({ hasText: "Liang pi" }).first();
  await expect(dish.getByRole("button", { name: "Edit dish details" })).toHaveCount(0);
  const more = dish.getByRole("button", { name: "More actions for Liang pi" });
  await more.click();

  const actions = page.locator("#dishActionSheet");
  await expect(actions).toBeVisible();
  await expect(actions.getByRole("button", { name: "Edit dish details" })).toBeVisible();
  await expect(actions.locator(".place-action-item")).toHaveCount(2);
  await actions.getByRole("button", { name: "Close dish actions" }).click();
  await expect(more).toBeFocused();

  // Long-press on dish card no longer pops up the old action menu; tap opens dish reviews instead.
  await dish.dispatchEvent("pointerdown", {
    button: 0,
    pointerId: 41,
    pointerType: "touch",
    isPrimary: true,
    clientX: 24,
    clientY: 24
  });
  await page.waitForTimeout(550);
  await expect(actions).toBeHidden();
  await dish.locator('[data-action="open-dish-reviews"]').click();
  await expect(page.locator("#dishReviewsSheet")).toBeVisible();
});

test("turns an empty dish section into a clear first-dish action", async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem("plate-log-data-v1", JSON.stringify([{
      id: "empty-dish-place",
      name: "Blank Menu",
      location: "Maadi",
      cuisine: "Egyptian",
      price: "$$",
      visited: [],
      playlists: [],
      ratings: [],
      photos: [],
      dishes: [],
      updatedAt: 1
    }]));
  });
  await page.reload();
  await page.locator(".restaurant-row").click();

  await expect(page.locator(".detail-empty-card")).toContainText("No dishes logged yet");
  const firstDish = page.locator(".detail-empty-card").getByRole("button", { name: "Add first dish", exact: true });
  await expect(firstDish).toBeVisible();
  await firstDish.click();
  await expect(page.getByRole("dialog", { name: "Add dish" })).toBeVisible();
});

test("adds, edits, trashes, and restores a focused restaurant rating", async ({ page }) => {
  const firstRow = page.locator(".restaurant-row").first();
  const restaurantName = await firstRow.locator("h3").innerText();
  await firstRow.click();

  await page.locator("#detail-tab-reviews").click();
  await page.locator("#detailFab").click();
  let ratingDialog = page.getByRole("dialog", { name: "Add your review" });
  await ratingDialog.getByRole("button", { name: "Save my review" }).click();
  await expect(ratingDialog.getByText("Choose a rating", { exact: true })).toBeVisible();
  await ratingDialog.getByRole("slider", { name: "Your restaurant rating" }).focus();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect(ratingDialog.locator("#restaurantRatingReadout")).toHaveText("1.5 / 5");
  await ratingDialog.getByLabel("Your review").fill("Warm room, gracious service, and a table worth returning to.");

  const targetSizes = await ratingDialog.locator("button:visible").evaluateAll((buttons) =>
    buttons.map((button) => button.getBoundingClientRect().height)
  );
  expect(targetSizes.every((height) => height >= 44)).toBe(true);
  await ratingDialog.getByRole("button", { name: "Save my review" }).click();
  await expect(page.locator(".rating-summary-pill")).toBeVisible();
  await page.locator(".rating-summary-pill").click();
  await expect(page.locator("#restaurantReviewsWriteButton")).toBeHidden();
  await expect(page.locator("#restaurantReviewsBody .rating-row--mine [data-action='edit-my-restaurant-review']")).toHaveCount(0);
  await expect(page.locator("#detailFab")).toContainText("Edit review");
  await expect(page.locator("#restaurantReviewsBody .rating-row--mine")).toContainText("Warm room, gracious service");

  await page.locator("#detailFab").click();
  ratingDialog = page.getByRole("dialog", { name: "Edit your review" });
  await expect(ratingDialog.getByLabel("Your review")).toHaveValue("Warm room, gracious service, and a table worth returning to.");
  await ratingDialog.getByRole("button", { name: "Increase restaurant rating by half a star" }).click();
  await ratingDialog.getByLabel("Your review").fill("Warm room and polished service.");
  await ratingDialog.getByRole("button", { name: "Save my review" }).click();
  await page.locator(".rating-summary-pill").click();
  await expect(page.locator("#restaurantReviewsBody .rating-row--mine")).toContainText("2");
  await expect(page.locator("#restaurantReviewsBody .rating-row--mine")).toContainText("Warm room and polished service.");

  await page.locator("#detailFab").click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Move my review to Trash" }).click();
  await expect(page.locator("#detailFab")).toContainText("Write review");

  await openAccountAction(page, "Open Trash");
  const trashItem = page.locator(".trash-item").filter({ hasText: restaurantName });
  await expect(trashItem).toBeVisible();
  await trashItem.getByRole("button", { name: "Restore" }).click();
  await page.getByRole("button", { name: "Close Trash" }).click();
  if (!(await page.locator("#detail-tab-reviews").isVisible())) {
    await page.locator(".restaurant-row").filter({ has: page.getByRole("heading", { name: restaurantName, exact: true }) }).click();
  }
  await page.locator("#detail-tab-reviews").click();
  await expect(page.locator("#restaurantReviewsBody .rating-row--mine")).toBeVisible();
  await expect(page.locator("#detailFab")).toContainText("Edit review");
});

test("keeps each restaurant review separate from the shared description", async ({ page }) => {
  await page.getByRole("button", { name: "Add restaurant", exact: true }).click();
  const form = page.locator("#restaurantModal");
  await form.getByLabel("Restaurant name", { exact: true }).fill("Separate Review Table");
  await form.getByRole("button", { name: /More details/ }).click();
  await form.getByRole("radio", {name: "Visited", exact: true}).check();
  await form.locator("#restaurantReviewInput").fill("A personal review from this account.");
  await saveRestaurantPlace(form);
  await expect(form.locator("#restaurantErrorSummary")).toContainText("Choose a rating for your review");
  await form.getByRole("slider", { name: "Your rating" }).press("End");
  await form.locator("#notesInput").fill("Shared details about the restaurant.");
  await saveRestaurantPlace(form);
  await expect(form).toBeHidden();
  await expect(page.locator("#detailPanel")).toContainText("Separate Review Table");

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("plate-log-data-v1")).find((item) => item.name === "Separate Review Table"));
  expect(saved.notes).toBe("Shared details about the restaurant.");
  expect(saved.ratings.find((entry) => entry.email === "you").notes).toBe("A personal review from this account.");

  await expect(page.locator("#detailPanel .restaurant-description")).toContainText("Shared details about the restaurant.");
  await page.locator(".restaurant-score-link").click();
  await expect(page.locator("#restaurantReviewsBody .rating-row--mine .editorial-review-prose")).toContainText("A personal review from this account.");
  await page.keyboard.press("Escape");
  await clickDetailAction(page, "Edit restaurant details");
  await expect(form.locator("#restaurantReviewInput")).toHaveValue("A personal review from this account.");
  await expect(form.locator("#notesInput")).toHaveValue("Shared details about the restaurant.");
});

test("restores a dish-review draft, shows the current review first, and keeps Trash recovery", async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem("plate-log-data-v1", JSON.stringify([{
      id: "draft-review-restaurant",
      name: "Draft Review Table",
      location: "Maadi",
      cuisine: "Asian",
      price: "$$",
      ratings: [],
      maps: "",
      notes: "",
      visited: [],
      playlists: [],
      updatedAt: Date.now(),
      photos: [],
      dishes: [{
        id: "draft-review-dish",
        name: "Crisp noodles",
        likedBy: [],
        photo: "",
        photoPath: "",
        ratings: [{
          email: "friend@example.com",
          name: "Friend",
          rating: 5,
          notes: "Older friend review",
          updatedAt: Date.now() - 60_000
        }]
      }]
    }]));
  });
  await page.reload();
  await page.locator(".restaurant-row").first().click();
  const dish = page.locator('.dish-card[data-dish-id="draft-review-dish"]');
  await dish.locator('[data-action="open-dish-reviews"]').click();
  await page.locator("#dishReviewsSheet").getByRole("button", { name: "Rate dish" }).click();
  let reviewDialog = page.getByRole("dialog", { name: "Add your review" });
  await reviewDialog.getByRole("button", { name: "Increase review rating by half a star" }).click();
  await reviewDialog.getByRole("button", { name: "Increase review rating by half a star" }).click();
  await reviewDialog.getByLabel("Your review (optional)").fill("Keep this unsaved draft");
  await expect(reviewDialog.getByText("Draft saved in this tab")).toBeVisible();
  await reviewDialog.getByRole("button", { name: "Close review", exact: true }).click();

  await dish.locator('[data-action="open-dish-reviews"]').click();
  await page.locator("#dishReviewsSheet").getByRole("button", { name: "Rate dish" }).click();
  reviewDialog = page.getByRole("dialog", { name: "Add your review" });
  const reviewDraftNotice = reviewDialog.locator(".draft-notice");
  await expect(reviewDraftNotice.getByText("Draft restored from this tab")).toBeVisible();
  await expect(reviewDraftNotice.getByText("Your unsaved rating and notes are back in the form.")).toBeVisible();
  await expect(reviewDialog.locator("#dishReviewRatingReadout")).toHaveText("1 / 5");
  await expect(reviewDialog.getByLabel("Your review (optional)")).toHaveValue("Keep this unsaved draft");
  await reviewDraftNotice.getByRole("button", { name: "Discard draft" }).click();
  await expect(reviewDialog.locator("#dishReviewRatingReadout")).toHaveText("No rating");
  await expect(reviewDialog.getByLabel("Your review (optional)")).toHaveValue("");

  for (let step = 0; step < 8; step += 1) {
    await reviewDialog.getByRole("button", { name: "Increase review rating by half a star" }).click();
  }
  await reviewDialog.getByLabel("Your review (optional)").fill("Fresh current review");
  await reviewDialog.getByRole("button", { name: "Save my review" }).click();
  await expect(dish.locator(".dish-author-meta")).toContainText("You");
  await expect(dish.locator("time")).toHaveCount(0);

  await dish.locator('[data-action="open-dish-reviews"]').click();
  await expect(page.locator('#dishReviewsSheet .dish-rating-row').first().locator('time')).toHaveText('Today');
  await page.locator("#dishReviewsSheet").getByRole("button", { name: "Edit review" }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Move my review to Trash" }).click();
  await expect(dish.locator('[data-action="open-dish-reviews"]')).toBeVisible();
  await openAccountAction(page, "Open Trash");
  const trashItem = page.locator(".trash-item").filter({ hasText: "Crisp noodles" });
  await expect(trashItem).toBeVisible();
  await trashItem.getByRole("button", { name: "Restore" }).click();
  await page.getByRole("button", { name: "Close Trash" }).click();
  if (!(await dish.isVisible())) await page.locator(".restaurant-row").filter({ hasText: "Draft Review Table" }).click();
  await expect(dish.locator(".dish-author-meta")).toContainText("You");
});

test("keeps separate ratings and reviews from multiple people on one dish", async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem("plate-log-data-v1", JSON.stringify([{
      id: "shared-review-restaurant",
      name: "Shared Table",
      location: "Maadi",
      cuisine: "Asian",
      price: "$$",
      ratings: [],
      maps: "",
      notes: "",
      visited: [],
      playlists: [],
      updatedAt: Date.now(),
      photos: [],
      dishes: [{
        id: "shared-review-dish",
        name: "Chili noodles",
        likedBy: ["Dany", "Mina"],
        photo: "",
        photoPath: "",
        ratings: [
          { email: "dany@example.com", name: "Dany", rating: 5, notes: "Deep chili flavor.", updatedAt: Date.now() - 2 },
          { email: "mina@example.com", name: "Mina", rating: 4, notes: "Great texture.", updatedAt: Date.now() - 1 }
        ]
      }]
    }]));
  });
  await page.reload();

  await page.locator(".restaurant-row").first().click();
  const dish = page.locator('.dish-card[data-dish-id="shared-review-dish"]');
  await expect(dish.locator(".dish-score-pill")).toContainText("4.5");
  await expect(dish.locator(".dish-score-pill")).toContainText("(2)");
  await dish.locator('[data-action="open-dish-reviews"]').click();
  await page.locator("#dishReviewsSheet").getByRole("button", { name: "Rate dish" }).click();

  let reviewDialog = page.getByRole("dialog", { name: "Add your review" });
  await expect(reviewDialog.getByText(/Posting as You/)).toBeVisible();
  const reviewTargetSizes = await reviewDialog.locator("button:visible").evaluateAll((buttons) =>
    buttons.map((button) => ({ width: button.getBoundingClientRect().width, height: button.getBoundingClientRect().height }))
  );
  for (const target of reviewTargetSizes) {
    expect(Math.round(target.width)).toBeGreaterThanOrEqual(44);
    expect(Math.round(target.height)).toBeGreaterThanOrEqual(44);
  }
  await reviewDialog.getByRole("button", { name: "Save my review" }).click();
  await expect(reviewDialog.getByText("Choose a rating", { exact: true })).toBeVisible();
  for (let step = 0; step < 6; step += 1) {
    await reviewDialog.getByRole("button", { name: "Increase review rating by half a star" }).click();
  }
  const ratedReviewTargetSizes = await reviewDialog.locator("button:visible").evaluateAll((buttons) =>
    buttons.map((button) => ({ width: button.getBoundingClientRect().width, height: button.getBoundingClientRect().height }))
  );
  for (const target of ratedReviewTargetSizes) {
    expect(Math.round(target.width)).toBeGreaterThanOrEqual(44);
    expect(Math.round(target.height)).toBeGreaterThanOrEqual(44);
  }
  await reviewDialog.getByLabel("Your review (optional)").fill("Bright heat and a clean finish.");
  await reviewDialog.getByRole("button", { name: "Save my review" }).click();

  await expect(dish.locator(".dish-score-pill")).toContainText("4");
  await expect(dish.locator(".dish-score-pill")).toContainText("(3)");
  await expect(dish.locator(".dish-author-meta")).toContainText("You");
  await dish.locator('[data-action="open-dish-reviews"]').click();

  const reviewsSheet = page.locator("#dishReviewsSheet");
  await expect(reviewsSheet).toBeVisible();
  await expect(reviewsSheet.locator(".dish-rating-row")).toHaveCount(3);
  await expect(reviewsSheet).toContainText("Deep chili flavor.");
  await expect(reviewsSheet).toContainText("Great texture.");
  await expect(reviewsSheet).toContainText("Bright heat and a clean finish.");
  await reviewsSheet.getByRole("button", { name: "Edit review" }).click();

  reviewDialog = page.getByRole("dialog", { name: "Edit your review" });
  await expect(reviewDialog.locator("#dishReviewRatingReadout")).toHaveText("3 / 5");
  await reviewDialog.getByRole("button", { name: "Decrease review rating by half a star" }).click();
  await reviewDialog.getByLabel("Your review (optional)").fill("Still good, but hotter than I remembered.");
  await reviewDialog.getByRole("button", { name: "Save my review" }).click();

  await expect(dish.locator(".dish-score-pill")).toContainText("3.8");
  await expect(dish.locator(".dish-score-pill")).toContainText("(3)");
});

test("chooses a main restaurant photo without removing gallery images", async ({ page }, testInfo) => {
  const newestPhoto = `data:image/svg+xml;base64,${Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240"><rect width="320" height="240" fill="#f05a28"/></svg>'
  ).toString("base64")}`;
  const chosenPhoto = `data:image/svg+xml;base64,${Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240"><rect width="320" height="240" fill="#174a3b"/></svg>'
  ).toString("base64")}`;

  await page.evaluate(
    ({ newest, chosen }) => {
      localStorage.setItem("plate-log-data-v1", JSON.stringify([{
        id: "cover-photo-restaurant",
        name: "Cover Photo Cafe",
        location: "Maadi",
        cuisine: "Cafe",
        price: "$$",
        ratings: [],
        maps: "",
        notes: "",
        visited: [],
        playlists: [],
        updatedAt: Date.now(),
        photos: [
          { id: "photo-newest", photo: newest, photoPath: "", createdAt: 2 },
          { id: "photo-chosen", photo: chosen, photoPath: "", createdAt: 1 }
        ],
        dishes: []
      }]));
    },
    { newest: newestPhoto, chosen: chosenPhoto }
  );
  await page.reload();

  const row = page.locator(".restaurant-row").first();
  await expect(row.locator(".restaurant-ticket-media img")).toHaveAttribute("src", newestPhoto);
  await row.click();
  await expect(page.locator("#detailPanel .detail-hero img")).toHaveAttribute("src", newestPhoto);
  await expect(page.locator("#detailPanel .detail-hero")).toBeVisible();
  await page.locator('#detail-tab-photos').click();
  const tiles = page.locator('#photoLibrary .library-tile');
  await expect(tiles).toHaveCount(2);
  expect(await tiles.evaluateAll(nodes => nodes.map(node => node.querySelectorAll('button').length))).toEqual([0, 0]);
  await page.locator('[data-action="library-photo"][data-library-key="place:photo-chosen"]').click();
  const gallery = page.locator("#sharedGallery");
  await gallery.getByRole("button", { name: "Photo actions", exact: true }).click();
  await expect(gallery.getByRole("button", { name: "Move to Trash", exact: true })).toBeVisible();
  await gallery.getByRole("button", { name: "Set as main photo", exact: true }).click();
  await gallery.getByRole("button", { name: "Photo actions", exact: true }).click();
  await expect(gallery.getByRole("button", { name: "Main photo", exact: true })).toBeDisabled();
  await page.keyboard.press('Escape');
  await gallery.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.locator("#detailPanel .library-tile.is-main .library-tile-badge")).toHaveText("Main photo");
  await expect(page.locator("#detailPanel .detail-hero img")).toHaveAttribute("src", chosenPhoto);

  if (testInfo.project.name === "mobile-chromium") {
    await page.getByRole("button", { name: "Back to places" }).click();
  }
  await expect(page.locator(".restaurant-row").first().locator(".restaurant-ticket-media img"))
    .toHaveAttribute("src", chosenPhoto);

  const savedPhotos = await page.evaluate(() => {
    const stored = JSON.parse(localStorage.getItem("plate-log-data-v1"));
    return stored[0].photos;
  });
  expect(savedPhotos).toHaveLength(2);
  expect(savedPhotos.filter((photo) => photo.isCover).map((photo) => photo.id)).toEqual(["photo-chosen"]);
  expect(savedPhotos.every((photo) => !photo.deletedAt)).toBe(true);
});

test("keeps the desktop restaurant detail aligned beside the list", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "Desktop split-view contract.");

  const layout = await page.evaluate(() => {
    const list = document.querySelector(".list-panel")?.getBoundingClientRect();
    const filters = document.querySelector(".list-header")?.getBoundingClientRect();
    const detail = document.querySelector("#detailPanel")?.getBoundingClientRect();
    return {
      listTop: list?.top,
      listRight: list?.right,
      filtersTop: filters?.top,
      filtersBottom: filters?.bottom,
      detailTop: detail?.top,
      detailLeft: detail?.left
    };
  });

  expect(layout.listTop).toBeGreaterThanOrEqual(layout.filtersBottom - 1);
  expect(layout.detailTop).toBeLessThanOrEqual(layout.filtersTop + 1);
  expect(layout.detailLeft).toBeGreaterThanOrEqual(layout.listRight - 1);
  await expect(page.locator("#detailPanel .detail-hero")).toBeVisible();
});

test("anchors the desktop place menu and restores focus on Escape", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "Desktop anchored-menu contract.");
  const more = page.locator("#detailPanel").getByRole("button", { name: "More", exact: true });
  await more.click();
  const menu = page.getByRole("dialog", { name: "Place actions" });
  await expect(menu).toBeVisible();
  // Geometry is meaningful only after the existing dialog entrance has settled.
  await page.evaluate(async () => Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => {}))));
  const menuBox = await menu.boundingBox();
  const buttonBox = await more.boundingBox();
  const belowGap = Math.abs((menuBox?.y ?? 0) - ((buttonBox?.y ?? 0) + (buttonBox?.height ?? 0)));
  const aboveGap = Math.abs((buttonBox?.y ?? 0) - ((menuBox?.y ?? 0) + (menuBox?.height ?? 0)));
  expect(Math.min(belowGap, aboveGap)).toBeLessThanOrEqual(12);
  await page.keyboard.press("Escape");
  await expect(more).toBeFocused();
});

test("account menu supports keyboard navigation and focus restoration", async ({ page }) => {
  const trigger = page.getByRole("button", { name: "Open account menu", exact: true });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const menu = page.getByRole("menu", { name: "Account and app settings" });
  await expect(menu).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Open settings", exact: true })).toBeFocused();
  await page.keyboard.press("End");
  await expect(page.getByRole("menuitem", { name: "Refresh log", exact: true })).toBeFocused();
  await page.keyboard.press("ArrowUp");
  if (page.viewportSize().width <= 980) {
    await expect(menu.getByRole("menuitemradio", { name: "Normal", exact: true })).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(menu.getByRole("menuitemradio", { name: "Grid", exact: true })).toBeFocused();
    await page.keyboard.press("ArrowUp");
  }
  await expect(page.getByRole("menuitemradio", { name: "Auto (match device)", exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("navigation and theme changes leave restaurant records unchanged", async ({ page }, testInfo) => {
  const before = await page.evaluate(() => localStorage.getItem("plate-log-data-v1"));
  await chooseTheme(page, "Dark");
  await page.locator(".restaurant-row").first().click();
  if (testInfo.project.name === "mobile-chromium") {
    await page.getByRole("button", { name: "Back to places", exact: true }).click();
  } else {
    await page.getByRole("button", { name: "Split", exact: true }).click();
  }
  const after = await page.evaluate(() => localStorage.getItem("plate-log-data-v1"));
  expect(after).toBe(before);
});

test("writes filter state to the URL and supports keyboard selection", async ({ page }) => {
  await page.getByLabel("Search restaurants").fill("Silkroad");
  await page.waitForTimeout(220);
  await expect(page).toHaveURL(/q=Silkroad/);
  await page.locator(".restaurant-row").first().focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#detailPanel").getByRole("heading", { name: "Silkroad" })).toBeVisible();
  await expect(page).toHaveURL(/place=/);
});

test("explains stacked playlist filters and can reveal the full playlist", async ({ page }) => {
  await page.evaluate(() => {
    const restaurants = Array.from({ length: 19 }, (_, index) => ({
      id: `asian-${index}`,
      name: `Asian place ${index + 1}`,
      location: index % 2 ? "Maadi" : "Zamalek",
      cuisine: "Asian",
      price: "$$",
      ratings: index < 3
        ? [{ email: "fixture@example.com", name: "Fixture", rating: index === 2 ? 3.5 : 5 }]
        : [],
      maps: "",
      notes: index < 3 ? "featured" : "",
      visited: [],
      playlists: ["Asian"],
      updatedAt: Date.now() - index,
      photos: [],
      dishes: []
    }));
    localStorage.setItem("plate-log-data-v1", JSON.stringify(restaurants));
    localStorage.setItem("plate-log-filters-v1", JSON.stringify({
      search: "featured",
      location: "all",
      cuisine: "all",
      price: "all",
      rating: "0",
      playlist: "Asian",
      sort: "recent",
      view: "list"
    }));
  });
  await page.reload();

  await expect(page.locator(".restaurant-row")).toHaveCount(3);
  await expect(page.getByLabel("Search restaurants")).toHaveValue("featured");
  await expect(page.locator("#playlistFilterHint")).toHaveText("3 of 19 places");
  const showAll = page.locator("#searchClearButton");
  await expect(showAll).toBeVisible();
  const showAllBox = await showAll.boundingBox();
  expect(showAllBox?.height).toBeGreaterThanOrEqual(44);

  await showAll.click();
  await expect(page.locator(".restaurant-row")).toHaveCount(19);
  await expect(page.locator("#playlistFilterHint")).toHaveText("19 places");
  await expect(showAll).toBeHidden();
  await expect(page.locator("#ratingFilter")).toHaveValue("0");
  await expect(page.getByLabel("Search restaurants")).toHaveValue("");
  await expect(page.locator('[data-playlist="Asian"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/playlist=Asian/);
  await expect(page).not.toHaveURL(/[?&](q|rating|visit|wantgo)=/);

  await page.getByLabel("Search restaurants").fill("featured");
  await page.waitForTimeout(220);
  await expect(page.locator(".restaurant-row")).toHaveCount(3);
  await page.getByRole("button", { name: "Open filters" }).click();
  await page.getByRole("button", { name: "Reset filters and sort" }).click();
  await expect(page.getByLabel("Search restaurants")).toHaveValue("");
  await expect(page.locator(".restaurant-row")).toHaveCount(19);
  await page.getByRole("button", { name: "Close filters" }).click();
});

test("keeps the playlist selector height stable for All places and editable playlists", async ({ page }) => {
  const bar = page.locator(".playlist-bar");
  const manageButton = page.locator("#playlistManageButton");
  const playlistHeight = () => bar.evaluate((element) => Math.round(element.getBoundingClientRect().height));

  await expect(page.locator("#playlistSwitcher")).toHaveAttribute("role", "group");
  await expect(page.locator('[data-playlist="all"]')).toHaveAttribute("aria-pressed", "true");
  await expect(manageButton).toBeHidden();
  const allPlacesHeight = await playlistHeight();
  // Layout size, not the painted box: the hidden button is scaled down while it fades,
  // but its reserved slot in the row must stay a full 44px target.
  const reservedManageSlot = await manageButton.evaluate((element) => ({
    width: element.offsetWidth,
    height: element.offsetHeight
  }));
  expect(reservedManageSlot.width).toBeGreaterThanOrEqual(44);
  expect(reservedManageSlot.height).toBeGreaterThanOrEqual(44);

  await page.locator('[data-playlist="Date night"]').click();
  await expect(page.locator('[data-playlist="Date night"]')).toHaveAttribute("aria-pressed", "true");
  await expect(manageButton).toBeVisible();
  expect(await playlistHeight()).toBe(allPlacesHeight);

  await page.locator('[data-playlist="all"]').click();
  await expect(page.locator('[data-playlist="all"]')).toHaveAttribute("aria-pressed", "true");
  await expect(manageButton).toBeHidden();
  expect(await playlistHeight()).toBe(allPlacesHeight);
});

test("renaming a playlist updates the existing playlist instead of creating another", async ({ page }) => {
  await page.locator('[data-playlist="Date night"]').click();
  await expect(page.locator('[data-playlist="Date night"]')).toHaveAttribute("aria-pressed", "true");
  const memberCount = await page.locator(".restaurant-row").count();
  expect(memberCount).toBeGreaterThan(0);

  await page.getByRole("button", { name: "Rename or delete playlist" }).click();
  const modal = page.locator("#playlistManageModal");
  await expect(modal).toBeVisible();
  await modal.getByLabel("Name").fill("Friday dinner");
  await modal.getByRole("button", { name: "Save name" }).click();
  await expect(modal).toBeHidden();

  await expect(page.locator('[data-playlist="Date night"]')).toHaveCount(0);
  await expect(page.locator('[data-playlist="Friday dinner"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".restaurant-row")).toHaveCount(memberCount);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("plate-log-data-v1")));
  expect(saved.some((place) => (place.playlists ?? []).includes("Date night"))).toBe(false);
  expect(saved.filter((place) => (place.playlists ?? []).includes("Friday dinner"))).toHaveLength(memberCount);
});

test("keeps the playlist selector height stable when filters narrow the list", async ({ page }) => {
  const bar = page.locator(".playlist-bar");
  const boxHeight = (locator) => locator.evaluate((element) => Math.round(element.getBoundingClientRect().height));

  const restPlaylistHeight = await boxHeight(bar);
  const countControl = page.locator("#playlistShowAllButton");
  await expect(countControl).toBeDisabled();
  await expect(page.locator("#playlistFilterHint")).toHaveText(/^\d+ places$/);

  await page.getByLabel("Search restaurants").fill("Silkroad");
  await page.waitForTimeout(220);

  const showAll = page.locator("#searchClearButton");
  await expect(showAll).toBeVisible();
  await expect(showAll).toBeEnabled();
  await expect(page.locator("#playlistFilterHint")).toHaveText(/^1 of \d+ places$/);
  const showAllBox = await showAll.boundingBox();
  expect(showAllBox?.height).toBeGreaterThanOrEqual(44);
  expect(await boxHeight(bar)).toBe(restPlaylistHeight);
  await expect(page.locator("#appliedFilters [data-clear-filter=q]")).toHaveCount(0);

  await showAll.click();
  await expect(showAll).toBeHidden();
  await expect(countControl).toBeDisabled();
  await expect(page.locator("#playlistFilterHint")).toHaveText(/^\d+ places$/);
  expect(await boxHeight(bar)).toBe(restPlaylistHeight);
});

test("keeps filter rows stable with overflowing tags", async ({ page }, testInfo) => {
  const isMobile = testInfo.project.name.includes('mobile');
  const header = page.locator('.list-header');
  const height = await header.evaluate(el => el.getBoundingClientRect().height);
  await page.getByLabel('Search restaurants').fill('A very long restaurant search repeated to exercise horizontal filter overflow');
  await expect(page.locator('#appliedFilters button')).toHaveCount(1);
  const activeHeight = await header.evaluate(el => el.getBoundingClientRect().height);
  if (!isMobile) {
    await page.locator('#visitFilter [data-visit="been"]').click();
    await expect(page.locator('#appliedFilters button')).toHaveCount(2);
    expect(await header.evaluate(el => el.getBoundingClientRect().height)).toBe(height);
  } else {
    expect(await header.evaluate(el => el.getBoundingClientRect().height)).toBe(activeHeight);
  }
  const geometry = await page.locator('.browse-results').evaluate(el => ({
    scroll: el.scrollWidth, width: el.clientWidth,
    pageWidth: document.documentElement.scrollWidth, viewport: window.innerWidth
  }));
  if (isMobile) expect(geometry.scroll).toBeGreaterThanOrEqual(geometry.width);
  expect(geometry.pageWidth).toBeLessThanOrEqual(geometry.viewport);
  if (!isMobile) {
    await page.getByRole('button', { name: 'Remove Visited filter' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#visitFilter [data-visit="all"]')).toHaveAttribute('aria-pressed', 'true');
  }
  await header.screenshot({ path: testInfo.outputPath('filter-rows.png') });
});

test("marks visit status, filters Not visited vs Visited, and shows removable filter chips", async ({ page }, testInfo) => {
  const isMobile = testInfo.project.name.includes("mobile");
  await expect(page.locator(".restaurant-row").filter({ hasText: "Silkroad" }).locator(".visit-status--been")).toBeVisible();
  await expect(page.getByRole("button", { name: "List view" })).toHaveCount(0);

  await page.locator('#visitFilter [data-visit="want"]').click();
  await expect(page).toHaveURL(/visit=want/);
  await expect(page.locator(".restaurant-row")).toHaveCount(0);
  if (isMobile) {
    await expect(page.locator("#appliedFilters .applied-filter-chip")).toHaveCount(0);
    await page.locator('#visitFilter [data-visit="all"]').click();
  } else {
    await expect(page.getByRole("button", { name: "Remove Not visited filter" })).toBeVisible();
    await page.getByRole("button", { name: "Remove Not visited filter" }).click();
  }
  await expect(page.locator(".restaurant-row")).toHaveCount(3);

  await page.getByLabel("Search restaurants").fill("Silkroad");
  await page.waitForTimeout(220);
  await expect(page.locator("#searchClearButton")).toBeVisible();
  await page.locator("#searchClearButton").click();
  const search = page.getByLabel("Search restaurants");
  await expect(search).toHaveValue("");
  await expect(search).toBeFocused();
  if (isMobile) {
    await expect(page.locator("#dockAddButton")).toBeHidden();
    await search.blur();
    await expect(page.locator("#dockAddButton")).toBeVisible();
  }
  await expect(page.locator(".restaurant-row")).toHaveCount(3);

  await page.getByRole("button", { name: "Add restaurant" }).click();
  const dialog = page.getByRole("dialog", { name: "Add restaurant" });
  await expect(dialog.getByLabel("Restaurant name", {exact:true})).toHaveAttribute("placeholder", "Restaurant name");
  await dialog.getByLabel("Restaurant name", {exact:true}).fill("Untried Noodle Bar");
  await saveRestaurantPlace(dialog);
  await expect(dialog).toBeHidden();
  await expect(page.locator("#detailPanel")).toContainText("Untried Noodle Bar");
  if (await page.locator("body.mobile-detail-view").count()) {
    await page.getByRole("button", { name: "Back to places" }).click();
  }

  const untried = page.locator(".restaurant-row").filter({ hasText: "Untried Noodle Bar" });
  await expect(untried.locator(".restaurant-card-open")).toHaveAccessibleName(/Not visited/);
  await page.locator('#visitFilter [data-visit="want"]').click();
  await expect(page.locator(".restaurant-row")).toHaveCount(1);
  await untried.click();
  await clickDetailAction(page, "Mark as visited");
  await expect(page.locator("#detailPanel .detail-people-facepile")).toContainText("Visited by");
  const back = page.getByRole("button", { name: "Back to places" });
  if (await back.isVisible()) await back.click();
  await expect(page.locator(".restaurant-row").filter({ hasText: "Untried Noodle Bar" }).locator(".visit-status--been")).toBeVisible();
});

test("filters privately saved places", async ({ page }, testInfo) => {
  const isMobile = testInfo.project.name.includes("mobile");
  const wantGoChip = isMobile
    ? page.locator("#mobileDockSavedButton")
    : page.getByRole("button", { name: "Show saved places" });
  await expect(wantGoChip).toBeVisible();

  const silkroad = page.locator(".restaurant-row").filter({ hasText: "Silkroad" });
  await silkroad.click();
  await clickDetailAction(page, "Add to Saved");
  const back = page.getByRole("button", { name: "Back to places" });
  if (await back.isVisible()) await back.click();
  await expect(silkroad.locator(".card-media-bookmark")).toHaveAttribute("aria-pressed", "true");

  await wantGoChip.click();
  await expect(page.locator(".restaurant-row")).toHaveCount(1);
  await expect(silkroad).toBeVisible();
  await expect(page).toHaveURL(/wantgo=1/);
  await expect(page.locator('[data-playlist="all"] .playlist-chip-count')).toHaveText("1");
  if (!isMobile) {
    await expect(page.getByRole("button", { name: "Remove Saved filter" })).toBeVisible();
  }

  await page.locator('#visitFilter [data-visit="want"]').click();
  await expect(page.locator(".restaurant-row")).toHaveCount(0);

  await page.locator('#visitFilter [data-visit="all"]').click();
  await expect(page.locator(".restaurant-row")).toHaveCount(1);

  if (isMobile) {
    await page.locator("#mobileDockFeedButton").click();
  } else {
    await page.getByRole("button", { name: "Remove Saved filter" }).click();
  }
  await expect(page.locator(".restaurant-row")).toHaveCount(3);
  await expect(page).not.toHaveURL(/wantgo=/);
});

test("has no critical automated accessibility violations on the places surface", async ({ page }) => {
  await expect(page.locator("#ownerReleaseBar")).toBeHidden();
  const axeSource = await readFile("node_modules/axe-core/axe.min.js", "utf8");
  await page.addScriptTag({ content: axeSource });
  const results = await page.evaluate(async () =>
    window.axe.run(document, {
      resultTypes: ["violations"],
      rules: { "color-contrast": { enabled: true } }
    })
  );
  const blocking = results.violations.filter(
    (violation) => violation.impact === "critical" || violation.id === "color-contrast"
  );
  expect(blocking, blocking.map((item) => `${item.id}: ${item.help}`).join("\n")).toEqual([]);
});

test("keeps Settings reachable and touch controls large enough on mobile", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile-chromium", "Mobile navigation contract.");
  const addPlace = page.getByRole("button", { name: "Add restaurant" });
  const places = page.getByRole("button", { name: "Split", exact: true });
  await expect(addPlace).toBeVisible();
  await expect(addPlace).toContainText("Add");
  await expect(page.getByRole("button", { name: "Map", exact: true })).toHaveCount(0);
  await expect(addPlace.locator("svg.primary-nav-icon")).toHaveCount(1);
  await expect(addPlace.locator("svg.primary-nav-icon")).toHaveAttribute("aria-hidden", "true");
  const addPlaceBox = await addPlace.boundingBox();
  await expect(places).toHaveCount(0);
  await expect(page.locator('.primary-nav')).toBeHidden();
  expect(addPlaceBox?.width).toBeGreaterThanOrEqual(48);
  expect(addPlaceBox?.height).toBeGreaterThanOrEqual(48);
  expect(addPlaceBox.x + addPlaceBox.width).toBeLessThanOrEqual(page.viewportSize().width - 15);
  expect(page.viewportSize().height - addPlaceBox.y - addPlaceBox.height).toBeCloseTo(12, 0);
  await page.getByRole("button", { name: "Open account menu", exact: true }).click();
  const settings = page.getByRole("menuitem", { name: "Open settings", exact: true });
  await expect(settings).toBeVisible();
  const box = await settings.boundingBox();
  expect(box?.width).toBeGreaterThanOrEqual(44);
  expect(box?.height).toBeGreaterThanOrEqual(44);
  const listScrollContract = await page.locator(".restaurant-list").evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      overflowY: style.overflowY,
      overscrollBehaviorY: style.overscrollBehaviorY,
      isInnerScroller: element.scrollHeight > element.clientHeight
    };
  });
  expect(listScrollContract).toEqual({
    overflowY: "visible",
    overscrollBehaviorY: "auto",
    isInnerScroller: false
  });
  const mobileVisualContract = await page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll(".restaurant-row")).slice(0, 2);
    const list = document.querySelector(".restaurant-list");
    const playlistScroll = document.querySelector(".playlist-bar-scroll");
    return {
      listFill: list ? getComputedStyle(list).backgroundColor : "",
      rowSurfaces: rows.map((row) => ({
        fill: getComputedStyle(row).backgroundColor,
        depth: getComputedStyle(row).boxShadow,
        radius: getComputedStyle(row).borderRadius
      })),
      metadataPill: (() => {
        const pill = document.querySelector(".restaurant-row .meta-row .pill");
        return pill ? {
          fill: getComputedStyle(pill).backgroundColor,
          borderWidth: getComputedStyle(pill).borderWidth,
          radius: getComputedStyle(pill).borderRadius,
          minHeight: pill.getBoundingClientRect().height
        } : null;
      })(),
      rating: (() => {
        const rating = document.querySelector(".restaurant-row .rating-badge");
        return rating ? {
          fill: getComputedStyle(rating).backgroundColor,
          depth: getComputedStyle(rating).boxShadow,
          radius: getComputedStyle(rating).borderRadius
        } : null;
      })(),
      rowGap: rows.length === 2
        ? Math.round(rows[1].getBoundingClientRect().left - rows[0].getBoundingClientRect().right)
        : 0,
      playlistFadeBefore: playlistScroll ? getComputedStyle(playlistScroll, "::before").content : "",
      playlistFadeAfter: playlistScroll ? getComputedStyle(playlistScroll, "::after").content : ""
    };
  });
  expect(mobileVisualContract.listFill).toBe("rgba(0, 0, 0, 0)");
  for (const surface of mobileVisualContract.rowSurfaces) {
    expect(surface.depth === "none" || surface.depth.includes("inset") || surface.depth.includes("0.04")).toBe(true);
    expect(Number.parseFloat(surface.radius)).toBe(16);
    expect(surface.fill).not.toBe("rgba(0, 0, 0, 0)");
  }
  expect(Math.abs(mobileVisualContract.rowGap - 8)).toBeLessThanOrEqual(1);
  await expect(page.locator(".restaurant-row .restaurant-card-meta-line").first()).toBeVisible();
  expect(mobileVisualContract.rating).not.toBeNull();
  expect(mobileVisualContract.rating?.fill).toBe("rgba(0, 0, 0, 0)");
  expect(mobileVisualContract.rating?.depth).toBe("none");
  expect(Number.parseFloat(mobileVisualContract.rating?.radius ?? "0")).toBeLessThanOrEqual(1);
  expect(mobileVisualContract.playlistFadeBefore).toBe("none");
  expect(mobileVisualContract.playlistFadeAfter).toBe("none");
  const mediaBox = await page.locator(".restaurant-ticket-placeholder").first().boundingBox();
  const rowBox = await page.locator(".restaurant-row").first().boundingBox();
  // Places without a photo are full covers in the same grid.
  expect(mediaBox?.width).toBeCloseTo(rowBox.width, 0);
  expect(mediaBox?.height).toBeCloseTo(rowBox.height, 0);
  await settings.click();
  await expect(page.getByRole("heading", { name: "Settings & sync" })).toBeVisible();
});

test("keeps a long restaurant queue rendered in the mobile page flow", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile-chromium", "Mobile rendering contract.");
  await page.setViewportSize({ width: 320, height: 844 });
  await page.evaluate(() => {
    const restaurants = Array.from({ length: 29 }, (_, index) => ({
      id: `mobile-queue-${index}`,
      name: `Mobile place ${String(index + 1).padStart(2, "0")}`,
      location: `Area ${index % 5}`,
      cuisine: ["Egyptian", "Chinese", "Italian"][index % 3],
      price: ["$", "$$", "$$$"][index % 3],
      ratings: [],
      maps: "",
      notes: "",
      visited: [],
      playlists: index % 2 ? ["Try next"] : [],
      updatedAt: Date.now() - index,
      photos: [],
      dishes: []
    }));
    localStorage.setItem("plate-log-data-v1", JSON.stringify(restaurants));
  });
  await page.reload();

  const rows = page.locator(".restaurant-row");
  await expect(rows).toHaveCount(29);
  await expect(rows.first()).toBeVisible();
  const queueContract = await page.locator(".restaurant-list").evaluate((list) => {
    const restaurantRows = Array.from(list.querySelectorAll(".restaurant-row"));
    return {
      contentVisibility: restaurantRows.map((row) => getComputedStyle(row).contentVisibility),
      rowHeights: restaurantRows.map((row) => Math.round(row.getBoundingClientRect().height)),
      listHeight: Math.round(list.getBoundingClientRect().height),
      isInnerScroller: list.scrollHeight > list.clientHeight
    };
  });
  expect(new Set(queueContract.contentVisibility)).toEqual(new Set(["visible"]));
  expect(queueContract.rowHeights.every((height) => height >= 104)).toBe(true);
  expect(queueContract.listHeight).toBeGreaterThan(15 * 104);
  expect(queueContract.isInnerScroller).toBe(false);
});

test("uses a focused mobile detail view with visible and swipe back navigation", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile-chromium", "Mobile detail navigation contract.");
  await page.evaluate(() => {
    window.__foodlogViewTransitionCalls = 0;
    const original = document.startViewTransition?.bind(document);
    if (!original) return;
    document.startViewTransition = (...args) => {
      window.__foodlogViewTransitionCalls += 1;
      return original(...args);
    };
  });
  const initialClientWidth = await page.locator("html").evaluate((element) => element.clientWidth);
  await page.locator(".restaurant-row").first().evaluate((element) => {
    window.__foodlogStableRestaurantRow = element;
  });
  await page.locator(".restaurant-row").first().click();

  const back = page.getByRole("button", { name: "Back to places" });
  await expect(back).toBeVisible();
  await waitForMobileDetailSettle(page);
  await expect(page.locator('.top-rail')).toHaveAttribute('inert', '');
  expect((await page.locator('#detailPanel').boundingBox()).y).toBe(0);
  await page.screenshot({ path: testInfo.outputPath('restaurant-fullscreen.png'), animations: 'disabled' });
  await page.locator("#detailPanel").evaluate((element) => {
    window.__foodlogStableDetailNode = element.firstElementChild;
  });
  await expect.poll(() => page.locator(".list-panel").evaluate((element) => Number.parseFloat(getComputedStyle(element).opacity))).toBeLessThan(0.4);
  const scrimBox = await page.locator("#detailUnderlayScrim").boundingBox();
  expect(scrimBox?.y ?? 99).toBeLessThan(8);
  const backContract = await back.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      height: element.getBoundingClientRect().height,
      borderRadius: Number.parseFloat(style.borderRadius),
      borderStyle: style.borderTopStyle,
      background: style.backgroundColor
    };
  });
  expect(backContract.height).toBeGreaterThanOrEqual(44);
  expect(backContract.borderRadius).toBeGreaterThanOrEqual(8);
  expect(backContract.borderStyle).toBe("solid");
  expect(backContract.background).not.toBe("rgb(239, 239, 239)");
  await expect(page.locator("body")).toHaveClass(/mobile-detail-view/);
  await expect.poll(() => page.locator("html").evaluate((element) => element.clientWidth)).toBe(initialClientWidth);
  await expect(page.locator(".hero-panel")).toBeHidden();
  await expect(page.locator(".list-panel")).not.toHaveCSS("display", "none");
  await expect(page.getByRole("link", { name: "Open in Maps" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add dish" })).toBeVisible();
  await expect(page.locator("#detailPanel .detail-action-utility:visible")).toHaveCount(0);
  const more = page.getByRole("button", { name: "More", exact: true });
  await expect(more).toBeVisible();
  const moreBox = await more.boundingBox();
  expect(moreBox?.width).toBeGreaterThanOrEqual(44);
  expect(moreBox?.height).toBeGreaterThanOrEqual(44);
  await more.click();
  const actions = page.getByRole("dialog", { name: "Place actions" });
  await expect(actions).toBeVisible();
  await expect(actions.getByRole("button", { name: "Review this visit" })).toHaveCount(0);
  await expect(actions.getByRole("button", { name: "Share place" })).toBeVisible();
  await expect(actions.getByRole("button", { name: "Manage playlists" })).toHaveCount(0);
  await expect(actions.getByRole("button", { name: "Edit restaurant details" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(more).toBeFocused();

  await page.locator("#detailPanel").evaluate((element) => {
    const dispatch = (type, x, y) => element.dispatchEvent(new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      button: 0,
      clientX: x,
      clientY: y,
      isPrimary: true,
      pointerId: 23,
      pointerType: "touch"
    }));
    dispatch("pointerdown", 18, 260);
    dispatch("pointermove", 210, 264);
  });
  await expect.poll(() => page.locator("#detailPanel").evaluate((element) => element.style.transform)).toContain("translate3d");
  await expect.poll(() => page.locator(".list-panel").evaluate((element) => Number.parseFloat(getComputedStyle(element).opacity))).toBeGreaterThan(0.45);
  await page.locator("#detailPanel").evaluate((element) => {
    element.dispatchEvent(new PointerEvent("pointerup", {
      bubbles: true,
      cancelable: true,
      button: 0,
      clientX: 210,
      clientY: 264,
      isPrimary: true,
      pointerId: 23,
      pointerType: "touch"
    }));
  });

  await expect(page.locator(".list-layout")).not.toHaveClass(/mobile-detail-open/, { timeout: 1_000 });
  await expect(page).not.toHaveURL(/place=/);
  await expect(page.locator(".restaurant-row").first()).toBeVisible();
  expect(await page.locator(".restaurant-row").first().evaluate(
    (element) => element === window.__foodlogStableRestaurantRow
  )).toBe(true);
  expect(await page.evaluate(() => window.__foodlogViewTransitionCalls)).toBe(0);

  await page.locator(".restaurant-row").first().click();
  await expect(page.locator(".list-layout")).toHaveClass(/mobile-detail-open/);
  await waitForMobileDetailSettle(page);
  expect(await page.locator("#detailPanel").evaluate(
    (element) => element.firstElementChild === window.__foodlogStableDetailNode
  )).toBe(true);
  await page.locator("#detailPanel").evaluate((element) => {
    const dispatch = (type, x, y) => element.dispatchEvent(new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      button: 0,
      clientX: x,
      clientY: y,
      isPrimary: true,
      pointerId: 24,
      pointerType: "touch"
    }));
    dispatch("pointerdown", 180, 280);
    dispatch("pointermove", 186, 160);
    dispatch("pointerup", 186, 160);
  });
  await expect(page.locator(".list-layout")).toHaveClass(/mobile-detail-open/);
  await page.getByRole("button", { name: "Back to places" }).click();
  await expect(page.locator(".restaurant-row").first()).toBeVisible();
  expect(await page.evaluate(() => window.__foodlogViewTransitionCalls)).toBe(0);
});

test("renders stable ticket media and supports dark and reduced-motion modes", async ({ page }) => {
  await expect(page.locator(".restaurant-ticket-media").first()).toBeVisible();
  await chooseTheme(page, "Dark");
  await expect(page.locator("html")).toHaveClass(/dark-theme/);
  const darkPalette = await page.locator("html").evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      background: style.getPropertyValue("--bg").trim(),
      panel: style.getPropertyValue("--panel").trim(),
      accent: style.getPropertyValue("--accent").trim(),
      highlight: style.getPropertyValue("--highlight").trim()
    };
  });
  expect(darkPalette).toEqual({
    background: "#141513",
    panel: "#222524",
    accent: "#7cc4d2",
    highlight: "#7cc4d2"
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const duration = await page.locator(".restaurant-row").first().evaluate(
    (element) => getComputedStyle(element).transitionDuration
  );
  expect(["0s", "0.000001s", "1e-06s"]).toContain(duration);
});

test("renders representative 100, 500, and 1,000-place journals", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "Large dataset timing runs once on desktop.");
  for (const count of [100, 500, 1000]) {
    await page.evaluate((restaurantCount) => {
      const restaurants = Array.from({ length: restaurantCount }, (_, index) => ({
        id: `fixture-${restaurantCount}-${index}`,
        name: `Fixture place ${String(index + 1).padStart(4, "0")}`,
        location: `Area ${index % 12}`,
        cuisine: ["Egyptian", "Chinese", "Italian", "Korean"][index % 4],
        price: ["$", "$$", "$$$"][index % 3],
        ratings: [{ email: "fixture@example.com", name: "Fixture", rating: (index % 5) + 1 }],
        maps: "",
        notes: "Synthetic performance fixture",
        visited: [],
        playlists: index % 2 ? ["Try next"] : [],
        updatedAt: Date.now() - index,
        photos: [],
        dishes: [{
          id: `dish-${restaurantCount}-${index}`,
          name: "Fixture dish",
          ratings: [],
          likedBy: [],
          photo: "",
          photoPath: ""
        }]
      }));
      localStorage.setItem("plate-log-data-v1", JSON.stringify(restaurants));
    }, count);
    const startedAt = Date.now();
    await page.reload();
    await expect(page.locator(".restaurant-row")).toHaveCount(count, { timeout: 10_000 });
    expect(Date.now() - startedAt).toBeLessThan(10_000);
  }
});

test("returns from a mobile place with the browser back button", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile-chromium", "Browser back is the mobile navigation contract.");
  const selectedRow = page.locator(".restaurant-row").nth(1);
  const selectedId = await selectedRow.getAttribute("data-id");
  await selectedRow.evaluate((row) => {
    window.__foodlogBackTargetRow = row;
  });
  await selectedRow.click();
  await expect(page).toHaveURL(/place=/);
  await expect(page.locator(".list-layout")).toHaveClass(/mobile-detail-open/);
  await page.goBack();
  await expect(page.locator(".list-layout")).not.toHaveClass(/mobile-detail-open/);
  await expect(page).not.toHaveURL(/place=/);
  await expect(page.locator(".restaurant-row.active")).toHaveAttribute("data-id", selectedId);
  await expect(selectedRow).toBeFocused();
  expect(await selectedRow.evaluate((row) => window.__foodlogBackTargetRow === row)).toBe(true);
});

test("returns from Map to Places with the browser back button", async ({ page }, testInfo) => {
  if (testInfo.project.name === "mobile-chromium") {
    await page.goto("/?view=map");
  } else {
    await page.getByRole("button", { name: "Map", exact: true }).click();
  }
  await expect(page.locator("#mapPanel")).toBeVisible({ visible: testInfo.project.name !== "mobile-chromium" });
  await expect(page).toHaveURL(/view=map/);
  await page.goBack();
  await expect(page.locator("#listLayout")).toBeVisible();
  await expect(page.locator(".restaurant-row").first()).toBeVisible();
  await expect(page).not.toHaveURL(/view=/);
});

test('clears lookup text, keeps keyboard focus, and positions menus without moving the form', async ({page}) => {
  await page.setViewportSize({width:720,height:844});
  const back = page.getByRole('button',{name:'Back to places'});
  if (await back.isVisible()) await back.click();
  await page.getByRole('button',{name:'Add restaurant',exact:true}).click();
  const dialog = page.locator('#restaurantModal');
  await dialog.locator('#nameInput').fill('Clear Control Table');
  const location = dialog.locator('#locationSelect');
  await location.fill('Maddi');
  const clearLocation = dialog.getByRole('button',{name:'Clear location',exact:true});
  await clearLocation.scrollIntoViewIfNeeded();
  const before = await dialog.locator('#restaurantEditorBody').evaluate(el => el.scrollTop);
  await clearLocation.click();
  await expect(location).toHaveValue('');
  await expect(location).toBeFocused();
  await expect(dialog.getByRole('button',{name:'Clear location',exact:true})).toBeHidden();
  await expect(location).toHaveAttribute('aria-expanded','false');
  expect(await dialog.locator('#restaurantEditorBody').evaluate(el=>el.scrollTop)).toBe(before);
  await location.fill('Maddi');
  await location.press('Enter');
  await expect(location).toHaveValue('Maadi');
  await location.click();
  await location.press('Escape');
  await expect(location).toHaveAttribute('aria-expanded','false');
  await expect(dialog).toBeVisible();
  const cuisine = dialog.locator('#cuisineSelect');
  await cuisine.fill('Chinese');
  await dialog.getByRole('button',{name:'Clear cuisine',exact:true}).click();
  await expect(cuisine).toHaveValue('');
  await expect(cuisine).toBeFocused();
  await page.setViewportSize({width:720,height:480});
  await cuisine.fill('Chinese');
  await expect(dialog.locator('#cuisineOptions')).toHaveClass(/is-open/);
  await expect.poll(async () => {
    const b = await dialog.locator('#cuisineOptions').boundingBox();
    return b && b.y >= 0 && b.y + b.height <= 480;
  }).toBe(true);
  await page.emulateMedia({reducedMotion:'reduce'});
  await cuisine.press('Escape');
  await expect(dialog.locator('#cuisineOptions')).toBeHidden();
  await expect(cuisine).toBeFocused();
});

test('aligns More details and lets long lookup lists scroll on touch and keyboard', async ({page}) => {
  await useAnchoredChoices(page);
  await page.evaluate(() => {
    const locations = ['Location 1', 'Location 2', 'Location 3', 'Location 4', 'Location 5', 'Location 6', 'Location 7', 'Location 8'];
    const cuisines = ['Cuisine 1', 'Cuisine 2', 'Cuisine 3', 'Cuisine 4', 'Cuisine 5', 'Cuisine 6', 'Cuisine 7', 'Cuisine 8'];
    const restaurants = locations.map((location, index) => ({
      id: `lookup-${index + 1}`,
      name: `Lookup place ${index + 1}`,
      location,
      cuisine: cuisines[index],
      visited: [],
      ratings: [],
      dishes: [],
      photos: [],
      playlists: []
    }));
    localStorage.setItem('plate-log-data-v1', JSON.stringify(restaurants));
  });
  await page.reload();
  await page.getByRole('button', {name:'Add restaurant', exact:true}).click();
  const dialog = page.locator('#restaurantModal');

  const moreAlignment = await dialog.evaluate(() => {
    const section = document.querySelector('#restaurantMoreDetails').getBoundingClientRect();
    const label = document.querySelector('#restaurantMoreDetails > button strong').getBoundingClientRect();
    const icon = document.querySelector('#restaurantMoreDetails > button .disclosure-icon').getBoundingClientRect();
    return {
      labelInset: label.left - section.left,
      iconInset: section.right - icon.right
    };
  });
  expect(moreAlignment.labelInset).toBeGreaterThanOrEqual(15);
  expect(moreAlignment.labelInset).toBeLessThanOrEqual(19);
  expect(moreAlignment.iconInset).toBeGreaterThanOrEqual(15);
  expect(moreAlignment.iconInset).toBeLessThanOrEqual(19);

  const location = dialog.locator('#locationSelect');
  await location.click();
  const locationList = dialog.locator('#locationOptions');
  await expect(locationList.getByRole('option')).toHaveCount(8);
  const listGeometry = await locationList.evaluate((list) => ({
    clientHeight: list.clientHeight,
    scrollHeight: list.scrollHeight,
    touchScrollAllowed: list.dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true,
      cancelable: true,
      pointerType: 'touch'
    }))
  }));
  expect(listGeometry.scrollHeight).toBeGreaterThan(listGeometry.clientHeight);
  expect(listGeometry.touchScrollAllowed).toBe(true);

  for (let index = 1; index < 8; index += 1) await location.press('ArrowDown');
  await expect(location).toHaveAttribute('aria-activedescendant', 'locationSelect-lookup-option-7');
  expect(await locationList.evaluate((list) => list.scrollTop)).toBeGreaterThan(0);
  await location.press('Enter');
  await expect(location).toHaveValue('Location 8');

  const cuisine = dialog.locator('#cuisineSelect');
  await cuisine.click();
  const cuisineList = dialog.locator('#cuisineOptions');
  await expect(cuisineList.getByRole('option')).toHaveCount(28);
  await cuisineList.evaluate((list) => { list.scrollTop = list.scrollHeight; });
  await dialog.getByRole('option', {name:/Cuisine 8 Existing/}).click();
  await expect(cuisine).toHaveValue('Cuisine 8');
});

test("a stalled map stylesheet offers retry and leaves Split usable", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "Map is desktop only.");
  await page.clock.install();
  let requests = 0;
  let release;
  const stalled = new Promise(resolve => { release = resolve; });
  await page.route("https://unpkg.com/leaflet@*/**", async route => {
    if (++requests === 1) await stalled;
    await route.abort();
  });
  try {
    await page.getByRole("button", { name: "Map", exact: true }).click();
    const map = page.locator("#restaurantMap");
    await expect.poll(() => requests).toBe(1);
    await expect(map).toHaveAttribute("aria-busy", "true");
    await page.clock.fastForward(8100);
    await expect(map).toHaveAttribute("aria-busy", "false");
    await expect(page.locator("[data-leaflet-asset]")).toHaveCount(0);
    await page.getByRole("button", { name: "Retry map" }).click();
    await expect.poll(() => requests).toBe(2);
    await expect(page.locator("#retryMapButton")).toBeVisible();
    await page.getByRole("button", { name: "Split", exact: true }).click();
    await expect(page.locator("#listLayout")).toBeVisible();
  } finally {
    release();
  }
});
