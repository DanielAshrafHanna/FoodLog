import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const places = Array.from({ length: 24 }, (_, i) => ({
  id: `nav-place-${i}`, name: `Table ${String(i + 1).padStart(2, '0')}`,
  location: 'Maadi', cuisine: 'Egyptian', visited: [], playlists: [],
  photos: [], ratings: [], dishes: [], updatedAt: 24 - i
}));

test.beforeEach(async ({ page }) => {
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  await page.goto('/');
  await page.evaluate(data => {
    localStorage.clear(); sessionStorage.clear();
    localStorage.setItem('plate-log-data-v1', JSON.stringify(data));
  }, places);
  await page.goto("/");
});

test('phone creation stays direct, clears overlays and typing, and preserves drafts and return focus', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const add = page.getByRole('button', { name: 'Add restaurant', exact: true });
  await expect(add).toBeVisible();
  await expect(page.getByRole('button', { name: 'Places', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Split', exact: true })).toHaveCount(0);
  await add.click();
  await expect(page.getByRole('dialog', { name: 'Add restaurant', exact: true })).toBeVisible();
  await expect(page.locator('#dockAddButton')).toBeHidden();
  await page.locator('#nameInput').fill('Draft restaurant');
  await page.locator('#closeRestaurantModal').click();
  await expect(add).toBeVisible(); await expect(add).toBeFocused();
  await add.click(); await expect(page.locator('#nameInput')).toHaveValue('Draft restaurant');
  await page.locator('#closeRestaurantModal').click();
  await page.locator('#searchInput').focus(); await expect(page.locator('#dockAddButton')).toBeHidden();
  await page.locator('#searchInput').blur(); await expect(add).toBeVisible();
  await page.getByRole('button', { name: 'Open account menu', exact: true }).click();
  await expect(page.locator('#dockAddButton')).toBeHidden();
  await page.keyboard.press('Escape'); await expect(add).toBeVisible();
});

test('phone return preserves filters, list position, focus and records while keeping the final row clear', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('body')).toHaveClass(/has-mobile-create/);
  await page.locator('#searchInput').fill('Table'); await page.locator('#searchInput').blur();
  await expect(page.locator('#searchClearButton')).toBeVisible();
  await expect(page.locator('.restaurant-row mark').first()).toHaveText('Table');
  const before = await page.evaluate(() => localStorage.getItem('plate-log-data-v1'));
  const last = page.locator('.restaurant-row').last(); await last.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
  await expect(page.locator('#dockAddButton')).toBeVisible();
  const rowBox = await last.boundingBox(); const addBox = await page.locator('#dockAddButton').boundingBox();
  expect(rowBox.y + rowBox.height).toBeLessThanOrEqual(addBox.y);
  const scrollBefore = await page.evaluate(() => window.scrollY);
  await last.click(); await expect(page.locator('body')).toHaveClass(/mobile-detail-view/);
  await expect(page.locator('#dockAddButton')).toBeHidden();
  expect(await page.evaluate(() => window.scrollY)).toBeCloseTo(scrollBefore, 0);
  await page.getByRole('button', { name: 'Back to places', exact: true }).click();
  await expect(last).toBeFocused(); await expect(page.locator('#dockAddButton')).toBeVisible();
  await expect(page.locator('#searchInput')).toHaveValue('Table');
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeCloseTo(scrollBefore, 0);
  expect(await page.evaluate(() => localStorage.getItem('plate-log-data-v1'))).toBe(before);

  await last.click();
  await expect(page.locator('body')).toHaveClass(/mobile-detail-view/);
  await page.keyboard.press('/');
  await expect(page.locator('body')).not.toHaveClass(/mobile-detail-view/);
  await expect(page.locator('#searchInput')).toBeFocused();
  await expect(page.locator('#searchInput')).toHaveValue('Table');
});

