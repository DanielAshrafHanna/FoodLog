import { expect, test } from '@playwright/test';
import { chooseLookup } from './fixtures/capture-choices.js';
import { readFile } from 'node:fs/promises';
async function openDishDetails(dialog) {
  const details = dialog.getByRole('button', { name: /More details/ });
  if (await details.getAttribute('aria-expanded') === 'false') await details.click();
}

const png = {name:'synthetic.png', mimeType:'image/png', buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64')};
const imageUrl = `data:image/png;base64,${png.buffer.toString('base64')}`;
// Opening a place on a phone plays a 180ms view transition. Pointer, focus, and scroll
// actions issued inside it are unreliable, so wait for every running animation first.
async function settleMotion(page) {
  await page.evaluate(async () => {
    await Promise.all([...document.getAnimations()].map((animation) => animation.finished.catch(() => {})));
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
}
async function openAccountAction(page, name) {
  await page.getByRole('button',{name:'Open account menu',exact:true}).click();
  const action=page.getByRole('menuitem',{name,exact:true});
  await expect(action).toBeVisible();
  await action.click();
}
test.beforeEach(async ({page}) => {
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  await page.goto('/');
  await page.evaluate(imageUrl => {
    localStorage.clear(); sessionStorage.clear();
    localStorage.setItem('plate-log-data-v1', JSON.stringify([{id:'test-place',name:'Gallery Table',location:'Maadi',cuisine:'Egyptian',visited:[],photos:[],ratings:[],dishes:[{id:'test-dish',name:'Roasted carrots',photo:imageUrl,photos:[{id:'friend-photo',photo:imageUrl+'#friend',contributorName:'Test friend'}],likedBy:[],ratings:[{email:'friend@example.com',name:'Test friend',rating:4,notes:'Sweet and smoky.'}]}]}]));
  }, imageUrl);
  await page.reload();
  await expect(page.locator('.restaurant-row')).toBeVisible();
});

test('guided restaurant preserves answers and saves photos without marking a visit', async ({page}) => {
  await page.getByRole('button',{name:'Add restaurant',exact:true}).click();
  const modal=page.locator('#restaurantModal');
  await modal.getByLabel('Restaurant name', {exact:true}).fill('Synthetic Future Table');
  await chooseLookup(page, modal.locator('#locationSelect'), 'Zamalek', { create: true });
  if (await modal.getByRole('button',{name:/More details/}).getAttribute('aria-expanded') === 'false') await modal.getByRole('button',{name:/More details/}).click();
  await modal.locator('#restaurantCapturePhotos').setInputFiles([png,{...png,name:'second.png'}]);
  await expect(modal.locator('#restaurantCapturePreview img')).toHaveCount(2);
  await expect(modal.locator('#locationSelect')).toHaveValue('Zamalek');
  if (await modal.getByRole('button',{name:/More details/}).getAttribute('aria-expanded') === 'false') await modal.getByRole('button',{name:/More details/}).click();
  await modal.getByRole('button',{name:'Save restaurant',exact:true}).click();
  await expect(modal.getByText('What would you like to do next?')).toBeVisible();
  await modal.getByRole('button',{name:'Done',exact:true}).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('plate-log-data-v1')).find(p => p.name === 'Synthetic Future Table')?.photos?.length ?? 0)).toBe(2);
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('plate-log-data-v1')).find(p=>p.name==='Synthetic Future Table'));
  expect(saved.visited).toEqual([]);
  expect(saved.photos).toHaveLength(2);
  expect(saved.photos.every(p=>p.contributorName==='You')).toBe(true);
  await page.reload();
  const data=await page.evaluate(()=>JSON.parse(localStorage.getItem('plate-log-data-v1')));
  expect(data.find(p=>p.id==='test-place').dishes[0].ratings[0].notes).toBe('Sweet and smoky.');
  expect(data.find(p=>p.id===saved.id).photos).toHaveLength(2);
});

test('a saved place is usable while its photo finishes in the background', async ({ page }) => {
  await page.getByRole('button', { name: 'Add restaurant', exact: true }).click();
  const modal = page.locator('#restaurantModal');
  await modal.getByLabel('Restaurant name', { exact: true }).fill('Background Photo Table');
  await modal.getByRole('button', { name: /More details/ }).click();
  await modal.locator('#restaurantCapturePhotos').setInputFiles(png);
  await expect(modal.locator('#restaurantCapturePreview img')).toHaveCount(1);
  await page.evaluate(() => {
    const original = FileReader.prototype.readAsDataURL;
    FileReader.prototype.readAsDataURL = function delayedRead(blob) {
      setTimeout(() => original.call(this, blob), 1000);
    };
  });
  const started = Date.now();
  await modal.getByRole('button', { name: 'Save restaurant', exact: true }).click();
  await expect(modal.getByText('What would you like to do next?')).toBeVisible();
  await modal.getByRole('button', { name: 'Done', exact: true }).click();
  const usableMs = Date.now() - started;
  const photoCountBeforeUpload = await page.evaluate(() => JSON.parse(localStorage.getItem('plate-log-data-v1')).find(p => p.name === 'Background Photo Table')?.photos?.length ?? 0);
  expect(photoCountBeforeUpload).toBe(0);
  await expect(page.locator('.restaurant-row').getByText('Background Photo Table')).toBeVisible();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('plate-log-data-v1')).find(p => p.name === 'Background Photo Table')?.photos?.length ?? 0)).toBe(1);
  test.info().annotations.push({ type: 'time-to-usable', description: `${usableMs}ms with a 1000ms delayed image-read fixture` });
});

