// The guide: plays all six levels as a beginner would, using Show me. Run: node build.js && node tests/tour.js [screenshot folder]
const { chromium } = require('playwright'), path = require('path'), assert = require('assert');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1500, height: 900 }, acceptDownloads: true }), shots = process.argv[2]; p.setDefaultTimeout(5000);
  await p.addInitScript(() => { delete window.showSaveFilePicker; });
  const errors = []; p.on('pageerror', e => errors.push(e.stack));
  let passed = 0; const ok = async (name, fn) => { try { await fn(); passed++; console.log('ok  ', name); } catch (e) { console.log('FAIL', name, '\n    ', e.message); process.exitCode = 1; if (shots) await p.screenshot({ path: path.join(shots, `fail-tour-${name.slice(0,7).replace(/\W/g,'')}.png`) }); } };
  const shot = n => shots && p.screenshot({ path: path.join(shots, n + '.png') });
  const btn = n => p.getByRole('button', { name: n, exact: true }).or(p.getByRole('tab', { name: n, exact: true })), T = p.locator('#tour');
  const now = async t => { await T.locator('li.now', { hasText: t }).waitFor(); }, show = async t => { await now(t); await btn('Show me').click(); }, here = s => p.locator(s + '.here').first().waitFor();
  const next = async n => { await p.getByText('Level complete!').waitFor(); await shot('tour-won-' + n); await btn('Next level').click(); await p.getByRole('heading', { name: `Level ${n}:` }).waitFor(); };
  const answer = t => p.locator('.ga button', { hasText: t });
  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await ok('a first mod offers the guide', async () => {
    await btn('New event mod').click(); assert.ok(await p.getByRole('radio', { name: /^Guided/ }).isChecked()); await shot('tour-new'); await p.getByLabel('Mod name').fill('Tour Mod'); await btn('Create mod').click(); await btn('Cancel').click(); await T.waitFor();
  });
  await ok('level 1: a decision', async () => {
    await show('Make an event'); await p.getByLabel('Event title').fill('Lost Probe'); await btn('Create event').click(); await show('Write a text'); await here('textarea'); await shot('tour-1'); await p.keyboard.type('A probe drifts by.');
    await show('two answers'); await here('button'); await p.keyboard.press('Enter'); await p.getByLabel('What the player clicks').fill('Take it'); await show('two answers'); await btn('+ Add answer').click(); await p.getByLabel('What the player clicks').fill('Leave it');
    await show('give or cost'); await here('button'); await btn('+ Effect').click(); await show('Press Play'); await answer('Take it').click(); await next(2);
  });
  await ok('level 2: branches', async () => {
    for (let i = 0; i < 2; i++) { await show(i ? 'two different endings' : 'lead to a new step'); await here('select'); await p.getByLabel('Then goes to').selectOption('+end'); }
    for (let i = 0; i < 2; i++) { await show('title and a text'); await here('input'); await p.keyboard.type('End ' + (i + 1)); await p.keyboard.press('Tab'); await p.keyboard.type('It is over.'); }
    await show('Play it twice'); await answer('Take it').click(); await btn('Start over').click(); await answer('Leave it').click(); await next(3);
  });
  await ok('level 3: start rules', async () => { await show('chance'); await here('input'); await p.keyboard.type('20'); await show('condition'); await here('button'); await btn('+ Condition').click(); await next(4); });
  await ok('level 4: a next chapter', async () => {
    await show('start a new event'); await here('select'); await p.locator('.linkbox select').selectOption('+'); await show('text for the new'); await p.keyboard.type('It is back.'); await show('event an answer'); await here('button'); await btn('+ Add answer').click(); await show('into the next one');
    for (const t of ['Take it', 'Leave it']) { await answer(t).click(); if (await p.locator('.nextch').count()) break; await btn('Start over').click(); } await p.locator('.nextch').first().click(); await next(5);
  });
  await ok('level 5: science ship and chance', async () => {
    await show('Science ship step'); await here('select'); await p.getByLabel('Then goes to').selectOption('+research'); await show('Chance step'); await here('select'); await p.getByLabel('When the work is done').selectOption('+branch'); await show('ending a reward'); await here('button'); await btn('+ Effect').click(); await next(6);
  });
  await ok('switching modes keeps the mod and the level', async () => {
    const before = await p.locator('.node').count(); await btn('Sandbox').click(); assert.ok(!await T.isVisible()); await btn('Guided').click(); await p.getByRole('heading', { name: 'Level 6:' }).waitFor(); assert.equal(await p.locator('.node').count(), before); assert.equal(await p.locator('.levels .done').count(), 5);
    await p.waitForFunction(() => /Autosaved/.test(document.querySelector('.status').textContent)); await p.reload(); await p.getByRole('heading', { name: 'Level 6:' }).waitFor();
    await btn('Level 2: A story that branches, done').click(); await p.getByText('Level complete!').waitFor(); await btn('Level 6: Into the game').click();
  });
  await ok('level 6: export, then on in Sandbox', async () => {
    for (let i = 0; i < 12 && await T.locator('li.now', { hasText: 'red' }).count(); i++) { await btn('Show me').click(); await p.locator('#panel .prob').first().click(); for (const [l, v] of [['Text', 'Words.'], ['Title', 'Title']]) { const f = p.getByLabel(l, { exact: true }); if (await f.count() && !await f.inputValue()) await f.fill(v); } if (await btn('+ Add answer').count() && !await p.locator('.card').count() && await p.locator('.kinds .on', { hasText: 'Decision' }).count()) await btn('+ Add answer').click(); }
    await show('mod is about'); await p.keyboard.type('A probe story.'); await show('project file'); await Promise.all([p.waitForEvent('download'), btn('Save file').click()]); await show('Export'); await shot('tour-6'); await btn('Export to ORION').click(); await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: /^Export ZIP/ }).click()]); await btn('Close').click();
    await p.getByText('You finished every level!').waitFor(); await shot('tour-end'); await btn('Go on in Sandbox').click(); assert.ok(!await T.isVisible());
  });
  await ok('an example does not count as progress; a later mod starts in the mode last used', async () => {
    await btn('Guided').click(); await btn('Examples').click(); await p.getByRole('button', { name: /^Branching/ }).click(); await p.getByText('finished example to look around').waitFor(); await btn('Sandbox').click(); await btn('Mods').click(); await p.getByRole('button', { name: /^New( event)? mod/ }).first().click(); assert.ok(await p.getByRole('radio', { name: /^Sandbox/ }).isChecked()); await btn('Cancel').click();
  });
  await ok('no errors on the page', async () => assert.deepEqual(errors, []));
  console.log(passed + ' passed'); await b.close();
})();