test('Map preference remains usable across phone and desktop sizes and deep links', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole('button', { name: 'Map', exact: true }).click();
  await expect(page.locator('#mapPanel')).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('#mapPanel')).toBeHidden(); await expect(page.locator('#listLayout')).toBeVisible();
  await expect(page.locator('.restaurant-row')).toHaveCount(24);
  await expect(page.getByRole('button', { name: 'Add restaurant', exact: true })).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.locator('#mapPanel')).toBeVisible();
  await page.getByRole('button', { name: 'Split', exact: true }).click();
  await expect(page.locator('#listLayout')).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?view=map&place=nav-place-3');
  await expect(page.locator('#detailPanel')).toBeVisible();
  await page.getByRole('button', { name: 'Back to places', exact: true }).click();
  await expect(page.locator('#listLayout')).toBeVisible(); await expect(page.locator('#mapPanel')).toBeHidden();
});

test('compact creation action fits 320px in both themes with readable contrast', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await expect(page.locator('#dockAddButton')).toBeVisible();
  const axe = await readFile('node_modules/axe-core/axe.min.js', 'utf8'); await page.addScriptTag({ content: axe });
  for (const dark of [false, true]) {
    await page.evaluate(dark => {
      document.documentElement.classList.toggle('dark-theme', dark);
      document.body.classList.toggle('dark-theme', dark);
    }, dark);
    const box = await page.locator('#dockAddButton').boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(48); expect(box.x).toBeGreaterThanOrEqual(16);
    expect(box.x + box.width).toBeLessThanOrEqual(304); expect(box.y + box.height).toBeLessThanOrEqual(730);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    await page.evaluate(async () => Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => {}))));
    const failures = await page.evaluate(async () => (await axe.run(document.querySelector('#dockAddButton'))).violations.filter(v => ['serious', 'critical'].includes(v.impact)).map(v => v.id));
    expect(failures).toEqual([]);
  }
});

test('recent searches only remember opened matches and can be forgotten', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  const search = page.locator('#searchInput');
  await search.fill('Table 12');
  await expect(page.locator('.restaurant-row')).toHaveCount(1);
  await page.locator('.restaurant-card-open').click();
  await page.getByRole('button',{name:'Back to places'}).click();
  await page.locator('#searchClearButton').click();
  await search.blur();
  await search.focus();
  const recent = page.locator('#recentSearches');
  await recent.getByRole('button',{name:'Table 12'}).click();
  await expect(search).toHaveValue('Table 12');
  await expect(page.locator('.restaurant-row')).toHaveCount(1);
  await page.locator('#searchClearButton').click();
  await search.blur();
  await search.focus();
  await recent.getByRole('button',{name:'Clear',exact:true}).click();
  await search.blur();
  await search.focus();
  await expect(recent).toBeHidden();
});

test('scrolling back reveals phone controls without moving the cards', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  const header = page.locator('.list-header');
  await page.evaluate(() => scrollTo(0,1200));
  await expect(header).not.toBeInViewport();
  const before = await page.locator('.restaurant-row').first().evaluate(n=>n.getBoundingClientRect().top+scrollY);
  await page.mouse.move(190,370);
  await page.mouse.wheel(0,-240);
  await expect(header).toBeInViewport();
  expect(await page.locator('.restaurant-row').first().evaluate(n=>n.getBoundingClientRect().top+scrollY)).toBeCloseTo(before);
  // Inertial upward coast (>600ms after the initial input) must keep controls revealed instead of vanishing mid-scroll.
  await page.waitForTimeout(620);
  await page.evaluate(() => window.scrollBy(0, -80));
  await expect(header).toHaveClass(/is-returning/);
  await expect(header).toBeInViewport();
  await page.mouse.wheel(0,220);
  await expect(header).not.toBeInViewport();
});

