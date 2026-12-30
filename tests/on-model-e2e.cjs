// AI on-model photos: Gemini pictures a piece worn by a model; the shop shows it on hover and in the gallery.
// Needs the stand-in AI server (tests/mock-ai.cjs) and the site started with
//   GEMINI_API_KEY=test-key GEMINI_BASE_URL=http://localhost:4020
//   BASE=http://localhost:3000 ADMIN_PASSWORD=... node tests/on-model-e2e.cjs
// Run it last: it gives every product an on-model photo.
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:3100';
const MOCK = process.env.MOCK_AI || 'http://localhost:4020';
const PASS = process.env.ADMIN_PASSWORD || 'test-admin-pass-123';
const results = [];
const ok = (name, cond, info = '') => { results.push({ name, pass: !!cond }); console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`); };

(async () => {
  const mock = async (mode) => fetch(`${MOCK}/__mode`, { method: 'POST', body: JSON.stringify({ mode }) });
  await mock('ok');
  await fetch(`${MOCK}/__reset`);
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  const a = await ctx.newPage();
  const shopCtx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  const s = await shopCtx.newPage();
  const errors = [];
  for (const p of [a, s]) p.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  const section = () => a.locator('[data-testid=on-model]');
  const stable = async (pg) => { await pg.waitForFunction(() => !document.querySelector('[hidden] main, [hidden] form, [hidden] ul'), null, { timeout: 20000 }).catch(() => {}); };
  const openProduct = async (id, q = '') => { await a.goto(`${BASE}/admin/products/${id}${q}`, { waitUntil: 'load' }); await stable(a); await section().waitFor(); };
  const photoId = async () => /m[a-f0-9]{16}/.exec(decodeURIComponent((await section().locator('img[alt="On-model photo"]').getAttribute('src')) || ''))?.[0];
  const eventually = async (fn, tries = 8) => { let v; for (let t = 0; t < tries; t++) { v = await fn(); if (v) return v; await s.waitForTimeout(700); } return v; };
  const hoverSrc = async () => {
    await s.goto(`${BASE}/shop?q=maison%20signet`, { waitUntil: 'networkidle' });
    const card = s.locator('main article', { hasText: 'Maison Signet Ring' }).first();
    await card.hover();
    await s.waitForTimeout(700);
    return decodeURIComponent((await card.locator('img[aria-hidden=true]').first().getAttribute('src').catch(() => null)) || '');
  };

  try {
    await a.goto(BASE + '/admin/login');
    await a.fill('input[name=password]', PASS);
    await a.click('button:has-text("Sign in")');
    await a.waitForURL((u) => !u.pathname.includes('/login'));

    // ---- one product, from its page
    await openProduct('p-ring-signet');
    ok('the product form has an on-model section', (await section().locator('button:has-text("Create with AI")').count()) === 1);
    await section().locator('button:has-text("Create with AI")').click();
    await section().locator('img[alt="On-model photo"]').waitFor({ timeout: 90000 });
    const first = await photoId();
    ok('Create with AI shows the new photo', !!first, first);
    const reqs = (await (await fetch(`${MOCK}/__requests`)).json()).filter((r) => r.provider === 'gemini-image');
    const r = reqs[reqs.length - 1] || {};
    ok('asks Gemini\u2019s picture model for a 4:5 picture only', r.model === 'gemini-3.1-flash-image' && r.aspectRatio === '4:5' && JSON.stringify(r.modalities) === '["IMAGE"]', JSON.stringify({ model: r.model, ar: r.aspectRatio, m: r.modalities }));
    ok('sends the product photo and a ring-on-a-finger prompt', r.image?.media_type === 'image/jpeg' && r.image.bytes > 1000 && /Worn on a finger/.test(r.text) && /identical/.test(r.text), r.text?.slice(0, 80));

    const src = await eventually(async () => { const v = await hoverSrc(); return v.includes(first) ? v : null; });
    ok('the shop card shows it on hover', !!src, src?.slice(0, 90));
    await s.goto(`${BASE}/product/maison-signet-ring`, { waitUntil: 'networkidle' });
    ok('the product page gallery includes it', (await s.locator('img[alt="Maison Signet Ring worn by a model"]').count()) > 0);

    // saving the rest of the form keeps it
    await a.locator('main label:has(> span:text-is("Short tagline")) input').fill('A sculpted signet, ready for engraving.');
    await a.click('button:has-text("Save changes")');
    await a.waitForSelector('text=Saved', { timeout: 30000 });
    await openProduct('p-ring-signet');
    ok('saving the product keeps the on-model photo', (await photoId()) === first);

    // create again gives a new picture
    await section().locator('button:has-text("Create again")').click();
    await a.waitForFunction((old) => { const img = document.querySelector('[data-testid=on-model] img[alt="On-model photo"]'); return img && !decodeURIComponent(img.getAttribute('src') || '').includes(old); }, first, { timeout: 90000 });
    ok('Create again replaces it', (await photoId()) !== first);

    // errors are explained
    for (const [mode, re, label] of [
      ['image-billing', /billing/i, 'a key without billing'],
      ['image-busy', /busy/i, 'a busy Gemini'],
      ['image-declined', /declined/i, 'a refused picture'],
    ]) {
      await mock(mode);
      await section().locator('button:has-text("Create again")').click();
      const alert = section().locator('[role=alert]');
      await alert.waitFor({ timeout: 90000 }).catch(() => {});
      ok(`explains ${label}`, re.test((await alert.innerText().catch(() => '')) || ''), (await alert.innerText().catch(() => '')).slice(0, 90));
    }
    await mock('ok');
    ok('the photo is kept when a new one fails', !!(await photoId()));

    // remove: the shop goes back to the second photo
    await section().locator('button:has-text("Remove")').click();
    await section().locator('text=No on-model photo yet').waitFor({ timeout: 20000 });
    ok('Remove takes it off', true);
    ok('the shop hover goes back to the second photo', await eventually(async () => { const v = await hoverSrc(); return v && !/uploads|\/media\//.test(v); }), (await hoverSrc()).slice(0, 80));

    // a product that was just created gets one automatically
    await openProduct('p-ring-signet', '?created=1');
    await section().locator('img[alt="On-model photo"]').waitFor({ timeout: 90000 }).catch(() => {});
    ok('a newly created product gets one automatically', !!(await photoId()));

    // gold bars are not worn
    await openProduct('p-bar-cast-100g');
    ok('gold bars get no on-model photo', /aren\u2019t worn/.test(await section().innerText()) && (await section().locator('button').count()) === 0);

    // ---- every product at once
    await a.goto(`${BASE}/admin/products`, { waitUntil: 'load' });
    await a.click('a:has-text("On-model photos")');
    await a.waitForURL(/on-model/);
    await stable(a);
    const head = await a.locator('main p.font-display').first().innerText();
    const [, have, total] = /(\d+) of (\d+)/.exec(head) || [];
    ok('the tool counts the pieces with a photo', Number(have) === 1 && Number(total) > 5, head);
    ok('it leaves out gold bars', /left out/.test(await a.locator('main').innerText()));
    await a.click('button:has-text("Create for all")');
    await a.locator('main [role=alert]').waitFor({ timeout: 600000 });
    const notice = await a.locator('main [role=alert]').innerText();
    ok('creates the missing ones one after another', new RegExp(`${Number(total) - 1} on-model photos created`).test(notice), notice);
    await a.reload({ waitUntil: 'load' });
    await stable(a);
    ok('afterwards every piece has one', new RegExp(`${total} of ${total} pieces`).test(await a.locator('main p.font-display').first().innerText()));
    ok('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  } catch (e) {
    ok('test run finished without exceptions', false, e.message.split('\n')[0]);
  } finally {
    await mock('ok');
    await b.close();
    const passed = results.filter((x) => x.pass).length;
    console.log(`\n${passed}/${results.length} on-model checks passed`);
    process.exit(passed === results.length ? 0 : 1);
  }
})();