test('a corrupt image stays recoverable and never becomes a broken gallery photo', async ({ page }) => {
  await page.getByRole('button', { name: 'Add restaurant', exact: true }).click();
  const modal = page.locator('#restaurantModal');
  await modal.getByLabel('Restaurant name', { exact: true }).fill('Corrupt Photo Table');
  await modal.getByRole('button', { name: /More details/ }).click();
  await modal.locator('#restaurantCapturePhotos').setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
  await expect(modal.locator('#restaurantCapturePreview img')).toHaveCount(1);
  await modal.getByRole('button', { name: 'Save restaurant', exact: true }).click();
  await expect(modal.getByText('What would you like to do next?')).toBeVisible();
  await modal.getByRole('button', { name: 'Done', exact: true }).click();
  await openAccountAction(page, 'Open settings');
  await expect(page.locator('#photoRecoveryList')).toContainText('Needs retry');
  await expect(page.locator('#photoRecoveryList')).toContainText('could not be opened');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('plate-log-data-v1')).find(p => p.name === 'Corrupt Photo Table'));
  expect(saved.photos).toEqual([]);
});

test('saves the place and preserves the photo when photo persistence fails', async ({page}) => {
  await page.getByRole('button',{name:'Add restaurant',exact:true}).click();
  let modal=page.locator('#restaurantModal');
  await modal.getByLabel('Restaurant name',{exact:true}).fill('Timeout Recovery Table');
  await modal.getByRole('button',{name:/More details/}).click();
  await modal.locator('#restaurantCapturePhotos').setInputFiles(png);
  await expect(modal.locator('#restaurantCapturePreview img')).toHaveCount(1);

  await page.evaluate(() => {
    FileReader.prototype.readAsDataURL = () => { throw new Error('Synthetic photo persistence failure.'); };
  });

  await modal.getByRole('button',{name:'Save restaurant',exact:true}).click();
  await expect(modal.getByText('What would you like to do next?')).toBeVisible();
  await modal.getByRole('button',{name:'Done',exact:true}).click();
  await openAccountAction(page,'Open settings');
  await expect(page.locator('#photoRecoveryList')).toContainText('Needs retry');
  await expect(page.locator('#retryQueuedPhotosButton')).toBeVisible();
  const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('plate-log-data-v1')).find(p=>p.name==='Timeout Recovery Table'));
  expect(stored).toBeTruthy();
  expect(stored.photos).toEqual([]);

  await page.reload();
  await openAccountAction(page,'Open settings');
  await expect(page.locator('#photoRecoveryList img')).toHaveCount(1);
  await page.locator('#retryQueuedPhotosButton').click();
  await expect.poll(() => page.evaluate(()=>JSON.parse(localStorage.getItem('plate-log-data-v1')).find(p=>p.name==='Timeout Recovery Table').photos.length)).toBe(1);
  await expect(page.locator('#photoRecoveryPanel')).toBeHidden();
});

test('keeps the form open when device photo storage is unavailable, then retries', async ({page}) => {
  await page.evaluate(() => {
    window.__originalPhotoPut = IDBObjectStore.prototype.put;
    window.__originalPhotoRead = FileReader.prototype.readAsDataURL;
    IDBObjectStore.prototype.put = () => { throw new Error('Device storage unavailable'); };
    FileReader.prototype.readAsDataURL = () => { throw new Error('Photo upload unavailable'); };
  });
  await page.getByRole('button',{name:'Add restaurant',exact:true}).click();
  const modal=page.locator('#restaurantModal');
  await modal.getByLabel('Restaurant name',{exact:true}).fill('Device Storage Table');
  await modal.getByRole('button',{name:/More details/}).click();
  await modal.locator('#restaurantCapturePhotos').setInputFiles(png);
  await expect(modal.locator('#restaurantCapturePreview')).toContainText('recovery copy unavailable');
  await modal.getByRole('button',{name:'Save restaurant',exact:true}).click();
  await expect(modal.locator('#restaurantErrorSummary')).toContainText('Place saved');
  await expect(modal.locator('#restaurantErrorSummary')).toContainText('Keep this form open');
  await expect(modal.locator('#restaurantCapturePreview img')).toHaveCount(1);
  await page.evaluate(() => { IDBObjectStore.prototype.put = window.__originalPhotoPut; FileReader.prototype.readAsDataURL = window.__originalPhotoRead; });
  await modal.getByRole('button',{name:'Retry photo',exact:true}).click();
  await expect(modal).toBeHidden();
  await expect.poll(() => page.evaluate(()=>JSON.parse(localStorage.getItem('plate-log-data-v1')).find(p=>p.name==='Device Storage Table')?.photos?.length ?? 0)).toBe(1);
});

