// The skeletons for a new event. Run after node build.js: node tests/templates.js [folder for screenshots]
const { chromium } = require('playwright'), assert = require('assert'), path = require('path');
const shots = process.argv[2], page0 = 'file://' + path.join(__dirname, '..', 'index.html');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1500, height: 900 } }), errors = []; let passed = 0;
  p.setDefaultTimeout(5000); p.on('pageerror', e => errors.push(e.stack));
  const ok = async (n, f) => { try { await f(); passed++; } catch (e) { console.log('FAIL', n, '\n    ', e.message); process.exitCode = 1; } };
  const btn = n => p.getByRole('button', { name: n, exact: true }), shot = n => shots && p.screenshot({ path: path.join(shots, n + '.png') });
  const json = async () => { await p.locator('#tab-json').click(); return JSON.parse(await p.evaluate(() => { const e = document.querySelector('#panel textarea, #panel pre'); return e.value || e.innerText; })); };
  await p.goto(page0); await btn('New event mod').click(); await p.getByLabel('Mod name').fill('Skeletons'); await btn('Create mod').click(); await btn('Cancel').click();
  const make = async (name, title) => { await btn('+ New event').click(); await p.getByLabel('Event title').fill(title); if (name) await p.locator('.tpl label', { hasText: name }).first().click(); await btn('Create event').click(); return json(); };
  await ok('empty is the first choice and stays empty', async () => {
    const ev = await make('', 'From Scratch'); assert.equal(Object.keys(ev.steps).length, 1); assert.deepEqual(ev.steps[ev.start].choices, []);
  });
  const want = { Message: ['end'], 'One decision': ['choice', 'end'], 'Two paths': ['choice', 'end', 'end'], 'Two decisions': ['choice', 'choice', 'end', 'end'], 'Pay now, gain later': ['choice', 'end', 'wait'], 'Take a risk': ['branch', 'choice', 'end', 'end'], 'Science ship': ['choice', 'end', 'end', 'research'] };
  for (const [name, kinds] of Object.entries(want)) await ok(`${name}: nothing to fix, only texts to write, and it can be played`, async () => {
    const ev = await make(name, 'My ' + name); assert.deepEqual(Object.values(ev.steps).map(s => s.kind).sort(), kinds); assert.equal(ev.steps[ev.start].title, 'My ' + name); assert.equal(ev.entry.scope, name === 'Science ship' ? 'survey' : 'faction');
    const item = await p.locator('#side .item', { hasText: 'My ' + name }).innerText(); assert.doesNotMatch(item, /to fix/); if (name !== 'Message') assert.match(item, /to check/);
    if (name === 'Message') return;
    await p.locator('#tab-play').click(); await p.locator('.ga button', { hasText: 'First answer' }).click();
  });
  await ok('a chapter can start from a skeleton too, and keeps its link', async () => {
    await btn('+ New event').click(); await p.getByLabel('Event title').fill('Part One'); await p.getByRole('radio', { name: /^Chain/ }).check(); await p.locator('.tpl label', { hasText: 'Two paths' }).click(); await shot('tpl-dialog'); await btn('Create event').click();
    await p.locator('#side .gap').first().click(); await shot('tpl-chapter'); await p.locator('.tpl label', { hasText: 'Science ship' }).click(); await btn('Create event').click(); const ev = await json();
    assert.equal(ev.entry.scope, 'survey'); assert.match(JSON.stringify(ev.entry.trigger), /has_flag/); assert.equal(ev.steps[ev.start].chapter, 2); assert.equal(await p.locator('#side .badge', { hasText: 'to fix' }).count(), 1); // only the empty event
  });
  await ok('no errors in the page', async () => assert.deepEqual(errors, []));
  console.log(passed, 'passed'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
