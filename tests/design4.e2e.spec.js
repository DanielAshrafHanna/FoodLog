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

async function boot(page, theme = 'light', records = places) {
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
  }, { places: records, theme });
  await page.goto('/');
  await expect(page.locator('.restaurant-row[data-id]')).toHaveCount(records.length);
}
const row = (page, id) => page.locator(`.restaurant-row[data-id="${id}"]`);

test('phone action tucks away while reading and stays labeled for reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  const dishes = Array.from({ length: 18 }, (_, index) => ({ ...places[0].dishes[1], id: `item-${index}` }));
  await boot(page, 'dark', [{ ...places[0], dishes }]);
  await row(page, 'lead').click();
  const fab = page.locator('#detailFab');
  const label = page.locator('#detailFabLabel');
  const panel = page.locator('#detailPanel');
  const scroll = top => panel.evaluate(async (el, y) => {
    el.scrollTop = y;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }, top);
  // Wait for the opening slide before testing manual scrolling.
  await expect(panel).toBeFocused();
  await expect(page.locator('html')).not.toHaveClass(/is-detail-swipe-(dragging|settling)/);
  await expect(label).toBeVisible();
  await scroll(540);
  await expect(label).toBeHidden();
  await expect(fab).toHaveAccessibleName('Add dish');
  await expect(fab).toHaveCSS('width', '44px');
  await scroll(535);
  await expect(label).toBeHidden();
  await scroll(490);
  await expect(label).toBeVisible();
  await scroll(640);
  await expect(label).toBeHidden();
  await fab.click();
  await expect(page.locator('#dishModal')).toBeVisible();
  await page.locator('#closeDishModal').click();
  await scroll(10000);
  await expect(label).toBeVisible();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await scroll(0);
  await scroll(550);
  await expect(label).toBeVisible();
});

test('phone action stays steady on short tabs, upward scrolls after switching, and mid-morph scrolls', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  const dishes = Array.from({ length: 18 }, (_, index) => ({ ...places[0].dishes[1], id: `item-${index}` }));
  await boot(page, 'dark', [{ ...places[0], dishes }]);
  await row(page, 'lead').click();
  const fab = page.locator('#detailFab');
  const label = page.locator('#detailFabLabel');
  const panel = page.locator('#detailPanel');
  const scroll = top => panel.evaluate(async (el, y) => {
    el.scrollTop = y;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }, top);

  await expect(panel).toBeFocused();
  await expect(page.locator('html')).not.toHaveClass(/is-detail-swipe-(dragging|settling)/);

  // 1. Scroll down on Dishes to compact, switch to Reviews (short tab), and scroll UP:
  //    upward scroll after a tab switch must never flash compact.
  await scroll(420);
  await expect(fab).toHaveClass(/is-compact/);
  await expect(fab).toHaveCSS('width', '44px');
  await page.locator('#detail-tab-reviews').click();
  await expect(fab).not.toHaveClass(/is-compact/);
  await expect(label).toBeVisible();
  const afterSwitchY = await panel.evaluate(el => el.scrollTop);
  if (afterSwitchY > 40) {
    await scroll(afterSwitchY - 30);
    await expect(fab).not.toHaveClass(/is-compact/);
    await expect(label).toBeVisible();
  }

  // 2. Scrolling down on a short Reviews or Photos tab whose content sits clear of the FAB
  //    must not collapse the button over blank space.
  for (const tab of ['reviews', 'photos']) {
    await page.locator(`#detail-tab-${tab}`).click();
    await scroll(0);
    await scroll(180);
    await expect(fab).not.toHaveClass(/is-compact/);
    await expect(label).toBeVisible();
  }

  // 3. Scrolling down on a long tab while a tab-switch morph is in flight cancels inline width
  //    so the pill never hangs wide without a label.
  await page.locator('#detail-tab-dishes').click();
  await panel.evaluate(async (el) => {
    el.scrollTop = 0;
    await new Promise(resolve => requestAnimationFrame(resolve));
    el.scrollTop = 520;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await expect(fab).toHaveClass(/is-compact/);
  await expect(fab).not.toHaveClass(/is-morphing/);
  expect(await fab.evaluate(el => el.style.width)).toBe('');
  await expect(fab).toHaveCSS('width', '44px');
  await expect(label).toBeHidden();
  await expect.poll(() => fab.evaluate(el => {
    const fr = el.getBoundingClientRect();
    const ir = el.querySelector('#detailFabIcon').getBoundingClientRect();
    return Math.abs((ir.left + ir.width / 2) - (fr.left + fr.width / 2));
  })).toBeLessThan(1);
});

test('long names on paired dishes clear their menus at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  const dishes = ['Soup', 'Roasted aubergine with tahini, parsley and toasted pine nuts', 'Pasta']
    .map((name, i) => ({ ...places[0].dishes[0], name, id: `dish-${i}` }));
  await boot(page, 'light', [{ ...places[0], dishes }]);
  await row(page, 'lead').click();
  const tile = page.locator('.dish-card--tile').first();
  await expect(tile).toBeVisible();
  // Measure the layout box in CSS pixels, independent of the opening animation.
  const menu = tile.locator('.dish-more-action');
  expect(await menu.evaluate(el => Math.min(el.offsetWidth, el.offsetHeight))).toBeGreaterThanOrEqual(44);
  expect(await tile.evaluate(el => el.querySelector('.dish-card-open').getBoundingClientRect().top >=
    el.querySelector('.dish-more-action').getBoundingClientRect().bottom)).toBe(true);
  expect(await tile.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight + 1)).toBe(true);
});