test('continues after one photo fails and retries only the remaining photo', async ({page}) => {
  await page.getByRole('button',{name:'Add restaurant',exact:true}).click();
  const modal=page.locator('#restaurantModal');
  await modal.getByLabel('Restaurant name',{exact:true}).fill('Partial Photo Table');
  await modal.getByRole('button',{name:/More details/}).click();
  await modal.locator('#restaurantCapturePhotos').setInputFiles([png,{...png,name:'second.png'}]);
  await page.evaluate(() => {
    const original = FileReader.prototype.readAsDataURL;
    FileReader.prototype.readAsDataURL = function (blob) {
      if (!window.__onePhotoFailed) { window.__onePhotoFailed = true; throw new Error('One synthetic image failed'); }
      return original.call(this, blob);
    };
  });
  await modal.getByRole('button',{name:'Save restaurant',exact:true}).click();
  await expect(modal.getByText('What would you like to do next?')).toBeVisible();
  await modal.getByRole('button',{name:'Done',exact:true}).click();
  await expect.poll(() => page.evaluate(()=>JSON.parse(localStorage.getItem('plate-log-data-v1')).find(p=>p.name==='Partial Photo Table')?.photos?.length ?? 0)).toBe(1);
  await openAccountAction(page,'Open settings');
  await expect(page.locator('#photoRecoveryList')).toContainText('Needs retry');
  await page.locator('#retryQueuedPhotosButton').click();
  await expect.poll(() => page.evaluate(()=>JSON.parse(localStorage.getItem('plate-log-data-v1')).find(p=>p.name==='Partial Photo Table')?.photos?.length ?? 0)).toBe(2);
});

function visibleFooterButtons(modal) {
  return modal.locator('.capture-actions > button:visible').evaluateAll((buttons) =>
    buttons.map((button) => {
      const box = button.getBoundingClientRect();
      return { name: button.textContent.trim().replace(/\s+/g, ' '), width: Math.round(box.width), height: Math.round(box.height), y: Math.round(box.y) };
    })
  );
}

test('keeps restaurant and dish primary actions prominent with evenly spaced secondary actions on a phone', async ({page}, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-chromium', 'Phone footer sizing.');
  await page.getByRole('button', { name: 'Add restaurant', exact: true }).click();
  const restaurant = page.locator('#restaurantModal');
  await restaurant.getByLabel('Restaurant name', {exact:true}).fill('Even Footer Table');
  const details = await visibleFooterButtons(restaurant);
  expect(details.map((button) => button.name)).toEqual(['Save restaurant']);
  expect(details[0].height).toBeGreaterThanOrEqual(48);
  await expect(restaurant.getByRole('button', { name: 'Add details', exact: true })).toHaveCount(0);
  await expect(restaurant.getByRole('button', { name: 'Add memories', exact: true })).toHaveCount(0);
  await expect(restaurant.getByRole('button', { name: 'Back', exact: true })).toHaveCount(0);

  await restaurant.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(restaurant).toBeHidden();
  await page.locator('.restaurant-row').click();
  await page.locator('#detailFab').click();
  const dish = page.locator('#dishModal');
  await dish.getByLabel('Dish name').fill('Even footer dish');
  await openDishDetails(dish);
  const photos = await visibleFooterButtons(dish);
  const primary = photos.find(button => button.name === 'Save dish');
  const secondary = photos.filter(button => button.name !== 'Save dish');
  expect(primary.height).toBeGreaterThanOrEqual(48);
  expect(secondary.map(button => button.name)).toEqual(['Save & add another']);
  expect(secondary.every(button => button.height >= 44 && button.height <= 56)).toBe(true);
  expect(Math.abs(primary.y - secondary[0].y)).toBeLessThanOrEqual(2);
  expect(primary.width).toBeGreaterThanOrEqual(140);
  expect(secondary[0].width).toBeGreaterThanOrEqual(160);
  await expect(dish.getByRole('button', { name: 'Back', exact: true })).toHaveCount(0);
});

test('friends photos share one dish with legacy attribution, gallery browsing and unchanged reviews', async ({page}) => {
  await page.locator('.restaurant-row').click();
  const card=page.locator('.dish-card');
  const sheet=page.locator('#dishReviewsSheet');
  await card.locator('[data-action="open-dish-reviews"]').click();
  await expect(sheet).toBeVisible();
  await sheet.getByRole('button',{name:'Add photos',exact:true}).click();
  const modal=page.locator('#photoContributionModal');
  await expect(modal.getByText('Take photo',{exact:true})).toBeVisible();
  await expect(modal.getByText('Choose photos',{exact:true})).toBeVisible();
  await expect(modal.locator('#photoContributionCameraInput')).toHaveAttribute('capture','environment');
  await modal.locator('#photoContributionCameraInput').setInputFiles({...png,name:'camera.png'});
  await modal.locator('#photoContributionInput').setInputFiles({...png,name:'library.png'});
  await expect(modal.locator('#photoContributionPreview img')).toHaveCount(2);
  await modal.getByRole('button',{name:'Add photos',exact:true}).click();
  await expect(modal).toBeHidden();
  await expect(card).toHaveCount(1);
  await sheet.getByRole('button',{name:'View photo 1 of 4 of Roasted carrots'}).click();
  const gallery=page.locator('#sharedGallery');
  const bounds=await gallery.boundingBox();
  for (const control of [gallery.locator('h2'),gallery.locator('[data-gallery-caption]'),gallery.locator('[data-gallery-prev]')]) {
    const box=await control.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(bounds.x);
    expect(box.x+box.width).toBeLessThanOrEqual(bounds.x+bounds.width);
  }
  await expect(gallery.locator('[data-gallery-caption]')).toContainText('Legacy photo · Contributor unavailable');
  await gallery.getByRole('button',{name:'Next photo'}).click();
  await expect(gallery.locator('[data-gallery-caption]')).toContainText('Test friend');
  await page.keyboard.press('ArrowRight');
  await expect(gallery.locator('[data-gallery-caption]')).toContainText('Photo by You');
  const image=gallery.locator('.shared-gallery-image');
  await image.dispatchEvent('pointerdown',{clientX:220});
  await image.dispatchEvent('pointerup',{clientX:60});
  await expect(gallery.locator('[data-gallery-caption]')).toContainText('4 of 4');
  const dish=await page.evaluate(()=>JSON.parse(localStorage.getItem('plate-log-data-v1'))[0].dishes[0]);
  expect(dish.ratings).toEqual([{email:'friend@example.com',name:'Test friend',rating:4,notes:'Sweet and smoky.'}]);
  expect(dish.photos).toHaveLength(3);
  await gallery.locator('[data-gallery-more]').click();
  await gallery.getByRole('button',{name:'Set as main photo',exact:true}).click();
  await gallery.locator('[data-gallery-more]').click();
  await expect(gallery.getByRole('button',{name:'Main photo',exact:true})).toBeDisabled();
  const changed=await page.evaluate(()=>JSON.parse(localStorage.getItem('plate-log-data-v1'))[0].dishes[0]);
  expect(changed.coverPhotoId).toBe(changed.photos[2].id);
  expect(changed.photo).toBe(dish.photo);
  expect(changed.photos).toHaveLength(3);
});

