// End-to-end checks for editing the homepage "Gift edit" section in Admin → Store settings.
//   BASE=http://localhost:3000 ADMIN_PASSWORD=... node tests/gift-edit-e2e.cjs
const { chromium } = require('playwright');
const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3100';
const PASS = process.env.ADMIN_PASSWORD || 'test-admin-pass-123';
const RUN = Date.now().toString(36);
const results = [];
const ok = (name, cond, info = '') => { results.push({ name, pass: !!cond }); console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`); };
const PHOTO = (f) => path.join(__dirname, '..', 'public', 'images', 'laluxurygold', 'campaign', f);

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const a = await ctx.newPage();
  const shopper = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const errors = [];
  a.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));

  /** The gift edit section as a shopper sees it (retrying while the cached page refreshes). */
  const section = async (want) => {
    let s;
    for (let t = 0; t < 5; t++) {
      await shopper.goto(BASE + '/', { waitUntil: 'load' });
      await shopper.waitForFunction(() => !document.querySelector('[hidden] section[aria-labelledby=gift-edit]'), null, { timeout: 20000 }).catch(() => {});
      const el = shopper.locator('section[aria-labelledby=gift-edit]:visible').first();
      await el.scrollIntoViewIfNeeded();
      s = { text: (await el.innerText()).replace(/\s+/g, ' '), imgs: await el.locator('img').evaluateAll((l) => l.map((i) => decodeURIComponent(i.currentSrc || i.src))) };
      if (!want || want(s)) break;
      await shopper.waitForTimeout(1000);
    }
    return s;
  };

  const before = await section();
  ok('homepage shows the original words', /GIFTING/i.test(before.text) && /THE GIFT/i.test(before.text) && /edit/i.test(before.text) && /SHOP GIFTS/i.test(before.text) && /JEWELLERY SETS/i.test(before.text), before.text.slice(0, 120));

  await a.goto(BASE + '/admin/login');
  await a.fill('input[name=password]', PASS);
  await a.click('button:has-text("Sign in")');
  await a.waitForURL((u) => !u.pathname.includes('/login'));
  await a.goto(BASE + '/admin/settings', { waitUntil: 'networkidle' });
  const panel = a.locator('section[aria-label="Gift edit section"]');
  await panel.waitFor();
  ok('settings page has the gift edit panel', true);
  ok('save is disabled until something changes', await panel.locator('button:has-text("Save and publish")').isDisabled());

  // change every word and both photos
  const title = `Holiday ${RUN}`;
  await panel.getByLabel('Small heading').fill('Season');
  await panel.getByLabel('Title', { exact: true }).fill(title);
  await panel.getByLabel('Gold script word').fill('picks');
  await panel.getByLabel('Button text').fill('See the picks');
  await panel.getByLabel('Photo label').fill('Matching sets');
  await panel.locator('input[aria-label="Upload Large photo"]').setInputFiles(PHOTO('campaign-editorial.webp'));
  await panel.locator('span:has-text("Your photo")').first().waitFor({ timeout: 30000 });
  await panel.locator('input[aria-label="Upload Second photo"]').setInputFiles(PHOTO('gold-bars-mobile.webp'));
  await a.waitForFunction(() => document.querySelectorAll('section[aria-label="Gift edit section"] span').length && [...document.querySelectorAll('section[aria-label="Gift edit section"] span')].filter((s) => s.textContent === 'Your photo').length === 2, null, { timeout: 30000 });
  ok('both photos upload and preview', true);
  ok('unsaved changes are flagged', (await panel.textContent()).includes('You have unsaved changes.'));
  await panel.locator('button:has-text("Save and publish")').click();
  await panel.locator('text=Published').waitFor({ timeout: 20000 });
  ok('saving reports it is published', true);

  const after = await section((s) => s.text.includes(title.toUpperCase()) || s.text.includes(title));
  ok('homepage shows the new small heading, title and script word', /SEASON/i.test(after.text) && after.text.toUpperCase().includes(title.toUpperCase()) && /picks/i.test(after.text), after.text.slice(0, 140));
  ok('homepage shows the new button and label', /SEE THE PICKS/i.test(after.text) && /MATCHING SETS/i.test(after.text));
  ok('homepage shows both uploaded photos', after.imgs.filter((u) => /uploads\/m[a-f0-9]{16}|\/media\/m[a-f0-9]{16}/.test(u)).length >= 2, after.imgs.slice(0, 2).join(' , ').slice(0, 200));
  ok('old words are gone', !/SHOP GIFTS/i.test(after.text) && !/JEWELLERY SETS/i.test(after.text));

  // the saved values come back when the admin page is opened again
  await a.reload({ waitUntil: 'networkidle' });
  await panel.waitFor();
  ok('admin shows the saved words after reload', (await panel.getByLabel('Title', { exact: true }).inputValue()) === title && (await panel.getByLabel('Photo label').inputValue()) === 'Matching sets');

  // an empty title or button falls back to the original text; an empty small heading shows none
  await panel.getByLabel('Small heading').fill('');
  await panel.getByLabel('Title', { exact: true }).fill('');
  await panel.getByLabel('Button text').fill('');
  await panel.locator('button:has-text("Save and publish")').click();
  await panel.locator('text=Published').waitFor({ timeout: 20000 });
  const blanks = await section((s) => /THE GIFT/i.test(s.text));
  ok('empty title and button fall back to the original', /THE GIFT/i.test(blanks.text) && /SHOP GIFTS/i.test(blanks.text), blanks.text.slice(0, 120));
  ok('empty small heading shows none', !/SEASON/i.test(blanks.text) && !/GIFTING/i.test(blanks.text));

  // put everything back
  await a.reload({ waitUntil: 'networkidle' });
  await panel.waitFor();
  for (let t = 0; t < 2 && (await panel.locator('button:has-text("Original photo")').count()); t++) await panel.locator('button:has-text("Original photo")').first().click();
  await panel.getByLabel('Small heading').fill('Gifting');
  await panel.getByLabel('Title', { exact: true }).fill('The gift');
  await panel.getByLabel('Gold script word').fill('edit');
  await panel.getByLabel('Button text').fill('Shop gifts');
  await panel.getByLabel('Photo label').fill('Jewellery sets');
  await panel.locator('button:has-text("Save and publish")').click();
  await panel.locator('text=Published').waitFor({ timeout: 20000 });
  const restored = await section((s) => /JEWELLERY SETS/i.test(s.text));
  ok('restoring brings back the original words and photos', /GIFTING/i.test(restored.text) && /SHOP GIFTS/i.test(restored.text) && /JEWELLERY SETS/i.test(restored.text) && restored.imgs.every((u) => !/uploads\/m|\/media\/m/.test(u)), restored.imgs.slice(0, 2).join(' , ').slice(0, 200));

  // only a signed-in admin can save
  const anon = await (await b.newContext()).request.get(BASE + '/admin/settings', { maxRedirects: 0 });
  ok('settings page needs sign-in', [302, 303, 307, 308, 401].includes(anon.status()), String(anon.status()));
  ok('no client errors', errors.length === 0, errors.slice(0, 2).join(' | '));

  await b.close();
  const failed = results.filter((x) => !x.pass);
  console.log(`\n${results.length - failed.length}/${results.length} gift edit checks passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