test('short restaurant tabs show content after scrolling to the last dish', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  const dishes = Array.from({ length: 20 }, (_, index) => ({ ...places[0].dishes[1], id: `soup-${index}` }));
  await boot(page, 'dark', [{ ...places[0], dishes }]);
  await row(page, 'lead').click();
  const panel = page.locator('#detailPanel');
  for (const [tab, item] of [['reviews', '#restaurantReviewsBody'], ['photos', '.library-tile']]) {
    await page.locator('#detail-tab-dishes').click();
    await panel.evaluate(el => { el.scrollTop = el.scrollHeight; });
    const last = panel.locator('.dish-card').last();
    await expect(last).toBeInViewport({ ratio: 1 });
    expect((await last.boundingBox()).y + (await last.boundingBox()).height)
      .toBeLessThanOrEqual((await page.locator('#detailFab').boundingBox()).y);
    await page.locator(`#detail-tab-${tab}`).click();
    await expect(panel.locator(item).first()).toBeInViewport();
  }
});

for (const theme of ['light', 'dark']) test(`${theme} feed leads with one photo, pairs the rest, and stays readable from 320px`, async ({ page }, info) => {
  await boot(page, theme);
  const widths = info.project.name.includes('mobile') ? [320, 390, 430, 768] : [1024, 1440];
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });
  for (const width of widths) {
    await page.setViewportSize({ width, height: 844 });
    const box = async id => row(page, id).boundingBox();
    const [lead, a, b] = await Promise.all(['lead', 'tile-a', 'tile-b'].map(box));
    expect(lead.width).toBeGreaterThan(a.width * 1.8);
    if (width <= 980) {
      expect(lead.width).toBe(width - 20);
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

test('white photos keep names, ratings and facts readable at enlarged type', async ({ page }, info) => {
  await boot(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addStyleTag({ content: 'html {font-size:125%} .mobile-floating-dock {visibility:hidden}' });
  await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await Promise.all([...document.querySelectorAll('.restaurant-ticket-media img')].map(img => {
      img.removeAttribute('srcset');
      img.src = canvas.toDataURL();
      return img.decode();
    }));
    await document.fonts.ready;
  });
  for (const width of info.project.name.includes('mobile') ? [320, 390, 430] : [1280]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await expect(row(page, 'tile-b').locator('.restaurant-row-end')).toBeHidden();
    for (const id of ['lead', 'tile-a', 'tile-b']) {
      const card = row(page, id);
      const areas = await card.evaluate(el => {
        const outer = el.getBoundingClientRect();
        const bookmark = el.querySelector('.card-media-bookmark').getBoundingClientRect();
        return [...el.querySelectorAll('h3,.rating-badge-value,.restaurant-card-meta-copy,.card-quote')]
          .filter(node => node.offsetWidth).map(node => {
            const rect = node.getBoundingClientRect();
            const style = getComputedStyle(node);
            return { top: rect.top - outer.top, bottom: rect.bottom - outer.top,
              size: parseFloat(style.fontSize), color: style.color.match(/\d+/g).map(Number),
              fits: rect.top >= bookmark.bottom && rect.left >= outer.left && rect.right <= outer.right && rect.bottom <= outer.bottom };
          });
      });
      expect(areas.every(area => area.fits), id).toBe(true);
      if (id !== 'tile-b') expect(areas[1].size).toBeLessThan(areas[0].size);
      // The scrim is horizontal. Sample every scanline beside the text on pure white.
      const png = await card.screenshot({ scale: 'css', animations: 'disabled' });
      const ratios = await page.evaluate(async ({ src, areas }) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const luminance = rgb => rgb.reduce((sum, c, i) => {
          const v = c / 255;
          return sum + [0.2126, 0.7152, 0.0722][i] * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
        }, 0);
        return areas.map(({ top, bottom, color }) => {
          let brightest = 0;
          for (let y = Math.ceil(top); y < bottom; y++) {
            brightest = Math.max(brightest, luminance([...ctx.getImageData(6, y, 1, 1).data].slice(0, 3)));
          }
          return (luminance(color) + 0.05) / (brightest + 0.05);
        });
      }, { src: 'data:image/png;base64,' + png.toString('base64'), areas });
      expect(Math.min(...ratios), id + ' ' + ratios).toBeGreaterThanOrEqual(4.5);
    }
  }
});

