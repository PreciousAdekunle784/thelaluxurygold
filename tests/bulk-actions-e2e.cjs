// End-to-end checks for hiding, showing and deleting several products at once from Admin → Products.
//   BASE=http://localhost:3000 ADMIN_PASSWORD=... node tests/bulk-actions-e2e.cjs
const { chromium } = require('playwright');
const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3100';
const PASS = process.env.ADMIN_PASSWORD || 'test-admin-pass-123';
const RUN = Date.now().toString(36);
const results = [];
const ok = (name, cond, info = '') => { results.push({ name, pass: !!cond }); console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`); };
const PHOTO = path.join(__dirname, '..', 'assets', 'originals', 'products', 'soleil-dome-3.webp');

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const a = await ctx.newPage();
  const errors = [];
  a.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));

  await a.goto(BASE + '/admin/login');
  await a.fill('input[name=password]', PASS);
  await a.click('button:has-text("Sign in")');
  await a.waitForURL((u) => !u.pathname.includes('/login'));

  // three products to work with, all findable by this run's tag
  const names = ['One', 'Two', 'Three'].map((n) => `Bulkdel ${RUN} ${n}`);
  const slugs = names.map((n) => n.toLowerCase().replace(/\s+/g, '-'));
  for (const name of names) {
    await a.goto(BASE + '/admin/products/new', { waitUntil: 'load' });
    await a.waitForTimeout(500);
    await a.getByRole('textbox', { name: 'Product name', exact: true }).fill(name);
    await a.locator('label:has-text("Price (USD)") input').fill('100');
    await a.locator('input[type=file]').setInputFiles(PHOTO);
    await a.waitForSelector('span:has-text("Main")', { timeout: 30000 });
    await a.click('button:has-text("Create product")');
    await a.waitForURL(/created=1/, { timeout: 30000 });
  }

  const list = async (hidden = false) => {
    await a.goto(`${BASE}/admin/products?${hidden ? 'view=archived&' : ''}q=${encodeURIComponent(`bulkdel ${RUN}`)}`, { waitUntil: 'load' });
    // the list streams in: wait until the streamed copy has replaced the loading view (no hidden table left)
    await a.waitForFunction(() => document.querySelector('table') && !document.querySelector('[hidden] table'), null, { timeout: 20000 });
    await a.waitForLoadState('networkidle').catch(() => {});
  };
  await list();
  ok('the three new products are listed', (await a.locator('tbody tr').count()) === 3, String(await a.locator('tbody tr').count()));
  ok('no action bar before anything is ticked', (await a.locator('[aria-label="Selected products"]').count()) === 0);

  // tick two
  await a.getByLabel(`Select ${names[0]}`).check();
  await a.getByLabel(`Select ${names[1]}`).check();
  const bar = a.locator('[aria-label="Selected products"]');
  await bar.waitFor();
  ok('action bar shows the count', (await bar.textContent()).includes('2 selected'));
  ok('page checkbox shows a partial selection', await a.getByLabel('Select all products on this page').evaluate((el) => el.indeterminate));

  // the page checkbox ticks and clears all three
  await a.getByLabel('Select all products on this page').check();
  ok('page checkbox ticks every row', (await bar.textContent()).includes('3 selected'));
  await a.getByLabel('Select all products on this page').uncheck();
  ok('…and clears them', (await a.locator('[aria-label="Selected products"]').count()) === 0);

  // cancelling the confirmation deletes nothing
  await a.getByLabel(`Select ${names[0]}`).check();
  await a.getByLabel(`Select ${names[1]}`).check();
  let prompt = '';
  a.once('dialog', (d) => { prompt = d.message(); d.dismiss(); });
  await a.click('button:has-text("Delete 2 products")');
  await a.waitForTimeout(800);
  ok('confirmation names the products', prompt.includes(names[0]) && prompt.includes(names[1]) && prompt.includes('permanently'), prompt.split('\n')[0]);
  await list();
  ok('cancelling keeps all three', (await a.locator('tbody tr').count()) === 3);

  // hide two from the store in one go
  const onStore = async (slug, name) => {
    const r = await ctx.request.get(`${BASE}/product/${slug}`);
    const html = await r.text();
    return r.status() === 200 && html.includes(name) && !/noindex/.test(html);
  };
  // the first request after a change may still be served from cache while it refreshes
  const settle = async (slug, name, want) => { let v; for (let t = 0; t < 4; t++) { v = await onStore(slug, name); if (v === want) break; await a.waitForTimeout(800); } return v; };
  await a.getByLabel(`Select ${names[0]}`).check();
  await a.getByLabel(`Select ${names[1]}`).check();
  await a.click('button:has-text("Hide from store")');
  await a.waitForSelector('text=Hid 2 products from the store', { timeout: 20000 });
  ok('hide reports what it did', true);
  await list();
  ok('hidden products leave the "On the store" list', (await a.locator('tbody tr').count()) === 1 && (await a.locator('tbody').textContent()).includes(names[2]));
  await list(true);
  ok('…and appear under Hidden', (await a.locator('tbody tr').count()) === 2);
  ok('hidden products are off the store', (await settle(slugs[0], names[0], false)) === false && (await settle(slugs[1], names[1], false)) === false);
  ok('the untouched product stays on the store', (await settle(slugs[2], names[2], true)) === true);

  // show them again from the Hidden tab
  ok('Hidden tab offers "Show on store", not "Hide"', await (async () => {
    await a.getByLabel('Select all products on this page').check();
    return (await a.locator('button:has-text("Show on store")').count()) === 1 && (await a.locator('button:has-text("Hide from store")').count()) === 0;
  })());
  await a.click('button:has-text("Show on store")');
  await a.waitForSelector('text=2 products back on the store', { timeout: 20000 });
  await list(true);
  ok('shown products leave Hidden', (await a.locator('tbody tr').count()) === 0);
  await list();
  ok('…and are back in the list', (await a.locator('tbody tr').count()) === 3);
  ok('…and back on the store', (await settle(slugs[0], names[0], true)) === true && (await settle(slugs[1], names[1], true)) === true);

  // confirm: two go, one stays
  await a.getByLabel(`Select ${names[0]}`).check();
  await a.getByLabel(`Select ${names[1]}`).check();
  a.once('dialog', (d) => d.accept());
  await a.click('button:has-text("Delete 2 products")');
  await a.waitForSelector('text=Deleted 2 products.', { timeout: 20000 });
  ok('success message shown', true);
  await a.waitForFunction(() => document.querySelectorAll('tbody tr').length === 1, null, { timeout: 20000 }).catch(() => {});
  ok('list refreshes to the one left', (await a.locator('tbody tr').count()) === 1 && (await a.locator('tbody').textContent()).includes(names[2]));
  await list();
  ok('after reload only the third remains', (await a.locator('tbody tr').count()) === 1);

  // the store no longer shows the deleted ones; the kept one is still live
  const status = async (slug, name) => {
    for (let t = 0; t < 3; t++) { // the first request after a change may still be served from cache while it refreshes
      const r = await ctx.request.get(`${BASE}/product/${slug}`);
      const html = await r.text();
      const gone = r.status() === 404 || (/noindex/.test(html) && !html.includes(name));
      if (gone || t === 2) return { status: r.status(), gone };
      await a.waitForTimeout(800);
    }
  };
  const d0 = await status(slugs[0], names[0]);
  const d1 = await status(slugs[1], names[1]);
  const k2 = await ctx.request.get(`${BASE}/product/${slugs[2]}`);
  ok('deleted products are gone from the store', d0.gone && d1.gone, `${d0.status}/${d1.status}`);
  ok('the kept product is still on the store', k2.status() === 200 && (await k2.text()).includes(names[2]));

  // the server refuses requests that aren't from a signed-in admin (checked by signing out and reloading)
  await a.getByLabel(`Select ${names[2]}`).check();
  await ctx.clearCookies();
  a.once('dialog', (d) => d.accept());
  await a.click('button:has-text("Delete product")');
  await a.waitForTimeout(2500);
  await a.goto(BASE + '/admin/login');
  await a.fill('input[name=password]', PASS);
  await a.click('button:has-text("Sign in")');
  await a.waitForURL((u) => !u.pathname.includes('/login'));
  await list();
  ok('a signed-out delete removes nothing', (await a.locator('tbody tr').count()) === 1);

  // tidy up
  await a.getByLabel(`Select ${names[2]}`).check();
  a.once('dialog', (d) => d.accept());
  await a.click('button:has-text("Delete product")');
  await a.waitForSelector('text=Deleted 1 product.', { timeout: 20000 });
  ok('single selection deletes too', true);
  ok('no client errors', errors.length === 0, errors.slice(0, 2).join(' | '));

  await b.close();
  const failed = results.filter((x) => !x.pass);
  console.log(`\n${results.length - failed.length}/${results.length} bulk action checks passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
