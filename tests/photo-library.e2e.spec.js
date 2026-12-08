import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const photograph = await readFile(new URL('./fixtures/photography/salad-anna-pelzer.jpg', import.meta.url));
const photo = 'http://127.0.0.1:4173/fixture-salad.jpg';
const credit = 'Anna Pelzer · preview photo';
const records = [{
  id: 'photo-table', name: 'The Garden Table', location: 'Maadi', cuisine: 'Vegetarian', price: '$$', playlists: [], visited: [], updatedAt: 2,
  photos: [
    { id: 'room-main', photo, contributorName: credit, createdAt: 3, isCover: true },
    { id: 'room-menu', photo, contributorName: credit, createdAt: 4 }
  ],
  ratings: [],
  dishes: [
    { id: 'photo-dish', name: 'Garden salad bowl', photos: [{ id: 'food-one', photo, contributorName: credit, createdAt: 2 }, { id: 'food-two', photo, contributorName: credit, createdAt: 1 }], ratings: [], likedBy: [] },
    { id: 'plain-dish', name: 'Soup of the day', photos: [], ratings: [], likedBy: [] }
  ]
}, { id: 'photo-none', name: 'Next Kitchen', playlists: [], visited: [], updatedAt: 1, photos: [], ratings: [], dishes: [] }];

async function boot(page, { data = records, theme = 'light' } = {}) {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname !== '127.0.0.1') return route.abort();
    if (url.pathname === '/fixture-salad.jpg') return route.fulfill({ contentType: 'image/jpeg', body: photograph });
    if (url.pathname === '/config.js') return route.fulfill({ contentType: 'text/javascript', body: 'window.PLATE_LOG_CONFIG={};' });
    return route.continue();
  });
  await page.addInitScript(({ records, theme }) => {
    if (sessionStorage.getItem('library-seeded')) return;
    localStorage.clear();
    localStorage.setItem("plate-log-desktop-layout-v1", "split");
    sessionStorage.setItem('library-seeded', '1');
    localStorage.setItem('plate-log-data-v1', JSON.stringify(records));
    localStorage.setItem('plate-log-theme', theme);
    localStorage.setItem('foodlog-detail-swipe-hint-seen-v1', '1');
  }, { records: data, theme });
  await page.goto('/');
  await page.locator('.restaurant-row[data-id=photo-table]').click();
  await expect(page.locator('#detailPanel .detail-hero')).toBeVisible();
}

const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem('plate-log-data-v1')).find(entry => entry.id === 'photo-table'));

test('one library shows place and dish photos with filters, labels and focus return', async ({ page }) => {
  await boot(page);
  const detail = page.locator('#detailPanel');
  await expect(detail.locator('.detail-section-nav [data-section=photos]')).toHaveText('Photos 4');
  await expect(detail.locator('[role=tabpanel]:visible')).toHaveAttribute('id','detail-dishes-panel');

  const heroButton = detail.getByRole('button', { name: 'See all 4 photos' });
  await heroButton.click();
  const library = page.locator('#photoLibrary');
  await expect(library).toBeVisible();
  await expect(library.locator('#photoLibraryPlace')).toHaveText('The Garden Table');
  await expect(library.locator('[data-library-filter=all]')).toHaveAttribute('aria-pressed', 'true');
  await expect(library.locator('[data-library-count=all]')).toHaveText('4');
  await expect(library.locator('[data-library-count=place]')).toHaveText('2');
  await expect(library.locator('[data-library-count=dish]')).toHaveText('2');
  const keys = await library.locator('.library-tile').evaluateAll(tiles => tiles.map(tile => tile.dataset.libraryKey));
  expect(keys).toEqual(['place:room-menu', 'place:room-main', 'dish:photo-dish:food-one', 'dish:photo-dish:food-two']);
  await expect(library.locator('.library-tile.is-main .library-tile-badge')).toHaveText('Main photo');

  await library.locator('[data-library-filter=dish]').click();
  await expect(library.locator('.photo-library-group h3')).toHaveText(['Garden salad bowl 2']);
  await expect(library.locator('.library-tile-dish')).toHaveCount(0);
  await library.locator('[data-library-filter=place]').click();
  await expect(library.locator('.library-tile')).toHaveCount(2);

  await page.addScriptTag({ content: await readFile('node_modules/axe-core/axe.min.js', 'utf8') });
  const violations = await page.evaluate(async () => (await axe.run(document.querySelector('#photoLibrary'), { runOnly: { type: 'rule', values: ['color-contrast', 'button-name', 'aria-valid-attr-value', 'label'] } })).violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) })));
  expect(violations).toEqual([]);

  await page.locator('#detail-tab-dishes').click();
  await expect(library).toBeHidden();
  await expect(page.locator('#detail-tab-dishes')).toBeFocused();
});