test('rail fades track overflow and leave editor actions and keyboard selection clear', async ({ page }) => {
  await page.setViewportSize({ width: 980, height: 800 });
  await boot(page, 'light', [place('many', 'Kitchen', { playlists: ['Asian','Breakfast','Cafes','Dinner','Italian','Weekend','Zanzibar'] })]);
  const rail = page.locator('#browseRail');
  const edges = (left, right) => expect.poll(() => rail.evaluate(el =>
    ['::before','::after'].map(side => getComputedStyle(el.closest('.list-header'), side).content !== 'none')
  )).toEqual([left, right]);
  await edges(false, false);
  await page.setViewportSize({ width: 390, height: 800 });
  await edges(false, true);
  expect(await rail.evaluate(el => {
    const cs = getComputedStyle(el);
    const vf = getComputedStyle(el.querySelector('#visitFilter'));
    const ps = getComputedStyle(el.querySelector('#playlistSwitcher'));
    return {
      overflowY: cs.overflowY,
      verticalOverflow: el.scrollHeight - el.clientHeight,
      railTouch: cs.touchAction,
      visitTouch: vf.touchAction,
      playlistTouch: ps.touchAction
    };
  })).toEqual({
    overflowY: 'hidden',
    verticalOverflow: 0,
    railTouch: 'pan-x pan-y',
    visitTouch: 'pan-x pan-y',
    playlistTouch: 'pan-x pan-y'
  });
  await rail.evaluate(el => { el.scrollLeft = 100; });
  await edges(true, true);
  // Preview a pending reorder synchronously before a background render resets it.
  expect(await rail.evaluate(el => {
    const update = el.querySelector('#applyBrowseOrder');
    update.disabled = false;
    update.removeAttribute('aria-hidden');
    const reachable = [update, el.querySelector('#createPlaylistButton')].every(button => {
      const r = button.getBoundingClientRect();
      return r.width >= 44 && r.height >= 44 && button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    });
    update.disabled = true;
    update.setAttribute('aria-hidden', 'true');
    return reachable;
  })).toBe(true);
  await rail.evaluate(el => { el.scrollLeft = el.scrollWidth; });
  await edges(true, false);
  await rail.evaluate(el => { el.scrollLeft = 0; });
  const last = rail.locator('[data-playlist="Zanzibar"]');
  await page.keyboard.press('Tab');
  await last.focus();
  await edges(true, false);
  await last.press('Enter');
  await expect(last).toHaveAttribute('aria-pressed','true');
  await expect.poll(() => last.evaluate(el => {
    const r = el.getBoundingClientRect();
    return r.left >= 32 && r.right <= document.querySelector('#createPlaylistButton').getBoundingClientRect().left && scrollY === 0;
  })).toBe(true);
  await rail.evaluate(el => { el.scrollLeft = 0; });
  await edges(false, true);
  await page.locator('#createPlaylistButton').click({ trial: true });
});

