import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const photoBytes = await readFile(new URL('./fixtures/photography/salad-anna-pelzer.jpg', import.meta.url));
const photo = 'http://127.0.0.1:4173/redesign-fixture.jpg';
const thumb = `${photo}?small=1`;

const fixture = [
  {
    id: 'yiwan',
    name: 'YIWAN',
    location: 'New Cairo',
    cuisine: 'Chinese, Asian',
    price: '$$$',
    maps: 'https://www.google.com/maps?q=YIWAN',
    playlists: ['Date night'],
    visited: ['Daniel Hanna', 'Jano'],
    notes: 'Credit cards accepted · Ask for Engy.',
    updatedBy: 'Daniel Hanna',
    updatedAt: 300,
    photos: [{ id: 'p1', photo, thumb, isCover: true, contributorName: 'Daniel Hanna' }],
    ratings: [
      { email: 'you', name: 'Daniel Hanna', rating: 4, notes: "Great food but hate that it's in Rehab.", updatedAt: '2026-11-01T12:00:00Z' },
      { email: 'maya@example.com', name: 'Maya Mansour', rating: 5, notes: 'The Biangbiang noodles and sizzling eggplant are unreal.', updatedAt: '2026-11-05T19:30:00Z' },
      { email: 'jano@example.com', name: 'Jano Alaa', rating: 5, notes: '', updatedAt: '2026-11-06T19:30:00Z' }
    ],
    dishes: [
      { id: 'd1', name: 'Hot Tofu', photos: [{ id: 'dp1', photo, thumb, contributorName: 'Daniel' }], ratings: [{ email: 'you', name: 'Daniel', rating: 4.5, notes: 'Rich numbing chili oil, silky tofu cubes.' }], likes: [{ userId: 'local:you', name: 'Daniel' }], likedBy: [] },
      { id: 'd2', name: 'Sizzling Eggplant', photos: [{ id: 'dp2', photo, thumb, contributorName: null }], ratings: [{ email: 'you', name: 'Daniel', rating: 5, notes: 'Caramelized glaze with toasted sesame.' }], likes: [], likedBy: [] },
      { id: 'd3', name: 'Lanzhou Noodles', photos: [], ratings: [{ email: 'you', name: 'Daniel', rating: 3.5, notes: 'Chewy hand-pulled noodles.' }], likes: [], likedBy: [] }
    ]
  },
  {
    id: 'burro',
    name: 'Burro Blanco',
    location: 'Abu Dhabi',
    cuisine: 'Mexican',
    price: '$$',
    maps: 'https://www.google.com/maps?q=Burro+Blanco',
    playlists: [],
    visited: [],
    updatedBy: 'Daniel Hanna',
    updatedAt: 200,
    photos: [{ id: 'b1', photo, thumb, isCover: true, contributorName: 'Daniel Hanna' }],
    ratings: [],
    dishes: []
  },
  {
    id: 'nophoto',
    name: 'No-Photo Bistro',
    location: 'Zamalek',
    cuisine: 'Mediterranean',
    price: '$$',
    maps: 'https://www.google.com/maps?q=Bistro',
    playlists: [],
    visited: [],
    updatedBy: 'Daniel Hanna',
    updatedAt: 100,
    photos: [],
    ratings: [],
    dishes: []
  }
];

async function boot(page, theme = 'light') {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname !== '127.0.0.1') return route.abort();
    if (url.pathname === '/redesign-fixture.jpg') return route.fulfill({ contentType: 'image/jpeg', body: photoBytes });
    if (url.pathname === '/config.js') return route.fulfill({ contentType: 'text/javascript', body: 'window.PLATE_LOG_CONFIG={};' });
    return route.continue();
  });
  await page.addInitScript(({ fixture, theme }) => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem('plate-log-data-v1', JSON.stringify(fixture));
    localStorage.setItem('plate-log-theme', theme);
    localStorage.setItem('foodlog-detail-swipe-hint-seen-v1', '1');
  }, { fixture, theme });
  await page.goto('/');
  await expect(page.locator('.restaurant-row[data-id]')).toHaveCount(3);
}

