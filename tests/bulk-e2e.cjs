// Admin → Products → Bulk upload: many photos → many products.
//   node tests/mock-ai.cjs &   (start the site with GEMINI_API_KEY=test-key GEMINI_BASE_URL=http://localhost:4020)
//   BASE=http://localhost:3100 ADMIN_PASSWORD=... node tests/bulk-e2e.cjs
// Creates test products and deletes them at the end.
const { chromium } = require('playwright');
const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3100';
const MOCK = process.env.MOCK || 'http://localhost:4020';
const PASS = process.env.ADMIN_PASSWORD || 'test-admin-pass-123';
const ROOT = path.join(__dirname, '..');
const photo = (n) => path.join(ROOT, 'assets/originals/products', n);
const results = [];
const ok = (name, cond, info = '') => { results.push({ name, pass: !!cond }); console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`); };

(async () => {
  await fetch(MOCK + '/__mode', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode: 'ok' }) }).catch(() => {});
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  const a = await ctx.newPage();
  const shop = await ctx.newPage();
  const errors = [];
  for (const p of [a, shop]) p.on('pageerror', (e) => errors.push(e.message.slice(0, 160)));
  const items = () => a.locator('[data-testid=bulk-item]');
  const created = [];
  try {
    await a.goto(BASE + '/admin/login');
    await a.fill('input[name=password]', PASS);
    await a.click('button:has-text("Sign in")');
    await a.waitForURL((u) => !u.pathname.includes('/login'));
    await a.goto(BASE + '/admin/products', { waitUntil: 'load' });
    await a.click('a:has-text("Bulk upload")');
    await a.waitForURL(/\/admin\/products\/bulk/);
    await a.locator('h1:has-text("Bulk upload")').waitFor();
    ok('Products has a Bulk upload page', true);
    ok('by default new products start hidden', (await a.locator('select[aria-label="Publish now or keep hidden"]').inputValue()) === 'hidden');
    ok('the category can be chosen from each photo by the AI', (await a.locator('select[aria-label="Category for this batch"]').inputValue()) === '__auto__');

    await a.fill('input[aria-label="Price for this batch"]', '650');
    await a.locator('input[aria-label="Choose photos"]').setInputFiles([photo('goutte-teardrop-pendant-1.webp'), photo('maison-signet-1.webp'), photo('maison-signet-2.webp')]);
    await a.waitForFunction(() => {
      const names = [...document.querySelectorAll('[data-testid=bulk-item] input[aria-label="Product name"]')].map((i) => i.value.trim());
      return names.length === 3 && names.every(Boolean);
    }, null, { timeout: 120000 });
    const names = await items().locator('input[aria-label="Product name"]').evaluateAll((els) => els.map((e) => e.value));
    ok('every photo is uploaded and named by the AI', names.length === 3 && names.every(Boolean), names.join(' · '));
    ok('the names in one batch are all different', new Set(names).size === 3);
    ok('the batch price is filled in', (await items().first().locator('input[aria-label="Price (USD)"]').inputValue()) === '650');

    // photos of the same piece become one product
    await items().nth(1).locator('input[type=checkbox]').check();
    await items().nth(2).locator('input[type=checkbox]').check();
    await a.click('button:has-text("Combine 2 into one product")');
    await a.waitForFunction(() => document.querySelectorAll('[data-testid=bulk-item]').length === 2);
    ok('photos can be combined into one product', (await items().nth(1).innerText()).includes('2 photos'));

    const firstName = await items().first().locator('input[aria-label="Product name"]').inputValue();
    await items().first().locator('input[aria-label="Price (USD)"]').fill('720');
    const secondName = 'Bulk Test Signet';
    await items().nth(1).locator('input[aria-label="Product name"]').fill(secondName);
    await a.click('button:has-text("Create 2 products")');
    await a.locator('text=2 products created').waitFor({ timeout: 120000 });
    ok('all the products are created', true);
    const links = await items().locator('a[href^="/admin/products/p"]').evaluateAll((els) => els.map((e) => [e.textContent.trim(), e.getAttribute('href')]));
    links.forEach(([, h]) => created.push(h));
    ok('each one links to its product', links.length === 2, links.map((l) => l[0]).join(' · '));
    ok('a hidden batch offers "Publish these 2 now"', await a.locator('button:has-text("Publish these 2 now")').isVisible());

    // check what was saved
    await a.goto(BASE + links[0][1], { waitUntil: 'load' });
    const field = (t) => a.locator(`main label:has(> span:text-is("${t}"))`).locator('input, textarea, select').first();
    ok('the AI name was kept', (await field('Product name').inputValue()) === firstName);
    ok('its own price was used', (await field('Price (USD)').inputValue()) === '720');
    ok('the AI chose the category from the photo', (await field('Category').inputValue()) === 'necklaces', await field('Category').inputValue());
    ok('it starts hidden', /hidden/i.test(await a.locator('main').innerText()));
    const slug1 = await field('Web address').inputValue();
    await a.goto(BASE + links[1][1], { waitUntil: 'load' });
    ok('a combined product has all its photos', (await a.locator('main img[src*="%2Fmedia%2F"], main img[src*="/media/"]').count()) >= 2);
    ok('an edited name is used', (await field('Product name').inputValue()) === secondName);
    ok('the batch price is used', (await field('Price (USD)').inputValue()) === '650');
    const r = await shop.goto(BASE + '/product/' + slug1, { waitUntil: 'load' });
    ok('hidden products are not on the store', r.status() === 404 || /not found/i.test(await shop.title()));
    await a.goto(BASE + '/admin/products?view=archived', { waitUntil: 'load' });
    await a.locator('main').getByText(secondName).first().waitFor({ timeout: 15000 }).catch(() => {}); // the list streams in after a loading screen
    ok('they wait in the Hidden list', (await a.locator('main').innerText()).includes(secondName));

    // a second batch, published straight away, without AI names
    await a.goto(BASE + '/admin/products/bulk', { waitUntil: 'load' });
    await a.waitForTimeout(800);
    await a.locator('select[aria-label="Publish now or keep hidden"]').first().selectOption('live');
    await a.locator('select[aria-label="Category for this batch"]').first().selectOption('rings');
    await a.locator('label:has-text("Suggest a name for each piece") input').first().uncheck();
    await a.locator('input[aria-label="Choose photos"]').first().setInputFiles([photo('aurelia-band-1.webp')]);
    await items().first().locator('img').first().waitFor({ timeout: 60000 });
    ok('a product without a name can’t be created', await a.locator('button:has-text("Create")').isDisabled());
    await items().first().locator('input[aria-label="Product name"]').fill('Bulk Live Band');
    await a.click('button:has-text("Create 1 product")');
    await a.locator('text=1 product created').waitFor({ timeout: 60000 });
    const live = await items().locator('a[href^="/admin/products/p"]').getAttribute('href');
    created.push(live);
    const lr = await shop.goto(BASE + '/product/bulk-live-band', { waitUntil: 'load' });
    ok('"Publish straight away" puts it on the store', lr.status() === 200 && (await shop.locator('h1').first().innerText()).toLowerCase().includes('bulk live band'));

    // a hidden batch can be published in one go from the results
    await a.goto(BASE + '/admin/products/bulk', { waitUntil: 'load' });
    await a.waitForTimeout(800);
    await a.locator('select[aria-label="Category for this batch"]').first().selectOption('rings');
    await a.locator('label:has-text("Suggest a name for each piece") input').first().uncheck();
    await a.locator('input[aria-label="Choose photos"]').first().setInputFiles([photo('corda-twist-1.webp')]);
    await items().first().locator('img').first().waitFor({ timeout: 60000 });
    await items().first().locator('input[aria-label="Product name"]').fill('Bulk Publish Ring');
    await a.click('button:has-text("Create 1 product")');
    await a.locator('text=1 product created').waitFor({ timeout: 60000 });
    created.push(await items().locator('a[href^="/admin/products/p"]').getAttribute('href'));
    const before = await shop.goto(BASE + '/product/bulk-publish-ring', { waitUntil: 'load' });
    ok('before publishing, it is not on the store', before.status() === 404 || /not found/i.test(await shop.title()));
    await a.click('button:has-text("Publish it now")');
    await a.locator('text=Created and live on the store').waitFor({ timeout: 30000 });
    const after = await shop.goto(BASE + '/product/bulk-publish-ring', { waitUntil: 'load' });
    ok('"Publish it now" puts the batch on the store', after.status() === 200 && (await shop.locator('h1').first().innerText()).toLowerCase().includes('bulk publish ring'));

    ok('no page errors', errors.length === 0, errors.join(' | '));
  } catch (e) {
    ok('test run finished without exceptions', false, e.message.split('\n')[0]);
  } finally {
    for (const h of created) {
      await a.goto(BASE + h, { waitUntil: 'load' }).catch(() => {});
      a.once('dialog', (d) => d.accept());
      await a.locator('button:has-text("Delete")').click().catch(() => {});
      await a.waitForURL(/\/admin\/products$/, { timeout: 15000 }).catch(() => {});
    }
    await b.close();
    const passed = results.filter((x) => x.pass).length;
    console.log(`\n${passed}/${results.length} bulk upload checks passed`);
    process.exit(passed === results.length ? 0 : 1);
  }
})();