test('dining underline follows the label without moving either tab', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await boot(page);
  await page.evaluate(() => document.fonts.ready);
  const tabs = page.locator('.journal-section-tab');
  const positions = () => tabs.evaluateAll(nodes => nodes.map(node => [node.offsetLeft, node.offsetWidth, node.offsetTop]));
  const before = await positions();
  const indicator = page.locator('#journalSectionIndicator');
  await expect(indicator).toHaveCSS('height', '3px');
  const aligned = () => indicator.evaluate(el => {
    const a = el.getBoundingClientRect(), b = document.querySelector('.journal-section-tab.active span').getBoundingClientRect();
    return Math.abs(a.left - b.left) < 1 && Math.abs(a.width - b.width) < 1;
  });
  await tabs.last().click();
  await expect(tabs.last()).toHaveAttribute('aria-pressed', 'true');
  await expect(indicator).toHaveCSS('transition-duration', /0.22s/);
  await expect.poll(aligned).toBe(true);
  expect(await positions()).toEqual(before);
  await tabs.first().focus();
  await tabs.first().press('Enter');
  await expect(tabs.first()).toBeFocused();
  await expect(tabs.first()).not.toHaveCSS('outline-style', 'none');
  expect(await aligned()).toBe(true);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await tabs.last().click();
  await expect(indicator).toHaveCSS('transition-duration', '0s');
  expect(await aligned()).toBe(true);
});

test('paired covers and photos share one title size and clear the top controls', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await boot(page, 'dark', [places[0], places[1], { ...places[2], photos: [] }]);
  const cover = row(page, 'tile-b');
  await expect(cover).toHaveAttribute('data-layout', 'tile');
  await expect(cover.locator('h3')).toHaveCSS('font-size', '17px');
  await expect(row(page, 'tile-a').locator('h3')).toHaveCSS('font-size', '17px');
  await page.addStyleTag({ content: 'html { font-size:125% }' });
  const title = await cover.locator('h3').boundingBox();
  for (const control of await cover.locator('.card-media-bookmark,.card-quick-add-photo').all()) {
    const box = await control.boundingBox();
    expect(box.y + box.height).toBeLessThanOrEqual(title.y);
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  }
});

test('final review clears the dock and its fade', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 650 });
  await boot(page, 'dark', [...places.slice(0, 3), place('last', 'Final stop', { updatedAt: 1, ratings: note(4, 'Worth another visit.') })]);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const dock = page.locator('.mobile-floating-dock');
  await expect(dock).toBeVisible();
  for (const action of await dock.locator('button:visible').all()) {
    const box = await action.boundingBox();
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  }
  const last = row(page, 'last');
  await expect(last.locator('.card-quote')).toBeVisible();
  const box = await last.boundingBox();
  expect(box.y + box.height).toBeLessThanOrEqual(650 - 72);
});

test('editor and filter sheets use live covers and pass contrast and overflow at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await boot(page, 'dark');
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });

  // Add restaurant Live Cover has Camera + Gallery split pill, single clean name prompt, keeps Maps separate, and passes Axe
  await page.locator('#dockAddButton').click();
  const cover = page.locator('#restaurantCoverCard');
  await expect(cover).toBeVisible();
  await expect(page.locator('#restaurantCoverCameraButton')).toBeVisible();
  await expect(page.locator('#restaurantCoverPhotoButton')).toBeVisible();
  await expect(page.locator('#restaurantCameraPhotos')).toHaveAttribute('capture', 'environment');
  await expect(page.locator('#nameInput')).toHaveAttribute('placeholder', 'Restaurant name');
  await page.locator('#nameInput').fill('Kazoku Cairo');
  await expect(cover).toHaveAttribute('data-cover', /^[0-5]$/);
  await expect(page.locator('#mapsInput')).toBeVisible();
  for (const theme of ['dark', 'light']) {
    await page.evaluate(async t => {
      document.documentElement.classList.toggle('dark-theme', t === 'dark');
      document.body.classList.toggle('dark-theme', t === 'dark');
      await Promise.all(document.getAnimations().map(a => a.finished.catch(() => {})));
    }, theme);
    const violations = await page.evaluate(async () => (await axe.run(document.querySelector('#restaurantModal'), {
      runOnly: { type: 'rule', values: ['color-contrast', 'button-name', 'label'] }
    })).violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) })));
    expect(violations, theme).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
  await page.locator('#closeRestaurantModal').click();

  // Filter sheet fits 320px with zero contrast or overflow issues
  await page.locator('#filterButton').click();
  await expect(page.locator('#filterSheet')).toBeVisible();
  const filterViolations = await page.evaluate(async () => (await axe.run(document.querySelector('#filterSheet'), {
    runOnly: { type: 'rule', values: ['color-contrast', 'button-name', 'label'] }
  })).violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) })));
  expect(filterViolations).toEqual([]);
  await page.locator('#closeFilterSheet').click();

  await row(page, 'lead').click();
  await page.locator('#detailFab').click();
  for (const id of ['saveDishButton', 'saveDishAndAnotherButton']) {
    const button = page.locator('#' + id);
    await expect(button).toBeVisible();
    expect(await button.evaluate(el => el.offsetWidth)).toBeGreaterThan(250);
  }
});

