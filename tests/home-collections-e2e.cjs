// End-to-end checks for editing the homepage "The collections" section in Admin → Store settings.
//   BASE=http://localhost:3000 ADMIN_PASSWORD=... node tests/home-collections-e2e.cjs
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:3100';
const PASS = process.env.ADMIN_PASSWORD || 'test-admin-pass-123';
const RUN = Date.now().toString(36);
const results = [];
const ok = (name, cond, info = '') => { results.push({ name, pass: !!cond }); console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`); };

(async () => {
  const b = await chromium.launch();
  const a = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const shopper = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const errors = [];
  a.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));

  /** The collections section as a shopper sees it (retrying while the cached page refreshes). */
  const section = async (want) => {
    let s;
    for (let t = 0; t < 5; t++) {
      await shopper.goto(BASE + '/', { waitUntil: 'load' });
      await shopper.waitForFunction(() => !document.querySelector('[hidden] section[aria-labelledby=collections-heading]'), null, { timeout: 20000 }).catch(() => {});
      const el = shopper.locator('section[aria-labelledby=collections-heading]:visible').first();
      s = { heading: (await el.locator('h2').innerText()).replace(/\s+/g, ' '), text: (await el.innerText()).replace(/\s+/g, ' '), tiles: await el.locator('li').count() };
      if (!want || want(s)) break;
      await shopper.waitForTimeout(1000);
    }
    return s;
  };

  const before = await section();
  ok('homepage shows the original heading and links', /^THE collections$/i.test(before.heading) && /VIEW ALL/i.test(before.text) && /EXPLORE COLLECTION/i.test(before.text), before.heading);

  await a.goto(BASE + '/admin/login');
  await a.fill('input[name=password]', PASS);
  await a.click('button:has-text("Sign in")');
  await a.waitForURL((u) => !u.pathname.includes('/login'));
  await a.goto(BASE + '/admin/settings', { waitUntil: 'networkidle' });
  const panel = a.locator('section[aria-label="Collections section"]');
  await panel.waitFor();
  ok('settings page has the collections panel', true);
  const previewTiles = await panel.locator('ul[aria-label="Collection tiles"] li').count();
  ok('it previews the same tiles as the homepage', previewTiles === before.tiles && previewTiles > 0, `${previewTiles} vs ${before.tiles}`);
  ok('it links to Categories for names, photos and order', (await panel.locator('a[href="/admin/categories"]').count()) === 1);

  // change all four
  const word = `Shop ${RUN}`;
  await panel.getByLabel('Heading', { exact: true }).fill(word);
  await panel.getByLabel('Heading script word').fill('by style');
  await panel.getByLabel('View all link').fill('See everything');
  await panel.getByLabel('Tile link text').fill('Discover');
  await panel.locator('button:has-text("Save and publish")').click();
  await panel.locator('text=Published').waitFor({ timeout: 20000 });
  const after = await section((s) => s.heading.toUpperCase().includes(word.toUpperCase()));
  ok('homepage shows the new heading and script word', after.heading.toUpperCase() === `${word} by style`.toUpperCase(), after.heading);
  ok('homepage shows the new link words', /SEE EVERYTHING/i.test(after.text) && /DISCOVER/i.test(after.text) && !/EXPLORE/i.test(after.text) && !/VIEW ALL/i.test(after.text));

  // script word only; empty links fall back
  await a.reload({ waitUntil: 'networkidle' });
  await panel.waitFor();
  ok('admin shows the saved words after reload', (await panel.getByLabel('View all link').inputValue()) === 'See everything');
  await panel.getByLabel('Heading', { exact: true }).fill('');
  await panel.getByLabel('View all link').fill('');
  await panel.getByLabel('Tile link text').fill('');
  await panel.locator('button:has-text("Save and publish")').click();
  await panel.locator('text=Published').waitFor({ timeout: 20000 });
  const blanks = await section((s) => /^by style$/i.test(s.heading));
  ok('a heading can be just the script word', /^by style$/i.test(blanks.heading), blanks.heading);
  ok('empty link words fall back to the original', /VIEW ALL/i.test(blanks.text) && /EXPLORE COLLECTION/i.test(blanks.text));

  // put it back
  await a.reload({ waitUntil: 'networkidle' });
  await panel.waitFor();
  await panel.getByLabel('Heading', { exact: true }).fill('The');
  await panel.getByLabel('Heading script word').fill('collections');
  await panel.getByLabel('View all link').fill('View all');
  await panel.getByLabel('Tile link text').fill('Explore collection');
  await panel.locator('button:has-text("Save and publish")').click();
  await panel.locator('text=Published').waitFor({ timeout: 20000 });
  const restored = await section((s) => /^THE collections$/i.test(s.heading));
  ok('restoring brings back the original words', /^THE collections$/i.test(restored.heading) && /VIEW ALL/i.test(restored.text) && /EXPLORE COLLECTION/i.test(restored.text), restored.heading);
  ok('no client errors', errors.length === 0, errors.slice(0, 2).join(' | '));

  await b.close();
  const failed = results.filter((x) => !x.pass);
  console.log(`\n${results.length - failed.length}/${results.length} collections section checks passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
