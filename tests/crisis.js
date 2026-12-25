// Parts seen in the game's own crisis events. Run after node build.js: node tests/crisis.js [folder for screenshots]
const { chromium } = require('playwright'), assert = require('assert'), path = require('path');
const shots = process.argv[2], page0 = 'file://' + path.join(__dirname, '..', 'index.html');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1500, height: 900 } }), errors = []; let passed = 0;
  p.setDefaultTimeout(5000); p.on('pageerror', e => errors.push(e.stack));
  const pg = p, btnQ = n => p.getByRole('button', { name: n, exact: true });
  const ok = async (n, f) => { try { await f(); passed++; } catch (e) { console.log('FAIL', n, '\n    ', e.message); process.exitCode = 1; } };
  await ok('answers for computer empires, no time limit and events the game starts', async () => {
    const q = p; const b2 = n => q.getByRole('button', { name: n, exact: true });
    await q.goto(page0); await b2('New event mod').click(); await q.getByLabel('Mod name').fill('Crisis'); await b2('Create mod').click(); await b2('Cancel').click();
    const ev = { schema_version: 1, id: 'my_crisis', start: 'ask', entry: { scope: 'manual', repeat: 'once_per_empire' }, steps: { ask: { kind: 'choice', title: 'A crisis', text: '{crisis_status}', timeout_ticks: -1, fallback: 'wait', choices: [
      { id: 'help', text: 'Help', preview: 'Helps.', ai_weight: 6, effects: [{ type: 'crisis_response', scenario: 5, response: 0 }], next: 'rest' }, { id: 'wait', text: 'Wait', preview: 'Nothing.', ai_weight: 2, next: 'rest' }] }, rest: { kind: 'wait', ticks: 60, next: 'ask' } } };
    const load = async list => { await b2('Import').click(); const [fc] = await Promise.all([q.waitForEvent('filechooser'), q.getByRole('button', { name: /^Files/ }).click()]); await fc.setFiles(list.map(([name, o]) => ({ name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(o)) }))); };
    await load([['ship.json', { TypeId: 99, TypeName: 'Test ship' }], ['empire.json', { FactionId: 99, FactionName: 'Test empire' }]]); await q.getByText('this describes a ship, not an event').waitFor(); await q.getByText('this describes an empire, not an event').waitFor(); await b2('Close').click();
    await load([['my_crisis.json', ev]]);
    await q.locator('#side [data-ev]').click(); const json = async () => { await q.locator('#tab-json').click(); return JSON.parse(await q.evaluate(() => { const e = document.querySelector('#panel textarea, #panel pre'); return e.value || e.innerText; })); };
    assert.deepEqual(await json(), ev);
    await q.locator('#tab-problems').click(); const say = await q.locator('#panel').innerText(); assert.doesNotMatch(say, /does not know|unknown/i); assert.match(say, /Only the game itself can start this event/); assert.doesNotMatch(await q.locator('#side [data-ev]').innerText(), /to fix/);
    await q.locator('#tab-edit').click(); assert.match(await q.locator('[data-node="entry"]').innerText(), /Started by the game/); assert.match(await q.locator('[data-node="c:ask:0"]').innerText(), /Crisis answer/); await q.locator('[data-node="c:ask:0"]').click(); await q.getByText(/About 75% pick this one/).waitFor(); if (shots) await q.screenshot({ path: path.join(shots, 'ai.png') });
    const ai = q.getByLabel('How often computer empires pick this'); await ai.fill('2'); await q.getByText(/About 50% pick this one/).waitFor(); await ai.fill(''); await q.getByText(/About 33% pick this one/).waitFor(); await ai.fill('6');
    await q.locator('[data-node="s:ask"]').click(); assert.ok(!await q.getByLabel('Give the player a time limit').isChecked()); await q.getByLabel('Give the player a time limit').check(); assert.equal((await json()).steps.ask.timeout_ticks, 180); await q.locator('#tab-edit').click(); await q.getByLabel('Give the player a time limit').uncheck(); const now = await json(); assert.equal('timeout_ticks' in now.steps.ask, false); assert.equal(now.steps.ask.choices[0].ai_weight, 6);
    await b2('+ New event').click(); await b2('Create event').click(); await q.locator('#tab-edit').click(); await q.locator('[data-node="entry"]').click(); assert.doesNotMatch((await q.locator('[data-k=scope] option').allInnerTexts()).join(), /game itself/);
  });
  await ok('approval and stability are percentages, and an old mod can be made ten times bigger', async () => {
    const C = new Function(require('fs').readFileSync(path.join(__dirname, '..', 'src', 'core.js'), 'utf8') + ';return Core')();
    assert.equal(C.fxShort({ type: 'increase_approval', amount: 100 }), 'Approval +10%'); assert.equal(C.describeChoice({ effects: [{ type: 'decrease_stability', amount: 25 }] }), 'Stability falls by 2.5%.');
    const old = { uid: 'x', data: { schema_version: 1, id: 'old', start: 's', entry: { scope: 'faction', trigger: { type: 'approval_at_least', amount: 50 } }, steps: { s: { kind: 'choice', title: 'T', text: 'x', fallback: 'a', choices: [
      { id: 'a', text: 'A', preview: 'Approval rises by 10. Gain 5 Food.', effects: [{ type: 'increase_approval', amount: 10 }, { type: 'add_resource', resource: 'Food', amount: 5 }, { type: 'increase_stability', amount: 300 }] }] } } } };
    const p = { id: 'oldmod', prefix: 'old', folder: 'old', preview: null, updated: 1, events: [old], manifest: { id: 'com.old.old', name: 'Old Mod', author: 'A', description: 'd', version: '1.0.0', gameVersion: '>=0.3.0 <0.4.0', modApiVersion: '^1.0.0', contentPath: 'content', dependencies: [] } };
    const [fc] = await Promise.all([(async () => { await btnQ('Import').click(); const w = pg.waitForEvent('filechooser'); await pg.getByRole('button', { name: /^Files/ }).click(); return w; })()]); await fc.setFiles({ name: 'old.orion-project.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'orion-event-manager', project: p })) });
    await pg.waitForFunction(() => document.querySelector('.proj').textContent === 'Old Mod'); await pg.locator('.modcard').click(); await btnQ('Make them 10 times as big').waitFor(); if (shots) await pg.screenshot({ path: path.join(shots, 'percent.png') }); await btnQ('Make them 10 times as big').click(); await btnQ('Make them 10 times as big').waitFor({ state: 'detached' });
    await pg.locator('#side [data-ev]').click(); await pg.locator('#tab-json').click(); const ev = JSON.parse(await pg.evaluate(() => { const e = document.querySelector('#panel textarea, #panel pre'); return e.value || e.innerText; })), c = ev.steps[ev.start].choices[0];
    assert.equal(ev.entry.trigger.amount, 500); assert.deepEqual(c.effects.map(e => e.amount), [100, 5, 300]); assert.equal(c.preview, 'Approval rises by 10%. Gain 5 Food.');
    await pg.locator('[data-node^="c:"]').click(); const f = pg.getByLabel('Percent').first(); assert.equal(await f.inputValue(), '10'); await f.fill('12.5'); await pg.locator('#tab-json').click(); assert.match(await pg.evaluate(() => { const e = document.querySelector('#panel textarea, #panel pre'); return e.value || e.innerText; }), /"amount": 125/);
  });
  await ok('no errors in the page', async () => assert.deepEqual(errors, []));
  console.log(passed, 'passed'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
