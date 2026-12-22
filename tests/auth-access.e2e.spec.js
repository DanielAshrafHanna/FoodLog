import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
const authMock = `
window.__authCalls=[]; window.__authSession=null; window.__authApproved=false;
window.__authError=null; window.__publicPlaces=[]; window.__signupSession=false; window.__pendingWrites=[];
const session=()=>({user:{id:'signup-user',email:'new@example.com',user_metadata:{full_name:'New user',is_admin:true},app_metadata:{provider:'email'}}});
class Query {
 constructor(table){this.table=table;}
 select(){return this;} eq(){return this;} is(){return this;} in(){return this;} not(){return this;} order(){return this;} limit(){return this;}
 abortSignal(){return this;}
 insert(row){if(this.table==='pending_approvals')window.__pendingWrites.push(row);return this;}
 update(){return this;} upsert(){return this;} delete(){return this;}
 maybeSingle(){return Promise.resolve({data:this.table==='approved_users'&&window.__authApproved?{email:'new@example.com'}:null,error:null});}
 then(resolve,reject){return Promise.resolve({data:this.table==='restaurants'?window.__publicPlaces:[],error:null}).then(resolve,reject);}
}
async function authCall(method,args){
 window.__authCalls.push({method,args});
 if(window.__authDelay)await new Promise(resolve=>{window.__finishAuth=resolve;});
 if(window.__authError)return {data:{session:null},error:window.__authError};
 if(method==='signInWithPassword'||method==='signInWithIdToken'||(method==='signUp'&&window.__signupSession))window.__authSession=session();
 return {data:{session:window.__authSession,user:method==='signUp'?{id:'signup-user'}:null},error:null};
}
const channel={on(){return this;},subscribe(){return this;}};
window.supabase={createClient:()=>({
 auth:{getSession:()=>Promise.resolve({data:{session:window.__authSession},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),
 signUp:args=>authCall('signUp',args),signInWithPassword:args=>authCall('signInWithPassword',args),signInWithOAuth:args=>authCall('signInWithOAuth',args),signInWithIdToken:args=>authCall('signInWithIdToken',args),resend:args=>authCall('resend',args),signOut:()=>Promise.resolve({error:null})},
 from:table=>new Query(table),rpc:()=>Promise.resolve({data:[],error:null}),channel:()=>channel,
 storage:{from:()=>({getPublicUrl:()=>({data:{publicUrl:''}})})}
})};`;
test.beforeEach(async({page})=>{
 await page.route('**/*', route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
 await page.route('**/config.js*',route=>route.fulfill({contentType:'text/javascript',body:"window.PLATE_LOG_CONFIG={supabaseUrl:'https://auth-fixture.supabase.co',supabasePublishableKey:'fixture-key'};"}));
 await page.route('**/vendor/supabase-2.110.8.js',route=>route.fulfill({contentType:'text/javascript',body:authMock}));
 await page.goto('/');
 await expect(page.locator('#guestAccess')).toBeVisible();
});
// Phones show one Sign in button; both methods live in the dialog it opens.
async function googleButton(page,info){
 if(!info.project.name.includes('mobile'))return page.locator('#guestGoogleSignInButton');
 await page.getByRole('button',{name:'Sign in',exact:true}).click();
 return page.locator('#googleSignInButton');
}
async function emailForm(page,signup=false){
 await page.locator('#guestEmailSignInButton').click();
 const modal=page.locator('#authModal');
 if(signup)await modal.locator('#authSignUpMode').click();
 await modal.getByLabel('Email',{exact:true}).fill(' New@example.com ');
 await modal.getByLabel('Password',{exact:true}).fill('long-fixture-password');
 return modal;
}
test('Google is one step away on phones, visible on desktop, and uses the existing OAuth callback',async({page},info)=>{
 await expect(page.locator('#settingsModal')).toBeHidden();
 await googleButton(page,info).then(button=>button.click());
 const calls=await page.evaluate(()=>window.__authCalls);
 expect(calls).toHaveLength(1);expect(calls[0].method).toBe('signInWithOAuth');
 expect(calls[0].args.provider).toBe('google');
 expect(calls[0].args.options.redirectTo).toBe('http://127.0.0.1:4173');
 await expect(page.locator('#dockAddButton')).toBeHidden();
});
test('email signup confirms without granting access and protects against duplicate submission',async({page})=>{
 const modal=await emailForm(page,true);
 await expect(modal.getByLabel('Password',{exact:true})).toHaveAttribute('autocomplete','new-password');
 await modal.getByRole('button',{name:'Show password',exact:true}).click();
 await expect(modal.getByLabel('Password',{exact:true})).toHaveAttribute('type','text');
 await page.evaluate(()=>{window.__authDelay=true;});
 await modal.locator('#authSubmitButton').click();
 await expect(modal.locator('#authSubmitButton')).toBeDisabled();
 await expect(modal.locator('#authSignInMode')).toBeDisabled();
 expect(await page.evaluate(()=>window.__authCalls.length)).toBe(1);
 await page.evaluate(()=>{window.__authDelay=false;window.__finishAuth();});
 await expect(modal.locator('#authStatus')).toContainText('Check your email');
 await expect(modal.locator('#authStatus')).toContainText('owner approval');
 await expect(modal.getByLabel('Password',{exact:true})).toHaveValue('');
 const call=await page.evaluate(()=>window.__authCalls[0]);
 expect(call.method).toBe('signUp');expect(call.args.email).toBe('new@example.com');
 expect(call.args.options.emailRedirectTo).toBe('http://127.0.0.1:4173');
 await modal.getByRole('button',{name:'Resend confirmation email',exact:true}).click();
 await expect(modal.locator('#authStatus')).toContainText('wait one minute');
 expect(await page.evaluate(()=>window.__authCalls.length)).toBe(1);
 await expect(page.locator('#dockAddButton')).toBeHidden();
});
test('email login and immediate-session signup remain read-only until owner approval',async({page})=>{
 await page.evaluate(()=>{window.__signupSession=true;});
 const modal=await emailForm(page,true);
 await modal.locator('#authSubmitButton').click();
 await expect(modal).toBeHidden();
 await expect(page.locator('#guestAccessTitle')).toHaveText('Waiting for approval');
 await expect(page.locator('#dockAddButton')).toBeHidden();
 await expect.poll(()=>page.evaluate(()=>window.__pendingWrites.length)).toBeGreaterThan(0);
 expect(await page.evaluate(()=>window.__pendingWrites[0].email)).toBe('new@example.com');
 await page.locator('#guestRefreshAccessButton').click();
 await expect(page.locator('#guestAccessTitle')).toHaveText('Waiting for approval');
 await page.evaluate(()=>{window.__authApproved=true;});
 await page.locator('#guestRefreshAccessButton').click();
 await expect(page.locator('#guestAccess')).toBeHidden();
 await expect(page.locator('#quickAddButton')).toHaveAttribute('data-requires-sign-in','false');
});
test('errors stay beside the form, preserve retry input, and resend unconfirmed signup',async({page})=>{
 const modal=await emailForm(page);
 await page.evaluate(()=>{window.__authError={code:'invalid_credentials',message:'Invalid login credentials'};});
 await modal.locator('#authSubmitButton').click();
 await expect(modal.getByRole('alert')).toContainText('Email or password is incorrect');
 await expect(modal.getByLabel('Email',{exact:true})).toHaveValue('New@example.com');
 await expect(modal.locator('#authSubmitButton')).toBeEnabled();
 await page.evaluate(()=>{window.__authError={code:'email_not_confirmed',message:'Email not confirmed'};});
 await modal.locator('#authSubmitButton').click();
 await expect(modal.getByRole('alert')).toContainText('Confirm your email');
 await page.evaluate(()=>{window.__authError=null;});
 await modal.getByRole('button',{name:'Resend confirmation email',exact:true}).click();
 await expect(modal.locator('#authStatus')).toContainText('a new link is on its way');
 expect(await page.evaluate(()=>window.__authCalls.at(-1).method)).toBe('resend');
 await modal.locator('#authSubmitButton').click();
 await expect(modal).toBeHidden();
 await expect(page.locator('#guestAccessTitle')).toHaveText('Waiting for approval');
});
test('failed Google opens a clear retry dialog and email signup works at 320px in both themes',async({page},info)=>{
 await page.evaluate(()=>{window.__authError={message:'Google temporarily unavailable'};});
 await googleButton(page,info).then(button=>button.click());
 const modal=page.locator('#authModal');
 await expect(modal).toBeVisible();
 await expect(modal.getByRole('alert')).toContainText('Google temporarily unavailable');
 await page.setViewportSize({width:320,height:720});
 await modal.locator('#authSignUpMode').click();
 const axe=await readFile(new URL('../node_modules/axe-core/axe.min.js',import.meta.url),'utf8');
 await page.addScriptTag({content:axe});
 for(const theme of ['light','dark']){
  await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
  const violations=await page.evaluate(async()=> (await window.axe.run(document.querySelector('#authModal'))).violations.filter(v=>['critical','serious'].includes(v.impact)).map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})));
  expect(violations).toEqual([]);
  const bounds=await modal.boundingBox();expect(bounds.x).toBeGreaterThanOrEqual(0);expect(bounds.x+bounds.width).toBeLessThanOrEqual(320);
 }
 const mobile=info.project.name.includes('mobile');
 if(!mobile)await page.setViewportSize({width:1280,height:720});
 await modal.getByRole('button',{name:'Close sign in',exact:true}).click();
 await expect(page.locator(mobile?'#guestEmailSignInButton':'#guestGoogleSignInButton')).toBeFocused();
});