test('mobile Grid and Normal views switch cleanly from settings menus, persist across reload, and pass 320px contrast', async ({ page }, info) => {
  test.skip(!info.project.name.includes('mobile'), 'Phone view switch only');
  await boot(page, 'dark');
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });

  await page.setViewportSize({ width: 320, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

  // Switch via Account menu popover (right below Appearance)
  await page.locator('#accountMenuButton').click();
  await expect(page.locator('#mobileLayoutMenu')).toBeVisible();
  const menuNormal = page.locator('#mobileLayoutMenu [data-mobile-layout="list"]');
  const menuGrid = page.locator('#mobileLayoutMenu [data-mobile-layout="grid"]');
  await menuNormal.click();
  await expect(menuNormal).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('html')).toHaveClass(/mobile-list-view/);
  await page.keyboard.press('Escape');

  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(() => Promise.all(document.getAnimations().map(a => a.finished.catch(() => {}))));
    const photo = await row(page, 'lead').locator('.restaurant-ticket-media img').boundingBox();
    const cover = await row(page, 'row').locator('.restaurant-ticket-placeholder').boundingBox();
    expect(photo.x).toBeCloseTo(cover.x, 0);
    expect(photo.width).toBeCloseTo(cover.width, 0);
  }
  for (const theme of ['dark', 'light']) {
    await page.evaluate(async t => {
      document.documentElement.classList.toggle('dark-theme', t === 'dark');
      document.body.classList.toggle('dark-theme', t === 'dark');
      await Promise.all(document.getAnimations().map(a => a.finished.catch(() => {})));
    }, theme);
    const [a, b] = await Promise.all(['tile-a', 'tile-b'].map(id => row(page, id).boundingBox()));
    expect(b.y).toBeGreaterThan(a.y + a.height - 1);
    const violations = await page.evaluate(async () => (await axe.run(document.querySelector('#mainContent'), {
      runOnly: { type: 'rule', values: ['color-contrast', 'button-name'] }
    })).violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) })));
    expect(violations, theme).toEqual([]);
  }

  // Persists across reload and stays synced inside Settings & sync modal
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/mobile-list-view/);
  await page.locator('#accountMenuButton').click();
  await page.locator('#settingsButton').click();
  await expect(page.locator('#settingsLayoutSwitch')).toBeVisible();
  const settingsGrid = page.locator('#settingsLayoutSwitch [data-mobile-layout="grid"]');
  const settingsNormal = page.locator('#settingsLayoutSwitch [data-mobile-layout="list"]');
  await expect(settingsNormal).toHaveAttribute('aria-pressed', 'true');
  await settingsGrid.click();
  await expect(settingsGrid).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('html')).not.toHaveClass(/mobile-list-view/);
  await page.locator('#closeSettingsModal').click();
});

test('a long rated place title clears the photo controls at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await boot(page, 'light', [{ ...places[0], name: places[2].name }]);
  await row(page, 'lead').click();
  const hero = page.locator('#detailPanel .detail-hero');
  await expect(hero.locator('h2')).toHaveText(places[2].name);
  const title = await hero.locator('h2').boundingBox();
  const controls = await hero.locator('.hero-photos-button').boundingBox();
  expect(title.y).toBeGreaterThanOrEqual(controls.y + controls.height);
});

