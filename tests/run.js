// Drives the built page in a real browser. Run: node build.js && node tests/run.js [screenshot folder]
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), assert = require('assert'), os = require('os'), { execFileSync } = require('child_process');
const page0 = 'file://' + path.join(__dirname, '..', 'index.html'), shots = process.argv[2];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'orion-'));
const examples = new Function(fs.readFileSync(path.join(__dirname, '..', 'src', 'examples.js'), 'utf8') + ';return Examples')();
const example = (key, i = 0) => JSON.parse(JSON.stringify(examples.find(x => x.key === key).events[i]));
const manifest = { id: 'com.test.imported', name: 'Imported Mod', author: 'Test', description: '', version: '1.0.0', gameVersion: '>=0.3.0 <0.4.0', modApiVersion: '^1.0.0', contentPath: 'content', dependencies: [] };
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 1500, height: 900 }, acceptDownloads: true }), p = await ctx.newPage();
  await p.addInitScript(() => { delete window.showSaveFilePicker; });
  p.setDefaultTimeout(5000); const errors = []; p.on('pageerror', e => errors.push(e.stack)); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
  let passed = 0; const ok = async (name, fn) => { try { await fn(); passed++; console.log('ok  ', name); } catch (e) { console.log('FAIL', name, '\n    ', e.message); process.exitCode = 1; if (shots) await p.screenshot({ path: path.join(shots, 'fail.png') }); } };
  const shot = n => shots && p.screenshot({ path: path.join(shots, n + '.png') });
  const btn = (n, exact = true) => p.getByRole('button', { name: n, exact }).or(p.getByRole('tab', { name: n, exact }));
  const pickEx = n => p.locator('dialog .pick').filter({ has: p.getByText(n, { exact: true }) }).or(p.locator('dialog button', { hasText: n })).first();
  const down = async act => { const [d] = await Promise.all([p.waitForEvent('download'), act()]); const f = path.join(tmp, d.suggestedFilename()); await d.saveAs(f); return f; };
  const choose = async (act, files) => { const [c] = await Promise.all([p.waitForEvent('filechooser'), act()]); await c.setFiles(files); };
  const saved = () => p.waitForFunction(() => /Autosave(d| on)/.test(document.querySelector('#top .status')?.textContent));
  const json = async () => { await btn('JSON').click(); return JSON.parse(await p.locator('#json').inputValue()); };
  await p.goto(page0);
  // Most tests use the author name and a code; the default has a test of its own.
  await p.evaluate(() => { localStorage.setItem('orion-key', 'author'); localStorage.setItem('orion-code', '1'); localStorage.setItem('orion-mode', 'sandbox'); });

  await ok('core: the examples have no errors and survive export unchanged', async () => {
    const evs = [example('decision'), example('branching'), example('expedition'), example('chain'), example('chain', 1), ...[0, 1, 2].map(i => example('sequels', i)), ...[0, 1, 2, 3].map(i => example('lamps', i))];
    const r = await p.evaluate(([evs, m]) => ({ v: Core.validate({ manifest: m, folder: 'traders-event', events: evs.map((data, i) => ({ uid: 'u' + i, data })) }), out: evs.map(Core.cleanEvent) }), [evs, manifest]);
    assert.deepEqual(r.v.filter(x => x.lvl === 'error'), []); assert.deepEqual(r.out, evs);
  });
  await ok('core: catches each mistake in the guide\'s list', async () => {
    const run = (f) => p.evaluate(([ev, m, f]) => { new Function('e', f)(ev); return Core.validate({ manifest: m, folder: 'x', events: [{ uid: 'a', data: ev }] }).filter(x => x.lvl === 'error').map(x => x.msg).join('|'); }, [example('decision'), manifest, f]);
    for (const [f, re] of [['e.steps.found.Title="x"', /must be written "title"/], ['e.id="YourName-Gift"', /may only use/], ['e.steps.found.choices[0].effects[0].resource="Mineral"', /not a resource/],
      ['e.steps.found.choices[0].next="thank"', /does not exist/], ['delete e.steps.found.fallback', /default/], ['e.steps.found.fallback="open";e.steps.found.choices[0].costs=[{resource:"Energy",amount:1}]', /must be free/],
      ['e.steps.found.choices[0].costs=[{resource:"Science",amount:1}]', /Science/], ['e.steps.found.choices[0].effects[0].type="remove_resource"', /refused/], ['e.steps.opened.text=null', /null/], ['e.entry.repeat="repeatable"', /cooldown/]]) assert.match(await run(f), re, f);
  });
  await ok('core: comments and trailing commas parse; strings are left alone', async () => {
    assert.deepEqual(await p.evaluate(() => Core.parseLoose('{ // hi\n "a": "x // y ,] \\" ,}", "b": [1,2,], // z\n}')), { a: 'x // y ,] " ,}', b: [1, 2] });
  });
  await ok('core: test version drops chance and waiting time only', async () => {
    const e = await p.evaluate(ev => Core.testVersion(ev).entry, example('branching'));
    assert.deepEqual(e, { scope: 'faction', trigger: { type: 'all', children: [{ type: 'negate', children: [{ type: 'is_ai_controlled' }] }] } });
  });

  await ok('says it is unofficial', async () => { await p.locator('#view .unofficial').waitFor(); await btn('About and license').click(); assert.match(await p.locator('dialog').innerText(), /made entirely with Claude[\s\S]*Mods you make with this tool are yours[\s\S]*Copyright \(c\) 2026 nikloth/); await shot('license'); await btn('Close').click(); });
  await ok('make a mod and a branching event', async () => {
    await btn('New event mod').click(); await p.getByLabel('Mod name').fill('Star Stories'); await p.getByLabel('Author').fill('Test Author'); await btn('Create mod').click();
    await p.getByLabel('Event title').fill('Silent Beacon'); await btn('Create event').click(); assert.match((await json()).id, /^test_author_(?=[a-z]*\d)[a-z0-9]{4}_silent_beacon$/);
    await p.locator('#json').fill(fs.readFileSync(path.join(__dirname, 'branching.json'), 'utf8')); await btn('Apply changes').click();
    assert.equal(await p.locator('.node.step').count(), 6); assert.equal(await p.locator('.node.ans').count(), 5);
  });
  await ok('tree boxes never overlap', async () => {
    const r = await p.locator('.node').evaluateAll(ns => { const a = ns.map(n => n.getBoundingClientRect()), hit = []; a.forEach((x, i) => a.slice(i + 1).forEach((y, j) => { if (x.left < y.right && y.left < x.right && x.top < y.bottom && y.top < x.bottom) hit.push([i, i + 1 + j]); })); return hit; });
    assert.deepEqual(r, []);
  });
  await ok('edit an answer; typing and clicking straight to another node works', async () => {
    await p.locator('[data-node="c:decide:0"]').click();
    await p.getByLabel('What the player clicks').fill('Send a probe'); await btn('+ Cost').click(); await btn('Write it from costs and effects').click();
    assert.match(await p.getByLabel('Preview, shown before the player confirms').inputValue(), /^Costs 100 Energy and 100 Energy\./);
    await btn('Remove cost').nth(1).click();
    await p.locator('[data-node="s:decide"]').click(); await btn('+ Add answer').click();
    await p.getByLabel('What the player clicks').fill('Call the fleet'); await p.locator('[data-node="s:bad_end"]').click();
    assert.equal(await p.locator('.node.sel').getAttribute('data-node'), 's:bad_end');
    const e = await json(); assert.equal(e.steps.decide.choices[3].id, 'call_the_fleet'); assert.equal(e.steps.decide.choices[0].costs.length, 1); assert.match(e.id, /^test_author_silent_beacon$/);
  });
  await ok('add a step from the tree, name follows title, undo and redo', async () => {
    await p.locator('[data-node="c:decide:3"]').click(); await p.getByLabel('Then goes to').selectOption('+end'); await p.getByLabel('Title', { exact: true }).fill('The Fleet Arrives'); await p.getByLabel('Text', { exact: true }).fill('Ships of {faction_name} appear.');
    let e = await json(); assert.equal(e.steps.decide.choices[3].next, 'the_fleet_arrives'); assert.equal(e.steps.the_fleet_arrives.kind, 'end');
    for (let i = 0; i < 4; i++) await btn('Undo').click(); assert.equal((await json()).steps.the_fleet_arrives, undefined);
    for (let i = 0; i < 4; i++) await btn('Redo').click(); assert.ok((await json()).steps.the_fleet_arrives);
  });
  await ok('conditions', async () => {
    await p.locator('[data-node="entry"]').click(); await btn('+ Condition').click(); await btn('+ Condition').click(); await p.getByLabel('Condition', { exact: true }).nth(2).selectOption('at_war'); await p.getByLabel('If or if not', { exact: true }).nth(2).selectOption('not');
    assert.deepEqual((await json()).entry.trigger.children, [{ type: 'negate', children: [{ type: 'is_ai_controlled' }] }, { type: 'tick_at_least', tick: 720 }, { type: 'negate', children: [{ type: 'at_war' }] }]);
    await p.locator('[data-node="entry"]').click(); await shot('start-rules');
  });
  await shot('tree');
  await ok('play lights up the path', async () => {
    await btn('Play event').click(); await btn('Continue').click(); await p.locator('.ga button').first().click(); await shot('play');
    assert.match(await p.locator('.tot').innerText(), /Energy −100/); assert.ok(await p.locator('.node.dim').count() > 0);
    await btn('Skip ahead').click(); await p.locator('.ga button').first().click(); assert.match(await p.locator('#panel').innerText(), /The story ends here/);
  });
  await ok('compare lists every way through', async () => { await btn('Compare').click(); assert.equal(await p.locator('.route').count(), 5); await p.locator('.route').nth(1).click(); await shot('compare'); });
  await ok('continue in a new event builds a valid chain', async () => {
    await p.locator('[data-node="c:payoff:1"]').click(); await p.getByLabel('Starts event').selectOption('+'); 
    const e = await json(); assert.deepEqual(e.steps, { start: { kind: 'choice', chapter: 2, title: 'Silent Beacon, part 2', choices: [] } });
    await p.locator('[data-node="s:start"]').click(); await btn('+ Add answer').click(); await shot('chain');
    assert.equal(await p.locator('.frame').count(), 2); assert.equal(await p.locator('#stage svg ~ .frame').count(), 0, 'frames cover the lines'); assert.equal(await p.locator('#side .chain .chrow .item:not(.addch)').count(), 2); assert.equal(await p.locator('.chapters button').count(), 2);
    await btn('All events').click();
    assert.equal(await p.locator('.flaglink').count(), 1); await btn('Problems', false).click();
    assert.equal(await p.locator('.prob.error').count(), 0, await p.locator('#panel').innerText());
  });
  let zip, proj;
  await ok('export a ZIP that unzip accepts', async () => {
    await btn('Export to ORION').click(); await shot('export'); zip = await down(() => btn('Export ZIP').click()); await btn('Close').click();
    execFileSync('unzip', ['-t', zip]); const l = execFileSync('unzip', ['-Z1', zip]).toString().trim().replace(/author_[a-z0-9]{4}_/, 'author_').split('\n').sort();
    assert.deepEqual(l, ['star-stories/content/Definitions/Events/test_author_silent_beacon.json', 'star-stories/content/Definitions/Events/test_author_silent_beacon_part2.json', 'star-stories/orion.mod.json']);
  });
  await ok('save a project file, reload the page, work is still there', async () => {
    proj = await down(() => btn('Save file').click()); await saved();
    // The backup is written just after the download starts, so wait for it before leaving the page.
    const stored = () => p.evaluate(() => new Promise((ok, no) => { const r = indexedDB.open('orion-event-manager'); r.onerror = no; r.onsuccess = () => { const q = r.result.transaction('snaps').objectStore('snaps').getAll(); q.onsuccess = () => { r.result.close(); ok(q.result.some(s => s.label === 'Saved')); }; }; }));
    for (let i = 0; i < 50 && !await stored(); i++) await p.waitForTimeout(50); await p.reload(); await p.locator('.node').first().waitFor(); assert.match(await p.locator('#side').innerText(), /The payoff|Silent|Opening/);
  });
  await ok('restore a backup', async () => {
    await btn('Delete event').click(); await saved(); await btn('Backups').click(); await p.locator('dialog table').waitFor(); await shot('backups');
    await p.locator('tr', { hasText: 'Saved' }).getByRole('button', { name: 'Restore' }).click(); await p.waitForFunction(() => document.querySelectorAll('#side .item:not(.addch,.gap)').length === 3);
  });
  await ok('open the project file as a copy; re-import the ZIP (also deflated)', async () => {
    await saved(); await btn('Import').click(); await choose(() => btn('Files', false).click(), proj); await btn('Open as a copy').click(); await p.waitForFunction(() => /copy/.test(document.querySelector('.proj').textContent));
    const x = path.join(tmp, 'x'); fs.mkdirSync(x); execFileSync('unzip', ['-q', zip, '-d', x]); execFileSync('zip', ['-qr', path.join(tmp, 'd.zip'), 'star-stories'], { cwd: x });
    await saved(); await btn('Import').click(); await choose(() => btn('Files', false).click(), path.join(tmp, 'd.zip')); await p.waitForFunction(() => document.querySelector('.proj').textContent === 'Star Stories'); assert.equal(await p.locator('#side .item:not(.addch,.gap)').count(), 3);
  });
  await ok('import a mod from loose files; unknown fields survive', async () => {
    const man = path.join(tmp, 'orion.mod.json'); fs.writeFileSync(man, JSON.stringify(manifest)); const ev = example('decision'); ev.steps.found.mystery = { odds: [1, 2] }; const f = path.join(tmp, 'odd.json'); fs.writeFileSync(f, JSON.stringify(ev));
    await saved(); await btn('Import').click(); await choose(() => btn('Files', false).click(), [f, man]); await p.waitForFunction(() => document.querySelector('.proj').textContent === 'Imported Mod');
    assert.deepEqual((await json()), ev);
  });
  await ok('two tabs do not overwrite each other', async () => {
    await saved(); const q = await ctx.newPage(); await q.goto(page0); await q.locator('.node').first().waitFor();
    await p.locator('[data-node="s:opened"]').click(); await p.getByLabel('Title', { exact: true }).fill('From tab one'); await saved(); await p.waitForTimeout(700);
    await q.locator('[data-node="s:opened"]').click(); await q.getByLabel('Title', { exact: true }).fill('From tab two'); await q.getByRole('button', { name: 'Load the other' }).click();
    await q.waitForFunction(() => /From tab one/.test(document.querySelector('#stage').textContent)); await q.close();
  });
  await ok('a new event is empty, titled New Event, then New Event 2', async () => {
    for (const t of ['New Event', 'New Event 2']) {
      await btn('+ New event').click(); await shot('new-event'); await btn('Create event').click(); await shot('empty'); assert.equal(await p.getByLabel('Title', { exact: true }).inputValue(), t);
      const e = await json(); assert.match(e.id, t === 'New Event' ? /_new_event$/ : /_new_event_2$/); delete e.id;
      assert.deepEqual(e, { schema_version: 1, start: 'start', entry: { scope: 'faction' }, steps: { start: { kind: 'choice', title: t, choices: [] } } });
    }
  });
  await ok('examples open as their own finished mods and leave the current one alone', async () => {
    const before = await json(); await saved();
    for (const [name, n] of [['One decision', 1], ['Branching story', 1], ['Two-part story', 2]]) {
      await btn('Examples').click(); await shot('examples'); await pickEx(name).click(); await p.waitForFunction(t => document.querySelector('.proj').textContent === 'Example: ' + t, name);
      assert.equal(await p.locator('#side .item:not(.addch,.gap)').count(), n + 1); await btn('Problems').click(); assert.equal(await p.locator('.prob.error, .prob.warn').count(), 0, await p.locator('#panel').innerText()); await saved();
    }
    await btn('Whole chain').click(); assert.equal(await p.locator('.flaglink').count(), 1);
    await btn('This event').click(); await p.locator('.chapters button').nth(1).click(); assert.equal(await p.locator('[data-node="s:returns"]').count(), 1); await shot('chapter');
    await p.getByLabel('Chapters in total').fill('3'); assert.equal(await p.locator('#side .gap').count(), 1); await shot('gap');
    await p.locator('#side .gap').click(); await p.getByLabel('Event title').fill('The Third Visit'); await p.getByLabel('Which answer leads here?').selectOption({ label: 'Chapter 2: Ask for a good word' }); await shot('new-chapter'); await btn('Create event').click();
    const third = await json(); assert.equal(third.steps.start.chapter, 3); assert.equal(third.steps.start.title, 'The Third Visit'); assert.equal(third.chain.chapters, 3); assert.match(third.entry.trigger.flag, /^example_two_part_story_[a-z0-9]{4}_envoy_part2_words$/);
    assert.equal(await p.locator('.flaglink').count(), 2); assert.equal(await p.locator('#side .gap').count(), 0);
    await btn('Undo').click(); await btn('Undo').click(); assert.equal(await p.locator('#side .chrow').count(), 3); await btn('This event').click();
    await p.locator('.chapters button').nth(0).click();
    await p.locator('[data-node="s:stranded"]').click(); await p.getByLabel('Title', { exact: true }).fill('Changed'); await saved();
    await btn('Examples').click(); await pickEx('Two-part story').click(); await btn('Start again').click(); await p.waitForFunction(() => !/Changed/.test(document.querySelector('#side').textContent)); await p.waitForTimeout(700); await saved();
    await btn('Examples').click(); await pickEx('Branching story').click(); await btn('Open my version').click(); await p.waitForFunction(() => /Branching/.test(document.querySelector('.proj').textContent)); await shot('example');
    await btn('Mods').click(); await p.locator('dialog tr', { hasText: 'Imported Mod' }).getByRole('button', { name: 'Open' }).click(); await p.waitForFunction(() => document.querySelector('.proj').textContent === 'Imported Mod');
    await p.locator('#side .item').last().click(); assert.deepEqual(await json(), before);
  });
  await ok('core: links between answers and events hold up', async () => {
    const out = await p.evaluate(() => {
      const mk = (id, ch, n) => ({ uid: id, data: { schema_version: 1, id, start: 's', entry: { scope: 'faction' }, chain: { id: 'c', title: 'C', chapters: 3 }, steps: { s: { kind: 'choice', ...(ch > 1 ? { chapter: ch } : {}), title: id, fallback: 'a0', choices: Array.from({ length: n }, (_, i) => ({ id: 'a' + i, text: 'A' + i, preview: 'x' })) } } } });
      const E = [mk('one', 1, 3), mk('two', 2, 1), mk('three', 3, 1), mk('other', 2, 1)], [one, two, three, other] = E, ans = i => Core.answersOf([one])[i], into = e => Core.linksInto(E, e).map(a => a.ev.id + a.i).join(), r = [];
      const warn = () => Core.validate({ manifest: { name: 'x', author: 'x', id: 'a.b', version: '1.0.0', contentPath: 'content' }, folder: 'x', events: E }).filter(x => /No answer leads/.test(x.msg)).length;
      r.push(warn()); Core.link(E, ans(0), two); r.push(into(two)); Core.link(E, ans(1), two); r.push(into(two));
      Core.link(E, ans(1), other); r.push(into(other), into(two)); Core.link(E, ans(2), other); r.push(into(other), into(two));
      Core.unlink(E, ans(1), two); r.push(into(two), into(other)); Core.link(E, Core.answersOf([two])[0], three); r.push(into(three), warn());
      Core.unlink(E, ans(0), two); r.push(into(two), Core.canStart(two.data, new Set(), new Set(Core.needs(two.data))));
      return r;
    });
    assert.deepEqual(out, [3, 'one0', 'one0,one1', 'one1', 'one0,one1', 'one1,one2', 'one0,one1', 'one0', 'one1,one2', 'two0', 0, '', false]);
  });
  await ok('link an answer to a chapter from both sides', async () => {
    await btn('+ New event').click(); await p.getByLabel('Event title').fill('Alpha'); await p.getByRole('radio', { name: /^Chain/ }).check(); await p.getByLabel('Number of chapters').fill('3'); await btn('Create event').click();
    await btn('+ Add answer').click(); await p.getByLabel('What the player clicks').fill('Go north'); await btn('+ Add answer').click(); await p.getByLabel('What the player clicks').fill('Go south');
    for (const t of ['Beta', 'Gamma']) { await p.locator('#side .gap').first().click(); await p.getByLabel('Event title').fill(t); await p.getByLabel('Which answer leads here?').selectOption(''); await btn('Create event').click(); await btn('+ Add answer').click(); }
    assert.match(await p.locator('#side .chain').innerText(), /Beta[\s\S]*to check[\s\S]*Gamma[\s\S]*to check/);
    await p.locator('#side .item', { hasText: 'Beta' }).click(); await p.getByLabel('Started by answer').selectOption({ label: 'Chapter 1: Go north' }); await shot('started-by'); assert.match(await p.locator('.linkrow').innerText(), /Chapter 1: Go north/);
    await p.locator('#side .item', { hasText: 'Alpha' }).click(); await p.locator('.node.ans', { hasText: 'Go south' }).click(); await p.getByLabel('Starts event').selectOption({ label: 'Chapter 2: Beta' }); await shot('starts'); assert.match(await p.locator('.node.ans', { hasText: 'Go south' }).innerText(), /Goes on to chapter 2/);
    const starts = p.getByLabel('Starts event'), shown = () => starts.locator('option:checked').innerText(); assert.equal(await shown(), 'Chapter 2: Beta');
    await starts.selectOption(''); assert.equal(await shown(), 'None from this answer'); assert.match(await p.locator('.linkbox').innerText(), /chapter 3[\s\S]*can start by itself/);
    await p.locator('#side .item', { hasText: 'Gamma' }).click(); await p.getByLabel('Started by answer').selectOption({ label: 'Chapter 2: New answer' });
    await p.locator('#side .item', { hasText: 'Alpha' }).click(); await btn('Play event').click(); await p.locator('.ga button', { hasText: 'Go north' }).click(); assert.equal(await p.locator('.nextch').count(), 1); assert.match(await p.locator('.nextch').innerText(), /chapter 2: Beta/);
    await btn('Edit').click(); await p.locator('.node.ans', { hasText: 'Go south' }).click(); assert.equal(await shown(), '■ Whole story ends'); await shot('ends-option');
    await starts.selectOption({ label: 'Chapter 3: Gamma' }); await starts.locator('option:checked', { hasText: 'Chapter 3: Gamma' }).waitFor({ state: 'attached' }); assert.equal(await starts.locator('option').first().innerText(), '■ Whole story ends'); await shot('linked-option');
    await starts.selectOption({ label: 'Chapter 2: Beta' }); assert.equal(await shown(), 'Chapter 2: Beta'); assert.equal(await p.locator('.linkrow').count(), 0);
    const g = await p.locator('optgroup option', { hasText: 'Gamma' }).getAttribute('value'); await starts.selectOption(g); assert.equal(await p.locator('.linkrow').count(), 2); await btn('Remove link').first().click(); await btn('Open Chapter', false).waitFor(); await starts.selectOption('');
    assert.equal(await shown(), '■ Whole story ends'); await btn('Play event').click(); await p.locator('.ga button', { hasText: 'Go north' }).click();
    await btn('Back one step').click(); await p.locator('.ga button', { hasText: 'Go south' }).click(); assert.equal(await p.locator('.nextch').count(), 0); assert.match(await p.locator('#panel').innerText(), /Chapter 2: Beta does not start/);
    await btn('See what starts it').click(); assert.equal(await p.locator('.linkrow').count(), 1);
    for (const t of ['Gamma', 'Beta', 'Alpha']) { await p.locator('#side .item', { hasText: t }).click(); await btn('Delete event').click(); }
  });
  await ok('core: unique ids rename every use and leave foreign flags alone', async () => {
    const o = await p.evaluate(() => {
      const ev = (id, extra, eff) => ({ uid: id, data: { schema_version: 1, id, start: 's', entry: { scope: 'faction', trigger: { type: 'all', children: extra } }, chain: { id: 'nik_c', title: 'C', chapters: 2 }, steps: { s: { kind: 'choice', title: 'T', fallback: 'a', choices: [{ id: 'a', text: 'a', preview: 'x', effects: eff }] } } } });
      const has = flag => ({ type: 'has_flag', flag }), set = flag => ({ type: 'set_flag', flag });
      const q = { prefix: 'nik', manifest: { id: 'com.nik.m' }, events: [ev('nik_one', [has('base_game')], [set('nik_f'), set('loose')]), ev('two', [has('nik_f'), { type: 'negate', children: [has('loose')] }], [{ type: 'clear_flag', flag: 'nik_f' }])] };
      const plan = Core.planUniqueIds(q); Core.applyUniqueIds(q, plan); const k = plan.prefix, again = Core.planUniqueIds(q), codes = Array.from({ length: 300 }, () => Core.withCode('nik'));
      return { k, text: JSON.stringify([q.manifest.id, ...q.events.map(e => [e.data.id, e.data.chain.id, e.data.entry.trigger, e.data.steps.s.choices[0].effects])]).replaceAll(k, 'K').replaceAll(k.replace('_', '-'), 'K'), again: [again.prefix === k, Object.keys({ ...again.events, ...again.flags, ...again.chains }).length], shared: Core.codedPrefix({ ...q, prefix: 'nik' }) === k, linked: Core.linksInto(q.events, q.events[1]).length, codes: codes.every(c => /^nik_[a-z0-9]{4}$/.test(c)), many: new Set(codes).size, words: Core.codedPrefix({ prefix: 'nik', manifest: { id: 'com.nik.m' }, events: [ev('nik_test_a', [], []), ev('nik_2026_a', [], [])] }) };
    });
    assert.equal(o.text, JSON.stringify(['com.K.m', ['K_one', 'K_c', { type: 'all', children: [{ type: 'has_flag', flag: 'base_game' }] }, [{ type: 'set_flag', flag: 'K_f' }, { type: 'set_flag', flag: 'K_loose' }]], ['K_two', 'K_c', { type: 'all', children: [{ type: 'has_flag', flag: 'K_f' }, { type: 'negate', children: [{ type: 'has_flag', flag: 'K_loose' }] }] }, [{ type: 'clear_flag', flag: 'K_f' }]]]));
    assert.deepEqual(o.again, [true, 0]); assert.ok(o.shared && o.codes && o.many > 290); assert.equal(o.linked, 1); assert.equal(o.words, null);
  });
  await ok('the id follows the title until the mod is exported', async () => {
    await btn('Mods').click(); await p.getByRole('button', { name: /^New( event)? mod/ }).first().click(); await p.getByLabel('Mod name').fill('Follow Mod'); await p.getByLabel('Author').fill('Test'); await btn('Create mod').click(); await btn('Create event').click();
    const id = async () => (await json()).id, title = async t => { await p.locator('.node.step').first().click(); await btn('Edit').click(); await p.getByLabel('Title', { exact: true }).fill(t); await p.keyboard.press('Tab'); };
    const pre = (await id()).replace(/new_event$/, ''); assert.match(pre, /^test_[a-z0-9]{4}_$/);
    await title('Drifting Cargo'); assert.equal(await id(), pre + 'drifting_cargo'); await title(''); assert.equal(await id(), pre + 'drifting_cargo'); await title('Lost Ore'); assert.equal(await id(), pre + 'lost_ore');
    // A second event with the same title gets a number.
    await btn('+ New event').click(); await btn('Create event').click(); await title('Lost Ore'); assert.equal(await id(), pre + 'lost_ore_2');
    await saved(); await btn('Export to ORION').click(); await down(() => btn('Export test version').click()); await btn('Close').click(); await title('Third Name'); assert.equal(await id(), pre + 'third_name');
    await btn('Export to ORION').click(); await down(() => btn('Export ZIP', false).click()); await btn('Close').click(); await title('Fourth Name'); assert.equal(await id(), pre + 'third_name');
    // Neither undo nor a reload may loosen it again.
    while (await btn('Undo').isEnabled() && await p.locator('.node.step').count()) await btn('Undo').click(); while (!await p.locator('.node.step').count()) await btn('Redo').click();
    assert.equal(await id(), pre + 'lost_ore'); await title('Fifth Name'); assert.equal(await id(), pre + 'lost_ore');
    await saved(); await p.waitForTimeout(600); await p.reload(); await p.locator('.node').first().waitFor(); await title('Sixth Name'); assert.equal(await id(), pre + 'lost_ore');
    // An event made after the export follows, until the person picks an id.
    await btn('+ New event').click(); await btn('Create event').click(); await title('Late Arrival'); assert.equal(await id(), pre + 'late_arrival'); await btn('Edit').click(); await btn('Start rules').first().click();
    await p.getByLabel('Event id', { exact: true }).fill(pre + 'mine'); await p.keyboard.press('Tab'); await btn('Change id').click(); await title('Other'); assert.equal(await id(), pre + 'mine');
    await btn('Mods').click(); await p.locator('dialog tr', { hasText: 'Imported Mod' }).getByRole('button', { name: 'Open' }).click(); await p.waitForFunction(() => document.querySelector('.proj').textContent === 'Imported Mod');
  });
  await ok('a step and an answer each have their own view', async () => {
    await btn('Mods').click(); await p.getByRole('button', { name: /^New( event)? mod/ }).first().click(); await p.getByLabel('Mod name').fill('Panel Mod'); await p.getByLabel('Author').fill('Test'); await btn('Create mod').click(); await saved();
    await p.reload(); await btn('Create event').or(btn('+ New event')).first().click(); await btn('Create event').click();
    await p.getByLabel('Text', { exact: true }).fill('Something drifts by.'); await btn('+ Add answer').click();
    // The answer view holds only the answer, and its next chapter needs no scrolling.
    assert.equal(await p.getByLabel('Text', { exact: true }).count(), 0); await p.getByRole('heading', { name: 'Answer 1 of 1' }).waitFor(); await shot('answer-view');
    assert.ok(await p.evaluate(() => { const l = document.querySelector('.linkbox').getBoundingClientRect(); return l.bottom < 768; }));
    await p.getByLabel('What the player clicks').fill('Take it'); await btn('+ Add answer').click(); await p.getByRole('heading', { name: 'Answer 2 of 2' }).waitFor(); await btn('Move up').click(); await p.getByRole('heading', { name: 'Answer 1 of 2' }).waitFor();
    await btn('← Back to New Event').click(); assert.equal(await p.locator('.card').count(), 2); await shot('step-view');
    await p.locator('.card .t', { hasText: 'Take it' }).click(); assert.equal(await p.getByLabel('What the player clicks').inputValue(), 'Take it'); assert.ok(await p.locator('.node.ans.sel', { hasText: 'Take it' }).count());
    // Advanced stays as it was left, also after an edit.
    await p.getByText('Advanced', { exact: true }).click(); await p.getByLabel('Answer id').waitFor(); await btn('+ Cost').click(); await p.getByText('so it must be free').waitFor(); assert.ok(await p.getByLabel('Answer id').isVisible()); await p.getByText('Advanced', { exact: true }).click(); await btn('+ Effect').click(); assert.ok(!await p.getByLabel('Answer id').isVisible());
    await btn('Delete answer').click(); assert.equal(await p.locator('.card').count(), 1); await btn('Undo').click(); await btn('Step: New Event').click(); await btn('Play event').click(); await p.locator('.ga button').first().waitFor(); await btn('Edit').click();
    await p.locator('.plus').first().hover(); assert.match(await p.evaluate(() => getComputedStyle(document.querySelector('.plus:hover'), '::after').content), /Add a/); await shot('plus');
    await btn('Mods').click(); await p.locator('dialog tr', { hasText: 'Imported Mod' }).getByRole('button', { name: 'Open' }).click(); await p.waitForFunction(() => document.querySelector('.proj').textContent === 'Imported Mod');
  });
  await ok('the random code is a choice, and can be added and removed', async () => {
    await btn('Mods').click(); await p.getByRole('button', { name: /^New( event)? mod/ }).first().click(); await p.getByLabel('Mod name').fill('Plain Mod'); await p.getByLabel('Author').fill('Test Two');
    const box = p.getByLabel('Add a random code'); assert.ok(await box.isChecked()); assert.match(await p.locator('dialog').innerText(), /Key: test_two_[a-z0-9]{4}\s/); await shot('code-choice'); await box.uncheck(); assert.match(await p.locator('dialog').innerText(), /Key: test_two\s/); await btn('Create mod').click();
    await p.getByLabel('Event title').fill('Alpha'); await p.getByRole('radio', { name: /^Chain/ }).check(); await btn('Create event').click(); assert.equal((await json()).id, 'test_two_alpha'); await btn('Edit').click(); await btn('+ Add answer').click(); await p.getByLabel('Starts event').selectOption('+'); await btn('+ Add answer').click();
    // No nagging without a code, and the button does not sneak one in.
    await btn('Start rules').first().click(); assert.equal(await p.getByText('does not have the code').isVisible(), false); await p.getByLabel('Event id', { exact: true }).fill('zzz'); await btn('Make id from title').click(); await btn('Change id').click(); await p.waitForFunction(() => document.querySelector('[data-k=evid]').value === 'test_two_zzz');
    const mod = () => p.evaluate(() => 0).then(() => p.locator('#side .item', { hasText: 'Mod details' }).click()), before = async () => { await p.locator('#side .item', { hasText: 'Alpha, part 2' }).click(); return JSON.stringify(await json()); }, plain = await before();
    await mod(); await p.getByText('Ids start with test_two, without').waitFor(); await btn('Make ids unique…').click(); await btn('Change ids').click(); await p.getByText('Every id in this mod').waitFor(); await shot('code-on');
    const coded = await before(); assert.match(JSON.parse(coded).id, /^test_two_[a-z0-9]{4}_zzz$/); assert.match(await p.locator('[data-node="entry"]').innerText(), /After “New answer”/);
    await mod(); await btn('Change what ids start with…').click(); await box.uncheck(); await btn('Continue').click(); await btn('Change ids').click(); await p.getByText('Ids start with test_two, without').waitFor(); assert.equal(await before(), plain); assert.match(await p.locator('[data-node="entry"]').innerText(), /After “New answer”/);
    // The choice is remembered for the next mod.
    await btn('Mods').click(); await p.getByRole('button', { name: /^New( event)? mod/ }).first().click(); assert.ok(!await box.isChecked()); await box.check(); await p.evaluate(() => localStorage.setItem('orion-code', '1')); await btn('Cancel').click();
    await btn('Mods').click(); await p.locator('dialog tr', { hasText: 'Imported Mod' }).getByRole('button', { name: 'Open' }).click(); await p.waitForFunction(() => document.querySelector('.proj').textContent === 'Imported Mod');
  });
  await ok('ids can start with the author, the mod or both, for new and existing mods', async () => {
    await btn('Mods').click(); await p.getByRole('button', { name: /^New( event)? mod/ }).first().click(); await p.getByLabel('Mod name').fill('Quiet Mod'); await p.getByLabel('Author').fill('Test Two');
    const code = p.getByLabel('Add a random code'), from = p.getByLabel('Ids start with'), says = async re => assert.match(await p.locator('dialog').innerText(), re);
    await btn('Cancel').click(); await p.evaluate(() => { localStorage.removeItem('orion-key'); localStorage.removeItem('orion-code'); }); await btn('Mods').click(); await p.getByRole('button', { name: /^New( event)? mod/ }).first().click(); await p.getByLabel('Mod name').fill('Quiet Mod'); await p.getByLabel('Author').fill('Test Two');
    assert.equal(await from.inputValue(), 'mod'); assert.ok(!await code.isChecked()); await says(/Key: quiet_mod\s/); await shot('ids-default'); await from.selectOption('both'); await code.check(); await says(/Key: test_two_quiet_mod_[a-z0-9]{4}\s/); await shot('ids-both'); await code.uncheck(); await says(/Key: test_two_quiet_mod\s/); await from.selectOption('mod'); await says(/Key: quiet_mod\s/); await code.check(); await says(/Key: quiet_mod_[a-z0-9]{4}\s/); await shot('ids-mod');
    const key = await p.locator('dialog code').innerText(); await btn('Create mod').click();
    await p.getByLabel('Event title').fill('Alpha'); await p.getByRole('radio', { name: /^Chain/ }).check(); await btn('Create event').click(); assert.equal((await json()).id, key + '_alpha'); await btn('Edit').click(); await btn('+ Add answer').click(); await p.getByLabel('Starts event').selectOption('+');
    const mod = () => p.locator('#side .item', { hasText: 'Mod details' }).click();
    // Event, chain, flag and mod id move together, and the answer still starts the next chapter.
    const check = async re => { await p.locator('#side .item', { hasText: 'Alpha, part 2' }).click(); const e = await json(); assert.match(await p.locator('.node.entry', { hasText: 'After' }).innerText(), /After “New answer”/);
      const a = [e.id, e.chain.id, e.entry.trigger.flag].map(x => x.replace(/_alpha.*/, '')); assert.match(a[0], re); assert.equal(new Set(a).size, 1); await mod(); assert.equal(await p.getByLabel('Mod id').inputValue(), `com.${a[0].replace(/_/g, '-')}.quiet-mod`); return a[0]; };
    let promised; const change = async (to, coded) => { await btn('Change what ids start with…').click(); await from.selectOption(to); await code.setChecked(coded); promised = await p.locator('dialog code').innerText(); await btn('Continue').click(); await btn('Change ids').click(); };
    const one = await check(/^quiet_mod_[a-z0-9]{4}$/); assert.equal(await p.getByLabel('Author').inputValue(), 'Test Two'); await shot('ids-details'); await btn('Change what ids start with…').click(); assert.equal(await from.inputValue(), 'mod'); await btn('Continue').click(); assert.equal(await check(/./), one);
    for (const [to, coded, re] of [['mod', false, /^quiet_mod$/], ['mod', true, /^quiet_mod_[a-z0-9]{4}$/], ['author', false, /^test_two$/], ['both', true, /^test_two_quiet_mod_[a-z0-9]{4}$/], ['author', true, /^test_two_[a-z0-9]{4}$/], ['both', false, /^test_two_quiet_mod$/], ['author', false, /^test_two$/], ['mod', false, /^quiet_mod$/]]) { await change(to, coded); assert.equal(await check(re), promised); }
    await btn('Change what ids start with…').click(); assert.equal(await from.inputValue(), 'mod'); assert.ok(!await code.isChecked()); await btn('Cancel').click();
    await p.evaluate(() => { localStorage.setItem('orion-key', 'author'); localStorage.setItem('orion-code', '1'); localStorage.setItem('orion-mode', 'sandbox'); }); await btn('Mods').click(); await p.locator('dialog tr', { hasText: 'Imported Mod' }).getByRole('button', { name: 'Open' }).click(); await p.waitForFunction(() => document.querySelector('.proj').textContent === 'Imported Mod');
  });
  await ok('opened examples follow the same id rule as a new mod', async () => {
    const ids = [];
    for (let i = 0; i < 2; i++) { await btn('Examples').click(); await pickEx('Two-part story').click(); await btn('Start again').click(); await p.waitForFunction(() => /Two-part/.test(document.querySelector('.proj').textContent)); await btn('JSON').click(); await p.waitForFunction(old => { const t = document.querySelector('#json')?.value; return t && !old.includes(JSON.parse(t).id); }, ids); ids.push((await json()).id); }
    assert.ok(ids.every(x => /^example_two_part_story_[a-z0-9]{4}_envoy_part1$/.test(x)) && ids[0] !== ids[1], ids.join());
    await btn('Problems', false).click(); assert.match(await p.locator('#panel').innerText(), /No problems|Nothing|preview/i); await p.locator('#side .item', { hasText: 'Mod details' }).click(); await p.getByText('Every id in this mod').waitFor();
    // Without a code: only the mod name, in every example, with the links between chapters intact and nothing to fix.
    await p.evaluate(() => localStorage.removeItem('orion-code'));
    for (const x of examples) {
      const start = 'example_' + x.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') + '_'; await btn('Examples').click(); await pickEx(x.name).click(); await btn('Start again').or(p.locator('#side .item', { hasText: x.events[0].steps[x.events[0].start].title })).first().waitFor();
      if (await btn('Start again').count()) await btn('Start again').click(); await p.waitForFunction(n => document.querySelector('.proj').textContent === 'Example: ' + n, x.name); await btn('JSON').click(); await p.waitForFunction(s => JSON.parse(document.querySelector('#json').value).id.startsWith(s), start);
      const items = p.locator('#side .item:not(.addch,.gap)').filter({ hasNotText: 'Mod details' }), got = []; for (let i = 0; i < x.events.length; i++) { await items.nth(i).click(); got.push(await json()); }
      assert.deepEqual(got.map(e => e.id).sort(), x.events.map(e => e.id.replace(/^example_/, start)).sort()); const text = JSON.stringify(got), flags = [...text.matchAll(/"flag":"(.*?)"/g)].map(m => m[1]); assert.ok(flags.every(f => f.startsWith(start) && text.split(`"${f}"`).length > 2), flags.join());
      assert.equal(await p.locator('#side').getByText(/to fix/).count(), 0);
    }
    await p.evaluate(() => localStorage.setItem('orion-code', '1')); await shot('example-ids');
  });
  await ok('play shows the name boxes only for names the texts use', async () => {
    await btn('Examples').click(); await pickEx('One decision').click(); await btn('Open my version').click(); await p.waitForFunction(() => /One decision/.test(document.querySelector('.proj').textContent)); await btn('Play event').click();
    await p.getByText('Simulated empire name in the preview').click(); assert.equal(await p.locator('#panel').getByLabel('Planet').count(), 0); await shot('names'); await p.locator('#panel').getByLabel('Empire').fill('The Long Name League'); await p.keyboard.press('Tab'); await p.locator('#panel .gb', { hasText: 'The Long Name League' }).waitFor();
    const e = await json(); assert.ok(JSON.stringify(e).includes('{faction_name}') && !JSON.stringify(e).includes('Long Name')); await btn('Edit').click(); await p.locator('[data-node="s:found"]').click(); await p.getByLabel('Text', { exact: true }).fill('No names.'); await btn('Play event').click(); assert.ok(!JSON.stringify(await json()).includes('{faction_name}'), JSON.stringify(await json())); await btn('Play event').click(); assert.equal(await p.getByText('in the preview').count(), 0);
  });
  await ok('the science expedition plays through to every ending', async () => {
    await btn('Examples').click(); await shot('examples'); await pickEx('Science expedition').click(); await btn('Open my version').click(); await p.waitForFunction(() => /Science expedition/.test(document.querySelector('.proj').textContent)); await btn('Fit').click(); await shot('expedition'); await btn('Play event').click();
    const dig = ['Stay and dig', 'The work is done'], open = [...dig, 'Open the sealed', 'The work is done'];
    for (const [path, end, tot] of [[[...dig, 'Copy what'], 'A Good Day of Work', /Science \+400/], [[...open, '65% chance'], 'Eleven Hours', /Science \+900[^]*Approval \+10/], [[...open, '35% chance'], 'The Shaft Falls In', /Science \+100[^]*Approval −15/], [['Stay and dig', 'leaves early'], 'A Line in the Log', /No gain or loss/], [['Log it'], 'A Line in the Log', /No gain or loss/]]) {
      for (const a of path) { if (a === '65% chance') await shot('chance'); await p.locator('.ga button', { hasText: a }).click(); }
      assert.equal(await p.locator('.gt').innerText(), end); assert.match(await p.locator('#panel').innerText(), tot); await btn('Start over').click();
    }
    await btn('Problems', false).click(); assert.equal(await p.locator('.prob.error, .prob.warn').count(), 0);
    await btn('Compare').click(); assert.match(await p.locator('#panel').innerText(), /6 ways through[^]*65% chance[^]*after 6 months/);
  });
  await ok('the science ship story needs two of its three finds', async () => {
    await btn('Examples').click(); await pickEx('Science ship story').click(); await btn('Open my version').click(); await p.waitForFunction(() => /Science ship story/.test(document.querySelector('.proj').textContent));
    await btn('Problems', false).click(); assert.equal(await p.locator('.prob.error, .prob.warn').count(), 0);
    await btn('Whole chain').click(); await btn('Fit').click(); await shot('lamps');
    const says = t => p.locator('.node.k-end', { hasText: t }).innerText(); assert.match(await says('The First Switch'), /Counts towards chapter 2/); assert.match(await says('Still Dark'), /Can be found again/); assert.match(await says('Cracked Glass'), /Can be found again/); assert.match(await says('Night Shift'), /Whole story ends/);
    const f = ['ice', 'sea', 'rock'].map(x => `example_lamps_${x}_lit`), at = l => p.evaluate(([ev, l, f]) => Core.canStart(ev, new Set(l), new Set(f)), [example('lamps', 3), l, f]);
    assert.equal(await at([f[0]]), false); for (const two of [[f[0], f[1]], [f[1], f[2]], [f[0], f[2]]]) assert.equal(await at(two), true);
    await p.locator('#side .item', { hasText: 'A Light in the Ice' }).click(); await btn('Play event').click(); for (const a of ['Melt a way', 'work is done']) await p.locator('.ga button', { hasText: a }).click(); await shot('lamps-play');
    assert.equal(await p.locator('.gt').innerText(), 'The First Switch'); assert.equal(await p.locator('.nextch', { hasText: 'Something Answers' }).count(), 0);
    for (const a of ['The Broken Lamp', 'Repair it', 'work is done', 'Something Answers', 'Blink back', 'Otherwise']) await p.locator('.ga button', { hasText: a }).click();
    assert.equal(await p.locator('.gt').innerText(), 'The Lamplighters'); assert.match(await p.locator('#panel').innerText(), /Science \+700/);
  });
  await ok('build a science ship event by hand, with chance and a second chapter', async () => {
    await btn('Mods').click(); await p.getByRole('button', { name: /^New( event)? mod/ }).first().click(); await p.getByLabel('Mod name').fill('Survey Mod'); await p.getByLabel('Author').fill('Test'); await btn('Create mod').click(); await p.getByLabel('Event title').fill('Odd Moon'); await btn('Create event').click();
    await btn('+ Add answer').click(); await p.getByLabel('Then goes to').selectOption('+research'); await p.getByText('The science ship stays').waitFor(); await shot('research');
    let e = await json(); assert.deepEqual([e.entry.scope, e.entry.repeat, e.entry.unmarked, e.targets], ['survey', 'once_per_site', true, { site: { required: true } }]);
    const [work, w] = Object.entries(e.steps).find(([, s]) => s.kind === 'research'); assert.deepEqual(e.steps.start.effects, [{ type: 'roll_variable', variable: w.months_from, min: 2, max: 3 }]); assert.ok(e.steps[w.abandon] && !w.next);
    const at = n => p.locator(`.node[data-node="s:${n}"]`).click();
    await at(work); await p.getByLabel('Shortest').fill('5'); await p.keyboard.press('Tab'); await p.getByLabel('Title', { exact: true }).fill('Digging'); await p.getByLabel('When the work is done').selectOption('+branch'); await p.getByLabel('What decides').waitFor();
    await p.getByLabel('Chance of result 1').fill('30'); await p.getByLabel('Chance of result 2').fill('10'); assert.match(await p.locator('#panel').innerText(), /= 75% chance[^]*= 25% chance/); await p.keyboard.press('Tab'); await shot('branch');
    e = await json(); const roll = e.steps.start.effects[0]; assert.deepEqual([roll.min, roll.max], [5, 5]); const b = Object.values(e.steps).find(s => s.kind === 'branch'); assert.deepEqual([b.weighted, ...b.branches.map(x => x.weight)], [true, 30, 10]); assert.ok(!('title' in b));
    const good = b.branches[0].next; await at(good); await btn('+ Effect').click(); await p.getByLabel('Effect', { exact: true }).selectOption('add_modifier'); await p.getByLabel('Bonus').selectOption('HappinessMonthly'); await p.getByLabel('Starts event').selectOption('+');
    // The ending now starts the next chapter, and taking the way there says so.
    assert.match(await p.locator('.node.entry', { hasText: 'After' }).innerText(), /After “Good Result”/); await p.locator('#side .item', { hasText: 'Odd Moon' }).first().click(); await shot('ending-link');
    e = await json(); assert.equal(e.steps[good].effects[0].modifier, 'HappinessMonthly'); assert.equal(e.steps[good].effects[1].type, 'set_flag');
    await btn('Play event').click(); for (const a of ['New answer', 'work is done', '75% chance']) await p.locator('.ga button', { hasText: a }).click(); assert.match(await p.locator('#panel').innerText(), /Continue to chapter 2/);
    // Conditions instead of chance, and removing the work also removes its months.
    await btn('Edit').click(); await p.locator('.node.k-branch').click(); await p.getByLabel('What decides').selectOption('c'); await p.getByLabel('Condition', { exact: true }).first().selectOption('has_origin'); e = await json(); const c = Object.values(e.steps).find(s => s.kind === 'branch'); assert.ok(!c.weighted && c.branches[0].condition.origin === 'LostColony' && !('weight' in c.branches[0]));
    await btn('Edit').click(); await p.locator('.node.k-research').click(); await btn('Message').click(); e = await json(); assert.ok(!e.variables && !e.steps.start.effects); await btn('Undo').click(); e = await json(); assert.ok(e.variables && e.steps.start.effects);
    await btn('Edit').click(); await btn('Start rules').first().click(); await p.getByLabel('Checked').selectOption('faction'); e = await json(); assert.ok(!e.targets && !e.entry.unmarked && !e.entry.repeat); await btn('Problems', false).click(); await p.getByText('needs a place to work').first().waitFor();
    await btn('Edit').click(); await btn('Start rules').first().click(); await p.getByLabel('Place').selectOption('galactic_core'); e = await json(); assert.ok(e.targets.site.required && e.entry.site === 'galactic_core');
  });
  await ok('make the ids of an older mod unique, and undo it', async () => {
    const dir = path.join(tmp, 'older'), ev = path.join(dir, 'content/Definitions/Events'); fs.mkdirSync(ev, { recursive: true }); fs.writeFileSync(path.join(dir, 'orion.mod.json'), JSON.stringify({ ...manifest, id: 'com.example.older', name: 'Older Mod', author: 'Example' }));
    for (const i of [0, 1]) fs.writeFileSync(path.join(ev, `example_envoy_part${i + 1}.json`), JSON.stringify(example('chain', i))); execFileSync('zip', ['-qr', path.join(tmp, 'older.zip'), 'older'], { cwd: tmp });
    await saved(); await btn('Import').click(); await choose(() => btn('Files', false).click(), path.join(tmp, 'older.zip')); await p.waitForFunction(() => document.querySelector('.proj').textContent === 'Older Mod');
    await btn('Mod details', false).click(); await btn('Make ids unique…').click(); await p.locator('dialog').getByText('Only do this before you publish').waitFor(); await shot('unique'); await btn('Change ids').click(); await p.getByText('Every id in this mod').waitFor(); await shot('unique-done');
    await p.locator('#side .item', { hasText: 'The Envoy Returns' }).click(); const e = await json(); assert.match(e.id, /^example_[a-z0-9]{4}_envoy_part2$/); assert.match(await p.locator('[data-node="entry"]').innerText(), /After “Repair the ship”/);
    await btn('Undo').click(); await p.locator('#side .item', { hasText: 'The Envoy Returns' }).click(); assert.equal((await json()).id, 'example_envoy_part2');
    await btn('Backups').click(); await p.getByText('Before new ids').waitFor(); await btn('Close').click();
    await btn('Mods').click(); await p.locator('dialog tr', { hasText: 'Imported Mod' }).getByRole('button', { name: 'Open' }).click(); await p.waitForFunction(() => document.querySelector('.proj').textContent === 'Imported Mod');
  });
  await ok('a lost code can be put back, for one event and for the mod', async () => {
    await btn('Mods').click(); await p.locator('dialog tr', { hasText: 'Star Stories' }).first().getByRole('button', { name: 'Open' }).click(); await p.waitForFunction(() => /Star Stories/.test(document.querySelector('.proj').textContent));
    await btn('+ New event').click(); await p.getByLabel('Event title').fill('Lost Code'); await btn('Create event').click(); const id = (await json()).id;
    await btn('Edit').click(); await btn('Start rules').first().click(); const note = p.getByText('This id does not have the code'); assert.equal(await note.isVisible(), false); await btn('Generate unique id').click(); await p.getByText('This id already fits').waitFor();
    const box = p.getByLabel('Event id', { exact: true }), is = v => p.waitForFunction(x => document.querySelector('[data-k=evid]').value === x, v), type = async v => { await box.fill(v); await p.keyboard.press('Tab'); };
    // Without pressing Enter: the note shows while typing, and the button puts the id back.
    await box.fill('test_author_lost_code'); assert.equal(await note.isVisible(), true); await btn('Generate unique id').click(); await p.getByText('The old id is back').waitFor(); await is(id); assert.equal(await p.locator('dialog').count(), 0); assert.equal(await note.isVisible(), false);
    await box.fill(''); await btn('Generate unique id').click(); await is(id); assert.equal(await p.locator('dialog').count(), 0);
    await type('test_author_lost_code'); await p.getByText('Are you sure?').waitFor(); await btn('Cancel').click(); await is(id); await type(''); await is(id);
    await type('test_author_lost_code'); await btn('Change id').click(); await shot('lost-code'); await btn('Generate unique id').click(); await shot('sure'); await btn('Cancel').click(); await is('test_author_lost_code');
    await btn('Generate unique id').click(); await btn('Change id').click(); await is(id);
    await p.locator('.node.step').click(); await p.getByLabel('Title', { exact: true }).fill('Found Again'); await btn('Start rules').first().click(); await btn('Generate unique id').click(); await btn('Change id').click(); await is(id.replace('lost_code', 'found_again'));
    await btn('Undo').click(); await btn('Undo').click(); await btn('Start rules').first().click(); await is(id);
    await btn('Mod details', false).click(); const f = p.locator('[data-k=prefix]'), pre = await f.inputValue(); await f.fill('test_author'); await p.keyboard.press('Tab');
    await p.getByRole('button', { name: /^(Restore code|Make ids unique…)$/ }).click(); await p.locator('dialog').getByRole('button', { name: /^(Restore code|Change ids)$/ }).click(); await p.getByText('Every id in this mod').waitFor(); assert.equal(await f.inputValue(), pre);
    await p.locator('#side .item', { hasText: 'Lost Code' }).click(); assert.equal((await json()).id, id); await btn('Edit').click(); await btn('Start rules').first().click(); await btn('Delete event').click();
    await btn('Mods').click(); await p.locator('dialog tr', { hasText: 'Imported Mod' }).getByRole('button', { name: 'Open' }).click(); await p.waitForFunction(() => document.querySelector('.proj').textContent === 'Imported Mod');
  });
  await ok('every ending says if the whole story ends or what follows', async () => {
    const out = await p.evaluate(() => {
      const ch = n => ({ chain: { id: 'c', title: 'C', chapters: 3 }, n }), c = (id, x) => ({ id, text: id, preview: 'x', ...x }), set = f => ({ effects: [{ type: 'set_flag', flag: f }] });
      const mk = (uid, n, trigger, steps) => ({ uid, data: { schema_version: 1, id: uid, start: 's', entry: { scope: 'faction', ...(trigger ? { trigger } : {}) }, chain: ch().chain, steps: { ...steps, s: { kind: 'choice', chapter: n, title: uid, fallback: 'x', choices: steps.s } } } }), need = flag => ({ type: 'has_flag', flag });
      const E = [mk('one', 1, null, { s: [c('go', { ...set('f2'), next: 'end' }), c('x', { next: 'end' }), c('stop'), c('skip', set('f3'))], end: { kind: 'end', title: 'e' } }),
        mk('two', 2, need('f2'), { s: [c('on', set('f3')), c('x')] }), mk('three', 3, need('f3'), { s: [c('x')] })];
      return E.map(e => Object.fromEntries(Object.entries(Core.outcomes(E, e)).map(([k, o]) => [k, (o.goes ? 'goes ' + [...o.next].map(x => x.uid) : '') + (o.ends ? ' ends' : '')])));
    });
    // Only another answer of chapter 1 skips to chapter 3. Whoever plays chapter 2 did not pick it, so its second answer ends the story.
    assert.deepEqual(out, [{ 's:end': 'goes two ends', 'c:s:2': ' ends', 'c:s:3': 'goes three' }, { 'c:s:0': 'goes three', 'c:s:1': ' ends' }, { 'c:s:0': ' ends' }]);
    await btn('Examples').click(); await pickEx('Two-part story').click(); await btn('Start again').click(); await btn('Whole chain').click();
    const t = x => p.locator('.node', { hasText: x }).last().innerText(); assert.match(await t('Turn them away'), /Whole story ends/); assert.match(await t('Safe Travels'), /Goes on to chapter 2/); assert.match(await t('Accept the cargo'), /Whole story ends/); await shot('endings');
    await btn('This event').click(); await btn('Compare').click(); assert.match(await p.locator('.route').first().innerText(), /Goes on to chapter 2/); assert.match(await p.locator('.route').nth(1).innerText(), /Whole story ends/); await shot('compare-chain');
    await btn('Mods').click(); await p.locator('dialog tr', { hasText: 'Imported Mod' }).getByRole('button', { name: 'Open' }).click(); await p.waitForFunction(() => document.querySelector('.proj').textContent === 'Imported Mod');
  });
  await ok('core: labels match a full play-through of random chains', async () => {
    const bad = await p.evaluate(() => {
      let seed = 7; const R = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n; }, C = Core, bad = [];
      for (let run = 0; run < 1500; run++) {
        const E = []; let ch = 1;
        for (let i = 0; i < 4; i++) {
          if (i === 1 || (i && R(3))) ch++;
          const mk = n => Array.from({ length: 1 + R(3) }, (_, k) => ({ id: n + k, text: n + k, preview: 'x' })), steps = { s: { kind: 'choice', chapter: ch, title: 'T' + i, fallback: 's0', choices: mk('s') } };
          if (R(2)) { steps.t = { kind: 'choice', title: 't', fallback: 't0', choices: mk('t') }; steps.s.choices[0].next = 't'; }
          E.push({ uid: 'u' + i, data: { schema_version: 1, id: 'e' + i, start: 's', entry: { scope: 'faction' }, chain: { id: 'c', title: 'c', chapters: 9 }, steps } });
        }
        const model = new Set();
        for (let o = 0; o < 10; o++) {
          const t = E[1 + R(3)], as = C.answersOf(E).filter(a => C.chapterOf(a.ev) < C.chapterOf(t.data)), a = as[R(as.length)], k = a.uid + a.c.id + t.uid;
          if (model.has(k)) { C.unlink(E, a, t); model.delete(k); } else { C.link(E, a, t); model.add(k); }
        }
        if (E.flatMap(t => C.linksInto(E, t).map(a => a.uid + a.c.id + t.uid)).sort().join() !== [...model].sort().join()) bad.push('links ' + run);
        const seen = {}, routes = E.map(e => C.routes(e.data).list);
        (function play(i, flags, played) {
          for (const q of routes[i]) {
            const f = new Set(flags); q.path.filter(k => k[0] === 'c').forEach(k => { const [, s, c] = k.split(':'); (E[i].data.steps[s].choices[+c].effects || []).forEach(x => f.add(x.flag)); });
            const nx = [0, 1, 2, 3].filter(j => !played.includes(j) && C.chapterOf(E[j].data) > C.chapterOf(E[i].data) && C.needs(E[j].data).every(x => f.has(x))), o = seen[i + '|' + q.path[q.path.length - 1]] ||= { goes: false, ends: false };
            if (nx.length) o.goes = true; else o.ends = true; nx.forEach(j => play(j, f, [...played, i]));
          }
        })(0, [], []);
        for (const k in seen) { const [i, end] = k.split('|'), l = C.outcomes(E, E[i])[end]; if (l.goes !== seen[k].goes || l.ends !== seen[k].ends) bad.push('label ' + run + ' ' + k); }
      }
      return bad.slice(0, 5);
    });
    assert.deepEqual(bad, []);
  });
  await ok('mod details open from the list, from the name at the top and from the export window', async () => {
    const at = () => p.locator('#view [data-k="m.description"]').waitFor(), away = () => p.locator('#side [data-ev]').first().click();
    await away(); await p.locator('#side .modcard').click(); await at(); await shot('moddetails'); await away(); await p.locator('.proj button').click(); await at(); await away(); await btn('Export to ORION').click(); await shot('export-line'); await btn('Change mod details').click(); await at();
    const d = p.locator('#view [data-k="m.description"]'), old = await d.inputValue(); await d.fill(''); assert.match(await p.locator('.modcard').innerText(), /no (author or )?description yet/); await d.fill(old || 'About ships.'); assert.doesNotMatch(await p.locator('.modcard').innerText(), /description yet/); await away();
  });
  await ok('two events in one chapter are told apart by title', async () => {
    await btn('Examples').click(); await pickEx('Two-part story').click(); await btn('Start again').click(); await btn('Whole chain').click();
    const box = x => p.locator('.node:not([data-node=entry])', { hasText: x }).last().innerText(); assert.match(await box('Safe Travels'), /Goes on to chapter 2/);
    await p.locator('.node.step', { hasText: 'Decision' }).first().click(); await btn('+ Add answer').click(); await p.getByLabel('What the player clicks').fill('Rob the ship'); await p.keyboard.press('Tab');
    await p.getByLabel('Starts event').selectOption('+'); await p.getByLabel('Title', { exact: true }).fill("The Envoy's Revenge"); await p.keyboard.press('Tab'); await btn('Fit').click(); await shot('two-second');
    assert.match(await box('Rob the ship'), /→ “The Envoy's Revenge”/); assert.match(await box('Safe Travels'), /→ “The Envoy Returns”/); assert.match(await box('Repair the ship'), /→ “The Envoy Returns”/);
    await p.locator('#side .item', { hasText: 'The Stranded Envoy' }).click(); await btn('Compare').click(); assert.match(await p.locator('#panel').innerText(), /Goes on to “The Envoy's Revenge”/);
    await btn('This event').click(); await btn('Fit').click(); await shot('two-second-event');
    await btn('Mods').click(); await p.locator('dialog tr', { hasText: 'Imported Mod' }).getByRole('button', { name: 'Open' }).click(); await p.waitForFunction(() => document.querySelector('.proj').textContent === 'Imported Mod');
  });
  await ok('the example with two sequels plays each one', async () => {
    await btn('Examples').click(); await pickEx('Two different sequels').click(); await btn('Start again').click(); await p.waitForFunction(() => /sequels/.test(document.querySelector('.proj').textContent)); await btn('Whole chain').click(); await shot('sequels');
    await btn('Play event').click();
    for (const [a, want] of [['Wake the sleepers', 'New Neighbours'], ['Take the spare parts', 'Rude Awakening'], ['Let it drift on', null]]) {
      await p.locator('.ga button', { hasText: a }).click(); assert.equal(await p.locator('.nextch').count(), want ? 1 : 0); if (want) { assert.match(await p.locator('.nextch').innerText(), new RegExp('chapter 2: ' + want)); await p.locator('.nextch').click(); assert.match(await p.locator('.gt').innerText(), new RegExp(want)); } await btn('Start over').click();
    }
    await btn('Problems', false).click(); assert.equal(await p.locator('.prob.error, .prob.warn').count(), 0);
    await btn('Mods').click(); await p.locator('dialog tr', { hasText: 'Imported Mod' }).getByRole('button', { name: 'Open' }).click(); await p.waitForFunction(() => document.querySelector('.proj').textContent === 'Imported Mod');
  });
  await ok('the + next to a chapter makes another one', async () => {
    await btn('Examples').click(); await pickEx('Two-part story').click(); await btn('Start again').click(); await p.waitForFunction(() => /Two-part/.test(document.querySelector('.proj').textContent)); assert.equal(await p.locator('.twin').count(), 1);
    await btn('Another chapter 2').click(); assert.equal(await p.locator('dialog select option:checked').innerText(), 'Chapter 1: Turn them away'); await shot('twin-dialog');
    await p.getByLabel('Event title').fill('Cold Shoulder'); await btn('Create event').click(); await shot('twin'); assert.equal(await p.locator('.twin').count(), 1);
    const e = await json(); assert.equal(e.steps.start.chapter, 2); assert.equal(e.chain.chapters, 2);
    await p.locator('#side .item', { hasText: 'The Stranded Envoy' }).click(); await btn('Play event').click(); await p.locator('.ga button', { hasText: 'Turn them away' }).click(); assert.match(await p.locator('.nextch').innerText(), /chapter 2: Cold Shoulder/); assert.equal(await p.locator('.nextch').count(), 1);
    await btn('Mods').click(); await p.locator('dialog tr', { hasText: 'Imported Mod' }).getByRole('button', { name: 'Open' }).click(); await p.waitForFunction(() => document.querySelector('.proj').textContent === 'Imported Mod');
  });
  await ok('joining a chain takes a free chapter, and a new first step keeps it', async () => {
    await btn('+ New event').click(); await p.getByLabel('Event title').fill('Delta'); await p.getByRole('radio', { name: /^Chain/ }).check(); await btn('Create event').click();
    await btn('+ New event').click(); await p.getByLabel('Event title').fill('Echo'); await btn('Create event').click(); await btn('Start rules').first().click(); await p.getByLabel('Part of a longer story').selectOption({ label: 'Delta' });
    assert.equal((await json()).steps.start.chapter, 2); await p.locator('.node.step').click(); await btn('Message').click(); await p.getByLabel('Then goes to').selectOption('+end');
    await p.getByText('Advanced', { exact: true }).click(); await btn('Make this the first step').click(); const e = await json(); assert.equal(e.steps[e.start].kind, 'end'); assert.equal(e.steps[e.start].chapter, 2); assert.equal(e.steps.start.chapter, undefined);
    for (const t of ['Delta', 'Chapter']) { await p.locator('#side .chain .item:not(.gap,.addch)', { hasText: t }).first().click(); await btn('Delete event').click(); }
  });
  await ok('play goes on to the next chapter, or says why not', async () => {
    await saved(); await btn('Examples').click(); await pickEx('Two-part story').click(); await btn('Start again').click(); await p.waitForFunction(() => /Two-part/.test(document.querySelector('.proj').textContent));
    const panel = () => p.locator('#panel').innerText();
    await btn('Play event').click(); await p.locator('.ga button').nth(1).click(); assert.match(await panel(), /The story ends here[\s\S]*Chapter 2: The Envoy Returns does not start after these answers/); assert.equal(await p.locator('.nextch').count(), 0);
    await btn('Back one step').click(); await p.locator('.ga button').first().click(); assert.match(await panel(), /This chapter ends here/); await shot('play-next');
    await p.locator('.nextch').click(); assert.match(await panel(), /chapter 2 of 2[\s\S]*The Envoy Returns/); assert.equal(await p.locator('[data-node="s:returns"].lit').count(), 1);
    await btn('Continue').click(); await p.locator('.ga button').first().click(); assert.match(await panel(), /The story ends here/); assert.match(await p.locator('.tot').innerText(), /Energy −100[\s\S]*Alloy \+200/);
    await btn('Whole chain').click(); assert.equal(await p.locator('[data-node="s:stranded"].lit').count(), 1); await shot('play-chain');
    for (let i = 0; i < 3; i++) await btn('Back one step').click(); assert.match(await panel(), /chapter 1 of 2[\s\S]*This chapter ends here/); await btn('Start over').click(); assert.equal(await p.locator('.ga button').count(), 2);
    await btn('This event').click(); await btn('Mods').click(); await p.locator('dialog tr', { hasText: 'Imported Mod' }).getByRole('button', { name: 'Open' }).click(); await p.waitForFunction(() => document.querySelector('.proj').textContent === 'Imported Mod');
  });
  await ok('a full chain offers one more chapter', async () => {
    await btn('+ New event').click(); await p.getByRole('radio', { name: /^Chain/ }).check(); await btn('Create event').click(); assert.equal(await p.locator('.addch').count(), 0);
    await p.locator('#side .gap').click(); await btn('Create event').click(); await shot('add-chapter'); assert.equal(await p.locator('.chno.more').innerText(), '3');
    await btn('+ Add chapter').click(); await p.locator('dialog h2', { hasText: 'Create chapter 3' }).waitFor(); await btn('Create event').click();
    const e = await json(); assert.equal(e.chain.chapters, 3); assert.equal(e.steps.start.chapter, 3); assert.equal(await p.locator('.chno.more').innerText(), '4');
    for (let i = 0; i < 3; i++) await btn('Undo').click(); await btn('This event').click();
  });
  await ok('start rules are easy to reach, also in a narrow window', async () => {
    await p.locator('#side .item').last().click(); await p.locator('.node.step').first().click(); await btn('Start rules').first().click(); await p.locator('#panel h2', { hasText: 'Start rules' }).waitFor(); await shot('start-rules');
    await btn('Story step').click(); assert.equal(await p.locator('.node.sel.step').count(), 1);
    await p.setViewportSize({ width: 760, height: 700 }); await p.locator('[data-node="entry"]').click(); const y = await p.locator('#panel h2').evaluate(e => e.getBoundingClientRect().top); assert.ok(y >= 0 && y < 500, 'panel at ' + y); await shot('narrow');
    await p.setViewportSize({ width: 1500, height: 900 });
  });
  await ok('a new event can start a chain or join one', async () => {
    await btn('+ New event').click(); await p.getByLabel('Event title').fill('First Light'); assert.ok(!await p.getByLabel('Chain title').isVisible());
    await p.getByRole('radio', { name: /^Chain/ }).check(); await p.getByLabel('Number of chapters').fill('3'); await shot('new-chain'); await btn('Create event').click();
    const a = await json(); assert.deepEqual(a.chain, { id: a.id + '_chain', title: 'First Light', chapters: 3 }); assert.equal(await p.locator('#side .gap').count(), 2);
    await btn('+ New event').click(); await p.getByLabel('Event title').fill('Second Light'); await p.getByRole('radio', { name: /^Chain/ }).check(); await p.getByLabel('Which chain?').selectOption({ label: 'Add to: First Light' }); await btn('Next').click();
    assert.equal(await p.getByLabel('Event title').inputValue(), 'Second Light'); await btn('Create event').click();
    const b = await json(); assert.equal(b.steps.start.title, 'Second Light'); assert.equal(b.steps.start.chapter, 2); assert.deepEqual(b.chain, a.chain); assert.equal(await p.locator('#side .gap').count(), 1);
    await btn('Undo').click(); await btn('Undo').click(); await btn('This event').click();
  });
  await ok('big, looping and shared trees draw without overlaps', async () => {
    const steps = {}, N = 40; for (let i = 0; i < N; i++) steps['s' + i] = i % 3 === 2 ? { kind: 'action', title: 'S' + i, next: 's' + ((i * 7 + 1) % N) } : { kind: 'choice', title: 'S' + i, fallback: 'a', choices: ['a', 'b', 'c'].map((id, j) => ({ id, text: id, preview: 'x', ...(j < 2 ? { next: 's' + ((i * (j + 2) + 1) % N) } : {}) })) };
    const f = path.join(tmp, 'big.json'); fs.writeFileSync(f, JSON.stringify({ schema_version: 1, id: 'big_one', start: 's0', entry: { scope: 'faction' }, steps }));
    await saved(); await btn('Import').click(); await choose(() => btn('Files', false).click(), f); await p.waitForFunction(() => document.querySelectorAll('.node').length > 60);
    const n = await p.locator('.node').evaluateAll(ns => { const a = ns.map(n => n.getBoundingClientRect()); let c = 0; a.forEach((x, i) => a.slice(i + 1).forEach(y => { if (x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1) c++; })); return c; });
    assert.equal(n, 0); assert.equal(await p.locator('.node.step').count(), N); await btn('Compare').click(); assert.ok(await p.locator('.route').count() > 5);
  });
  await ok('every window from the top bar has a visible way out', async () => {
    for (const [open, close] of [['Mods', 'Close'], ['Examples', 'Close'], ['Import', 'Cancel'], ['Backups', 'Close'], ['Export to ORION', 'Close'], ['+ New event', 'Cancel'], ['About and license', 'Close']]) {
      await btn(open).click(); await p.locator('dialog').getByRole('button', { name: close, exact: true }).click(); assert.equal(await p.locator('dialog').count(), 0, open);
    }
  });
  await ok('controls stay inside the side panel', async () => { await p.locator('[data-node="entry"]').click(); await btn('+ Condition').click(); assert.ok(await p.evaluate(() => { const x = document.querySelector('#panel'); return x.scrollWidth <= x.clientWidth; })); });
  await ok('the website offers an update and keeps the work', async () => {
    const root = path.join(__dirname, '..'), html = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), v1 = JSON.parse(fs.readFileSync(path.join(root, 'version.json'))).version, v2 = 'newversion01';
    assert.ok(html.includes(`content="${v1}"`), 'run node build.js first');
    let page = v1, info = v1;
    const srv = require('http').createServer((q, r) => { const j = q.url.includes('version.json'); r.setHeader('content-type', j ? 'application/json' : 'text/html'); r.setHeader('cache-control', 'max-age=600'); r.end(j ? JSON.stringify({ version: info }) : html.replace(v1, page)); });
    await new Promise(r => srv.listen(0, r));
    const q = await ctx.newPage(); q.setDefaultTimeout(5000); q.on('pageerror', e => errors.push(e.stack)); const b2 = n => q.getByRole('button', { name: n }), look = () => q.evaluate(() => dispatchEvent(new Event('focus')));
    await q.goto(`http://localhost:${srv.address().port}/`); await b2('Look at an example').click(); await b2('One decision').click(); await q.waitForFunction(() => /Autosaved/.test(document.querySelector('.status').textContent)); await b2('Examples').click(); await b2('Two-part story').click(); await q.waitForFunction(() => /Two-part/.test(document.querySelector('.proj').textContent) && /Autosaved/.test(document.querySelector('.status').textContent)); await q.locator('[data-node="s:stranded"]').click();
    await look(); await q.waitForTimeout(200); assert.equal(await b2('Update available').count(), 0);
    info = v2; await look(); await b2('Update available').waitFor(); if (shots) await q.screenshot({ path: path.join(shots, 'update.png') });
    await b2('Update available').click(); await q.getByText('still on its way').waitFor();
    page = v2; await q.getByLabel('Title', { exact: true }).fill('Typed just before'); await b2('Update available').click();
    await q.waitForFunction(v => document.querySelector('meta[name=app-version]').content === v && /Typed just before/.test(document.querySelector('#side').textContent), v2);
    await q.waitForTimeout(200); assert.equal(await b2('Update available').count(), 0); 
    const snaps = await q.evaluate(() => new Promise(ok => { const r = indexedDB.open('orion-event-manager'); r.onsuccess = () => { r.result.transaction('snaps').objectStore('snaps').getAll().onsuccess = e => ok(e.target.result.map(s => s.label + '|' + s.data.events[0].data.steps[s.data.events[0].data.start].title)); }; }));
    assert.deepEqual(snaps.filter(s => s.startsWith('Before an update')).sort(), ['Before an update|Drifting Cargo', 'Before an update|Typed just before']);
    await q.close(); srv.closeAllConnections(); srv.close();
  });
  await ok('saving that fails blocks the update', async () => {
    const root = path.join(__dirname, '..'), srv = require('http').createServer((r0, r) => { const j = r0.url.includes('version.json'); r.setHeader('content-type', j ? 'application/json' : 'text/html'); r.end(j ? '{"version":"other"}' : fs.readFileSync(path.join(root, 'index.html'))); });
    await new Promise(r => srv.listen(0, r)); const q = await ctx.newPage(); q.setDefaultTimeout(5000);
    await q.addInitScript(() => { const put = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (...a) { if (window.full) throw new DOMException('full', 'QuotaExceededError'); return put.apply(this, a); }; });
    await q.goto(`http://localhost:${srv.address().port}/`); await q.getByRole('button', { name: 'Look at an example' }).click(); await q.getByRole('button', { name: 'One decision' }).click(); await q.locator('[data-node="s:found"]').click();
    await q.evaluate(() => { window.full = true; window.same = true; }); await q.getByLabel('Title', { exact: true }).fill('Keep me'); await q.getByRole('button', { name: 'Update available' }).click();
    await q.getByText('Use Save file first').waitFor(); assert.ok(await q.evaluate(() => window.same)); assert.equal(await q.getByLabel('Title', { exact: true }).inputValue(), 'Keep me');
    await q.close({ runBeforeUnload: false }); srv.closeAllConnections(); srv.close();
  });
  await ok('no errors in the page', async () => assert.deepEqual(errors, []));
  console.log(passed, 'passed'); await b.close(); fs.rmSync(tmp, { recursive: true });
})().catch(e => { console.error(e); process.exit(1); });
