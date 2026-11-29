// Admin → Categories: add, rename, reorder and remove categories, and what shoppers see.
//   BASE=http://localhost:3100 ADMIN_PASSWORD=... node tests/categories-e2e.cjs
// Uses the built-in "Maison Signet Ring" (p-ring-signet); it is moved back to Rings at the end.
const { chromium } = require('playwright');
const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3100';
const PASS = process.env.ADMIN_PASSWORD || 'test-admin-pass-123';
const results = [];
const ok = (name, cond, info = '') => { results.push({ name, pass: !!cond }); console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`); };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  const a = await ctx.newPage();
  const shop = await ctx.newPage();
  const errors = [];
  for (const p of [a, shop]) p.on('pageerror', (e) => errors.push(e.message.slice(0, 160)));
  const rows = () => a.locator('[data-testid=category-row]');
  const row = (name) => rows().filter({ has: a.locator(`p.font-display:text-is("${name}")`) });
  const names = async () => (await rows().locator('p.font-display').allInnerTexts()).map((t) => t.trim());
  const open = async () => { await a.goto(BASE + '/admin/categories', { waitUntil: 'load', timeout: 60000 }); await rows().first().waitFor(); await a.waitForTimeout(600); };
  const add = async (name, intro = '') => {
    await a.click('button:has-text("Add a category")');
    await a.fill('input[name=name]', name);
    if (intro) await a.fill('input[name=intro]', intro);
    await a.click('button:has-text("Add category")');
  };
  const shopFilters = async () => {
    await shop.goto(BASE + '/shop', { waitUntil: 'load', timeout: 60000 });
    await shop.waitForTimeout(500);
    return shop.locator('main').first().innerText();
  };
  const menuLinks = async () => {
    await shop.goto(BASE + '/', { waitUntil: 'load', timeout: 60000 });
    await shop.locator('footer a').first().waitFor();
    return shop.locator('footer a').evaluateAll((els) => els.map((e) => `${e.textContent.trim()}|${e.getAttribute('href')}`));
  };

  try {
    await a.goto(BASE + '/admin/login');
    await a.fill('input[name=password]', PASS);
    await a.click('button:has-text("Sign in")');
    await a.waitForURL((u) => !u.pathname.includes('/login'));

    // leftovers from an interrupted earlier run: remove them (their pieces go back to Rings)
    await open();
    for (const name of ['Anklets', 'Ankle Chains', 'Brooches']) {
      if (!(await row(name).count())) continue;
      await row(name).locator('button:has-text("Remove")').click();
      if (await row(name).locator('select').count()) await row(name).locator('select').selectOption('rings');
      await row(name).locator(`button:has-text("Remove ${name}")`).click();
      await row(name).waitFor({ state: 'detached', timeout: 15000 });
    }

    // ---------------------------------------------------------------- the starting list
    await open();
    const start = await names();
    ok('Categories page lists the store categories, in menu order', start.join() === 'Rings,Necklaces,Bracelets,Earrings,Jewellery Sets,Gold Bars', start.join(' · '));
    ok('Categories is in the admin menu', (await a.locator('aside a[href="/admin/categories"], nav a[href="/admin/categories"]').count()) > 0);

    // ---------------------------------------------------------------- add
    await add('Anklets', 'Fine gold chains for the ankle.');
    await row('Anklets').waitFor({ timeout: 15000 });
    ok('a new category can be added', (await names()).at(-1) === 'Anklets');
    ok('its web address is made from the name', (await row('Anklets').innerText()).includes('/collections/anklets'));
    await add('anklets');
    await a.waitForSelector('main [role=alert]', { timeout: 10000 });
    ok('the same name twice is refused', /already a category called/i.test(await a.locator('main [role=alert]').first().innerText()));
    await a.click('button:has-text("Cancel")');
    await add('Everyday Gold');
    await a.waitForSelector('main [role=alert]', { timeout: 10000 });
    ok('a name used by a curated collection is refused', /curated collection/i.test(await a.locator('main [role=alert]').first().innerText()));
    await a.click('button:has-text("Cancel")');

    const page = await shop.goto(BASE + '/collections/anklets', { waitUntil: 'load', timeout: 60000 });
    ok('the new category has its own store page', page.status() === 200 && (await shop.locator('h1').first().innerText()).trim().toLowerCase() === 'anklets' && (await shop.locator('main').innerText()).includes('Fine gold chains for the ankle.'));
    ok('the footer menu lists the new category', (await menuLinks()).includes('Anklets|/collections/anklets'));
    ok('the shop filters list the new category', /Anklets\s*0/.test(await shopFilters()));

    // ---------------------------------------------------------------- put a piece in it
    await a.goto(BASE + '/admin/products/p-ring-signet', { waitUntil: 'load', timeout: 60000 });
    const catSelect = a.locator('main label:has(> span:text-is("Category")) select');
    ok('the product form offers the new category', (await catSelect.locator('option').allInnerTexts()).includes('Anklets'));
    await catSelect.selectOption('anklets');
    await a.click('button:has-text("Save changes")');
    await a.waitForSelector('text=Saved', { timeout: 30000 });
    await shop.goto(BASE + '/collections/anklets', { waitUntil: 'load', timeout: 60000 });
    await shop.waitForTimeout(600);
    ok('a piece moved into it shows on its page', (await shop.locator('main').innerText()).includes('Maison Signet Ring'));
    ok('the shop filter counts it', /Anklets\s*1/.test(await shopFilters()));

    // ---------------------------------------------------------------- cover photo
    await open();
    ok('a starting category shows its default cover', (await row('Rings').locator('[data-testid=category-cover]').innerText()).toLowerCase().includes('default cover'));
    ok('a new category shows its first piece until it has a cover', (await row('Anklets').locator('[data-testid=category-cover]').innerText()).toLowerCase().includes('first piece'));
    await row('Anklets').locator('input[type=file]').setInputFiles(path.join(__dirname, '..', 'assets/originals/products/goutte-teardrop-pendant-1.webp'));
    await row('Anklets').locator('text=Cover updated on the store.').waitFor({ timeout: 60000 });
    await open();
    const coverSrc = await row('Anklets').locator('[data-testid=category-cover] img').evaluate((i) => decodeURIComponent(i.currentSrc || i.src));
    const coverId = (coverSrc.match(/media\/(m[a-f0-9]{16})/) || [])[1];
    ok('a cover photo can be uploaded for a category', !!coverId && (await row('Anklets').locator('[data-testid=category-cover]').innerText()).toLowerCase().includes('your photo'), coverSrc.slice(0, 90));
    const bannerSrc = async () => {
      await shop.goto(BASE + '/collections/anklets', { waitUntil: 'load', timeout: 60000 });
      return shop.locator('main section').first().locator('img').first().evaluate((i) => decodeURIComponent(i.currentSrc || i.src));
    };
    ok('the category page banner uses the cover', (await bannerSrc()).includes(coverId), (await bannerSrc()).slice(0, 90));
    await shop.goto(BASE + '/collections', { waitUntil: 'load', timeout: 60000 });
    const tile = await shop.locator('a[href="/collections/anklets"] img').first().evaluate((i) => decodeURIComponent(i.currentSrc || i.src));
    ok('the Collections page tile uses the cover', tile.includes(coverId));
    const served = await (await shop.request.get(`${BASE}/media/${coverId}`)).body();
    ok('the cover is shown at full quality (not shrunk to a product thumbnail)', served.length > 20000, `${served.length} bytes`);
    await row('Anklets').locator('button:has-text("Use the first piece")').click();
    await row('Anklets').locator('text=Now using the first piece').waitFor({ timeout: 30000 });
    ok('the cover can be reset to the first piece\u2019s photo', /maison-signet/.test(await bannerSrc()));

    // ---------------------------------------------------------------- rename
    await open();
    await row('Anklets').locator('button:has-text("Edit")').click();
    await a.fill('input[name=name]', 'Ankle Chains');
    await a.click('button:has-text("Save category")');
    await row('Ankle Chains').waitFor({ timeout: 15000 });
    ok('a category can be renamed (its web address stays)', (await row('Ankle Chains').innerText()).includes('/collections/anklets'));
    ok('the store shows the new name', (await menuLinks()).includes('Ankle Chains|/collections/anklets'));

    // ---------------------------------------------------------------- reorder
    await open();
    await row('Ankle Chains').locator('button[aria-label="Move Ankle Chains up"]').click();
    await a.waitForFunction(() => [...document.querySelectorAll('[data-testid=category-row] p.font-display')].map((e) => e.textContent.trim()).indexOf('Ankle Chains') === 5, null, { timeout: 15000 });
    const order = await names();
    ok('categories can be reordered', order.indexOf('Ankle Chains') === 5 && order.at(-1) === 'Gold Bars', order.join(' · '));
    const footer = (await menuLinks()).map((l) => l.split('|')[0]);
    ok('the store menus follow the new order', footer.indexOf('Ankle Chains') === footer.indexOf('Gold Bars') - 1, footer.join(' · '));

    // ---------------------------------------------------------------- remove
    await open();
    await row('Ankle Chains').locator('button:has-text("Remove")').click();
    const confirm = row('Ankle Chains').locator('button:has-text("Remove Ankle Chains")');
    ok('a category with pieces can’t be removed until their new category is chosen', await confirm.isDisabled() && /move its 1 piece to/i.test(await row('Ankle Chains').innerText()));
    await row('Ankle Chains').locator('select').selectOption('rings');
    await confirm.click();
    await a.waitForFunction(() => ![...document.querySelectorAll('[data-testid=category-row] p.font-display')].some((e) => e.textContent.trim() === 'Ankle Chains'), null, { timeout: 15000 });
    ok('the category is removed', !(await names()).includes('Ankle Chains') && (await names()).join() === start.join());
    await a.goto(BASE + '/admin/products/p-ring-signet', { waitUntil: 'load', timeout: 60000 });
    ok('its pieces were moved to the chosen category', (await a.locator('main label:has(> span:text-is("Category")) select').inputValue()) === 'rings');
    // (the first request for a path that isn't cached yet streams with status 200; the visitor sees "not found" either way)
    const gone = await shop.goto(BASE + '/collections/anklets', { waitUntil: 'load', timeout: 60000 });
    ok('its store page is gone', gone.status() === 404 || /not found/i.test(await shop.title()), `${gone.status()} ${await shop.title()}`);
    ok('the menus no longer list it', !(await menuLinks()).some((l) => l.includes('/collections/anklets')));

    // an empty category is removed straight away
    await open();
    await add('Brooches');
    await row('Brooches').waitFor({ timeout: 15000 });
    await row('Brooches').locator('button:has-text("Remove")').click();
    ok('an empty category says so', (await row('Brooches').innerText()).includes('No pieces are in this category.'));
    await row('Brooches').locator('button:has-text("Remove Brooches")').click();
    await a.waitForFunction(() => ![...document.querySelectorAll('[data-testid=category-row] p.font-display')].some((e) => e.textContent.trim() === 'Brooches'), null, { timeout: 15000 });
    ok('an empty category can be removed', (await names()).join() === start.join());

    ok('no page errors', errors.length === 0, errors.join(' | '));
  } catch (e) {
    ok('test run finished without exceptions', false, e.message.split('\n')[0]);
  } finally {
    await b.close();
    const passed = results.filter((r) => r.pass).length;
    console.log(`\n${passed}/${results.length} category checks passed`);
    process.exit(passed === results.length ? 0 : 1);
  }
})();