test('mobile restaurant details keep Google sign-in visible and callbacks show a useful error',async({page},testInfo)=>{
 test.skip(testInfo.project.name !== 'mobile-chromium','Phone detail access.');
 await page.evaluate(()=>{window.__publicPlaces=[{id:'public-place',name:'Public table',location:'Maadi',cuisine:'Egyptian',dishes:[],restaurant_ratings:[],restaurant_photos:[]}];});
 await page.getByRole('button',{name:'Open account menu',exact:true}).click();
 await page.getByRole('menuitem',{name:'Refresh log',exact:true}).click();
 await page.locator('.restaurant-row').click();
 const google=page.locator('#detailPanel').getByRole('button',{name:'Continue with Google',exact:true});
 await expect(google).toBeVisible();
 await google.click();
 expect(await page.evaluate(()=>window.__authCalls.at(-1).method)).toBe('signInWithOAuth');
 await page.goto('/?error=access_denied&error_description=Sign-in+cancelled');
 await expect(page.locator('#authModal')).toBeVisible();
 await expect(page.locator('#authModal').getByRole('alert')).toContainText('Sign-in cancelled');
 expect(new URL(page.url()).searchParams.has('error')).toBe(false);
});

test('offline work stays with its owner across partial refresh, sign-out and failed account refresh', async ({page, context}) => {
  await page.setViewportSize({width:390,height:844});
  const places = ['Cedar Table', 'Nile Cafe'].map((name, i) => ({
    name, id:'p'+i, user_id:'signup-user', location:'Maadi', cuisine:'Egyptian',
    playlists:[], visited:[], restaurant_ratings:[], dishes:[], restaurant_photos:[], updated_at:'2026-12-01T00:00:00Z'
  }));
  let owner = true;
  await page.route('**/vendor/supabase-2.110.8.js', route => route.fulfill({contentType:'text/javascript',body:authMock
    .replace('on(){return this;}', 'on(t,f,cb){if(f.table==="restaurants")window.emit=()=>cb({eventType:"UPDATE",new:{id:"p0"}});return this;}')
    .replace('in(){return this;}','in(c,v){if(c==="id")this.ids=v;return this;}')
    .replace('then(resolve,reject){return Promise.resolve', `then(resolve,reject){
      if(this.table==='restaurants'){
        if(!${owner})return Promise.resolve({data:null,error:{message:'Fixture unavailable'}}).then(resolve,reject);
        window.readCount++;
        return Promise.resolve({data:window.__publicPlaces.filter(x=>!this.ids||this.ids.includes(x.id)),error:null}).then(resolve,reject);
      }
      if(this.table==='restaurant_want_to_go')return Promise.resolve({data:[{restaurant_id:'p0'}],error:null}).then(resolve,reject);
      return Promise.resolve`) + `
    window.readCount=0;window.__authApproved=true;window.__publicPlaces=${JSON.stringify(places)};
    window.__authSession=session();
    if(!${owner})Object.assign(window.__authSession.user,{id:'other',email:'other@example.com'});
  `}));
  await page.reload();
  await expect(page.locator('[data-id=p0] .card-media-bookmark')).toHaveAttribute('aria-pressed','true');
  await context.setOffline(true);
  await page.locator('#dockAddButton').click();
  await page.fill('#nameInput','Unsynced Cafe');
  await page.getByRole('button',{name:'Save restaurant',exact:true}).click();
  await page.getByRole('button',{name:'Back to places'}).click();
  for (let i=0;i<3;i++) {
    const before = await page.evaluate(() => {const n=window.readCount;window.emit();return n;});
    await expect.poll(() => page.evaluate(() => window.readCount)).toBeGreaterThan(before);
    await expect(page.locator('#mobileBrowseCount')).toHaveText('3');
  }
  const pending = () => page.evaluate(() => JSON.parse(localStorage.getItem('plate-log-cloud-cache-v1:editor:signup-user')).pending);
  expect(await pending()).toHaveLength(1);
  await page.locator('#accountMenuButton').click();
  await page.locator('#accountSignOutButton').click();
  await expect(page.locator('#guestAccess')).toBeVisible();
  await expect(page.locator('.restaurant-row')).toHaveCount(2);
  await expect(page.locator('.restaurant-card-open[aria-label*="saved"]')).toHaveCount(0);
  owner = false;
  await context.setOffline(false);
  await page.reload();
  await expect(page.locator('[data-id=p0] .card-media-bookmark')).toHaveAttribute('aria-pressed','false');
  await page.locator('[data-id=p1] .card-media-bookmark').click();
  await expect(page.locator('#toast')).toContainText('Bookmark unchanged');
  await expect(page.locator('[data-id=p1] .card-media-bookmark')).toHaveAttribute('aria-pressed','false');
  await expect(page.locator('.restaurant-row')).toHaveCount(2);
  expect(await pending()).toHaveLength(1);
  owner = true;
  await page.addInitScript(() => Object.defineProperty(navigator,'onLine',{value:false}));
  await page.reload();
  await expect(page.locator('.restaurant-row').filter({hasText:'Unsynced Cafe'})).toHaveCount(1);
});