test('the viewer offers place and dish actions and View dish lands on the dish', async ({ page }) => {
  await boot(page);
  await page.locator('#detailPanel .hero-photos-button').click();
  const library = page.locator('#photoLibrary');
  const viewer = page.locator('#sharedGallery');
  await library.locator('[data-library-key="place:room-menu"]').click();
  await expect(viewer).toBeVisible();
  await expect(viewer.locator('[data-gallery-counter]')).toHaveText('1 / 4');
  await expect(viewer.locator('[data-gallery-filmstrip] .photo-viewer-thumb')).toHaveCount(4);
  await viewer.locator('[data-gallery-more]').click();
  await expect(viewer.getByRole('button', { name: 'Set as main photo', exact: true })).toBeVisible();
  await expect(viewer.getByRole('button', { name: 'Make it a dish', exact: true })).toBeVisible();
  await expect(viewer.getByRole('button', { name: 'Move to Trash', exact: true })).toBeVisible();
  await viewer.locator('[data-gallery-more]').click();
  // Jump directly via the filmstrip to photo 3 (Garden salad bowl)
  await viewer.locator('[data-gallery-filmstrip] .photo-viewer-thumb').nth(2).click();
  await expect(viewer.locator('[data-gallery-caption]')).toContainText('3 of 4 · Garden salad bowl · Photo by Anna Pelzer');
  await expect(viewer.locator('[data-gallery-counter]')).toHaveText('3 / 4');
  await viewer.locator('[data-gallery-more]').click();
  await expect(viewer.getByRole('button', { name: /main photo/i })).toBeHidden();
  await expect(viewer.getByRole('button', { name: 'Make it a dish', exact: true })).toBeHidden();
  await viewer.locator('[data-gallery-more]').click();
  await expect(viewer.locator('[data-gallery-navigation]').getByRole('button', { name: /view dish/i })).toBeVisible();
  await expect(viewer.locator('[data-gallery-actions]').getByRole('button', { name: /view dish/i })).toHaveCount(0);
  await viewer.getByRole('button', { name: /view dish/i }).click();
  await expect(viewer).toBeHidden();
  await expect(library).toBeHidden();
  await expect(page.locator('#detailPanel .dish-card[data-dish-id=photo-dish]')).toBeInViewport();
  await expect.poll(() => page.evaluate(() => Boolean(document.activeElement?.closest('.dish-card[data-dish-id="photo-dish"]')))).toBe(true);
});

test('Make it a dish moves an ordinary place photo only after the dish photo is stored', async ({ page }) => {
  await boot(page);
  await page.locator('#detailPanel .hero-photos-button').click();
  await page.locator('#photoLibrary [data-library-key="place:room-menu"]').click();
  await page.locator('#sharedGallery [data-gallery-more]').click();
  await page.locator('#sharedGallery').getByRole('button', { name: 'Make it a dish', exact: true }).click();
  const dishModal = page.locator('#dishModal');
  await expect(dishModal).toBeVisible();
  await expect(page.locator('#photoLibrary')).toBeHidden();
  await expect(page.locator('#dishDraftStatus')).toContainText('When the dish saves, the photo moves here from the place photos.');
  await expect(page.locator('#photoPreview img')).toHaveCount(1);
  await page.locator('#dishNameInput').fill('Courtyard mezze');
  await page.locator('#saveDishButton').click();
  await expect.poll(async () => {
    const restaurant = await stored(page);
    const dish = restaurant.dishes.find(entry => entry.name === 'Courtyard mezze');
    return { dishPhotos: dish?.photos?.length ?? 0, menuTrashed: Boolean(restaurant.photos.find(entry => entry.id === 'room-menu')?.deletedAt) };
  }, { timeout: 15000 }).toEqual({ dishPhotos: 1, menuTrashed: true });
  const restaurant = await stored(page);
  expect(restaurant.photos.find(entry => entry.id === 'room-main').deletedAt).toBeFalsy();
  await expect(page.locator('#detailPanel .detail-section-nav [data-section=photos]')).toHaveText('Photos 4');
});

