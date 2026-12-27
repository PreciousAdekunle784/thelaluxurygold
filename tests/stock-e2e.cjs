// "Only N left": the admin sets how many pieces are left (1–5); the store shows it and orders can't take more.
//   BASE=http://localhost:3100 ADMIN_PASSWORD=... node tests/stock-e2e.cjs
// Uses the built-in "Maison Signet Ring" (p-ring-signet) and restores its availability at the end.
const { chromium } = require('playwright');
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
  const avail = () => a.locator('main label:has(> span:text-is("Availability")) select');
  let original = null;
  const save = async () => { await a.click('button:has-text("Save changes")'); await a.waitForSelector('text=Saved', { timeout: 30000 }); };
  try {
    await a.goto(BASE + '/admin/login');
    await a.fill('input[name=password]', PASS);
    await a.click('button:has-text("Sign in")');
    await a.waitForURL((u) => !u.pathname.includes('/login'));
    await a.goto(BASE + '/admin/products/p-ring-signet', { waitUntil: 'load' });
    original = await avail().inputValue();
    const options = await avail().locator('option').allInnerTexts();
    ok('availability offers Only 1 left … Only 5 left', ['Only 1 left', 'Only 2 left', 'Only 3 left', 'Only 4 left', 'Only 5 left'].every((o) => options.includes(o)) && options.includes('Only a few left'), options.join(' · '));

    await avail().selectOption('low_stock:2');
    await save();
    await a.reload({ waitUntil: 'load' });
    ok('"Only 2 left" is saved', (await avail().inputValue()) === 'low_stock:2');
    await a.goto(BASE + '/admin/products?q=maison', { waitUntil: 'load' });
    ok('the admin product list shows it', (await a.locator('main').innerText()).includes('Only 2 left'));

    await shop.goto(BASE + '/product/maison-signet-ring', { waitUntil: 'load' });
    await shop.locator('main h1').first().waitFor();
    await shop.waitForTimeout(600);
    const panel = (await shop.locator('main').innerText()).replace(/\s+/g, ' ').split(/YOU MAY ALSO LOVE/i)[0];
    ok('the product page shows "Only 2 left"', /STATUS Only 2 left/i.test(panel), panel.match(/STATUS.{0,20}/i)?.[0]);
    const plus = shop.locator('main button[aria-label="Increase quantity"]').first();
    for (let i = 0; i < 4 && (await plus.isEnabled()); i++) await plus.click();
    const qty = (await shop.locator('main [role=group][aria-label=Quantity] span').first().innerText()).trim();
    ok('the quantity stops at 2', qty === '2' && (await plus.isDisabled()), `quantity ${qty}`);

    // the bag can't go above what is left either
    await shop.evaluate(() => localStorage.removeItem('llg.cart.v1'));
    await shop.reload({ waitUntil: 'load' });
    await shop.locator('main button[aria-pressed]:has-text("54")').click();
    for (let i = 0; i < 3; i++) {
      await shop.locator('#add-to-bag').click();
      await shop.waitForTimeout(400);
      await shop.keyboard.press('Escape');
      await shop.waitForTimeout(500);
    }
    await shop.waitForTimeout(800);
    const bag = await shop.evaluate(() => JSON.parse(localStorage.getItem('llg.cart.v1') || '[]'));
    const total = bag.filter((l) => l.productId === 'p-ring-signet').reduce((n, l) => n + l.quantity, 0);
    ok('adding again never puts more than 2 in the bag', total > 0 && bag.filter((l) => l.productId === 'p-ring-signet').every((l) => l.quantity <= 2), JSON.stringify(bag).slice(0, 120));

    await shop.goto(BASE + '/shop?q=maison%20signet', { waitUntil: 'load' });
    await shop.waitForTimeout(800);
    ok('the shop card shows "Only 2 left"', /only 2 left/i.test(await shop.locator('main').innerText()));

    // "Only a few left" still works without a number
    await a.goto(BASE + '/admin/products/p-ring-signet', { waitUntil: 'load' });
    await avail().selectOption('low_stock');
    await save();
    await shop.goto(BASE + '/product/maison-signet-ring', { waitUntil: 'load' });
    await shop.locator('main h1').first().waitFor();
    ok('"Only a few left" still works', /STATUS Only a few left/i.test((await shop.locator('main').innerText()).replace(/\s+/g, ' ')));

    // "Sold out": shown on the store and cannot be ordered
    await a.goto(BASE + '/admin/products/p-ring-signet', { waitUntil: 'load' });
    ok('availability offers Sold out', (await avail().locator('option').allInnerTexts()).some((o) => /^Sold out/.test(o)));
    await avail().selectOption('sold_out');
    await save();
    await a.reload({ waitUntil: 'load' });
    ok('"Sold out" is saved', (await avail().inputValue()) === 'sold_out');
    await a.goto(BASE + '/admin/products?q=maison', { waitUntil: 'load' });
    ok('the admin product list shows Sold out', (await a.locator('main').innerText()).includes('Sold out'));
    await shop.goto(BASE + '/product/maison-signet-ring', { waitUntil: 'load' });
    await shop.locator('main h1').first().waitFor();
    await shop.waitForTimeout(600);
    ok('the product page shows "Sold out"', /STATUS Sold out/i.test((await shop.locator('main').innerText()).replace(/\s+/g, ' ')));
    ok('its bag button says Sold out and is disabled', (await shop.locator('#add-to-bag').isDisabled()) && /sold out/i.test(await shop.locator('#add-to-bag').innerText()));
    ok('Buy now is replaced by an enquiry link', (await shop.locator('main button:has-text("Buy now")').count()) === 0 && (await shop.locator('main a:has-text("Ask about a similar piece")').count()) === 1);
    await shop.goto(BASE + '/shop?q=maison%20signet', { waitUntil: 'load' });
    await shop.waitForTimeout(800);
    const card = shop.locator('main article', { hasText: 'Maison Signet Ring' }).first();
    ok('the shop card shows a Sold out badge and no quick add', (await card.locator('span:text-is("Sold out")').count()) === 1 && (await card.locator('button:has-text("Sold out")').isDisabled()));
    const order = await ctx.request.post(BASE + '/api/orders', { data: { lines: [{ productId: 'p-ring-signet', quantity: 1, variant: { name: 'Ring size', value: '54' } }] } });
    ok('an order for a sold-out piece is refused', order.status() >= 400 && /bag is empty/i.test(await order.text()), `${order.status()}`);

    await a.goto(BASE + '/admin/products/p-ring-signet', { waitUntil: 'load' });
    await avail().selectOption(original);
    await save();
    ok('no page errors', errors.length === 0, errors.join(' | '));
  } catch (e) {
    ok('test run finished without exceptions', false, e.message.split('\n')[0]);
    if (original != null) { await a.goto(BASE + '/admin/products/p-ring-signet').catch(() => {}); await avail().selectOption(original).catch(() => {}); await save().catch(() => {}); }
  } finally {
    await b.close();
    const passed = results.filter((r) => r.pass).length;
    console.log(`\n${passed}/${results.length} stock checks passed`);
    process.exit(passed === results.length ? 0 : 1);
  }
})();
