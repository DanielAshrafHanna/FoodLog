import { test, expect } from '@playwright/test';

// Invented device-only collection; every external request is blocked.
const fixture = [
  { id: 'menu-a', name: 'Fixture Noodle Bar', location: 'Maadi', cuisine: 'Chinese', price: '$$', playlists: ['Asian'], visited: ['Fixture author'], ratings: [{ email: 'a', name: 'A', rating: 4.5, updatedAt: 3 }], photos: [], dishes: [], updatedAt: 30 },
  { id: 'menu-b', name: 'Fixture Grill', location: 'Zamalek', cuisine: 'Lebanese', price: '$$$', playlists: [], visited: [], ratings: [], photos: [], dishes: [], updatedAt: 20 },
  { id: 'menu-c', name: 'Fixture Dumplings', location: 'Maadi', cuisine: 'Chinese', price: '$', playlists: ['Asian'], visited: ['Fixture author'], ratings: [{ email: 'a', name: 'A', rating: 3, updatedAt: 2 }], photos: [], dishes: [], updatedAt: 10 }
];

async function boot(page, { theme, extraAreas = 0 } = {}) {
  const data = [...fixture, ...Array.from({ length: extraAreas }, (_, index) => ({
    ...fixture[0], id: `menu-extra-${index}`, location: `Fixture area ${index}`
  }))];
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  await page.goto('/');
  await page.evaluate(({ data, theme }) => {
    localStorage.clear(); sessionStorage.clear();
    localStorage.setItem('plate-log-data-v1', JSON.stringify(data));
    localStorage.setItem('foodlog-detail-swipe-hint-seen-v1', '1');
    if (theme) localStorage.setItem('plate-log-theme', theme);
  }, { data, theme });
  await page.reload();
  await expect(page.locator('.restaurant-row')).toHaveCount(data.length);
}

async function axeViolations(page, selector) {
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });
  return page.locator(selector).evaluate(async element => {
    // Audit the settled colors after a menu opens or changes theme.
    await Promise.allSettled(element.getAnimations({ subtree: true }).map(animation => animation.finished));
    return (await window.axe.run(element, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] }
    })).violations.map(v => ({ id: v.id, targets: v.nodes.map(n => n.target) }));
  });
}

test('inline filter chips drive the existing filters, URL-safe prefs and removable chips', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name.includes('mobile'), 'Phone filters live in the search-bar Filters sheet and inline Sort control.');
  await boot(page);
  const area = page.locator('[data-filter-chip="location"]');
  await expect(area).toHaveAttribute('aria-label', 'Area: All locations');
  await area.click();
  const menu = page.locator('#filterChoiceMenu');
  await expect(menu).toBeVisible();
  await expect(area).toHaveAttribute('aria-expanded', 'true');
  await expect(menu.getByRole('menuitemradio', { name: 'All locations' })).toHaveAttribute('aria-checked', 'true');
  expect(await axeViolations(page, '#filterChoiceMenu')).toEqual([]);
  await menu.getByRole('menuitemradio', { name: 'Maadi' }).click();
  await expect(menu).toBeHidden();
  await expect(page.locator('.restaurant-row')).toHaveCount(2);
  await expect(page.locator('#playlistFilterHint')).toHaveText('2 of 3 places');
  await expect(page.locator('#applyFiltersButton')).toHaveText('Show 2 places');
  await expect(area).toHaveText('Maadi');
  await expect(area).toHaveClass(/is-set/);
  await expect(page.locator('#locationFilter')).toHaveValue('Maadi');
  await expect(page.getByRole('button', { name: 'Remove location filter Maadi', exact: true })).toBeVisible();

  const sort = page.locator('[data-filter-chip="sort"]');
  await sort.click();
  await menu.getByRole('menuitemradio', { name: 'Top rated' }).click();
  await expect(sort).toHaveText('Top rated');
  await expect(page.locator('.restaurant-row').first()).toHaveAttribute('data-id', 'menu-a');

  await page.reload();
  await expect(page.locator('[data-filter-chip="location"]')).toHaveText('Maadi');
  await expect(page.locator('[data-filter-chip="sort"]')).toHaveText('Top rated');

  await page.getByRole('button', { name: 'Remove location filter Maadi', exact: true }).click();
  await expect(page.locator('[data-filter-chip="location"]')).toHaveText('Area');
  await expect(page.locator('.restaurant-row')).toHaveCount(3);
  // The full Filters sheet stays available and shares the same values.
  await page.getByRole('button', { name: 'Open filters', exact: true }).click();
  await expect(page.locator('#sortFilter')).toHaveValue('rating');
});

