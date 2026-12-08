import { test, expect } from '@playwright/test';
import { mkdir, readFile } from 'node:fs/promises';
import { boot, openA, rows, settled } from './fixtures/navigation.js';

// Mocked public cloud responses; no external requests or production writes.
const fixture = structuredClone(rows);
fixture[0].restaurant_ratings = [
  {rater_email:'one@example.com',rater_name:'Sam',rating:4,notes:'Friendly service and a relaxed room.',updated_at:'2026-10-25T10:00:00Z'},
  {rater_email:'two@example.com',rater_name:'Alex',rating:5,notes:'',updated_at:'2026-10-25T10:00:00Z'}
];
fixture[0].restaurant_photos = [{id:'room-photo',photo_path:'fixture/room.jpg',created_at:'2026-10-25T10:00:00Z'}];
fixture[0].dishes.forEach((dish,i) => {
  dish.name = ['Roasted aubergine','Lemon chicken','Garden salad','Chocolate tart'][i];
  dish.dish_ratings = [{rater_email:'one@example.com',rater_name:'Sam',rating:4+i*.25,notes:'Fresh flavours, nicely cooked. A dish I would order again.',updated_at:'2026-10-25T10:00:00Z'}];
});

for (const theme of ['light','dark']) test(`${theme} dishes lead and photo-led entries retain full content`, async ({page}, info) => {
  await page.addInitScript(theme => { localStorage.setItem('plate-log-theme',theme);localStorage.setItem('foodlog-detail-swipe-hint-seen-v1','1'); },theme);
  await boot(page,'/',{fixture}); await openA(page);
  const detail=page.locator('#detailPanel'), nav=detail.locator('.detail-section-nav'), first=detail.locator('.dish-card').first();
  // The restored restaurant photograph leads; dishes remain the first content section.
  await expect(detail.locator('.detail-name-row h2')).toBeInViewport();
  const heroBox=await detail.locator('.detail-hero').boundingBox();
  expect(heroBox.height).toBeGreaterThanOrEqual(180);
  expect(heroBox.width).toBeGreaterThan((await detail.boundingBox()).width*.85);
  await expect(detail.locator('[role=tab]')).toHaveCount(3);
  await expect(detail.locator('.rating-summary-pill')).toContainText('(2)');
  await detail.locator('[data-action=open-restaurant-reviews]').first().click();
  await expect(page.locator('#restaurantReviewsOverview')).toBeHidden();
  await expect(page.locator('#restaurantReviewsSheet .ratings-list .rating-row')).toHaveCount(1);
  await expect(page.locator('#restaurantReviewsSheet .also-rated-list .also-rated-row')).toHaveCount(1);
  await detail.locator('#detail-tab-dishes').click();
  const thumbSize=await first.locator('.dish-thumb').boundingBox();
  expect(thumbSize.width).toBeGreaterThanOrEqual(96);
  expect(thumbSize.height).toBeCloseTo(thumbSize.width,1);
  await expect(nav.locator('[data-section=dishes]')).toHaveAttribute('aria-selected','true');
  const capture=async name=>{
    await page.evaluate(async()=>Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{}))));
    await page.screenshot({path:info.outputPath(`${name}-${theme}-${info.project.name}.png`)});
  };
  await capture('entry');
  await nav.locator('[data-section=dishes]').click();
  await expect(nav.locator('[data-section=dishes]')).toBeFocused();
  await expect(first.getByRole('heading',{name:'Roasted aubergine'})).toBeInViewport();
  await first.locator('[data-action=open-dish-reviews]').click();
  const dishSheet=page.locator('#dishReviewsSheet');
  await expect(dishSheet).toContainText('Fresh flavours, nicely cooked. A dish I would order again.');
  await expect(dishSheet.locator('.review-updated-time')).toHaveCount(1);
  await dishSheet.getByRole('button',{name:'Next dish photo',exact:true}).click();
  await expect(dishSheet.locator('[data-photo-position]')).toHaveText('2 / 2');
  await dishSheet.locator('[data-action=dish-gallery]').nth(1).click();
  await expect(page.locator('#sharedGallery')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await capture('comparison');
  await nav.locator('[data-section=reviews]').click();
  await expect(page.locator('#restaurantReviewsSheet')).toBeVisible();
  await expect(nav.locator('[data-section=reviews]')).toBeFocused();
  await expect(nav).toBeInViewport();
  await capture('restaurant-reviews');
  await nav.locator('[data-section=photos]').click();
  await expect(nav.locator('[data-section=photos]')).toBeFocused();
  await expect(nav.locator('[data-section=photos]')).toHaveAttribute('aria-selected','true');
  await expect(nav).toBeInViewport();
  await page.addScriptTag({content:await readFile('node_modules/axe-core/axe.min.js','utf8')});
  const failures=await page.evaluate(async()=>(await axe.run(document.querySelector('#detailPanel'),{runOnly:{type:'rule',values:['color-contrast','button-name','aria-valid-attr-value']}})).violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})));
  expect(failures).toEqual([]);
  expect(await detail.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
});

test('first-open places reset scroll and returning places retain their position',async({page},info)=>{
  if(info.project.name!=='desktop-chromium') test.skip();
  await page.setViewportSize({ width: 1280, height: 620 });
  await boot(page,'/',{fixture});await openA(page);
  const detail=page.locator('#detailPanel');
  await detail.locator('.detail-section-nav [data-section=photos]').click();
  const previous=await detail.evaluate(el => { el.scrollTop = 260; return el.scrollTop; });
  expect(previous).toBeGreaterThan(100);
  await page.locator('.restaurant-row[data-id=place-B]').click();await settled(page);
  await expect.poll(()=>detail.evaluate(el=>el.scrollTop)).toBe(0);
  await expect(detail.getByRole('heading',{name:'Place B',exact:true})).toBeInViewport();
  await openA(page);
  await expect.poll(()=>detail.evaluate(el=>el.scrollTop)).toBeCloseTo(previous,0);
});

test('320px menu keeps names and navigation usable',async({page})=>{
  await page.setViewportSize({width:320,height:740});await boot(page,'/',{fixture});await openA(page);
  const detail=page.locator('#detailPanel');
  await expect(detail.locator('.detail-name-row h2')).toBeInViewport();
  expect(await detail.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await detail.locator('.detail-section-nav [data-section=reviews]').click();
  await expect(page.locator('#restaurantReviewsSheet')).toBeVisible();
  expect(await page.locator('#restaurantReviewsSheet').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
});