test('guided dish saves multiple photos and repeat entry starts at the first step', async ({page}) => {
  await page.locator('.restaurant-row').click();
  await page.getByRole('button',{name:'Add dish',exact:true}).click();
  const modal=page.locator('#dishModal');
  await modal.getByLabel('Dish name').fill('Synthetic lemon pudding');
  await expect(modal.locator('#saveDishAndAnotherButton')).toBeVisible();
  await openDishDetails(modal);
  await expect(modal.locator('#saveDishAndAnotherButton')).toBeVisible();
  await modal.locator('#dishNotesInput').fill('Bright and silky.');
  await modal.getByRole('button',{name:'Increase dish rating by half a star'}).click();
  await openDishDetails(modal);
  await expect(modal.locator('#saveDishAndAnotherButton')).toBeVisible();
  await modal.locator('#dishPhotoInput').setInputFiles([png,{...png,name:'second.png'}]);
  await expect(modal.locator('#photoPreview img')).toHaveCount(2);
  await page.evaluate(() => {
    const readAsDataUrl = FileReader.prototype.readAsDataURL;
    FileReader.prototype.readAsDataURL = function delayedRead(blob) {
      setTimeout(() => readAsDataUrl.call(this, blob), 250);
    };
  });
  await modal.locator('#saveDishAndAnotherButton').click();
  await expect(modal.getByLabel('Dish name')).toHaveValue('');
  await expect(modal.locator('.capture-progress')).toHaveCount(0);
  await expect(modal.getByRole('button',{name:/More details/})).toHaveAttribute('aria-expanded','false');
  await expect(modal.locator('#dishUploadProgress')).toBeHidden();
  await expect.poll(() => page.evaluate(()=>JSON.parse(localStorage.getItem('plate-log-data-v1'))[0].dishes.find(d=>d.name==='Synthetic lemon pudding')?.photos?.length ?? 0)).toBe(2);
  const dish=await page.evaluate(()=>JSON.parse(localStorage.getItem('plate-log-data-v1'))[0].dishes.find(d=>d.name==='Synthetic lemon pudding'));
  expect(dish.photos).toHaveLength(2);
  expect(dish.ratings[0].notes).toBe('Bright and silky.');
});

test('restores an interrupted dish photo selection and removes its device copy', async ({page}) => {
  await page.locator('.restaurant-row').click();
  await page.getByRole('button',{name:'Add dish',exact:true}).click();
  let modal=page.locator('#dishModal');
  await modal.getByLabel('Dish name').fill('Interrupted upload');
  await openDishDetails(modal);
  await openDishDetails(modal);
  await modal.locator('#dishPhotoInput').setInputFiles(png);
  await expect(modal.locator('#photoPreview img')).toHaveCount(1);

  await page.reload();
  await page.getByRole('button',{name:'Add dish',exact:true}).click();
  modal=page.locator('#dishModal');
  await expect(modal.getByLabel('Dish name')).toHaveValue('Interrupted upload');
  await expect(modal.locator('#photoPreview img')).toHaveCount(1);
  await expect(modal.locator('#dishDraftStatus')).toContainText('selected photo restored from this device');

  await openDishDetails(modal);
  await modal.locator('[aria-label^="Remove "]').click();
  await expect(modal.locator('#photoPreview img')).toHaveCount(0);
  await page.reload();
  await page.getByRole('button',{name:'Add dish',exact:true}).click();
  await openDishDetails(page.locator('#dishModal'));
  await expect(page.locator('#dishModal #photoPreview img')).toHaveCount(0);
});

