import {test,expect} from '@playwright/test';
import {rows} from './fixtures/navigation.js';

async function startup(page,{approved=true,guest=false,empty=false,photos=false,missingColumns=[]}={}){
 const collection=empty?[]:rows.map(row=>photos?{
  ...row,
  restaurant_photos:[{id:row.id+"-cover",photo_path:"cover.jpg",thumb_path:"cover-thumb.jpg"}]
 }:row);
 await page.route('**/*',route=>{
  const u=new URL(route.request().url());if(u.hostname!=='127.0.0.1')return route.abort();
  if(u.pathname==='/config.js')return route.fulfill({contentType:'text/javascript',body:"window.PLATE_LOG_CONFIG={supabaseUrl:'https://startup-fixture.supabase.co',supabasePublishableKey:'fixture-key'};"});
  if(u.pathname==='/vendor/supabase-2.110.8.js')return route.fulfill({contentType:'text/javascript',body:`
   const rows=${JSON.stringify(collection)};
   const missingColumns=${JSON.stringify(missingColumns)};
   const session=${guest?'null':JSON.stringify({user:{id:'fixture-editor',email:'fixture@example.com'}})};
   const sessionReady=new Promise(r=>window.__releaseSession=r),accessReady=new Promise(r=>window.__releaseAccess=r),dataReady=new Promise(r=>window.__releaseData=r);
   window.__collectionSelects=[];
   window.__thumbProbes=0;
   class Query{constructor(table){this.table=table;}select(columns){this.columns=columns;return this;}eq(){return this;}is(){return this;}in(){return this;}not(){return this;}order(){return this;}limit(){return this;}abortSignal(){return this;}upsert(){return this;}insert(){return this;}delete(){return this;}
    async maybeSingle(){if(this.table==='approved_users'){window.__checkingAccess=true;await accessReady;return {data:${approved?"{email:'fixture@example.com'}":'null'},error:null};}return {data:null,error:null};}
    then(resolve,reject){return (async()=>{
     if(this.table==='restaurant_photos') window.__thumbProbes++;
     if(this.table!=='restaurants') return {data:[],error:null};
     window.__readingData=true;
     window.__collectionSelects.push(this.columns);
     await dataReady;
     const missing=missingColumns.find(column=>this.columns.includes(column));
     if(missing) return {data:null,error:{code:'42703',message:'column '+missing+' does not exist'}};
     const data=this.columns.includes('thumb_path')?rows:rows.map(row=>({...row,restaurant_photos:row.restaurant_photos.map(({thumb_path,...photo})=>photo)}));
     return {data,error:null};
    })().then(resolve,reject);}}
   const channel={on(){return this;},subscribe(){return this;}};
   window.supabase={createClient:()=>({auth:{getSession:async()=>{await sessionReady;return {data:{session},error:null};},onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},from:t=>new Query(t),rpc:async()=>({data:[],error:null}),channel:()=>channel,storage:{from:()=>({getPublicUrl:path=>({data:{publicUrl:${photos?"path ? '/icons/foodlog-portrait-192.png?photo='+encodeURIComponent(path) : ''":"''"}}})})}})};
  `});return route.continue();
 });
 await page.goto('/');
 await expect.poll(()=>page.evaluate(()=>typeof window.__releaseSession)).toBe('function');
}

