// Gold purity "None": a piece can be saved without a purity, and the store then shows none.
//   BASE=http://localhost:3100 ADMIN_PASSWORD=... node tests/purity-e2e.cjs
// Uses the built-in "Maison Signet Ring" (p-ring-signet) and restores its purity at the end.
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
  const purity = () => a.locator('main label:has(> span:text-is("Gold purity")) select');
  let original = null;
  const save = async () => { await a.click('button:has-text("Save changes")'); await a.waitForSelector('text=Saved', { timeout: 30000 }); };
  try {
    await a.goto(BASE + '/admin/login');
    await a.fill('input[name=password]', PASS);
    await a.click('button:has-text("Sign in")');
    await a.waitForURL((u) => !u.pathname.includes('/login'));
    await a.goto(BASE + '/admin/products/p-ring-signet', { waitUntil: 'load' });
    original = await purity().inputValue();
    const options = await purity().locator('option').allInnerTexts();
    ok('the purity list offers None', options.join() === '18K,21K,22K,24K,None (not shown)', options.join(' · '));

    await purity().selectOption('');
    await save();
    await a.reload({ waitUntil: 'load' });
    ok('a piece can be saved with no purity', (await purity().inputValue()) === '');

    await shop.goto(BASE + '/product/maison-signet-ring', { waitUntil: 'load' });
    await shop.locator('main h1').first().waitFor(); // shop pages stream: wait for the product itself
    const panel = (await shop.locator('main').innerText()).replace(/\s+/g, ' ').split(/YOU MAY ALSO LOVE/i)[0]; // the piece itself, not related pieces
    ok('the product page shows no purity', !/\b(18K|21K|22K|24K) gold\b/i.test(panel) && /PURITY —/i.test(panel) && !/purity stated for every piece/i.test(panel), panel.slice(0, 160));
    ok('the page title has no purity', !/gold/i.test(await shop.title()) || !/\d{2}K/i.test(await shop.title()), await shop.title());

    await shop.goto(BASE + '/shop?q=maison%20signet', { waitUntil: 'load' });
    await shop.waitForTimeout(800);
    const card = shop.locator('main a[aria-label="Maison Signet Ring"]').first().locator('xpath=ancestor::*[self::article or self::li][1]');
    const cardText = (await card.innerText()).replace(/\s+/g, ' ');
    ok('the shop card shows no purity', !/\d{2}K gold/i.test(cardText), cardText.slice(0, 120));

    await shop.goto(BASE + `/shop?purity=${original || '21K'}`, { waitUntil: 'load' });
    await shop.waitForTimeout(800);
    ok('a purity filter leaves it out', !(await shop.locator('main').innerText()).includes('Maison Signet Ring'));

    // and back to its purity
    await purity().selectOption(original || '21K');
    await save();
    await shop.goto(BASE + '/product/maison-signet-ring', { waitUntil: 'load' });
    await shop.locator('main h1').first().waitFor();
    ok('a purity can be set again', new RegExp(`${original || '21K'} gold`, 'i').test(await shop.locator('main').innerText()));
    ok('no page errors', errors.length === 0, errors.join(' | '));
  } catch (e) {
    ok('test run finished without exceptions', false, e.message.split('\n')[0]);
    if (original != null) { await purity().selectOption(original).catch(() => {}); await save().catch(() => {}); }
  } finally {
    await b.close();
    const passed = results.filter((r) => r.pass).length;
    console.log(`\n${passed}/${results.length} purity checks passed`);
    process.exit(passed === results.length ? 0 : 1);
  }
})();
