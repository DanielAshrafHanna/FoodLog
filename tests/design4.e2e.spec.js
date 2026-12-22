import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const photograph = await readFile(new URL('./fixtures/photography/salad-anna-pelzer.jpg', import.meta.url));
const photo = 'http://127.0.0.1:4173/fixture-salad.jpg';
const pic = id => ({ id, photo, thumb: `${photo}?small=1`, contributorName: 'Anna Pelzer' });
const note = (rating, notes) => [{ email: 'friend@example.com', name: 'Sample Friend', rating, notes }];
const place = (id, name, extra) => ({ id, name, location: 'Maadi', cuisine: 'Vegetarian', price: '$$', playlists: ['Weekend'], visited: ['Friend'], photos: [pic(`${id}-photo`)], ratings: [], dishes: [], ...extra });
const places = [
  place('lead', 'The Garden Table', { updatedAt: 9, ratings: note(4.5, 'A calm setting for lunch.'), dishes: [
    { id: 'd1', name: 'Garden bowl', photos: [pic('d1p')], ratings: note(4.5, 'Bright dressing.'), likedBy: [] },
    { id: 'd2', name: 'Soup', photos: [], ratings: [], likedBy: [] }
  ] }),
  place('tile-a', 'Corner Grill', { updatedAt: 8, ratings: note(3.5, 'Good for a quick bite.') }),
  place('tile-b', 'The Long Named Dining Room and Weekend Kitchen', { updatedAt: 7 }),
  place('row', 'Next Kitchen', { updatedAt: 6, photos: [], visited: [] })
];

async function boot(page, theme = 'light') {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname !== '127.0.0.1') return route.abort();
    if (url.pathname === '/fixture-salad.jpg') return route.fulfill({ contentType: 'image/jpeg', body: photograph });
    if (url.pathname === '/config.js') return route.fulfill({ contentType: 'text/javascript', body: 'window.PLATE_LOG_CONFIG={};' });
    return route.continue();
  });
  await page.addInitScript(({ places, theme }) => {
    if (sessionStorage.getItem('booted')) return;
    sessionStorage.setItem('booted', '1');
    localStorage.setItem('plate-log-data-v1', JSON.stringify(places));
    localStorage.setItem('plate-log-theme', theme);
    localStorage.setItem('foodlog-detail-swipe-hint-seen-v1', '1');
  }, { places, theme });
  await page.goto('/');
  await expect(page.locator('.restaurant-row[data-id]')).toHaveCount(places.length);
}
const row = (page, id) => page.locator(`.restaurant-row[data-id="${id}"]`);

for (const theme of ['light', 'dark']) test(`${theme} feed leads with one photo, pairs the rest, and stays readable from 320px`, async ({ page }, info) => {
  await boot(page, theme);
  const widths = info.project.name.includes('mobile') ? [320, 390, 768] : [1024, 1440];
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });
  for (const width of widths) {
    await page.setViewportSize({ width, height: 844 });
    const box = async id => row(page, id).boundingBox();
    const [lead, a, b] = await Promise.all(['lead', 'tile-a', 'tile-b'].map(box));
    expect(lead.width).toBeGreaterThan(a.width * 1.8);
    if (width <= 980) {
      expect(lead.width).toBe(width);
      expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    // Overlaid text stays inside its own card.
    expect(await page.locator('.restaurant-row').evaluateAll(rows => rows.map(card => {
      const outer = card.getBoundingClientRect(), text = card.querySelector('.restaurant-main').getBoundingClientRect();
      return { id: card.dataset.id, above: Math.round(outer.top - text.top), below: Math.round(text.bottom - outer.bottom) };
    }).filter(({ above, below }) => above > 1 || below > 1))).toEqual([]);
    const violations = await page.evaluate(async () => (await axe.run(document.querySelector('#mainContent'), {
      runOnly: { type: 'rule', values: ['color-contrast', 'button-name', 'nested-interactive'] }
    })).violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) })));
    expect(violations).toEqual([]);
  }
  await expect(row(page, 'lead').locator('.card-quote')).toContainText('A calm setting for lunch.');
});

test('a place opens on content: dishes with a quote, or reviews when no dish exists', async ({ page }) => {
  await boot(page);
  const detail = page.locator('#detailPanel');
  const close = async () => {
    const back = page.getByRole('button', { name: /Back to places|Close place details/ });
    await back.filter({ visible: true }).click();
    await expect(page.locator('html')).not.toHaveClass(/is-detail-closing|desktop-grid-detail-open/);
    await page.waitForTimeout(350);
  };
  await row(page, 'lead').click();
  await expect(detail.locator('#detail-tab-dishes')).toHaveAttribute('aria-selected', 'true');
  await expect(detail.locator('.detail-quote')).toContainText('A calm setting for lunch.');
  await detail.locator('.detail-quote').click();
  await expect(detail.locator('#detail-tab-reviews')).toHaveAttribute('aria-selected', 'true');
  await close();

  await row(page, 'tile-a').click();
  await expect(detail.locator('#detail-tab-reviews')).toHaveAttribute('aria-selected', 'true');
  await expect(detail.locator('.detail-quote')).toHaveCount(0);
  await expect(detail.locator('#restaurantReviewsBody')).toContainText('Good for a quick bite.');
  // An explicit choice is kept.
  await detail.locator('#detail-tab-dishes').click();
  await close();
  await row(page, 'tile-a').click();
  await expect(detail.locator('#detail-tab-dishes')).toHaveAttribute('aria-selected', 'true');
  await close();

  await row(page, 'row').click();
  await expect(detail.locator('#detail-tab-dishes')).toHaveAttribute('aria-selected', 'true');
});

test('places without a photo stay in the grid, keep one color, and never widen the page', async ({ page }, info) => {
  await boot(page);
  const cover = row(page, 'row');
  const tone = await cover.getAttribute('data-cover');
  const color = await cover.evaluate(el => getComputedStyle(el).backgroundColor);
  await expect(cover).not.toHaveAttribute('data-layout', 'row');
  await expect(cover.getByRole('button', { name: 'Add photo for Next Kitchen' })).toBeVisible();
  if (info.project.name.includes('mobile')) {
    await page.locator('#visitFilter [data-visit="been"]').click();
    await expect(cover).toHaveCount(0);
    // New cards animate in; the page must not grow sideways while they do.
    expect(await page.evaluate(async () => {
      document.querySelector('#visitFilter [data-visit="all"]').click();
      let widest = 0;
      for (let frame = 0; frame < 20; frame += 1) {
        widest = Math.max(widest, document.documentElement.scrollWidth - innerWidth);
        await new Promise(requestAnimationFrame);
      }
      return widest;
    })).toBeLessThanOrEqual(0);
  }
  await cover.locator('.restaurant-card-open').click({ position: { x: 90, y: 100 } });
  const hero = page.locator('#detailPanel .detail-hero');
  await expect(hero).toHaveAttribute('data-cover', tone);
  expect(await hero.evaluate(el => getComputedStyle(el).backgroundColor)).toBe(color);
});

test('search makes results uniform and clearing it restores the mixed feed', async ({ page }) => {
  await boot(page);
  await page.locator('#searchInput').fill('garden');
  await expect(page.locator('.restaurant-row')).toHaveCount(1);
  await expect(row(page, 'lead')).toHaveAttribute('data-layout', 'wide');
  await page.locator('#searchClearButton').click();
  await expect(row(page, 'lead')).toHaveAttribute('data-layout', 'lead');
  await expect(row(page, 'tile-a')).toHaveAttribute('data-layout', 'tile');
});