test('Make it a dish keeps the main place photo in place', async ({ page }) => {
  await boot(page);
  await page.locator('#detailPanel .hero-photos-button').click();
  await page.locator('#photoLibrary [data-library-key="place:room-main"]').click();
  await page.locator('#sharedGallery [data-gallery-more]').click();
  await page.locator('#sharedGallery').getByRole('button', { name: 'Make it a dish', exact: true }).click();
  await expect(page.locator('#dishDraftStatus')).toContainText('It also stays the main photo of the place.');
  await page.locator('#dishNameInput').fill('House bread');
  await page.locator('#saveDishButton').click();
  await expect.poll(async () => (await stored(page)).dishes.find(entry => entry.name === 'House bread')?.photos?.length ?? 0, { timeout: 15000 }).toBe(1);
  await page.waitForTimeout(500);
  const restaurant = await stored(page);
  expect(restaurant.photos.find(entry => entry.id === 'room-main')).toMatchObject({ isCover: true });
  expect(restaurant.photos.find(entry => entry.id === 'room-main').deletedAt).toBeFalsy();
});

test('a pending photo handoff stays with the editor that requested it', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await boot(page);
  let resumePhoto;
  const photoGate = new Promise(resolve => { resumePhoto = resolve; });
  const isPhotoFetch = request => request.url() === photo && request.resourceType() === 'fetch';
  await page.route('**/fixture-salad.jpg', async route => {
    if (!isPhotoFetch(route.request())) return route.fallback();
    await photoGate;
    return route.fulfill({ contentType: 'image/jpeg', body: photograph });
  });
  try {
    await page.locator('#detailPanel .hero-photos-button').click();
    await page.locator('#photoLibrary [data-library-key="place:room-menu"]').click();
    await page.locator('#sharedGallery [data-gallery-more]').click();
    await Promise.all([
      page.waitForRequest(isPhotoFetch),
      page.locator('#sharedGallery').getByRole('button', { name: 'Make it a dish', exact: true }).click()
    ]);
    await page.locator('#dishNameInput').fill('Pending transfer');
    await page.locator('#saveDishButton').click();
    await expect(page.locator('#dishModal')).toBeVisible();
    expect((await stored(page)).dishes).not.toContainEqual(expect.objectContaining({ name: 'Pending transfer' }));

    await page.locator('#closeDishModal').click();
    await page.getByRole('button', { name: 'Back to places', exact: true }).click();
    await page.locator('.restaurant-row[data-id=photo-none]').click();
    await page.getByRole('button', { name: /Add first dish/ }).click();
    await expect(page.locator('#dishModalEyebrow')).toHaveText('Next Kitchen');
    const responseReceived = page.waitForResponse(response => isPhotoFetch(response.request()));
    resumePhoto();
    await (await responseReceived).finished();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await expect(page.locator('#photoPreview img')).toHaveCount(0);
    await expect(page.locator('#dishDraftStatus')).toBeHidden();
    expect((await stored(page)).photos.find(entry => entry.id === 'room-menu').deletedAt).toBeFalsy();
  } finally {
    resumePhoto();
  }
});

test('an empty restaurant keeps the Photos view and Add photos', async ({ page }) => {
  await boot(page);
  if (test.info().project.use.isMobile) await page.getByRole('button', { name: 'Back to places' }).click();
  await page.locator('.restaurant-row[data-id=photo-none]').click();
  const detail = page.locator('#detailPanel');
  await expect(detail.locator('h2')).toHaveText('Next Kitchen');
  await expect(detail.locator('.hero-photos-button')).toHaveCount(0);
  await expect(detail.locator('[data-action=open-photo-library]')).toHaveCount(0);
  await detail.locator('#detail-tab-photos').click();
  await expect(detail.locator('#photoLibraryInput')).toHaveCount(1);
  await expect(detail.locator('.photo-library-empty')).toContainText('No photos yet');
});