test('Add restaurant manages photos solely from the top Live Cover with clean one-tap removal', async ({ page }, info) => {
  const mobile = info.project.name.includes('mobile');
  if (mobile) await page.setViewportSize({ width: 320, height: 740 });
  await boot(page, 'dark');
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });

  const addButton = mobile ? page.locator('#dockAddButton') : page.locator('#quickAddButton');
  await addButton.click();
  const modal = page.locator('#restaurantModal');
  const cover = modal.locator('#restaurantCoverCard');
  const removeBtn = modal.locator('#restaurantCoverRemoveButton');
  const preview = modal.locator('#restaurantCapturePreview');

  // Bottom duplicate photo uploader is gone.
  await expect(modal.locator('.restaurant-capture-photos')).toHaveCount(0);
  await expect(removeBtn).toBeHidden();

  // Selecting 1 photo shows it on the Live Cover with a top-right Remove control and no duplicate tray clutter.
  await modal.locator('#restaurantCapturePhotos').setInputFiles({ name: 'cover-1.jpg', mimeType: 'image/jpeg', buffer: photograph });
  await expect(cover).toHaveClass(/has-photo/);
  await expect(removeBtn).toBeVisible();
  await expect(preview).toHaveClass(/is-single-clean/);
  const removeBox = await removeBtn.boundingBox();
  if (mobile) {
    expect(removeBox.width).toBeGreaterThanOrEqual(44);
    expect(removeBox.height).toBeGreaterThanOrEqual(44);
  }
  await removeBtn.click();
  await expect(cover).not.toHaveClass(/has-photo/);
  await expect(removeBtn).toBeHidden();
  await expect(preview.locator('img')).toHaveCount(0);

  // Selecting 2 photos shows the compact top filmstrip right below the Live Cover with individual removal & cover selection.
  await modal.locator('#restaurantCapturePhotos').setInputFiles([
    { name: 'first.jpg', mimeType: 'image/jpeg', buffer: photograph },
    { name: 'second.jpg', mimeType: 'image/jpeg', buffer: photograph }
  ]);
  await expect(preview).not.toHaveClass(/is-single-clean/);
  await expect(preview.locator('img')).toHaveCount(2);
  await preview.getByRole('button', { name: 'Set second.jpg as cover photo' }).click();
  await expect(preview.locator('.capture-tray-item').first().locator('img')).toHaveAttribute('alt', 'second.jpg');
  await preview.getByRole('button', { name: 'Remove first.jpg from selection' }).click();
  await expect(preview.locator('img')).toHaveCount(1);
  await expect(preview).toHaveClass(/is-single-clean/);

  const violations = await page.evaluate(async () => (await axe.run(document.querySelector('#restaurantModal'), {
    runOnly: { type: 'rule', values: ['color-contrast', 'button-name', 'label'] }
  })).violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) })));
  expect(violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('long menus keep distant photo dishes reachable after scrolling, switching tabs and searching', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  const dishes = Array.from({ length: 42 }, (_, index) => ({
    ...places[0].dishes[0],
    id: `menu-${index}`,
    name: index === 41 ? 'Grilled aubergine with mint and toasted sesame' : `Bowl ${index}`,
    photos: index % 9 === 0 ? [] : [pic(`pic-${index}`)]
  }));
  await boot(page, 'dark', [{ ...places[0], dishes }]);
  await row(page, 'lead').click();
  const panel = page.locator('#detailPanel');
  await expect(panel).toBeFocused();
  await expect(page.locator('html')).not.toHaveClass(/is-detail-(preparing|swipe-settling)/);
  const last = panel.locator('[data-dish-id="menu-41"].dish-card');
  const button = last.locator('.dish-card-open');
  await panel.evaluate(el => { el.scrollTop = el.scrollHeight; });
  await expect(button).toBeInViewport();
  await expect.poll(() => last.locator('img').evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
  await page.locator('#detail-tab-reviews').click();
  await expect(page.locator('#detail-reviews-panel')).toBeInViewport();
  await page.locator('#detail-tab-dishes').click();
  await expect(button).toBeInViewport();
  // A deliberate scroll up to the hero takes precedence over the saved offset.
  await page.locator('#detail-tab-reviews').click();
  await panel.evaluate(el => { el.scrollTop = 0; });
  await page.locator('#detail-tab-dishes').click();
  await expect(panel.locator('.detail-hero')).toBeInViewport();
  await page.goBack();
  await expect(page.locator('body')).not.toHaveClass(/mobile-detail-view/);
  await page.getByRole('searchbox').fill('aubergine');
  await expect(row(page, 'lead').locator('.matched-dish-hint')).toBeVisible();
  await row(page, 'lead').click();
  await expect(panel).toBeFocused();
  await expect(page.locator('html')).not.toHaveClass(/is-detail-(preparing|swipe-settling)/);
  await expect(button).toBeInViewport();
  await button.click();
  await expect(page.locator('#dishReviewsSheet')).toBeVisible();
});

test('a broad search lets you jump to a specific dish and keeps the photo readable', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 660 });
  const dishes = Array.from({ length: 25 }, (_, i) => ({
    ...places[0].dishes[0], id: `bowl-${i}`, name: `Garden bowl ${i}`,
    photos: i === 4 ? [] : [pic(`photo-${i}`)]
  }));
  await boot(page, 'dark', [{ ...places[0], dishes }]);
  await page.getByRole('searchbox').fill('bowl');
  const result = row(page, 'lead');
  const more = result.getByRole('button', { name: 'Show all 25 matching dishes' });
  await expect(more).toHaveText('24 more');
  await expect(result.locator('.card-quote')).toHaveCount(0);
  expect((await result.boundingBox()).height).toBeLessThan(330);
  await more.click();
  const dialog = page.getByRole('dialog', { name: 'Matching dishes' });
  await expect(dialog.getByRole('button', { name: /Garden bowl/ })).toHaveCount(25);
  await page.keyboard.press('Escape');
  await expect(more).toBeFocused();
  await more.press('Enter');
  await dialog.getByRole('button', { name: 'Garden bowl 24', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('#detailPanel')).toHaveAttribute('data-restaurant-id','lead');
  await expect(page.locator('html')).not.toHaveClass(/is-detail-(preparing|swipe-settling)/);
  await expect(page.locator('.dish-card[data-dish-id="bowl-24"]')).toBeInViewport();
  await expect(page.locator('.dish-card[data-dish-id="bowl-24"] .dish-card-open')).toBeFocused();
  await page.goBack();
  await expect(page.locator('body')).not.toHaveClass(/mobile-detail-view/);
  await expect(page.getByRole('searchbox')).toHaveValue('bowl');
  await expect(more).toBeVisible();
});