test('every guided step fits 320px and has no serious automated accessibility findings', async ({page}) => {
  await page.setViewportSize({width:320,height:844});
  const backToPlaces = page.getByRole('button',{name:'Back to places'});
  if (await backToPlaces.isVisible()) await backToPlaces.click();
  await page.addScriptTag({content:await readFile('node_modules/axe-core/axe.min.js','utf8')});
  await page.getByRole('button',{name:'Add restaurant',exact:true}).click();
  const restaurant=page.locator('#restaurantModal');
  await restaurant.getByLabel('Restaurant name', {exact:true}).fill('Synthetic place');
  for(const expanded of [false,true]) {
    if (expanded) await restaurant.getByRole('button',{name:/More details/}).click();
    await page.locator('dialog[open]').evaluate(el=>Promise.all(el.getAnimations({subtree:true}).map(a=>a.finished.catch(()=>{}))));
    const violations=await page.evaluate(async()=> (await axe.run(document.querySelector('dialog[open]'))).violations.filter(v=>['critical','serious'].includes(v.impact)).map(v=>({id:v.id,nodes:v.nodes.map(n=>n.failureSummary)})));
    expect(violations).toEqual([]);
    expect(await restaurant.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(restaurant).toBeHidden();
  const addDish = page.getByRole('button', { name: 'Add dish', exact: true });
  if (!(await addDish.isVisible())) {
    const back = page.getByRole('button', { name: 'Back to places' });
    if (await back.isVisible()) await back.click();
    await page.locator('.restaurant-row').click();
  }
  await addDish.click();
  const dish=page.locator('#dishModal');
  await dish.getByLabel('Dish name').fill('Synthetic dish');
  for(const expanded of [false,true]) {
    if (expanded) await openDishDetails(dish);
    await page.locator('dialog[open]').evaluate(el=>Promise.all(el.getAnimations({subtree:true}).map(a=>a.finished.catch(()=>{}))));
    const violations=await page.evaluate(async()=> (await axe.run(document.querySelector('dialog[open]'))).violations.filter(v=>['critical','serious'].includes(v.impact)).map(v=>({id:v.id,nodes:v.nodes.map(n=>n.failureSummary)})));
    expect(violations).toEqual([]);
    expect(await dish.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  }
});

test('card photos scroll independently, open the selected photo, zoom, and restore from Trash', async ({page}) => {
  await page.locator('.restaurant-row').click();
  const card=page.locator('.dish-card');
  const sheet=page.locator('#dishReviewsSheet');
  await card.locator('[data-action="open-dish-reviews"]').click();
  const track=sheet.locator('.dish-photo-track');
  await expect(track.locator('button')).toHaveCount(2);
  await expect(sheet.getByRole('button',{name:'Previous dish photo'})).toBeDisabled();
  await sheet.getByRole('button',{name:'Next dish photo'}).click();
  await expect(sheet.locator('[data-photo-position]')).toHaveText('2 / 2');
  await expect(page.locator('#sharedGallery')).toBeHidden();
  await sheet.locator('[data-photo-id="friend-photo"]').click();
  const gallery=page.locator('#sharedGallery');
  await expect(gallery.locator('[data-gallery-caption]')).toContainText('2 of 2 · Photo by Test friend');
  await gallery.getByRole('button',{name:'Zoom in',exact:true}).click();
  await expect(gallery.getByRole('button',{name:'Zoom out',exact:true})).toHaveAttribute('aria-pressed','true');
  const viewport=gallery.locator('.gallery-viewport');
  await viewport.dispatchEvent('pointerdown',{pointerId:11,button:0,clientX:200,clientY:200});
  await viewport.dispatchEvent('pointermove',{pointerId:11,clientX:150,clientY:180});
  await viewport.dispatchEvent('pointerup',{pointerId:11,clientX:150,clientY:180});
  await expect(gallery.locator('[data-gallery-caption]')).toContainText('2 of 2');
  await expect(gallery.locator('.shared-gallery-image')).toHaveCSS('transform', /matrix\(2.5/);
  await gallery.getByRole('button',{name:'Zoom out',exact:true}).click();
  await gallery.locator('[data-gallery-more]').click();
  await gallery.getByRole('button',{name:'Move to Trash',exact:true}).click();
  await expect(gallery.getByText('Move this photo to Trash?')).toBeVisible();
  await gallery.getByRole('button',{name:'Move to Trash',exact:true}).click();
  await expect(gallery.locator('[data-gallery-caption]')).toContainText('1 of 1');
  await gallery.getByRole('button',{name:'Close',exact:true}).click();
  await expect(sheet.locator('[data-action="dish-gallery"]')).toHaveCount(1);
  let saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('plate-log-data-v1'))[0].dishes[0]);
  expect(saved.photos).toHaveLength(1); expect(saved.ratings).toHaveLength(1); expect(saved.photoRemovals).toHaveLength(1);
  await page.reload();
  await card.locator('[data-action="open-dish-reviews"]').click();
  await expect(sheet.locator('[data-action="dish-gallery"]')).toHaveCount(1);
  await page.keyboard.press('Escape');
  const backToPlaces = page.getByRole('button',{name:'Back to places'});
  if (await backToPlaces.isVisible()) await backToPlaces.click();
  await openAccountAction(page,'Open Trash');
  await page.locator('.trash-item').filter({hasText:'Photo from Roasted carrots'}).getByRole('button',{name:'Restore'}).click();
  await page.getByRole('button',{name:'Close Trash'}).click();
  await page.locator('.restaurant-row').click();
  await card.locator('[data-action="open-dish-reviews"]').click();
  await expect(sheet.locator('[data-action="dish-gallery"]')).toHaveCount(2);
  saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('plate-log-data-v1'))[0].dishes[0]);
  expect(saved.photoRemovals).toEqual([]); expect(saved.photos).toHaveLength(1);
});