test('native Google Identity Services signs in via signInWithIdToken without OAuth redirect and privacy.html loads cleanly', async ({ page }, info) => {
  await page.route('**/config.js*', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: "window.PLATE_LOG_CONFIG={supabaseUrl:'https://auth-fixture.supabase.co',supabasePublishableKey:'fixture-key',googleClientId:'fixture-client.apps.googleusercontent.com'};"
    })
  );
  await page.route('https://accounts.google.com/gsi/client', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `
        window.__gsiInit = null;
        window.google = {
          accounts: {
            id: {
              initialize(opts) { window.__gsiInit = opts; },
              renderButton(slot) {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'mock-gsi-btn';
                btn.textContent = 'Continue with Google (GIS)';
                btn.onclick = () => window.__gsiInit?.callback?.({ credential: 'fixture-google-id-token' });
                slot.append(btn);
              },
              prompt(cb) { cb?.({ isNotDisplayed: () => true, getNotDisplayedReason: () => 'suppressed' }); },
              cancel() {}
            }
          }
        };
      `
    })
  );

  await page.goto('/');
  const mobile = info.project.name.includes('mobile');
  if (mobile) await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  const gsiBtn = page.locator(`${mobile ? '#googleSignInSlot' : '#guestGoogleSignInSlot'} .mock-gsi-btn`);
  await expect(gsiBtn).toBeVisible();
  await expect(page.locator(mobile ? '#googleSignInButton' : '#guestGoogleSignInButton')).toBeHidden();

  await gsiBtn.click();
  await expect(page.locator('#guestAccessTitle')).toHaveText('Waiting for approval');
  const calls = await page.evaluate(() => window.__authCalls);
  expect(calls).toHaveLength(1);
  expect(calls[0].method).toBe('signInWithIdToken');
  expect(calls[0].args.provider).toBe('google');
  expect(calls[0].args.token).toBe('fixture-google-id-token');
  expect(calls[0].args.nonce).toMatch(/^[0-9a-f]{48}$/);

  const privacyRes = await page.goto('/privacy.html');
  expect(privacyRes.status()).toBe(200);
  await expect(page.getByRole('heading', { name: 'Privacy Policy' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Back to Dany’s Palate/ })).toBeVisible();
});