test('Saved can recover an unsaved search result without clearing the query', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await boot(page);
  await page.locator('#mobileDockSavedButton').click();
  const search = page.getByRole('searchbox');
  await search.fill('no-match');
  const empty = page.locator('.empty-state--filtered');
  await expect(empty.getByRole('button')).toHaveCount(1);
  await expect(empty.getByRole('button')).toHaveText('Clear search');
  await search.fill('bowl');
  await empty.getByRole('button', {name: 'See 1 match in Feed'}).click();
  await expect(search).toHaveValue('bowl');
  await expect(page.locator('#mobileDockFeedButton')).toHaveAttribute('aria-pressed','true');
  await expect(row(page, 'lead').locator('.matched-dish-hint')).toContainText('Garden bowl');
});

test('photo captions wrap outside the image without clipping long dish names', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  const name = 'Roasted aubergine with garlic, lemon and toasted sesame';
  await boot(page, 'light', [{ ...places[0], dishes: [{ ...places[0].dishes[0], name }] }]);
  await row(page, 'lead').click();
  await page.locator('#detail-tab-photos').click();
  const caption = page.locator('.library-tile-dish span');
  await expect(caption).toHaveText(name);
  expect(await caption.evaluate(el => {
    const image = el.closest('button').querySelector('img').getBoundingClientRect();
    return el.getBoundingClientRect().top >= image.bottom && el.scrollWidth <= el.clientWidth + 1 &&
      el.scrollHeight <= el.clientHeight + 1 && Math.abs(image.width - image.height) < 1;
  })).toBe(true);
});

test('Normal view keeps a long match legible beside a missing photo at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  const dishes = ['Strawberry sorbet with roasted hazelnuts', 'Strawberry cake'].map((name, i) => ({
    ...places[0].dishes[0], id: 'berry-' + i, name, photos: []
  }));
  await boot(page, 'light', [{ ...places[0], photos: [], dishes }]);
  await page.locator('#accountMenuButton').click();
  await page.locator('#accountMenu [data-mobile-layout="list"]').click();
  await page.keyboard.press('Escape');
  await page.getByRole('searchbox').fill('strawberry');
  const result = row(page, 'lead');
  const name = result.locator('.matched-dish-hint > span');
  await expect(name).toContainText(dishes[0].name);
  await expect(name).toHaveCSS('color', await result.locator('h3').evaluate(el => getComputedStyle(el).color));
  expect(await name.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  const more = result.locator('[data-show-matches]');
  expect((await more.boundingBox()).y).toBeGreaterThanOrEqual(await name.evaluate(el => el.getBoundingClientRect().bottom));
  await more.click();
  await expect(page.getByRole('dialog', { name: 'Matching dishes' })).toBeVisible();
});