test('one review summary supports tap and keyboard beside a simplified action menu without hold popups', async ({page}) => {
  await page.locator('.restaurant-row').click();
  await expect(page.locator('#detailPanel')).toBeVisible();
  await settleMotion(page);
  const card=page.locator('.dish-card');
  const summary=card.locator('[data-action="open-dish-reviews"]');
  await expect(summary).toBeVisible();
  await expect(card.getByRole('button',{name:/Read review|Edit review|Rate dish/})).toHaveCount(0);
  // Holding on the card does not pop up the old action menu.
  await summary.dispatchEvent('pointerdown',{pointerId:21,button:0,isPrimary:true,clientX:40,clientY:40});
  await page.waitForTimeout(550);
  await expect(page.locator('#dishActionSheet')).toBeHidden();
  await summary.click();
  await expect(page.locator('#dishReviewsSheet')).toBeVisible();
  await expect(page.locator('#dishActionSheet')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.locator('#dishReviewsSheet')).toBeHidden();
  await expect(summary).toBeFocused();
  await page.keyboard.press('Enter'); await expect(page.locator('#dishReviewsSheet')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#dishReviewsSheet')).toBeHidden();
  await card.getByRole('button',{name:'More actions for Roasted carrots'}).click();
  await expect(page.locator('#dishActionSheet .place-action-item:visible')).toHaveCount(2);
  await expect(page.locator('#dishActionSheet .place-action-item:visible')).toHaveText(['Edit dish details','Move dish to Trash']);
  await expect(page.locator('#dishActionSheet').getByRole('button',{name:'Add photos',exact:true})).toHaveCount(0);
  await page.locator('#closeDishActionSheet').click();
  await summary.click();
  await expect(page.locator('#dishReviewsSheet')).toContainText('Sweet and smoky.');
  await expect(page.locator('#dishReviewsWriteButton')).toHaveText('Rate dish');
});

test('pinch zoom resets between photos and gallery controls meet accessibility requirements', async ({page}) => {
  await page.locator('.restaurant-row').click();
  await page.locator('.dish-card [data-action="open-dish-reviews"]').click();
  await page.locator('#dishReviewsSheet .dish-gallery-cover').first().click();
  const gallery=page.locator('#sharedGallery');
  const viewport=gallery.locator('.gallery-viewport');
  await viewport.dispatchEvent('pointerdown',{pointerId:31,button:0,clientX:100,clientY:150});
  await viewport.dispatchEvent('pointerdown',{pointerId:32,button:0,clientX:200,clientY:150});
  await viewport.dispatchEvent('pointermove',{pointerId:32,clientX:300,clientY:150});
  await expect(gallery.locator('[data-gallery-zoom]')).toHaveAttribute('aria-pressed','true');
  await viewport.dispatchEvent('pointerup',{pointerId:31,clientX:100,clientY:150});
  await viewport.dispatchEvent('pointerup',{pointerId:32,clientX:300,clientY:150});
  await gallery.getByRole('button',{name:'Next photo'}).click();
  await expect(gallery.locator('[data-gallery-zoom]')).toHaveAttribute('aria-pressed','false');
  await page.addScriptTag({content:await readFile('node_modules/axe-core/axe.min.js','utf8')});
  const violations=await page.evaluate(async()=> (await axe.run(document.querySelector('#sharedGallery'))).violations.filter(v=>['serious','critical'].includes(v.impact)).map(v=>({id:v.id,nodes:v.nodes.map(n=>n.failureSummary)})));
  expect(violations).toEqual([]);
});

test('a real touch swipe changes the card photo without opening the gallery or leaving the place', async ({page},testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-chromium','Native touch input contract.');
  await page.locator('.restaurant-row').click();
  await expect(page.locator('#detailPanel')).toBeVisible();
  await settleMotion(page);
  await page.locator('.dish-card [data-action="open-dish-reviews"]').click();
  const sheet=page.locator('#dishReviewsSheet');
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('[data-photo-position]')).toHaveText('1 / 2');
  const track=sheet.locator('.dish-photo-track');
  await expect(track).toBeVisible();
  await expect(async () => {
    await expect(track).toBeAttached();
    await track.scrollIntoViewIfNeeded();
  }).toPass();
  const box=await track.boundingBox();
  expect(box).toBeTruthy();
  const session=await page.context().newCDPSession(page);
  const start=box.x+box.width*.85, end=box.x+box.width*.15, y=box.y+Math.min(box.height/2,100);
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:start,y}]});
  for(let step=1;step<=6;step++) await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:start+(end-start)*step/6,y}]});
  await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await expect(sheet.locator('[data-photo-position]')).toHaveText('2 / 2');
  await expect(page.locator('#sharedGallery')).toBeHidden();
  await expect(page.locator('#detailPanel')).toBeVisible();
  await expect(page).toHaveURL(/place=test-place/);
  await session.detach();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await page.getByRole('button',{name:'Back to places'}).click();
  await expect(page.locator('.restaurant-row')).toBeVisible();
  await page.locator('.restaurant-row').click();
  await page.locator('.dish-card [data-action="open-dish-reviews"]').click();
  await expect(sheet.locator('[data-photo-position]')).toHaveText('2 / 2');
});