test('the dish sheet tracks downward touch drags and completes one exit', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile-chromium', 'Uses browser-level touch input.');
  await boot(page);
  await page.locator('.restaurant-row[data-id="yiwan"]').tap();
  const dish = page.locator('.dish-card[data-dish-id="d1"]');
  const opener = dish.getByRole('button', { name: 'Hot Tofu', exact: true });
  const sheet = page.locator('#dishReviewsSheet');
  const card = sheet.locator('.dish-reviews-card');
  const cover = sheet.locator('.dish-gallery-cover').first();
  const touch = await page.context().newCDPSession(page);
  try {
    for (const start of [cover, sheet.locator('.dish-sheet-topbar')]) {
      await dish.locator('.dish-compact-note').tap();
      await expect(start).toBeVisible();
      await sheet.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
      const { x, y, width, height } = await start.boundingBox();
      const initialTop = (await card.boundingBox()).y;
      const sendTouch = (type, delta = 0) => touch.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ x: x + width / 2, y: y + height / 2 + delta }],
      });

      const release = async distance => {
        await sendTouch('touchStart');
        for (let delta = 12; delta <= distance; delta += 12) await sendTouch('touchMove', delta);
        await expect.poll(async () => (await card.boundingBox()).y - initialTop).toBeCloseTo(distance, 0);
        expect(await sheet.evaluate(el => Number(getComputedStyle(el, '::backdrop').opacity))).toBeLessThan(1);
        await sendTouch('touchEnd');
      };
      await release(24);
      await expect.poll(async () => (await card.boundingBox()).y).toBeCloseTo(initialTop, 0);
      await expect(page.locator('#sharedGallery')).toBeHidden();

      await sheet.evaluate(el => {
        delete el.dataset.animatingOnRelease;
        delete el.dataset.displayOnClose;
        el.addEventListener('pointerup', () => {
          el.dataset.animatingOnRelease = String(el.open && el.querySelector('.dish-reviews-card')
            .getAnimations().some(animation => animation.playState === 'running'));
        }, { once: true });
        el.addEventListener('close', () => {
          el.dataset.displayOnClose = getComputedStyle(el).display;
        }, { once: true });
      });
      await release(156);
      await expect(sheet).toHaveAttribute('data-animating-on-release', 'true');
      await expect(sheet).toBeHidden();
      await expect(sheet).toHaveAttribute('data-display-on-close', 'none');
      await expect(opener).toBeFocused();
    }
  } finally {
    await touch.detach();
  }
});