for (const theme of ['light', 'dark']) test(`${theme} photo viewer connects the correct dish ratings without losing gallery controls`, async ({ page }) => {
  const data = structuredClone(records), dish = data[0].dishes[0];
  const prose = 'Fresh greens, crisp chickpeas and a bright dressing. '.repeat(30);
  dish.verdict = 'must_order';
  dish.ratings = [
    {email:'you',name:'Jamie',rating:5,notes:prose},
    {email:'sam@example.com',name:'Sam',rating:4,notes:'A dish worth ordering again.'},
    {email:'removed@example.com',name:'Removed reviewer',rating:1,notes:'Old review',deletedAt:1}
  ];
  data[0].dishes.push(
    {id:'score-dish',name:'Tomato soup',photos:[{id:'soup-photo',photo,contributorName:credit}],ratings:[{email:'sam@example.com',name:'Sam',rating:3,notes:''}]},
    {id:'unrated-dish',name:'House bread',photos:[{id:'bread-photo',photo,contributorName:credit}],ratings:[]}
  );
  await boot(page, { data, theme });
  await page.locator('#detailPanel .hero-photos-button').click();
  const library=page.locator('#photoLibrary'), viewer=page.locator('#sharedGallery'), reviews=viewer.locator('[data-gallery-open-reviews]'), reviewsSheet=viewer.locator('[data-gallery-reviews-sheet]');
  await library.locator('[data-library-filter=dish]').click();
  const tile=library.locator('[data-library-key="dish:photo-dish:food-one"]');
  await tile.click();
  await expect(viewer.getByRole('button', { name: 'Garden salad bowl · View dish' })).toBeVisible();
  await expect(reviews.locator('[data-gallery-review-score]')).toHaveText('4.5 (2)');
  await expect(viewer.locator('[data-gallery-credit]')).toContainText('Photo by Anna Pelzer');
  await reviews.focus();
  await page.keyboard.press('Enter');
  await expect(reviewsSheet).toBeVisible();
  await expect(reviewsSheet.locator('.gallery-reviews-list .gallery-review')).toHaveCount(2);
  await expect(reviewsSheet.locator('[data-gallery-review-verdict]')).toHaveText('Must order');
  await expect(reviewsSheet).not.toContainText('Removed reviewer');
  await expect(reviewsSheet).not.toContainText('Anna Pelzer');
  await expect(reviewsSheet.locator('[data-gallery-reviews-close]')).toBeFocused();
  await expect(viewer.locator('.photo-viewer-stage')).toHaveJSProperty('inert', true);
  await expect(viewer.locator('.photo-viewer-footer')).toHaveJSProperty('inert', true);
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => Boolean(document.activeElement.closest('[data-gallery-reviews-sheet]')))).toBe(true);
  await expect(reviewsSheet.locator('.gallery-reviews-list .gallery-review-prose').first()).toHaveText(prose.trim());
  await page.keyboard.press('ArrowRight');
  await expect(viewer.locator('[data-gallery-caption]')).toContainText('1 of 4');
  // Escape closes the reviews sheet without dismissing the photo viewer.
  await page.keyboard.press('Escape');
  await expect(reviewsSheet).toBeHidden();
  await expect(viewer).toBeVisible();
  await expect(reviews).toBeFocused();
  await expect(viewer.getByRole('button',{name:/view dish/i})).toBeInViewport();
  await expect(viewer.locator('[data-gallery-more]')).toBeInViewport();
  const measure = () => viewer.evaluate(el => ['.photo-viewer-stage', '[data-gallery-next]', '[data-gallery-filmstrip]', '.photo-viewer-meta-row']
    .map(selector => {
      const { x, y, width, height } = el.querySelector(selector).getBoundingClientRect();
      return [x, y, width, height];
    }));
  const ratedGeometry = await measure();
  const dishAction = viewer.getByRole('button', { name: /view dish/i });
  const ratedAction = await dishAction.boundingBox();
  await viewer.getByRole('button',{name:'Zoom in',exact:true}).click();
  await expect(viewer.locator('[data-gallery-zoom]')).toHaveAttribute('aria-pressed','true');
  await viewer.getByRole('button',{name:'Next photo',exact:true}).click();
  await expect(viewer.locator('[data-gallery-zoom]')).toHaveAttribute('aria-pressed','false');
  await expect(reviewsSheet).toBeHidden();
  await viewer.getByRole('button',{name:'Next photo',exact:true}).click();
  await expect(dishAction).toHaveAccessibleName('Tomato soup · View dish');
  await expect(reviews.locator('[data-gallery-review-score]')).toHaveText('3 (1)');
  expect(await measure()).toEqual(ratedGeometry);
  await reviews.click();
  await expect(reviewsSheet.locator('.gallery-review')).toContainText('Sam');
  await expect(reviewsSheet.locator('.gallery-review-prose')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.keyboard.press('ArrowRight');
  await expect(dishAction).toHaveAccessibleName('House bread · View dish');
  await expect(reviews).toBeHidden();
  await expect(viewer.locator('.gallery-viewport')).toBeFocused();
  expect(await measure()).toEqual(ratedGeometry);
  const unratedAction = await dishAction.boundingBox();
  expect([unratedAction.x, unratedAction.y]).toEqual([ratedAction.x, ratedAction.y]);
  await viewer.getByRole('button',{name:'Previous photo',exact:true}).click();
  await page.addScriptTag({content:await readFile('node_modules/axe-core/axe.min.js','utf8')});
  await viewer.evaluate(element => Promise.allSettled(element.getAnimations({ subtree: true })
    .filter(animation => Number.isFinite(animation.effect?.getTiming().iterations))
    .map(animation => animation.finished)));
  expect(await page.evaluate(async()=>(await axe.run(document.querySelector('#sharedGallery'),{runOnly:{type:'rule',values:['color-contrast','button-name','aria-valid-attr-value','label']}})).violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})))).toEqual([]);
  for(const size of [{width:320,height:740},{width:844,height:390},{width:1024,height:900},{width:1440,height:1000}]){
    await page.setViewportSize(size);
    expect(await viewer.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
    expect((await viewer.locator('.gallery-viewport').boundingBox()).height).toBeGreaterThan(100);
    await expect(viewer.getByRole('button',{name:'Close',exact:true})).toBeInViewport();
    for(const button of await viewer.locator('[data-gallery-navigation] button:visible').all()){
      const box=await button.boundingBox();expect(box.width).toBeGreaterThanOrEqual(44);expect(box.height).toBeGreaterThanOrEqual(44);expect(box.height).toBeLessThanOrEqual(56);
    }
  }
  await page.keyboard.press('Escape');await expect(viewer).toBeHidden();await expect(tile).toBeFocused();
  // All-photo navigation must clear the dish review when the current image is a place photo.
  await library.locator('[data-library-filter=all]').click();
  await library.locator('[data-library-key="dish:photo-dish:food-one"]').click();
  const mixedGeometry = await measure();
  await viewer.getByRole('button',{name:'Previous photo',exact:true}).click();
  await expect(reviews).toBeHidden();
  await expect(viewer.locator('[data-gallery-photo-name]')).toHaveText('Place photo');
  expect(await measure()).toEqual(mixedGeometry);
  await viewer.locator('[data-gallery-more]').click();
  await expect(viewer.locator('[data-gallery-cover]')).toBeVisible();
  await expect(viewer.locator('[data-gallery-cover]')).toHaveAttribute('aria-label','Main photo');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');await page.locator('#detail-tab-dishes').click();
  // The same read-only context is also present when opening from the dish detail sheet.
  await page.locator('#detailPanel .dish-card[data-dish-id="photo-dish"] [data-action="open-dish-reviews"]').click();
  await page.locator('#dishReviewsSheet .dish-gallery-cover').first().click();
  await reviews.click();
  await expect(reviewsSheet.locator('.gallery-review-author').first()).toContainText('Jamie');
  await expect(viewer.locator('.shared-gallery-image')).toHaveAttribute('src',photo);
});