test('a vertical swipe on a dish photo scrolls the restaurant and keeps tap-to-zoom', async ({page},testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-chromium','Native touch input contract.');
  await page.locator('.restaurant-row').click();
  await expect(page.locator('#detailPanel')).toBeVisible();
  await settleMotion(page);
  await page.locator('.dish-card [data-action="open-dish-reviews"]').click();
  const sheet=page.locator('#dishReviewsSheet');
  const body=page.locator('#dishReviewsBody');
  const track=sheet.locator('.dish-photo-track');
  await expect(track).toHaveCSS('touch-action','pan-y');
  await expect(track.locator('.dish-gallery-cover').first()).toHaveCSS('touch-action','pan-y');
  await body.evaluate((el) => {
    const filler=document.createElement('div');
    filler.dataset.scrollFiller='true';
    filler.style.height=`${el.clientHeight + 500}px`;
    el.append(filler);
  });
  const box=await track.boundingBox();
  expect(box).toBeTruthy();
  const session=await page.context().newCDPSession(page);
  const x=box.x+box.width/2;
  const startY=box.y+Math.min(box.height*0.7,140);
  const endY=Math.max(box.y+20,startY-160);
  const before=await body.evaluate((el)=>el.scrollTop);
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y:startY}]});
  for(let step=1;step<=6;step++) await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:startY+(endY-startY)*step/6}]});
  await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await expect(sheet.locator('[data-photo-position]')).toHaveText('1 / 2');
  await expect(page.locator('#sharedGallery')).toBeHidden();
  await session.detach();
  const gesture=await track.evaluate(() => {
    const el=document.querySelector('#dishReviewsSheet .dish-photo-track');
    const start=new Event('touchstart',{bubbles:true,cancelable:true});
    Object.defineProperty(start,'touches',{value:[{clientX:120,clientY:220}]});
    el.dispatchEvent(start);
    const move=new Event('touchmove',{bubbles:true,cancelable:true});
    Object.defineProperty(move,'touches',{value:[{clientX:118,clientY:80}]});
    el.dispatchEvent(move);
    return {prevented:move.defaultPrevented,scrollLeft:el.scrollLeft};
  });
  expect(gesture.prevented).toBe(false);
  expect(gesture.scrollLeft).toBe(0);
  await track.locator('.dish-gallery-cover').first().click();
  const gallery=page.locator('#sharedGallery');
  await expect(gallery).toBeVisible();
  await gallery.getByRole('button',{name:'Zoom in',exact:true}).click();
  await expect(gallery.getByRole('button',{name:'Zoom out',exact:true})).toHaveAttribute('aria-pressed','true');
  await gallery.getByRole('button',{name:'Close',exact:true}).click();
  await expect(gallery).toBeHidden();
  await track.hover();
  await page.mouse.wheel(0, 500);
  await expect.poll(async()=>body.evaluate((el)=>el.scrollTop)).toBeGreaterThan(before);
});

async function openPhotoReview(page) {
  if (!(await page.locator('#detailPanel').isVisible())) await page.locator('.restaurant-row').click();
  const sheet = page.locator('#dishReviewsSheet');
  if (!(await sheet.isVisible())) await page.locator('.dish-card [data-action="open-dish-reviews"]').click();
  await sheet.getByRole('button', { name: 'Add photos', exact: true }).click();
  return page.locator('#photoContributionModal');
}

test('dish photo contribution is photo-only and preserves reviews and their drafts', async ({page}) => {
  const before = await page.evaluate(()=>JSON.parse(localStorage.getItem('plate-log-data-v1'))[0].dishes[0].ratings);
  const modal = await openPhotoReview(page);
  await expect(modal.getByRole('checkbox')).toHaveCount(0);
  await expect(modal.getByRole('slider')).toHaveCount(0);
  await page.evaluate(() => sessionStorage.setItem('foodlog-dish-review-draft-v1:you:test-dish', JSON.stringify({rating:2,notes:'Unsaved personal review'})));
  await modal.getByRole('button',{name:'Add photos',exact:true}).click();
  await expect(modal.locator('#photoContributionStatus')).toContainText('Choose at least one photo');
  await modal.locator('#photoContributionInput').setInputFiles(png);
  await modal.getByRole('button',{name:'Add photos',exact:true}).click();
  await expect(modal).toBeHidden();
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('plate-log-data-v1'))[0].dishes[0].photos.length)).toBe(2);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('plate-log-data-v1'))[0].dishes[0].ratings)).toEqual(before);
  expect(await page.evaluate(()=>sessionStorage.getItem('foodlog-dish-review-draft-v1:you:test-dish'))).toContain('Unsaved personal review');
});

test('dish More deletes the whole dish; own-review deletion stays in its focused editor', async ({page}) => {
  await page.locator('.restaurant-row').click();
  const card=page.locator('.dish-card');
  const sheet=page.locator('#dishReviewsSheet');
  await card.getByRole('button',{name:'More actions for Roasted carrots'}).click();
  const more=page.locator('#dishActionSheet');
  await expect(more.getByRole('button',{name:'Move your review to Trash',exact:true})).toHaveCount(0);
  await expect(more.getByRole('button',{name:'Add photos',exact:true})).toHaveCount(0);
  await expect(more.getByRole('button',{name:/Reviews|Add a review/})).toHaveCount(0);
  await more.getByRole('button',{name:'Move dish to Trash',exact:true}).click();
  await page.locator('#confirmDialogCancel').click();
  await expect(more).toBeVisible();
  await more.getByRole('button',{name:'Close dish actions',exact:true}).click();
  await card.locator('[data-action="open-dish-reviews"]').click();
  await sheet.getByRole('button',{name:'Rate dish',exact:true}).click();
  const review=page.locator('#dishReviewModal');
  await review.getByRole('button',{name:'Increase review rating by half a star'}).click();
  await review.getByLabel('Your review (optional)').fill('My own review');
  await review.getByRole('button',{name:'Save my review',exact:true}).click();
  await card.locator('[data-action="open-dish-reviews"]').click();
  await sheet.getByRole('button',{name:'Edit review',exact:true}).click();
  await review.getByRole('button',{name:'Move my review to Trash',exact:true}).click();
  await expect(review).toBeHidden();
  let saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('plate-log-data-v1'))[0].dishes[0]);
  expect(saved.ratings.find(r=>r.email==='friend@example.com').deletedAt).toBeFalsy();
  expect(saved.ratings.find(r=>r.email!=='friend@example.com').deletedAt).toBeTruthy();
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  await card.locator('[data-action="open-dish-reviews"]').click();
  await expect(sheet.getByRole('button',{name:'Edit review',exact:true})).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  const before=await page.evaluate(()=>JSON.parse(localStorage.getItem('plate-log-data-v1'))[0].dishes[0]);
  await card.getByRole('button',{name:'More actions for Roasted carrots'}).click();
  await more.getByRole('button',{name:'Move dish to Trash',exact:true}).click();
  await page.locator('#confirmDialogConfirm').click();
  await expect(card).toHaveCount(0);
  saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('plate-log-data-v1'))[0].dishes[0]);
  expect(saved.deletedAt).toBeTruthy();
  expect(saved.ratings).toEqual(before.ratings);
  expect(saved.photos).toEqual(before.photos);
  expect(saved.photo).toBe(before.photo);
  await expect(more).toBeHidden();
  await expect(page.locator('#detailPanel [data-action="add-dish"]')).toBeFocused();
  const back=page.getByRole('button',{name:'Back to places',exact:true});
  if (await back.isVisible()) await back.click();
  await openAccountAction(page,'Open Trash');
  await page.locator('.trash-item').filter({has:page.locator('[data-restore-type="dish"]')}).getByRole('button',{name:'Restore',exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('plate-log-data-v1'))[0].dishes[0].deletedAt)).toBeNull();
  await page.getByRole('button',{name:'Close Trash'}).click();
  await page.locator('.restaurant-row').click();
  await expect(page.locator('.dish-card')).toBeVisible();
});