test('floating chrome keeps computed backdrop-filter disabled in both themes', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  for (const theme of ['light', 'dark']) {
    await boot(page, theme, places);
    await page.evaluate(() => {
      document.querySelector('.top-rail')?.classList.add('is-scrolled');
    });
    const blurs = await page.evaluate(() => {
      const selectors = ['#mobileDockNav', '.top-rail.is-scrolled', '#accountMenu', '#filterChoiceMenu'];
      return selectors.map(sel => {
        const el = document.querySelector(sel);
        if (!el) return { sel, missing: true };
        const cs = getComputedStyle(el);
        return { sel, bf: cs.backdropFilter, wbf: cs.webkitBackdropFilter };
      });
    });
    for (const item of blurs) {
      expect(item.missing, `${theme} missing ${item.sel}`).toBeFalsy();
      expect(item.bf, `${theme} ${item.sel} backdropFilter`).toBe('none');
      expect(item.wbf || 'none', `${theme} ${item.sel} webkitBackdropFilter`).toBe('none');
    }
  }
});

test('cover cards balance pair tiles, quotes show upright amber bars, and desktop Split hit targets meet 44px', async ({ page }, info) => {
  const bareCover = place('bare-cover', 'Atyab Farooj', {
    location: '', cuisine: '', price: '', photos: [], ratings: [], visited: [], updatedAt: 10
  });
  const metaCover = place('meta-cover', 'Al Baik', {
    location: 'Nasr City', cuisine: '', price: '', photos: [], ratings: [], visited: [], updatedAt: 9
  });
  if (info.project.name.includes('mobile')) {
    await page.setViewportSize({ width: 390, height: 800 });
    await boot(page, 'dark', [places[0], bareCover, metaCover]);
    // Upright quote with 2px warm amber bar on lead card and Place page
    const leadQuote = row(page, 'lead').locator('.card-quote');
    await expect(leadQuote).toHaveCSS('font-style', 'normal');
    expect(await leadQuote.evaluate(el => parseFloat(getComputedStyle(el, '::before').width))).toBe(2);

    // Pair cover without metadata shows Not visited fallback; cover with location keeps it hidden
    const bareRow = row(page, 'bare-cover');
    const metaRow = row(page, 'meta-cover');
    await expect(bareRow.locator('.card-footer-visit.visit-status--want')).toBeVisible();
    await expect(metaRow.locator('.card-footer-visit.visit-status--want')).toBeHidden();
    expect(await bareRow.evaluate(el => {
      const card = el.getBoundingClientRect();
      const svg = el.querySelector('.place-illustration svg').getBoundingClientRect();
      const after = getComputedStyle(el, '::after');
      return {
        fitsCard: svg.width <= card.width + 1 && svg.height <= card.height + 1,
        hasInnerRim: after.content !== 'none' && after.boxShadow.includes('inset')
      };
    })).toEqual({ fitsCard: true, hasInnerRim: true });

    // Place page featured quote keeps upright text and 2px amber bar
    await row(page, 'lead').click();
    const detailQuote = page.locator('.detail-quote');
    await expect(detailQuote).toBeVisible();
    await expect(detailQuote).toHaveCSS('font-style', 'normal');
    expect(await detailQuote.evaluate(el => parseFloat(getComputedStyle(el, '::before').width))).toBe(2);
  } else {
    await page.setViewportSize({ width: 1280, height: 800 });
    await boot(page, 'dark', [places[0], bareCover]);
    await page.locator('[data-nav="split"]').click();
    await expect(page.locator('html')).toHaveClass(/desktop-split-view/);
    const coverRow = row(page, 'bare-cover');
    const hitCheck = await coverRow.evaluate(el => {
      const cam = el.querySelector('.card-quick-add-photo');
      const bm = el.querySelector('.card-media-bookmark');
      const cr = cam.getBoundingClientRect();
      const br = bm.getBoundingClientRect();
      return {
        camOk: cr.width >= 44 && cr.height >= 44 && cam.contains(document.elementFromPoint(cr.x + cr.width / 2, cr.y + cr.height / 2)),
        bmOk: br.width >= 44 && br.height >= 44 && bm.contains(document.elementFromPoint(br.x + br.width / 2, br.y + br.height / 2)),
        nonOverlapping: cr.right <= br.left || br.right <= cr.left || cr.bottom <= br.top || br.bottom <= cr.top
      };
    });
    expect(hitCheck).toEqual({ camOk: true, bmOk: true, nonOverlapping: true });
  }
});