async function openReviewedPhoto(page, theme = 'light') {
  const data = structuredClone(records);
  data[0].dishes[0].ratings = [{ email: 'you', name: 'Jamie', rating: 4, notes: 'Bright, fresh and crisp.' }];
  await boot(page, { data, theme });
  await page.locator('#detailPanel .hero-photos-button').click();
  const tile = page.locator('#photoLibrary [data-library-key="dish:photo-dish:food-one"]');
  await tile.click();
  const viewer = page.locator('#sharedGallery'), viewport = viewer.locator('.gallery-viewport');
  // Finish the separate entrance effect before measuring direct manipulation.
  await expect.poll(() => viewer.evaluate(el => el.getAnimations({ subtree: true }).every(animation => animation.playState === 'finished'))).toBe(true);
  return { tile, viewer, viewport, shell: viewer.locator('.photo-viewer-shell') };
}

test('viewer confirmation keeps photo geometry and leaves the safest action focused', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  const { viewer } = await openReviewedPhoto(page);
  const measure = () => viewer.evaluate(element => ['.photo-viewer-stage', '.photo-viewer-filmstrip', '.photo-viewer-meta-row', '[data-gallery-next]']
    .map(selector => element.querySelector(selector).getBoundingClientRect().toJSON()));
  const initial = await measure();
  await expect(viewer.getByRole('group', { name: 'Photo thumbnails' }).getByRole('button')).toHaveCount(4);
  await viewer.getByRole('button', { name: 'Photo actions' }).click();
  await viewer.getByRole('button', { name: 'Move to Trash', exact: true }).click();
  const keep = viewer.getByRole('button', { name: 'Keep photo' });
  await expect(keep).toBeFocused();
  await expect(viewer.locator('.photo-viewer-stage')).toHaveJSProperty('inert', true);
  expect(await measure()).toEqual(initial);
  await keep.click();
  await expect(viewer.getByRole('button', { name: 'Photo actions' })).toBeFocused();
  expect(await measure()).toEqual(initial);
});