test('first dish photo save succeeds when device storage is unavailable, without reselection', async ({page}) => {
  await page.locator('.restaurant-row').click();
  await page.getByRole('button',{name:'Add dish',exact:true}).click();
  const modal=page.locator('#dishModal');
  await modal.getByLabel('Dish name').fill('One selection is enough');
  await openDishDetails(modal);
  await modal.getByRole('button',{name:'Increase dish rating by half a star'}).click();
  await modal.locator('#dishNotesInput').fill('Keep this review too.');
  await page.evaluate(()=> {
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      if(this.name==='items') throw new DOMException('Synthetic device quota failure','QuotaExceededError');
      return put.apply(this,args);
    };
  });
  await modal.locator('#dishPhotoInput').setInputFiles(png);
  await expect(modal.locator('#photoPreview img')).toHaveCount(1);
  await modal.getByRole('button',{name:'Save dish',exact:true}).click();
  await expect(modal).toBeHidden();
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('plate-log-data-v1'))[0].dishes.find(d=>d.name==='One selection is enough'));
  expect(saved.photos).toHaveLength(1);
  expect(saved.ratings[0].notes).toBe('Keep this review too.');
});

test('immediate Save includes the entire photo batch and never rereads an expired picker File', async ({page}) => {
  await page.locator('.restaurant-row').click();
  await page.getByRole('button',{name:'Add dish',exact:true}).click();
  const modal=page.locator('#dishModal');
  await modal.getByLabel('Dish name').fill('Fast photo batch');
  await openDishDetails(modal);
  await page.evaluate(()=> {
    const arrayBuffer=File.prototype.arrayBuffer;
    const reads=new WeakSet();
    File.prototype.arrayBuffer=async function(){
      if(reads.has(this)) throw new DOMException('Synthetic picker handle expired','NotReadableError');
      reads.add(this);
      const bytes=await arrayBuffer.call(this);
      await new Promise(resolve=>setTimeout(resolve,500));
      return bytes;
    };
  });
  await modal.locator('#dishPhotoInput').setInputFiles([png,{...png,name:'second-selection.png'}]);
  await modal.getByRole('button',{name:'Save dish',exact:true}).click();
  await expect(modal).toBeHidden();
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('plate-log-data-v1'))[0].dishes.find(d=>d.name==='Fast photo batch')?.photos?.length ?? 0)).toBe(2);
  const rows=await page.evaluate(async()=>{
    const db=await new Promise(resolve=>{const r=indexedDB.open('foodlog-photo-queue-v1');r.onsuccess=()=>resolve(r.result);});
    const items=await new Promise(resolve=>{const r=db.transaction('items').objectStore('items').getAll();r.onsuccess=()=>resolve(r.result);});
    db.close();return items;
  });
  expect(rows).toHaveLength(0);
});

test('dish card exposes review and photo contributions without opening More', async ({page}) => {
  await page.locator('.restaurant-row').click();
  const card=page.locator('.dish-card');
  const sheet=page.locator('#dishReviewsSheet');
  await card.locator('[data-action="open-dish-reviews"]').click();
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('button',{name:'Rate dish',exact:true})).toBeVisible();
  await expect(sheet.getByRole('button',{name:'Add photos',exact:true})).toBeVisible();
  await sheet.getByRole('button',{name:'Rate dish',exact:true}).click();
  await expect(page.locator('#dishReviewModal')).toBeVisible();
  await page.locator('#dishReviewModal').getByRole('button',{name:'Increase review rating by half a star'}).click();
  await page.locator('#dishReviewModal').getByRole('button',{name:'Save my review',exact:true}).click();
  await card.locator('[data-action="open-dish-reviews"]').click();
  await expect(sheet.getByRole('button',{name:'Add a note',exact:true})).toBeVisible();
  await sheet.getByRole('button',{name:'Add photos',exact:true}).click();
  await expect(page.locator('#photoContributionModal')).toBeVisible();
  await expect(page.locator('#dishActionSheet')).toBeHidden();
});