test('quick filters show an edge cue only where more choices are offscreen', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name.includes('mobile'), 'Phone filters live in the search-bar Filters sheet.');
  await page.setViewportSize({ width: 1000, height: 740 });
  await boot(page);
  const rail = page.locator('#filterBar');
  await expect(rail).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(rail).not.toHaveAttribute('data-overflow-start');
  await expect(rail).not.toHaveAttribute('data-overflow-end');
  await expect(rail).toHaveCSS('mask-image', 'none');
});

test('the narrow Filters footer stacks equal-sized actions without squeezing the fields', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await boot(page);
  await page.getByRole('button', { name: 'Open filters', exact: true }).click();
  const [reset, apply] = await page.locator('#filterSheet .sheet-footer > button').evaluateAll(buttons =>
    buttons.map(button => button.getBoundingClientRect().toJSON())
  );
  expect(reset.height).toBeGreaterThanOrEqual(48);
  expect(apply.height).toBeCloseTo(reset.height, 0);
  expect(apply.width).toBeCloseTo(reset.width, 0);
  expect(apply.y - reset.y - reset.height).toBeCloseTo(12, 0);
});

test('filter menus support keyboard open, arrows, Escape focus return and search for long lists', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name.includes('mobile'), 'Desktop inline filter bar keyboard contract.');
  await boot(page, { extraAreas: 9 });
  const cuisine = page.locator('[data-filter-chip="cuisine"]');
  await cuisine.focus();
  await page.keyboard.press('ArrowDown');
  const menu = page.locator('#filterChoiceMenu');
  await expect(menu.getByRole('menuitemradio', { name: 'All cuisines' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menu.getByRole('menuitemradio').nth(1)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(cuisine).toBeFocused();
  await expect(page.locator('[data-choice-search-field]')).toBeHidden();
  for (const box of [await cuisine.boundingBox()]) expect(box.height).toBeGreaterThanOrEqual(40);

  const rating = page.locator('[data-filter-chip="rating"]');
  await rating.focus();
  await page.keyboard.press('ArrowDown');
  await expect(menu.getByRole('menuitemradio', { name: 'Any rating' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(rating).toBeFocused();

  const area = page.locator('[data-filter-chip="location"]');
  await area.focus();
  await page.keyboard.press('Enter');
  const search = menu.getByRole('searchbox', { name: 'Search area' });
  await expect(menu.getByRole('menuitemradio', { name: 'All locations' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(search).toBeFocused();
  await page.keyboard.type('Fixture area');
  await page.keyboard.press('Home');
  await page.keyboard.press('End');
  await expect(search).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menu.getByRole('menuitemradio', { name: 'Fixture area 0', exact: true })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(search).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(menu.getByRole('menuitemradio', { name: 'Fixture area 0', exact: true })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await search.fill('Nothing matches this');
  await expect(menu.getByRole('status')).toHaveText('No matches. Try another search.');
  await expect(menu.getByRole('menuitemradio')).toHaveCount(0);
  await search.fill('Maadi');
  await expect(menu.getByRole('status')).toBeHidden();
  await search.press('Enter');
  await expect(area).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(menu.getByRole('menuitemradio', { name: 'Maadi' })).toBeFocused();
});

test('theme is a Light / Dark / Auto choice that keeps the existing storage key', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await boot(page, { theme: 'light' });
  await expect(page.locator('html')).not.toHaveClass(/dark-theme/);
  await page.getByRole('button', { name: 'Open account menu', exact: true }).click();
  const menu = page.getByRole('menu', { name: 'Account and app settings' });
  await expect(menu.getByRole('menuitemradio', { name: 'Light', exact: true })).toHaveAttribute('aria-checked', 'true');
  await menu.getByRole('menuitemradio', { name: 'Dark', exact: true }).click();
  await expect(page.locator('html')).toHaveClass(/dark-theme/);
  expect(await page.evaluate(() => localStorage.getItem('plate-log-theme'))).toBe('dark');
  expect(await axeViolations(page, '#accountMenu')).toEqual([]);
  await menu.getByRole('menuitemradio', { name: 'Auto (match device)', exact: true }).click();
  expect(await page.evaluate(() => localStorage.getItem('plate-log-theme'))).toBeNull();
  await expect(page.locator('html')).toHaveClass(/dark-theme/);
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).not.toHaveClass(/dark-theme/);
  expect(await axeViolations(page, '#accountMenu')).toEqual([]);
  await page.reload();
  await expect(page.locator('html')).not.toHaveClass(/dark-theme/);
});

test('place menus open beside their trigger at every width and keep their actions', async ({ page }, testInfo) => {
  await boot(page);
  await page.locator('.restaurant-row').first().click();
  const more = page.locator('#detailPanel').getByRole('button', { name: 'More', exact: true });
  await more.click();
  const menu = page.getByRole('dialog', { name: 'Place actions' });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('button', { name: 'Share place' })).toBeVisible();
  await expect(menu.getByRole('button', { name: 'Edit restaurant details' })).toBeVisible();
  const trigger = await more.boundingBox();
  const box = await menu.boundingBox();
  const viewport = page.viewportSize();
  expect(box.x).toBeGreaterThanOrEqual(11);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width - 11);
  expect(box.y >= trigger.y + trigger.height - 1 || box.y + box.height <= trigger.y + 1).toBe(true);
  expect(box.width).toBeLessThanOrEqual(301);
  expect(await axeViolations(page, '#placeActionSheet')).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(more).toBeFocused();

  await more.press('Enter');
  await expect(menu).toBeVisible();
  await page.evaluate(() => {
    document.querySelector('#closePlaceActionSheet').click();
    document.querySelector('#detailPanel [data-action="open-place-actions"]').click();
  });
  await expect(menu.locator(':focus')).toHaveCount(1);
  await menu.getByRole('button', { name: 'Edit restaurant details' }).click();
  const editor = page.locator('#restaurantModal');
  await expect(editor).toBeVisible();
  await expect(editor.locator(':focus')).toHaveCount(1);
  await editor.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(editor).toBeHidden();

  if (!testInfo.project.name.includes('mobile')) return;
  await page.getByRole('button', { name: 'Back to places', exact: true }).click();
  await expect(page.locator('body')).not.toHaveClass(/mobile-detail-view/);
  await page.waitForTimeout(400);
  await page.locator('[data-visit="want"]').click();
  await expect(page.locator('.restaurant-row')).toHaveCount(1);
  const row = page.locator('.restaurant-row').first();
  const rowBox = await row.boundingBox();
  await page.mouse.move(rowBox.x + rowBox.width / 2, rowBox.y + rowBox.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(700);
  await page.mouse.up();
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('button', { name: 'Add to Saved', exact: true })).toBeVisible();
  await expect(menu.getByRole('button', { name: 'Mark as visited', exact: true })).toBeVisible();
  const rowMenu = await menu.boundingBox();
  expect(Number.isFinite(rowMenu.x)).toBe(true);
  expect(rowMenu.y).toBeGreaterThanOrEqual(11);
  expect(rowMenu.y + rowMenu.height).toBeLessThanOrEqual(page.viewportSize().height - 11);
});

test('an open place menu stays usable as the visible viewport changes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 850 });
  await boot(page);
  await page.locator('.restaurant-row').first().click();
  await page.locator('#detailPanel').getByRole('button', { name: 'More', exact: true }).click();
  const menu = page.getByRole('dialog', { name: 'Place actions' });
  const fitsVisibleViewport = () => menu.evaluate(el => {
    const { left, right, top, bottom } = el.getBoundingClientRect();
    const view = window.visualViewport;
    return left >= view.offsetLeft + 11 && right <= view.offsetLeft + view.width - 11
      && top >= view.offsetTop + 11 && bottom <= view.offsetTop + view.height - 11;
  });
  await expect.poll(fitsVisibleViewport).toBe(true);
  for (const size of [{ width: 390, height: 490 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(size);
    await expect.poll(fitsVisibleViewport).toBe(true);
  }
  await page.evaluate(() => {
    Object.defineProperties(visualViewport, {
      height: { configurable: true, get: () => 210 },
      offsetTop: { configurable: true, get: () => 36 }
    });
    visualViewport.dispatchEvent(new Event('resize'));
  });
  await expect.poll(fitsVisibleViewport).toBe(true);
  await menu.getByRole('button', { name: 'Close place actions' }).click();
  await expect(menu).toBeHidden();
});

test('prices and scores use proportional numerals and guests never see editor to-dos', async ({ page }) => {
  await boot(page);
  const price = page.locator('.restaurant-row .pill.price .pill-label').first();
  await expect(price).toContainText('450–1,200');
  expect(await price.evaluate(el => getComputedStyle(el).fontVariantNumeric)).not.toContain('tabular');
  await expect(page.locator('html')).toHaveClass(/can-edit-journal/);
  await expect(page.locator('.restaurant-row .rating-badge--none')).toHaveCount(1);
  await expect(page.locator('.restaurant-row .rating-badge--none')).toBeHidden();
});
