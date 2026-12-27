// End-to-end checks for managing curated collections in Admin → Collections.
//   BASE=http://localhost:3000 ADMIN_PASSWORD=... node tests/collections-e2e.cjs
const { chromium } = require('playwright');
const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3100';
const PASS = process.env.ADMIN_PASSWORD || 'test-admin-pass-123';
const RUN = Date.now().toString(36);
const results = [];
const ok = (name, cond, info = '') => { results.push({ name, pass: !!cond }); console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`); };
const PHOTO = path.join(__dirname, '..', 'public', 'images', 'laluxurygold', 'campaign', 'campaign-editorial.webp');

(async () => {
  const b = await chromium.launch();
  const a = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const shopperCtx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const s = await shopperCtx.newPage();
  const errors = [];
  a.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));

  /** Retry a store check while the cached pages refresh after a change. */
  const eventually = async (fn) => { let v; for (let t = 0; t < 6; t++) { v = await fn(); if (v) return v; await s.waitForTimeout(800); } return v; };
  const page = async (p) => { const r = await shopperCtx.request.get(BASE + p); return { status: r.status(), html: await r.text() }; };
  const stable = async (pg) => { await pg.waitForFunction(() => !document.querySelector('[hidden] main, [hidden] ol, [hidden] form'), null, { timeout: 20000 }).catch(() => {}); await pg.waitForLoadState('networkidle').catch(() => {}); };
  const admin = async () => { await a.goto(BASE + '/admin/collections', { waitUntil: 'load' }); await stable(a); await a.locator('[data-testid=collection-row]').first().waitFor(); };
  const row = (name) => a.locator('[data-testid=collection-row]', { has: a.locator(`p.font-display:text-is("${name}")`) });

  await a.goto(BASE + '/admin/login');
  await a.fill('input[name=password]', PASS);
  await a.click('button:has-text("Sign in")');
  await a.waitForURL((u) => !u.pathname.includes('/login'));
  await admin();
  const names = await a.locator('[data-testid=collection-row] p.font-display').allInnerTexts();
  ok('lists the starting collections', ['The Signature Edit', 'Everyday Gold', 'The Gift Edit', 'Investment Gold'].every((n) => names.includes(n)), names.join(', '));
  ok('admin menu links to Collections', (await a.locator('aside a[href="/admin/collections"], nav a[href="/admin/collections"]').count()) > 0);

  // rename
  const renamed = `Signature ${RUN}`;
  await row('The Signature Edit').locator('button:has-text("Edit")').click();
  await a.locator('form input[name=name]').fill(renamed);
  await a.click('button:has-text("Save collection")');
  await row(renamed).waitFor({ timeout: 20000 });
  ok('rename saves', true);
  ok('renamed collection shows on its page (same address)', await eventually(async () => (await page('/collections/signature')).html.includes(renamed)));
  ok('…and on the Collections page', await eventually(async () => (await page('/collections')).html.includes(renamed)));

  // a name already used by a category is refused
  await a.click('button:has-text("Add a collection")');
  await a.locator('form input[name=name]').fill('Rings');
  await a.click('button:has-text("Add collection")');
  await a.locator('text=already the name of a category').waitFor({ timeout: 20000 });
  ok('a category name is refused', true);

  // add a new one
  const added = `Bridal ${RUN}`;
  const slug = added.toLowerCase().replace(/\s+/g, '-');
  await a.locator('form input[name=name]').fill(added);
  await a.locator('form input[name=intro]').fill('Pieces for the big day.');
  await a.click('button:has-text("Add collection")');
  await row(added).waitFor({ timeout: 20000 });
  ok('a new collection is added', (await row(added).textContent()).includes('0 pieces'));

  // the product form offers it; tick it on a product
  await a.goto(BASE + '/admin/products', { waitUntil: 'load' });
  await stable(a);
  const productHref = await a.locator('tbody tr a[href^="/admin/products/p"]').first().getAttribute('href');
  const productName = (await a.locator('tbody tr td:nth-child(3) a').first().innerText()).trim();
  await a.goto(BASE + productHref, { waitUntil: 'load' });
  await stable(a);
  const box = a.locator('label', { hasText: added }).locator('input[type=checkbox]');
  ok('product form lists the new collection', (await box.count()) === 1);
  ok('product form shows the renamed collection', (await a.locator('label', { hasText: renamed }).count()) === 1);
  await box.check();
  await a.click('button:has-text("Save changes")');
  await a.locator('text=/Saved|published/i').first().waitFor({ timeout: 20000 }).catch(() => {});
  ok('the piece shows on the new collection\'s page', await eventually(async () => { const r = await page(`/collections/${slug}`); return r.status === 200 && r.html.includes(added) && r.html.includes(productName); }), productName);

  // shop filter lists it
  await s.goto(BASE + '/shop', { waitUntil: 'networkidle' });
  ok('shop filters list the new and renamed collections', (await s.locator(`label:has-text("${added}")`).count()) > 0 && (await s.locator(`label:has-text("${renamed}")`).count()) > 0);

  // cover photo, then move it to the top
  await admin();
  ok('piece count updates', (await row(added).textContent()).includes('1 piece'));
  await row(added).locator(`input[aria-label="Upload a cover photo for ${added}"]`).setInputFiles(PHOTO);
  await row(added).locator('text=Your photo').waitFor({ timeout: 30000 });
  ok('a cover photo uploads', true);
  for (let t = 0; t < 6 && (await a.locator('[data-testid=collection-row] p.font-display').first().innerText()) !== added; t++) {
    await row(added).locator(`button[aria-label="Move ${added} up"]`).click();
    await a.waitForTimeout(1200);
  }
  ok('moving up reorders the list', (await a.locator('[data-testid=collection-row] p.font-display').first().innerText()) === added);
  ok('the Collections page follows the new order and photo', await eventually(async () => {
    const html = (await page('/collections')).html;
    const curated = html.slice(html.indexOf('id="curated"'));
    return curated.indexOf(added) > -1 && curated.indexOf(added) < curated.indexOf(renamed) && /(uploads|media)(%2F|\/)m[a-f0-9]{16}/.test(curated.slice(0, curated.indexOf(added) + 4000));
  }));
  await s.goto(BASE + '/', { waitUntil: 'load' });
  await s.hover('header >> text=Collections').catch(() => {});
  await s.waitForTimeout(600);
  ok('header menu lists the new collection', (await s.locator(`header a[href="/collections/${slug}"]`).count()) > 0);

  // remove it: the piece stays on the store but leaves the collection
  await row(added).locator('button:has-text("Remove")').click();
  ok('remove explains the piece stays on the store', (await row(added).textContent()).includes('stays on the store'));
  await row(added).locator(`button:has-text("Remove ${added}")`).click();
  await a.waitForFunction((n) => ![...document.querySelectorAll('[data-testid=collection-row] p.font-display')].some((p) => p.textContent === n), added, { timeout: 20000 });
  ok('removed from the list', true);
  ok('its page is gone', await eventually(async () => { const r = await page(`/collections/${slug}`); return r.status === 404 || (/noindex/.test(r.html) && !r.html.includes(added)); }));
  await a.goto(BASE + productHref, { waitUntil: 'load' });
  await stable(a);
  ok('the piece is untagged and the form no longer offers it', (await a.locator('label', { hasText: added }).count()) === 0);
  ok('the piece is still on the store', (await page('/shop')).html.includes(productName));

  // put the original name back
  await admin();
  await row(renamed).locator('button:has-text("Edit")').click();
  await a.locator('form input[name=name]').fill('The Signature Edit');
  await a.click('button:has-text("Save collection")');
  await row('The Signature Edit').waitFor({ timeout: 20000 });
  ok('original name restored', true);
  ok('no client errors', errors.length === 0, errors.slice(0, 2).join(' | '));

  await b.close();
  const failed = results.filter((x) => !x.pass);
  console.log(`\n${results.length - failed.length}/${results.length} collections checks passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
