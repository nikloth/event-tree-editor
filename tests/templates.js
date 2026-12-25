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
  await ok('the New event button follows the events and stays in view in a long list', async () => {
    const at = l => l.evaluate(e => { const r = e.getBoundingClientRect(), s = document.querySelector('#side').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, max: s.bottom }; });
    const order = await p.evaluate(() => { const a = [...document.querySelectorAll('#events [data-ev]')].pop(), b = document.querySelector('.addev'); return !!(a.compareDocumentPosition(b) & 4); }); assert.ok(order);
    const tops = await p.evaluate(() => ['.modcard', '#find', '#events [data-ev]'].map(s => document.querySelector(s).getBoundingClientRect().top)); assert.ok(tops[0] < tops[1] && tops[1] < tops[2], 'mod details, then Find, then the events');
    await p.locator('#find').fill('Message'); await p.locator('#events .item').first().waitFor(); assert.ok(await p.locator('.modcard').isVisible()); await p.locator('#find').press('Escape'); await btn('+ New event').waitFor();
    for (let i = 0; i < 6; i++) await make('Message', 'Extra ' + i);
    await p.setViewportSize({ width: 1500, height: 560 }); await make('Message', 'The Last One'); await shot('side-long'); const b1 = await at(btn('+ New event')), last = await at(p.locator('#side .item', { hasText: 'The Last One' }));
    assert.ok(b1.bottom <= b1.max && b1.top > 0, 'button in view'); assert.ok(last.bottom <= b1.top + 1 && last.top > 0, 'new event in view, not behind the button');
    await p.locator('#side').evaluate(e => { e.scrollTop = 0; }); const b2 = await at(btn('+ New event')); assert.ok(b2.bottom <= b2.max, 'button still in view at the top of the list'); await shot('side-top');
  });
  await ok('a mod can be updated for a new game version, with a backup and undo', async () => {
    const C = new Function(require('fs').readFileSync(path.join(__dirname, '..', 'src', 'core.js'), 'utf8').replace(/^const (\w+) = \(\(\) =>/m, 'return (() =>'))();
    for (const [old, v, keep, want] of [['>=0.3.0 <0.4.0', '0.4.2', true, '>=0.3.0 <0.5.0'], ['>=0.3.0 <0.4.0', '0.4.2', false, '>=0.4.2 <0.5.0'], ['>=0.3.0 <0.4.0', '0.3.20', true, '>=0.3.0 <0.4.0'], ['>=0.3.0 <0.4.0', '0.3.20', false, '>=0.3.20 <0.4.0'],
      ['>=0.4.0 <0.5.0', '0.3.1', true, '>=0.3.1 <0.5.0'], ['>=0.9.0 <0.10.0', '0.10', true, '>=0.9.0 <0.11.0'], ['', '1.0', true, '>=1.0.0 <1.1.0'], ['>=0.3.0', 'new', true, null]]) assert.equal(C.gameRange(old, v, keep), want);
    assert.equal(C.nextVersion('1.0.9'), '1.0.10'); assert.equal(C.nextVersion('1.0'), null);
    await p.setViewportSize({ width: 1500, height: 900 }); await p.locator('.modcard').click(); const before = await p.locator('[data-k="m.gameVersion"]').inputValue(), open = () => btn('Update for a new game version…').click(), ask = p.getByLabel('Which version of ORION'); await open();
    assert.ok(await btn('Update mod').isDisabled()); await ask.fill('soon'); await p.getByText('Write the version as numbers').waitFor(); await ask.fill('0.3.20'); await p.getByText('Nothing to update').waitFor(); assert.ok(await btn('Update mod').isDisabled());
    await ask.fill('0.4.1'); await p.getByLabel('Raise the version of your mod').check(); await p.getByText('>=0.3.0 <0.5.0').waitFor(); await shot('game-update'); await ask.press('Enter');
    await p.waitForFunction(() => document.querySelector('[data-k="m.gameVersion"]').value === '>=0.3.0 <0.5.0'); assert.equal(await p.locator('[data-k="m.version"]').inputValue(), '1.0.1');
    await btn('Backups').click(); await p.getByText('Before a game update').waitFor(); await btn('Close').click(); await btn('Undo').click(); assert.equal(await p.locator('[data-k="m.gameVersion"]').inputValue(), before); assert.equal(await p.locator('[data-k="m.version"]').inputValue(), '1.0.0'); await shot('game-mod');
  });
  await ok('answers can be put in another order with the arrows, by dragging and from the answer itself', async () => {
    await p.setViewportSize({ width: 1500, height: 1200 }); await p.locator('#side .item', { hasText: 'My Two paths' }).click(); await p.locator('.node.step', { hasText: 'My Two paths' }).click(); await btn('+ Add answer').click(); await p.getByLabel('What the player clicks').fill('Third answer'); await p.locator('#panel button', { hasText: 'Back to' }).click();
    const order = () => p.locator('#panel .card .t').allInnerTexts(), up = t => p.getByRole('button', { name: 'Move up: ' + t }), down = t => p.getByRole('button', { name: 'Move down: ' + t }), wait = l => p.waitForFunction(l => [...document.querySelectorAll('#panel .card .t')].map(e => e.textContent).join() === l, l.join());
    const [A, B, D] = ['First answer', 'Second answer', 'Third answer']; assert.deepEqual(await order(), [A, B, D]); const was = await json(), fb = was.steps[was.start].fallback; await p.locator('#tab-edit').click();
    await up(D).click(); await wait([A, D, B]); assert.match(await p.evaluate(() => document.activeElement.getAttribute('aria-label')), /^Move up: Third/); await p.keyboard.press('Enter'); await wait([D, A, B]); await p.keyboard.press('Enter'); await wait([D, A, B]);
    await down(D).click(); await wait([A, D, B]); await btn('Undo').click(); await wait([D, A, B]); await shot('reorder');
    const card = t => p.locator('#panel .card', { hasText: t }), low = async t => { const b = await card(t).boundingBox(); return { x: 60, y: b.height - 4 }; };
    await card(D).locator('.grip').dragTo(card(B), { targetPosition: await low(B) }); await wait([A, B, D]); await card(D).locator('.grip').dragTo(card(A), { targetPosition: { x: 60, y: 4 } }); await wait([D, A, B]); await card(D).locator('.grip').dragTo(card(A), { targetPosition: await low(A) }); await wait([A, D, B]);
    await card(D).locator('.t').click(); await btn('Move down').click(); await p.getByRole('heading', { name: 'Answer 3 of 3' }).waitFor(); assert.equal(await p.getByLabel('What the player clicks').inputValue(), D); await btn('Move up').click(); await btn('Move up').click(); await p.getByRole('heading', { name: 'Answer 1 of 3' }).waitFor();
    const ev = await json(); assert.deepEqual(ev.steps[ev.start].choices.map(c => c.text), [D, A, B]); assert.equal(ev.steps[ev.start].fallback, fb); assert.deepEqual(ev.steps[ev.start].choices.find(c => c.text === B), was.steps[was.start].choices.find(c => c.text === B));
  });
  await ok('a chapter can be deleted: the later ones move up and no old links stay', async () => {
    await btn('Examples').click(); await p.locator('dialog').getByRole('tab', { name: 'Chains' }).click(); await p.locator('dialog .pick', { hasText: 'Two-part story' }).click(); await p.locator('#side .chain').waitFor();
    const nums = () => p.locator('#side .chrow:not(:has(.addch)) .chno').allInnerTexts(), rows = p.locator('#side .chrow [data-ev]'), all = () => p.evaluate(() => document.querySelector('#side').innerText); assert.deepEqual(await nums(), ['1', '2']);
    await btn('+ Add chapter').click(); await p.getByLabel('Event title').fill('Part Three'); await btn('Create event').click(); assert.deepEqual(await nums(), ['1', '2', '3']);
    await rows.nth(1).click(); await p.getByRole('button', { name: 'Delete chapter 2', exact: true }).waitFor(); await shot('del-chapter'); await p.getByRole('button', { name: /^Delete chapter 2: / }).click(); await p.getByText(/^Chapter 2 deleted\. Nothing starts “Part Three” now/).waitFor();
    assert.deepEqual(await nums(), ['1', '2']); assert.doesNotMatch(await all(), /is empty/); await rows.nth(1).click(); let ev = await json(); assert.equal(ev.steps[ev.start].chapter, 2); assert.equal(ev.chain.chapters, 2);
    await rows.first().click(); ev = await json(); assert.equal(ev.chain.chapters, 2); assert.doesNotMatch(JSON.stringify(ev), /set_flag/);
    await p.getByRole('button', { name: 'Undo', exact: true }).click(); await p.getByRole('button', { name: 'Undo', exact: true }).waitFor(); assert.deepEqual(await nums(), ['1', '2', '3']); assert.match(JSON.stringify(await json()), /set_flag/);
    await rows.first().click(); await p.getByLabel('Chapters in total').fill('5'); await p.getByRole('button', { name: 'Remove empty chapter 4' }).click(); assert.deepEqual(await nums(), ['1', '2', '3', '4']); await shot('gap-remove'); await p.getByRole('button', { name: 'Remove empty chapter 4' }).click(); assert.deepEqual(await nums(), ['1', '2', '3']);
    await rows.first().click(); await p.locator('#panel').getByRole('button', { name: 'Delete chapter 1' }).click(); assert.deepEqual(await nums(), ['1', '2']); await rows.first().click(); ev = await json(); assert.equal(ev.steps[ev.start].chapter, undefined); assert.equal(ev.chain.chapters, 2);
  });
  await ok('one of two events for a chapter can go without changing the numbers', async () => {
    await btn('Examples').click(); await p.locator('dialog .pick', { hasText: 'Two different sequels' }).click(); await p.locator('#side .chrow').nth(2).waitFor(); await p.locator('#side .chrow [data-ev]').nth(1).click();
    await p.locator('#panel').getByRole('button', { name: 'Delete event' }).click(); await p.getByText('Event deleted.').waitFor(); assert.deepEqual(await p.locator('#side .chrow:not(:has(.addch)) .chno').allInnerTexts(), ['1', '2']); const ev = await (await p.locator('#side .chrow [data-ev]').nth(1).click(), json()); assert.equal(ev.chain.chapters, 2);
    await p.locator('#tab-problems').click(); assert.doesNotMatch(await p.locator('#panel').innerText(), /cannot start/);
  });
  await ok('no errors in the page', async () => assert.deepEqual(errors, []));
  console.log(passed, 'passed'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