test('narrow review filters retain their visible buttons and return from editing to the photo tile', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  const data = structuredClone(records);
  data[0].dishes[0].ratings = Array.from({ length: 5 }, (_, i) => ({
    email: i ? `friend${i}@example.test` : 'you', name: `Reviewer ${i + 1}`, rating: i + 1,
    notes: i % 2 ? '' : 'Fresh and well seasoned.'
  }));
  await boot(page, { data });
  await page.locator('#detailPanel .hero-photos-button').click();
  const tile = page.locator('#photoLibrary [data-library-key="dish:photo-dish:food-one"]');
  await tile.click();
  const viewer = page.locator('#sharedGallery');
  await viewer.locator('[data-gallery-open-reviews]').click();
  const sheet = viewer.locator('[data-gallery-reviews-sheet]');
  const filters = sheet.locator('.gallery-reviews-filters');
  const lowest = filters.getByRole('button', { name: 'Lowest' });
  await lowest.scrollIntoViewIfNeeded();
  const before = await filters.evaluate(element => ({ left: element.scrollLeft, max: element.scrollWidth - element.clientWidth }));
  expect(before.max).toBeGreaterThan(0);
  expect(before.left).toBeGreaterThan(0);
  await lowest.click();
  await expect(lowest).toHaveAttribute('aria-pressed', 'true');
  await expect(lowest).toBeFocused();
  expect(await filters.evaluate(element => element.scrollLeft)).toBeCloseTo(before.left, 0);
  await expect(sheet.locator('.gallery-review-author').first()).toContainText('Reviewer 1');
  await sheet.getByRole('button', { name: 'Edit yours' }).click();
  await expect(viewer).toBeHidden();
  await expect(page.locator('#dishReviewModal')).toBeVisible();
  await page.locator('#closeDishReviewModal').click();
  await expect(tile).toBeFocused();
});

const pointer = (viewport, type, y, id = 61, x = 180) => viewport.dispatchEvent(type, { pointerId: id, pointerType: 'touch', button: 0, clientX: x, clientY: y });
const offset = shell => shell.evaluate(el => new DOMMatrixReadOnly(getComputedStyle(el).transform).m42);