for (const theme of ['light', 'dark']) {
  test(`${theme} Place Detail verifies populated, empty, no-photo fallback, and overflow menu states`, async ({ page }, info) => {
    const mobile = info.project.name === 'mobile-chromium';
    await boot(page, theme);
    await page.addScriptTag({ content: await readFile('node_modules/axe-core/axe.min.js', 'utf8') });
    const checkAxe = async () => {
      await page.locator('#detailPanel').evaluate(el => Promise.all(
        el.getAnimations({ subtree: true }).filter(a => Number.isFinite(a.effect?.getTiming().iterations)).map(a => a.finished.catch(() => {}))
      ));
      const violations = await page.evaluate(async () => (
        await axe.run(document.querySelector('#detailPanel'), {
          runOnly: { type: 'rule', values: ['color-contrast', 'button-name', 'aria-valid-attr-value', 'nested-interactive'] }
        })
      ).violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) })));
      expect(violations).toEqual([]);
      expect(await page.locator('#detailPanel').evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    };

    // 1. Visited & Populated (YIWAN)
    await page.locator('.restaurant-row[data-id="yiwan"]').click();
    const detail = page.locator('#detailPanel');
    await expect(detail.locator('.detail-name-row h2')).toHaveText('YIWAN');
    await expect(detail.locator('.visit-pill--visited')).toContainText('Visited');
    await expect(detail.locator('.rating-summary-pill')).toContainText('4.7');
    await expect(detail.locator('.detail-meta-line')).toContainText('Chinese');
    await expect(detail.locator('.detail-people-facepile')).toContainText('Visited by Daniel Hanna & Jano');
    await expect(detail.locator('.detail-good-to-know')).toContainText('Credit cards accepted');
    const heroOverlap = await detail.evaluate(el => {
      const img = el.querySelector('.detail-hero > img').getBoundingClientRect();
      const sheet = el.querySelector('.detail-sheet').getBoundingClientRect();
      return img.bottom - sheet.top;
    });
    expect(heroOverlap).toBeGreaterThanOrEqual(16);
    await expect(detail.locator('.detail-primary-cta')).toHaveText('Add dish');
    await expect(detail.getByRole('link', { name: 'Open in Maps', exact: true })).toHaveClass(/secondary-action/);
    await expect(detail.locator('[data-section="dishes"]')).toHaveText('Dishes 3');
    await expect(detail.locator('[data-section="reviews"]')).toHaveText('Reviews 3');
    await expect(detail.locator('[data-section="photos"]')).toHaveText('Photos 3');
    await expect(detail.locator('.updated-by-line')).toHaveCount(0);

    // Filter pills on populated dishes — Top rated filters >= 4 AND sorts highest rating first
    await expect(detail.locator('.dish-card')).toHaveCount(3);
    await detail.locator('[data-dish-filter="top"]').click();
    await expect(detail.locator('.dish-card')).toHaveCount(2);
    await expect(detail.locator('.dish-card .dish-card-open')).toHaveText(['Sizzling Eggplant', 'Hot Tofu']);
    await detail.locator('[data-dish-filter="all"]').click();
    await expect(detail.locator('.dish-card')).toHaveCount(3);
    await checkAxe();

    // Collapsing sticky header on mobile scroll
    if (mobile) {
      await detail.evaluate(el => { el.scrollTop = 320; });
      await expect(detail).toHaveClass(/is-detail-scrolled/);
      await detail.evaluate(el => { el.scrollTop = 0; });
      await expect(detail).not.toHaveClass(/is-detail-scrolled/);
    }

    // Left-aligned larger dish thumbnail
    const firstDishCard = detail.locator('.dish-card[data-dish-id="d1"]');
    const dishThumb = await firstDishCard.locator('.dish-thumb-wrap').boundingBox();
    const dishContent = await firstDishCard.locator('.dish-compact-content').boundingBox();
    expect(dishThumb.x + dishThumb.width).toBeLessThanOrEqual(dishContent.x + 1);
    expect(dishThumb.width).toBeGreaterThanOrEqual(96);

    const dishThumbTarget = firstDishCard.locator('.dish-thumb-wrap');
    if (mobile) await dishThumbTarget.tap();
    else await dishThumbTarget.click();
    const dishSheet = page.locator('#dishReviewsSheet');
    await expect(dishSheet).toBeVisible();
    await expect(dishSheet).toContainText('Rich numbing chili oil, silky tofu cubes.');
    await expect(dishSheet.getByRole('button', { name: 'Add photos', exact: true })).toBeVisible();
    await expect(dishSheet.getByRole('button', { name: 'Like Hot Tofu', exact: true })).toHaveAttribute('aria-pressed', 'true');
    const footerSingleRow = await dishSheet.locator('#dishDetailFooter').evaluate(footer => {
      const btns = [...footer.querySelectorAll('button:not([hidden])')];
      const tops = new Set(btns.map(btn => Math.round(btn.getBoundingClientRect().top)));
      return { singleRow: tops.size === 1, minHeight: Math.min(...btns.map(b => Math.round(b.getBoundingClientRect().height))) };
    });
    expect(footerSingleRow.singleRow).toBe(true);
    expect(footerSingleRow.minHeight).toBeGreaterThanOrEqual(44);
    const sheetViolations = await page.evaluate(async () => (
      await axe.run(document.querySelector('#dishReviewsSheet'), {
        runOnly: { type: 'rule', values: ['color-contrast', 'button-name', 'aria-valid-attr-value', 'nested-interactive'] }
      })
    ).violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) })));
    expect(sheetViolations).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(dishSheet).toBeHidden();

    // Reviews tab (>= 3 ratings): histogram + filter pills, written first + compact star-only, inline Edit on own card
    await detail.locator('#detail-tab-reviews').click();
    await expect(page.locator('#restaurantReviewsOverview')).toBeVisible();
    await expect(page.locator('#restaurantReviewsOverview .rating-dist-row')).toHaveCount(5);
    await expect(page.locator('#restaurantReviewsWriteButton')).toBeHidden();
    await expect(page.locator('#restaurantReviewsBody [data-action="edit-my-restaurant-review"]')).toBeVisible();
    await expect(page.locator('#restaurantReviewsBody .editorial-review-card')).toHaveCount(2);
    await expect(page.locator('#restaurantReviewsBody .also-rated-row')).toHaveCount(1);
    await page.locator('#restaurantReviewsOverview [data-review-filter="written"]').click();
    await expect(page.locator('#restaurantReviewsBody .also-rated-row')).toHaveCount(0);
    await page.locator('#restaurantReviewsOverview [data-review-filter="all"]').click();
    await expect(page.locator('#restaurantReviewsBody .also-rated-row')).toHaveCount(1);
    await expect(page.locator('#restaurantReviewsBody .restaurant-rating-review')).toHaveCount(0);
    await checkAxe();

    // Photos tab: single-row segmented filter + lightbox Set as main photo
    await detail.locator('#detail-tab-photos').click();
    await expect(page.locator('#photoLibrary .library-tile')).toHaveCount(3);
    await page.locator('#photoLibrary .library-tile').first().click();
    await expect(page.locator('#sharedGallery')).toBeVisible();
    await page.keyboard.press('Escape');
    await checkAxe();

    // 4. Overflow (•••) menu has relocated Last updated by metadata
    await detail.locator('.detail-more-action').click();
    const moreSheet = page.locator('#placeActionSheet');
    await expect(moreSheet).toBeVisible();
    await expect(moreSheet.locator('#placeActionUpdatedBy')).toHaveText('Last updated by Daniel Hanna');
    await expect(moreSheet.locator('#placeActionAddCover')).toBeVisible();
    await page.keyboard.press('Escape');

    if (mobile) await detail.locator('.detail-back-action').click();

    // 2. Unvisited & Empty (Burro Blanco)
    await page.locator('.restaurant-row[data-id="burro"]').click();
    await expect(detail.locator('.detail-name-row h2')).toHaveText('Burro Blanco');
    await expect(detail.locator('.visit-pill--want')).toContainText('Want to try');
    await expect(detail.locator('.detail-primary-cta')).toHaveText('Log visit & rate');
    await expect(detail.locator('.detail-empty-card .dish-empty-cta')).toHaveText('+ Add first dish');
    await expect(detail.locator('.dishes-toolbar')).toHaveCount(0);
    await checkAxe();

    if (mobile) await detail.locator('.detail-back-action').click();

    // 3. No-Photo Fallback
    await page.locator('.restaurant-row[data-id="nophoto"]').click();
    await expect(detail.locator('.detail-hero--placeholder')).toBeVisible();
    await expect(detail.locator('.detail-hero-add-photo')).toHaveText('+ Add cover photo');
    const heroBox = await detail.locator('.detail-hero--placeholder').boundingBox();
    expect(heroBox.height).toBeGreaterThanOrEqual(220);
    await checkAxe();
  });
}
