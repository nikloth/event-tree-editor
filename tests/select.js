// Selecting several boxes or events, copy and paste, keyboard and search. Run: node build.js && node tests/select.js [screenshot folder]
const { chromium } = require('playwright'), path = require('path'), assert = require('assert');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1500, height: 900 } }), shots = process.argv[2]; p.setDefaultTimeout(5000);
  const errors = []; p.on('pageerror', e => errors.push(e.stack));
  let passed = 0; const ok = async (name, fn) => { try { await fn(); passed++; console.log('ok  ', name); } catch (e) { console.log('FAIL', name, '\n    ', e.message); process.exitCode = 1; if (shots) await p.screenshot({ path: path.join(shots, 'fail-select.png') }); } };
  const shot = n => shots && p.screenshot({ path: path.join(shots, n + '.png') });
  const btn = n => p.getByRole('button', { name: n, exact: true }).or(p.getByRole('tab', { name: n, exact: true }));
  const node = k => p.locator(`.node[data-node="${k}"]`), sel = () => p.locator('.node.sel').evaluateAll(l => l.map(x => x.dataset.node).sort()), blur = () => p.evaluate(() => document.activeElement.blur());
  const steps = async () => { await p.locator('#tab-json').click(); const v = JSON.parse(await p.locator('#json').inputValue()); await p.locator('#tab-edit').click(); await blur(); return v; };
  const example = async (n, first) => { await btn('Examples').click(); for (const g of ['Basics', 'Chains', 'Science ships']) { await p.locator('dialog').getByRole('tab', { name: g }).click(); if (await p.locator('dialog .pick', { hasText: n }).count()) break; } await p.getByRole('button', { name: new RegExp('^' + n) }).click(); await btn('Start again').or(p.locator('#side .item', { hasText: first })).first().waitFor(); if (await btn('Start again').count()) await btn('Start again').click(); await p.waitForFunction(t => document.querySelector('.proj')?.textContent === 'Example: ' + t, n); };
  const undoAll = async () => { while (await p.locator('#top [data-u=u]').isEnabled()) await p.locator('#top [data-u=u]').click(); };
  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));

  await ok('core: copying and deleting steps keeps 3000 random events sound', async () => {
    const bad = await p.evaluate(() => {
      let seed = 5; const R = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n; }, C = Core, bad = [];
      for (let run = 0; run < 3000; run++) {
        const n = 3 + R(6), names = Array.from({ length: n }, (_, i) => 's' + i), any = () => names[R(n)], steps = {}, ev = { id: 'e', start: 's0', entry: { scope: 'survey' }, steps };
        names.forEach((x, i) => { const k = i ? ['choice', 'action', 'end', 'research', 'branch'][R(5)] : 'choice';
          steps[x] = k === 'choice' ? { kind: k, title: x, fallback: 'a', choices: ['a', 'b'].map(id => ({ id, text: id, ...(R(2) ? { next: any() } : {}) })) } : k === 'branch' ? { kind: k, weighted: true, fallback: any(), branches: [{ id: 'x', weight: 1, next: any() }] } : k === 'end' ? { kind: k, title: x } : { kind: k, title: x, next: any(), ...(k === 'research' ? { abandon: any() } : {}) }; });
        names.filter(x => steps[x].kind === 'research').forEach(x => C.setMonths(ev, x, 2, 4));
        const pickd = names.filter(() => R(2)), before = C.clone(ev), same = !!R(2), target = same ? ev : { id: 'f', start: 's0', entry: { scope: 'survey' }, steps: { s0: { kind: 'choice', title: 'x', choices: [] } } };
        const map = C.pasteSteps(target, C.copySteps(ev, pickd), same), sound = e => { let good = true; C.visitNext(e.steps, x => { if (!e.steps[x]) good = false; }); const used = Object.values(e.steps).filter(s => s.kind === 'research').map(s => s.months_from); return good && used.every(v => v in (e.variables || {})) && new Set(used).size === used.length && Object.keys(e.variables || {}).length === used.length; };
        if (!sound(target)) bad.push('paste ' + run);
        for (const x of pickd) { const want = C.nextsOf(before.steps[x]).map(y => map[y] || (same ? y : null)).filter(Boolean); if (want.sort().join() !== C.nextsOf(target.steps[map[x]]).sort().join()) bad.push('links ' + run); }
        C.dropSteps(target, Object.values(map).filter(x => same || x !== 's0')); if (!sound(target)) bad.push('drop ' + run);
        if (same && JSON.stringify(target) !== JSON.stringify(before)) bad.push('not back to the start ' + run);
      }
      return bad.slice(0, 5);
    });
    assert.deepEqual(bad, []);
  });
  await ok('Ctrl+click marks several boxes, and Delete removes them with their links', async () => {
    await example('Risky survey', 'Signal'); await btn('Fit').click(); await node('s:lesson').click(); await node('s:collapse').click({ modifiers: ['Control'] }); assert.deepEqual(await sel(), ['s:collapse', 's:lesson']);
    await p.getByText('2 steps selected').waitFor(); await shot('many'); await node('c:archive:0').click({ modifiers: ['Control'] }); await p.getByText('2 steps and 1 answer selected').waitFor();
    await p.keyboard.press('Delete'); await p.getByText('2 steps and 1 answer deleted.').waitFor(); let e = await steps(); assert.ok(!e.steps.lesson && !e.steps.collapse && e.steps.archive.choices.length === 1 && e.steps.archive.fallback === 'open' && !e.steps.behind.fallback);
    await p.keyboard.press('Control+z'); e = await steps(); assert.ok(e.steps.lesson && e.steps.archive.choices.length === 2);
    // Taking one away again leaves a normal selection.
    await node('s:lesson').click(); await node('s:collapse').click({ modifiers: ['Control'] }); await node('s:collapse').click({ modifiers: ['Control'] }); assert.deepEqual(await sel(), ['s:lesson']); assert.equal(await p.getByLabel('Title', { exact: true }).inputValue(), 'Eleven Hours');
  });
  await ok('the first step cannot be deleted, and Delete in a text field only edits text', async () => {
    await node('s:signal').click(); await p.keyboard.press('Delete'); await p.getByText('The first step stays.').waitFor(); assert.ok((await steps()).steps.signal);
    await node('s:lesson').click(); await p.getByLabel('Title', { exact: true }).click(); await p.keyboard.press('Home'); await p.keyboard.press('Delete'); await p.keyboard.press('Control+a'); await p.keyboard.press('Control+d'); assert.equal(await p.getByLabel('Title', { exact: true }).inputValue(), 'leven Hours'); assert.ok((await steps()).steps.lesson); await undoAll();
  });
  await ok('select mode and dragging a box, and one target for all answers', async () => {
    await btn('Fit').click(); await btn('Select several').click(); const a = await node('s:lesson').boundingBox(), c = await node('s:collapse').boundingBox();
    await p.mouse.move(a.x - 6, a.y - 6); await p.mouse.down(); await p.mouse.move(c.x + c.width / 2, c.y + 30, { steps: 4 }); await shot('drag'); await p.mouse.up(); await p.getByText('2 steps selected').waitFor(); assert.deepEqual(await sel(), ['s:collapse', 's:lesson']);
    await btn('Clear selection').click(); await node('c:signal:0').click(); await node('c:archive:0').click(); await p.getByLabel('Then goes to').selectOption('collapse'); await btn('Done selecting').click();
    const e = await steps(); assert.equal(e.steps.signal.choices[0].next, 'collapse'); assert.equal(e.steps.archive.choices[0].next, 'collapse'); await undoAll();
  });
  await ok('copy a branch into another event, onto an open answer', async () => {
    await node('s:opening').click(); await btn('Select with all after it').click(); assert.deepEqual(await sel(), ['s:behind', 's:collapse', 's:left', 's:lesson', 's:opening']); await blur(); await p.keyboard.press('Control+c'); await p.getByText('5 steps copied.').waitFor();
    await example('One decision', 'Drifting'); await node('c:found:1').click(); await p.keyboard.press('Control+v'); await p.getByText('The selected box now leads there.').waitFor(); await btn('Fit').click(); await shot('pasted');
    const e = await steps(); assert.equal(e.steps.found.choices[1].next, 'opening'); assert.equal(e.entry.scope, 'survey'); assert.ok(e.steps.found.effects.some(x => x.type === 'roll_variable' && x.min === 3 && x.max === 4)); assert.equal(e.steps.behind.branches[1].next, 'collapse');
    await p.locator('#tab-problems').click(); assert.equal(await p.locator('.prob.error, .prob.warn').count(), 0); await p.locator('#tab-edit').click(); await undoAll();
  });
  await ok('duplicate and cut answers', async () => {
    await node('c:found:0').click(); await p.keyboard.press('Control+d'); let e = await steps(); assert.equal(e.steps.found.choices.length, 3); assert.equal(new Set(e.steps.found.choices.map(c => c.id)).size, 3); assert.equal(e.steps.found.choices[2].next, 'opened');
    await p.keyboard.press('Control+x'); e = await steps(); assert.equal(e.steps.found.choices.length, 2); await node('s:found').click(); await p.keyboard.press('Control+v'); assert.equal((await steps()).steps.found.choices.length, 3); await undoAll();
  });
  await ok('select, duplicate and paste whole events; a copied chain stands on its own', async () => {
    await example('Two-part story', 'The Stranded Envoy'); const items = p.locator('#side [data-ev]'); await items.first().click(); await items.last().click({ modifiers: ['Shift'] }); await p.getByText('2 events selected').waitFor(); await shot('events');
    await btn('Copy').click(); await btn('Duplicate').click(); assert.equal(await items.count(), 4); assert.equal(await p.locator('#side .chain').count(), 2); await p.locator('#tab-problems').click(); assert.equal(await p.locator('.prob.error').count(), 0); await p.locator('#tab-edit').click();
    await example('One decision', 'Drifting'); await btn('Paste 2 events').click(); assert.equal(await items.count(), 3); await items.first().click(); const a = await steps(); assert.match(a.id, /^example_one_decision_/); const flag = JSON.stringify(a.steps).match(/"flag":"(\w+)"/)[1]; assert.match(flag, /^example_one_decision_/);
    await items.nth(1).click(); assert.ok(JSON.stringify((await steps()).entry).includes(flag)); await items.first().click(); await items.nth(1).click({ modifiers: ['Control'] }); await p.keyboard.press('Delete'); assert.equal(await items.count(), 1); await btn('Undo this').click(); assert.equal(await items.count(), 3); await undoAll();
  });
  await ok('arrow keys walk the tree, Enter edits, Esc clears', async () => {
    await example('Risky survey', 'Signal'); await node('s:signal').click(); await p.keyboard.press('ArrowDown'); const one = (await sel())[0]; assert.match(one, /^c:signal:/); await p.keyboard.press('ArrowRight'); assert.deepEqual(await sel(), ['c:signal:1']); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowDown'); assert.deepEqual(await sel(), ['s:digging']); await p.keyboard.press('ArrowUp'); assert.deepEqual(await sel(), ['c:signal:0']);
    assert.equal(await p.evaluate(() => document.activeElement.dataset.node), 'c:signal:0'); await p.keyboard.press('Enter'); assert.equal(await p.evaluate(() => document.activeElement.tagName), 'INPUT'); assert.equal(await p.evaluate(() => document.activeElement.value), 'Stay and dig');
    await blur(); await p.keyboard.press('Control+a'); assert.equal((await sel()).length, 9); await p.keyboard.press('Escape'); assert.equal((await sel()).length, 1); await p.keyboard.press('Shift+?'); await p.getByRole('heading', { name: 'Keyboard shortcuts' }).waitFor(); await shot('keys'); await btn('Close').click();
  });
  await ok('find goes to steps, answers and flags', async () => {
    await example('Collect two of three', 'A Light'); await p.keyboard.press('Control+f'); await p.keyboard.type('switch'); await p.locator('#events .item', { hasText: 'The First Switch' }).waitFor(); await shot('find'); await p.keyboard.press('Enter'); assert.equal(await p.getByLabel('Title', { exact: true }).inputValue(), 'The First Switch');
    await p.getByLabel('Find in this mod').fill('rock_lit'); assert.match(await p.locator('#events').innerText(), /Standing Again/); await p.getByLabel('Find in this mod').fill('zzz'); await p.getByText('Nothing found.').waitFor(); await p.getByLabel('Find in this mod').press('Escape'); await p.locator('#side .chain').waitFor();
  });
  await ok('after a title, the text field keeps the cursor, with Tab and with the mouse', async () => {
    await example('One decision', 'Drifting'); for (const how of ['tab', 'mouse']) {
      await node('c:found:1').click(); await p.getByLabel('Then goes to').selectOption('+end'); await p.locator('.node.k-end', { hasText: 'step_' }).click(); await p.getByLabel('Title', { exact: true }).click(); await p.keyboard.type('Quiet ' + how);
      if (how === 'tab') await p.keyboard.press('Tab'); else await p.getByLabel('Text', { exact: true }).click(); await p.keyboard.type('Nothing stirs.');
      assert.equal(await p.getByLabel('Title', { exact: true }).inputValue(), 'Quiet ' + how); assert.equal(await p.getByLabel('Text', { exact: true }).inputValue(), 'Nothing stirs.'); assert.ok((await steps()).steps['quiet_' + how]); await undoAll();
    }
  });
  await ok('tabs work with the arrow keys', async () => { await p.locator('#tab-edit').click(); await p.keyboard.press('ArrowRight'); assert.equal(await p.locator('[role=tab][aria-selected=true]').innerText(), 'Play event'); assert.equal(await p.evaluate(() => document.activeElement.id), 'tab-play'); });
  await ok('no errors on the page', async () => assert.deepEqual(errors, []));
  console.log(passed + ' passed'); await b.close();
})();