test('mobile cover transition starts in sync with drawer slide and cancels cleanly on Back', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  await page.evaluate((src) => {
    const data = JSON.parse(localStorage.getItem('plate-log-data-v1') || '[]');
    data[0].photo = src;
    data[0].photos = [{ id: 'p-1', photo: src, thumb: src }];
    data[0].coverPhotoId = 'p-1';
    localStorage.setItem('plate-log-data-v1', JSON.stringify(data));
  }, png);
  await page.goto('/');
  await expect(page.locator('.restaurant-row .restaurant-ticket-media img').first()).toBeVisible();

  // Verify opening-cover never starts while #detailPanel is still parked in is-swipe-dragging.
  const syncCheck = await page.evaluate(() => new Promise(resolve => {
    let sawCover = false;
    let coverSyncedWithSlide = false;
    const observer = new MutationObserver(() => {
      const cover = document.querySelector('.opening-cover');
      if (cover && !sawCover) {
        sawCover = true;
        const dp = document.querySelector('#detailPanel');
        coverSyncedWithSlide = dp.classList.contains('is-swipe-settling') && !dp.classList.contains('is-swipe-dragging');
      }
    });
    observer.observe(document.body, { childList: true });
    document.querySelector('.restaurant-row .restaurant-card-open').click();
    setTimeout(() => {
      observer.disconnect();
      resolve({ sawCover, coverSyncedWithSlide });
    }, 260);
  }));
  expect(syncCheck.sawCover).toBe(true);
  expect(syncCheck.coverSyncedWithSlide).toBe(true);

  // Interrupting mid-flight via Back must remove any floating .opening-cover immediately.
  await page.getByRole('button', { name: 'Back to places', exact: true }).click();
  await expect(page.locator('body')).not.toHaveClass(/mobile-detail-view/);
  await expect(page.locator('.opening-cover')).toHaveCount(0);
});

test('View feed restores the previous position, but changed filters start at the first result', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  const saved = page.locator('#mobileDockSavedButton');
  const feed = page.locator('#mobileDockFeedButton');
  const y = () => page.evaluate(() => scrollY);
  await page.evaluate(() => scrollTo(0, 520));
  await expect.poll(y).toBe(520);
  await saved.click();
  await page.getByRole('button', { name: 'View feed' }).click();
  await expect(feed).toBeFocused();
  await expect.poll(y).toBe(520);
  await saved.click();
  await page.locator('[data-visit="want"]').click();
  await feed.click();
  await expect(page.locator('.restaurant-row')).toHaveCount(24);
  await expect.poll(y).toBe(0);
});

test('dock fits long Saved counts and clears the final row in both sections', async ({ page }) => {
  await page.evaluate(data => localStorage.setItem('plate-log-data-v1', JSON.stringify(
    data.flatMap(place => [place, { ...place, id: 'delivery-' + place.id, journalSection: 'order_in' }])
      .map(place => ({ ...place, wantToGo: true }))
  )), places);
  await page.reload();
  for (const width of [320, 360, 390, 768]) {
    await page.setViewportSize({ width, height: 640 });
    for (const section of ['dine_in', 'order_in']) {
      await page.locator(`#journalSectionSwitch [data-section="${section}"]`).click();
      await expect(page.locator('#mobileDockSavedCount')).toHaveText('24');
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
      const dock = page.locator('#mobileFloatingDock');
      await expect(dock).toBeVisible();
      const box = await dock.boundingBox();
      const last = await page.locator('.restaurant-row').last().boundingBox();
      expect(last.y + last.height).toBeLessThanOrEqual(box.y);
      expect(await dock.evaluate(node => [...node.querySelectorAll('button')].every(button => {
        const r = button.getBoundingClientRect();
        return r.height >= 44 && r.width >= 44 && r.left >= 0 && r.right <= innerWidth
          && button.scrollWidth <= button.clientWidth + 1
          && button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      }))).toBe(true);
    }
  }
});

test('Android keyboard dismissal returns the dock without stealing search focus', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  const dock = page.locator('#mobileFloatingDock');
  const search = page.locator('#searchInput');
  const keyboard = height => page.evaluate(value => {
    Object.defineProperty(visualViewport, 'height', { configurable: true, value });
    visualViewport.dispatchEvent(new Event('resize'));
  }, height);
  await search.focus();
  await keyboard(490);
  await expect(dock).toBeHidden();
  await keyboard(800);
  await expect(dock).toBeVisible();
  await expect(search).toBeFocused();
  await keyboard(490);
  await expect(dock).toBeHidden();
});