test('swipe up opens the current reviews on release and respects gesture ownership', async ({ page }) => {
  const { viewer, viewport, shell } = await openReviewedPhoto(page);
  const reviews = viewer.locator('[data-gallery-open-reviews]');
  const sheet = viewer.locator('[data-gallery-reviews-sheet]');
  const swipe = async (endY, endX = 180, finish = 'pointerup') => {
    await pointer(viewport, 'pointerdown', 220);
    await pointer(viewport, 'pointermove', endY, 61, endX);
    await expect(sheet).toBeHidden();
    await pointer(viewport, finish, endY, 61, endX);
  };
  await swipe(187);
  await swipe(110, 180, 'pointercancel');
  await expect(sheet).toBeHidden();
  await swipe(110);
  await expect(sheet.locator('.gallery-review-prose')).toHaveText('Bright, fresh and crisp.');
  expect(await offset(shell)).toBe(0);
  await sheet.locator('[data-gallery-reviews-close]').click();
  await expect(reviews).toBeFocused();

  await viewer.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await swipe(110);
  await expect(sheet).toBeHidden();
  await viewer.getByRole('button', { name: 'Zoom out', exact: true }).click();
  await swipe(195, 90);
  await expect(viewer.locator('[data-gallery-counter]')).toHaveText('4 / 4');
  await expect(sheet).toBeHidden();

  await viewer.locator('[data-gallery-prev]').click();
  await viewer.locator('[data-gallery-prev]').click();
  await expect(reviews).toBeHidden();
  await swipe(110);
  await expect(sheet).toBeHidden();
  await expect(viewer).toBeVisible();
});

for (const theme of ['light', 'dark']) test(`${theme} downward dismissal moves an opaque viewer together and restores cleanly`, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { tile, viewer, viewport, shell } = await openReviewedPhoto(page, theme);
  const parts = ['.photo-viewer-bar', '.shared-gallery-image', '.photo-viewer-footer'];
  const positions = await Promise.all(parts.map(selector => viewer.locator(selector).boundingBox()));
  await pointer(viewport, 'pointerdown', 200);
  await pointer(viewport, 'pointermove', 260);
  expect(await offset(shell)).toBeCloseTo(60, 0);
  for (const [index, selector] of parts.entries()) expect((await viewer.locator(selector).boundingBox()).y - positions[index].y).toBeCloseTo(60, 0);
  expect(await shell.evaluate(el => getComputedStyle(el).backgroundColor)).toMatch(/^rgb\(/);
  await pointer(viewport, 'pointercancel', 260);
  await expect.poll(() => offset(shell)).toBe(0);
  await expect(viewer).toBeVisible();
  // A held short drag returns; it is not treated as a flick.
  await pointer(viewport, 'pointerdown', 200);
  await pointer(viewport, 'pointermove', 260);
  await page.waitForTimeout(100);
  await pointer(viewport, 'pointerup', 260);
  await expect.poll(() => offset(shell)).toBe(0);
  await expect(viewer).toBeVisible();
  // Gestures on the metadata stay outside the image's dismissal zone.
  await pointer(viewer.locator('.photo-viewer-meta-row'), 'pointerdown', 600);
  await pointer(viewer.locator('.photo-viewer-meta-row'), 'pointermove', 780);
  await pointer(viewer.locator('.photo-viewer-meta-row'), 'pointerup', 780);
  expect(await offset(shell)).toBe(0);
  // A committed drag keeps the complete panel present until its exit finishes.
  await pointer(viewport, 'pointerdown', 200);
  await pointer(viewport, 'pointermove', 380);
  await page.waitForTimeout(100);
  await pointer(viewport, 'pointerup', 380);
  expect(await viewer.evaluate(el => el.open)).toBe(true);
  await expect(viewer).toBeHidden();
  await expect(tile).toBeFocused();
  await tile.click();
  await expect(viewer).toBeVisible();
  expect(await offset(shell)).toBe(0);
  await expect(viewer.locator('[data-gallery-open-reviews]')).toBeVisible();
});