test('initial HTML hides the empty-journal hero before application JavaScript arrives',async({page})=>{
 let release;const gate=new Promise(r=>release=r);
 await page.route('**/app.js*',async route=>{await gate;await route.continue();});
 try{await page.goto('/',{waitUntil:'commit'});await expect(page.locator('.hero-panel')).toBeHidden();}finally{release();}
});
test('the initial shell reserves playlist and count geometry while scripts load',async({page})=>{
 let release;const gate=new Promise(r=>release=r);
 await page.route('**/app.js*',async route=>{await gate;await route.continue();});
 try{
  await page.goto('/',{waitUntil:'commit'});
  await expect(page.locator('#playlistSwitcher .playlist-chip')).toBeVisible();
  await expect(page.locator('#playlistSwitcher .playlist-chip')).toBeDisabled();
  expect((await page.locator('#playlistSwitcher').boundingBox()).height).toBeGreaterThanOrEqual(44);
  await expect(page.locator('#visitFilter .visit-chip-count')).toHaveCount(3);
  await expect(page.locator('#wantToGoFilterButton')).toBeDisabled();
  await expect(page.locator('#restaurantList [data-loading]')).toHaveCount(4);
  await expect(page.locator('#restaurantList .restaurant-ticket-media').first()).toBeVisible();
  const shellHeight = (await page.locator('.list-header').boundingBox()).height;
  release();
  await expect(page.locator('#playlistSwitcher .playlist-chip').first()).toBeEnabled();
  expect((await page.locator('.list-header').boundingBox()).height).toBe(shellHeight);
 }finally{release();}
});
for(const approved of [true,false])test(`startup waits for real access and collection results (${approved?'approved':'waiting'} account)`,async({page},testInfo)=>{
 const isMobile=testInfo.project.name.includes('mobile');
 const savedTrigger=page.locator(isMobile?'#mobileDockSavedButton':'#wantToGoFilterButton');
 const addTrigger=page.locator(isMobile?'#dockAddButton':'#quickAddButton');
 await startup(page,{approved});await expect(page.locator('.hero-panel')).toBeHidden();await expect(page.locator('#guestAccess')).toBeHidden();
 await expect(page.locator('#playlistSwitcher [data-playlist="all"]')).toHaveCount(1);
 await expect(page.locator('#playlistSwitcher .playlist-chip')).toHaveCount(1);
 await expect(savedTrigger).toBeVisible();await expect(savedTrigger).toBeDisabled();
 await expect(addTrigger).toBeDisabled();
 await page.evaluate(()=>window.__releaseSession());await expect.poll(()=>page.evaluate(()=>window.__checkingAccess)).toBe(true);
 await expect(page.locator('#guestAccess')).toBeHidden();await expect(page.locator('.hero-panel')).toBeHidden();
 await page.evaluate(()=>window.__releaseAccess());await expect.poll(()=>page.evaluate(()=>window.__readingData)).toBe(true);
 if(approved){await expect(savedTrigger).toBeEnabled();await expect(addTrigger).toBeEnabled();}
 else await expect(savedTrigger).toBeHidden();
 if(approved)await expect(page.locator('#guestAccess')).toBeHidden();else await expect(page.locator('#guestAccessTitle')).toHaveText('Waiting for approval');
 await expect(page.locator('.hero-panel')).toBeHidden();await page.evaluate(()=>window.__releaseData());await expect(page.locator('.restaurant-row[data-id]')).toHaveCount(2);await expect(page.locator('.hero-panel')).toBeHidden();
});
test('a real matching service-worker installation does not reload the new document',async({browser})=>{
 const context=await browser.newContext({serviceWorkers:'allow'});const page=await context.newPage();
 try{
  await startup(page);const origin=await page.evaluate(()=>performance.timeOrigin);
  await expect.poll(()=>page.evaluate(()=>Boolean(navigator.serviceWorker.controller)),{timeout:10000}).toBe(true);
  await page.waitForTimeout(1700);
  expect(await page.evaluate(()=>performance.timeOrigin)).toBe(origin);
  await page.evaluate(()=>window.__releaseSession());await page.evaluate(()=>window.__releaseAccess());await page.evaluate(()=>window.__releaseData());
  await expect(page.locator('.restaurant-row[data-id]')).toHaveCount(2);
 }finally{await context.close();}
});
test('genuine guest access and an empty collection remain available after startup',async({page})=>{
 await startup(page,{guest:true,empty:true});await expect(page.locator('#guestAccess')).toBeHidden();await expect(page.locator('.hero-panel')).toBeHidden();
 await page.evaluate(()=>window.__releaseSession());await expect(page.locator('#guestAccessTitle')).toHaveText('Browsing as a guest');
 await expect(page.locator('.hero-panel')).toBeHidden();await expect.poll(()=>page.evaluate(()=>window.__readingData)).toBe(true);
 await page.evaluate(()=>window.__releaseData());await expect(page.locator('.hero-panel')).toBeVisible();await expect(page.locator('#guestGoogleSignInButton')).toBeVisible();
});

for (const missingColumns of [[], ['thumb_path', 'verdict', 'journal_section', 'additional_locations']]) {
  test(`guest startup uses the collection read to detect photo support (${missingColumns.length ? 'legacy' : 'current'} schema)`, async ({ page }) => {
    await startup(page, { guest: true, photos: true, missingColumns });
    await page.evaluate(() => window.__releaseSession());
    await expect.poll(() => page.evaluate(() => window.__collectionSelects.length)).toBe(1);
    const before = await page.evaluate(() => ({
      select: window.__collectionSelects[0],
      probes: window.__thumbProbes
    }));
    expect(before.select).toContain('thumb_path');
    expect(before.probes).toBe(0);

    await page.evaluate(() => window.__releaseData());
    const images = page.locator('.restaurant-row[data-id] .restaurant-ticket-media img');
    await expect(images).toHaveCount(2);
    const collections = await page.evaluate(() => window.__collectionSelects);
    expect(collections).toHaveLength(1 + missingColumns.length);
    missingColumns.forEach((column, index) => {
      expect(collections[index]).toContain(column);
      expect(collections[index + 1]).not.toContain(column);
    });
    await expect(images.first()).toHaveAttribute('src', missingColumns.length ? /photo=cover\.jpg$/ : /photo=cover-thumb\.jpg$/);
  });
}