test('dock activation keeps focus when Saved removes the focused restaurant', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  const row = page.locator('.restaurant-row').first();
  await row.focus();
  await expect(row).toBeFocused();
  const saved = page.locator('#mobileDockSavedButton');
  // Assistive activation can deliver a click without moving focus first.
  await saved.evaluate(button => button.click());
  await expect(page.locator('.restaurant-row')).toHaveCount(0);
  await expect(saved).toBeFocused();
  await expect(saved).toHaveAttribute('aria-pressed', 'true');
});

test('dock exposes accessible Saved counts, plain counter styling, icon/weight hierarchy, and fits up to 1000', async ({ page }) => {
  const saved = page.locator('#mobileDockSavedButton');
  const feed = page.locator('#mobileDockFeedButton');
  const countEl = page.locator('#mobileDockSavedCount');

  for (const targetCount of [0, 1, 9, 10, 99, 100, 1000]) {
    await page.evaluate(({ base, n }) => {
      const generated = Array.from({ length: Math.max(1, n) }, (_, i) => ({
        ...base,
        id: `stress-${i}`,
        name: `Place ${i}`,
        wantToGo: i < n
      }));
      localStorage.setItem('plate-log-data-v1', JSON.stringify(generated));
    }, { base: places[0], n: targetCount });
    await page.reload();
    await page.setViewportSize({ width: 360, height: 640 });

    const expectedLabel = targetCount === 0
      ? 'Saved'
      : `Saved, ${targetCount} ${targetCount === 1 ? 'place' : 'places'}`;
    await expect(saved).toHaveAttribute('aria-label', expectedLabel);
    await expect(countEl).toHaveAttribute('aria-hidden', 'true');
    if (targetCount === 0) {
      await expect(countEl).toBeHidden();
    } else {
      await expect(countEl).toHaveText(String(targetCount));
      await expect(countEl).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    }

    // Verify weight separation, resting filled active icon, and synced 18px mirror icons
    const metrics = await page.evaluate(() => {
      const f = document.querySelector('#mobileDockFeedButton');
      const s = document.querySelector('#mobileDockSavedButton');
      const mirrorSvgs = [...document.querySelectorAll('#mobileDockNav .seg-pill-mirror svg')];
      const dockButtons = [...document.querySelectorAll('#mobileFloatingDock button:not([hidden])')];
      return {
        feedWeight: Number(getComputedStyle(f).fontWeight),
        savedWeight: Number(getComputedStyle(s).fontWeight),
        feedFill: getComputedStyle(f.querySelector('svg')).fill,
        savedFill: getComputedStyle(s.querySelector('svg')).fill,
        mirrorSizesOk: mirrorSvgs.every(svg => {
          const cs = getComputedStyle(svg);
          return Math.abs(parseFloat(cs.width) - 18) < 0.5 && Math.abs(parseFloat(cs.height) - 18) < 0.5;
        }),
        allButtonsFit: dockButtons.every(btn => {
          const r = btn.getBoundingClientRect();
          return r.width >= 44 && r.height >= 44 && r.left >= 0 && r.right <= innerWidth
            && btn.scrollWidth <= btn.clientWidth + 1;
        })
      };
    });
    expect(metrics.feedWeight).toBeGreaterThan(metrics.savedWeight);
    expect(metrics.feedFill).not.toBe('none');
    expect(metrics.savedFill).toBe('none');
    expect(metrics.mirrorSizesOk).toBe(true);
    expect(metrics.allButtonsFit).toBe(true);
  }

  // Enlarged text stress check at 390px with 1000 saved places in both active states
  await page.setViewportSize({ width: 390, height: 740 });
  await page.addStyleTag({ content: 'html { font-size: 125%; }' });
  for (const tab of [saved, feed]) {
    await tab.click();
    await expect(tab).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => [...document.querySelectorAll('#mobileFloatingDock button:not([hidden])')].every(btn => {
      const r = btn.getBoundingClientRect();
      return r.width >= 44 && r.height >= 44 && r.left >= 0 && r.right <= innerWidth
        && btn.scrollWidth <= btn.clientWidth + 1;
    }))).toBe(true);
  }
});