test('a dismissal can be re-grabbed or reversed without a jump or a late close', async ({ page }) => {
  const { viewer, viewport, shell } = await openReviewedPhoto(page);
  await pointer(viewport, 'pointerdown', 200);
  await pointer(viewport, 'pointermove', 370);
  await page.waitForTimeout(100);
  await pointer(viewport, 'pointerup', 370);
  // Pause the real WAAPI exit to inspect its presentation at a reproducible frame.
  await shell.evaluate(el => {
    const motion = el.getAnimations().find(animation => animation.effect.getKeyframes().some(frame => frame.transform));
    motion.pause(); motion.currentTime = 45;
  });
  const before = await offset(shell);
  await pointer(viewport, 'pointerdown', 400);
  expect(await offset(shell)).toBeCloseTo(before, 0);
  await pointer(viewport, 'pointermove', 360);
  expect(await offset(shell)).toBeCloseTo(Math.max(0, before - 40), 0);
  // Keep the upward flick in one browser task. Inspector/assertion round trips
  // must not age the prior sample out of the gesture's 80ms velocity window.
  await viewport.evaluate(el => {
    for (const [type, y] of [['pointermove', 360], ['pointerup', 300]]) {
      el.dispatchEvent(new PointerEvent(type, { bubbles:true, pointerId:61, pointerType:'touch', button:0, clientX:180, clientY:y }));
    }
  });
  await expect.poll(() => offset(shell)).toBe(0);
  await expect(viewer).toBeVisible();
  await page.waitForTimeout(320);
  await expect(viewer).toBeVisible();
  // A second finger cancels dismissal and transfers control to pinch zoom.
  await pointer(viewport, 'pointerdown', 200, 62, 100);
  await pointer(viewport, 'pointermove', 260, 62, 100);
  await pointer(viewport, 'pointerdown', 260, 63, 200);
  expect(await offset(shell)).toBe(0);
  await pointer(viewport, 'pointermove', 260, 63, 300);
  await pointer(viewport, 'pointerup', 260, 62, 100);
  await pointer(viewport, 'pointerup', 260, 63, 300);
  await expect(viewer.locator('[data-gallery-zoom]')).toHaveAttribute('aria-pressed', 'true');
  await pointer(viewport, 'pointerdown', 200);
  await pointer(viewport, 'pointermove', 380);
  await pointer(viewport, 'pointerup', 380);
  expect(await offset(shell)).toBe(0);
  await expect(viewer).toBeVisible();
});

test('reduced motion keeps direct dragging and skips the release animation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { tile, viewer, viewport, shell } = await openReviewedPhoto(page);
  await pointer(viewport, 'pointerdown', 200);
  await pointer(viewport, 'pointermove', 260);
  expect(await offset(shell)).toBe(60);
  await pointer(viewport, 'pointercancel', 260);
  expect(await offset(shell)).toBe(0);
  await pointer(viewport, 'pointerdown', 200);
  await pointer(viewport, 'pointermove', 380);
  await page.waitForTimeout(100);
  await pointer(viewport, 'pointerup', 380);
  await expect(viewer).toBeHidden();
  await expect(tile).toBeFocused();
  await tile.click();
  await viewer.locator('[data-gallery-more]').click();
  await viewer.getByRole('button', { name: 'Move to Trash', exact: true }).click();
  await pointer(viewport, 'pointerdown', 200);
  await pointer(viewport, 'pointermove', 380);
  await pointer(viewport, 'pointerup', 380);
  await expect(viewer.getByText('Move this photo to Trash?')).toBeVisible();
  expect(await offset(shell)).toBe(0);
});

test('native phone touch opens reviews upward and dismisses the viewer downward', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-chromium', 'Native touch input contract.');
  const { tile, viewer, viewport, shell } = await openReviewedPhoto(page);
  const box = await viewport.boundingBox(), x = box.x + box.width / 2, y = box.y + 80;
  const session = await page.context().newCDPSession(page);
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y + 140 }] });
  for (let step = 1; step <= 6; step++) await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + 140 - 120 * step / 6 }] });
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const sheet = viewer.locator('[data-gallery-reviews-sheet]');
  await expect(sheet).toBeVisible();
  await sheet.locator('[data-gallery-reviews-close]').tap();
  await expect(sheet).toBeHidden();
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let step = 1; step <= 6; step++) await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + 180 * step / 6 }] });
  // Touch moves may be coalesced until the next browser frame.
  await expect.poll(() => offset(shell)).toBeCloseTo(180, 0);
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(viewer).toBeHidden();
  await expect(tile).toBeFocused();
  await session.detach();
});
