// Combining the work of two people, each in a browser of their own. Run after node build.js: node tests/combine.js [folder for screenshots]
const { chromium } = require('playwright'), assert = require('assert'), path = require('path'), fs = require('fs'), os = require('os');
const shots = process.argv[2];
(async () => {
  const srv = require('http').createServer((q, r) => { const j = q.url.includes('version.json'); r.setHeader('content-type', j ? 'application/json' : 'text/html'); r.end(fs.readFileSync(path.join(__dirname, '..', j ? 'version.json' : 'index.html'))); });
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch(), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'combine-')), errors = []; let passed = 0, no = 0;
  const person = async () => {
    const p = await (await b.newContext({ viewport: { width: 1500, height: 950 } })).newPage(); p.setDefaultTimeout(6000); p.on('pageerror', e => errors.push(e.stack)); await p.addInitScript(() => { delete window.showSaveFilePicker; }); await p.goto(url);
    const btn = (n, exact = true) => p.getByRole('button', { name: n, exact }), dlg = p.locator('dialog');
    const me = { p, btn, dlg,
      save: async () => { const [d] = await Promise.all([p.waitForEvent('download'), btn('Save file').first().click()]), f = path.join(tmp, ++no + '.orion-project.json'); await d.saveAs(f); return f; },
      read: async () => JSON.parse(fs.readFileSync(await me.save())).project,
      choose: async (click, f) => { const [c] = await Promise.all([p.waitForEvent('filechooser'), click()]); await c.setFiles(f); },
      open: f => me.choose(() => btn('Open project or ZIP').click(), f),
      mix: async f => { await btn('Import').click(); await me.choose(() => btn('Combine with a teammate', false).click(), f); await dlg.getByRole('heading', { name: 'Combine with a teammate' }).waitFor(); },
      part: k => p.locator(`section[data-mix="${k}"]`), go: async () => { await p.locator('[data-k="mix.go"]').click(); await dlg.waitFor({ state: 'detached' }); },
      title: async (from, to) => { await p.locator('#side').getByText(from, { exact: true }).first().click(); await p.locator('.node.start, .node').nth(1).click(); const t = p.locator('#panel [data-k="title"], #panel input').first(); await t.fill(to); } };
    return me;
  };
  // Two events, a technology and an interface. Changed through files, which is how teammates exchange them.
  const change = async (who, fn) => { const f = path.join(tmp, ++no + '.json'), o = { format: 'orion-event-manager', formatVersion: 1, project: await who.read() }; fn(o.project); o.project.updated = Date.now(); fs.writeFileSync(f, JSON.stringify(o)); await who.btn('Import').click(); await who.choose(() => who.btn('Files', false).click(), f); await who.btn('Replace with the file').click(); await who.dlg.waitFor({ state: 'detached' }); };
  const start = (p, i) => p.events[i].data.steps[p.events[i].data.start], look = p => p.parts.find(x => x.kind === 'interface').data;
  const two = async () => {
    const a = await person(), c = await person(), ev = (id, title) => ({ uid: 'u' + id, auto: false, data: { id, start: 's', trigger: { type: 'manual' }, steps: { s: { type: 'message', title, text: 'Hello' } } } });
    const f = path.join(tmp, ++no + '.json'); fs.writeFileSync(f, JSON.stringify({ format: 'orion-event-manager', formatVersion: 1, project: { id: 'team', prefix: 'team', folder: 'team', preview: null, updated: 1, percent: true, events: [ev('team_one', 'One'), ev('team_two', 'Two')], manifest: { id: 'com.team.team', name: 'Team mod', author: 'Us', description: 'd', version: '1.0.0', gameVersion: '>=0.3.0 <0.4.0', modApiVersion: '^1.0.0', contentPath: 'content', dependencies: [] },
      parts: [{ uid: 'uitech', kind: 'tech', data: { Key: 'team.lamps', TechName: 'Lamps', Description: 'd' } }, { uid: 'uiface', kind: 'interface', data: { name: 'Interface', accent: '#27c2e8', menuText: '', first: '', hide: [], badge: '', badgeCorner: 2, panel: '', panelCorner: 6 } }] } }));
    await a.open(f); await a.p.getByText('Team mod').first().waitFor(); await c.open(await a.save()); await c.p.getByText('Team mod').first().waitFor(); return [a, c];
  };
  const ok = async (name, f) => { try { await f(); passed++; } catch (e) { console.log('FAIL', name, '\n    ', e.message.slice(0, 900)); process.exitCode = 1; } };
  await Promise.all([
    ok('each gets the work of the other, and only real choices are asked', async () => {
      const [a, c] = await two();
      await change(a, p => { start(p, 0).title = 'One by A'; look(p).hide = ['button_load']; });
      await change(c, p => { start(p, 1).title = 'Two by C'; look(p).win = { FleetManagement: { fleet_side: { Remove: true } } }; p.events.push({ uid: 'unew', auto: false, data: { id: 'team_new', start: 's', trigger: { type: 'manual' }, steps: { s: { type: 'message', title: 'New by C', text: 'x' } } } }); });
      await a.mix(await c.save()); assert.equal(await a.part('both').count(), 0); assert.match(await a.part('new').innerText(), /New by C/); assert.match(await a.part('new').innerText(), /Window: Fleet management/); assert.match(await a.part('theirs').innerText(), /Two\s+Event, theirs is called “Two by C”/); assert.ok(!/One/.test(await a.part('theirs').innerText()));
      if (shots) await a.p.screenshot({ path: path.join(shots, 'combine-1.png') });
      await a.go(); let r = await a.read(); assert.deepEqual(r.events.map((e, i) => start(r, i).title), ['One by A', 'Two by C', 'New by C']); assert.deepEqual(look(r).hide, ['button_load']); assert.ok(look(r).win.FleetManagement.fleet_side.Remove); assert.equal(look(r).accent, '#27c2e8');
      // The other way round, C gets the rest without a question.
      await c.mix(await a.save()); assert.equal(await c.part('both').count(), 0); assert.equal(await c.part('new').count(), 0); await c.go(); const q = await c.read(); assert.deepEqual(q.events, r.events); assert.deepEqual(q.parts, r.parts);
      await a.mix(await c.save()); await a.p.getByText('Nothing to combine.').waitFor(); await a.btn('Cancel').click();
    }),
    ok('when both changed the same event, you choose, and undo takes it back', async () => {
      const [a, c] = await two(); await change(a, p => { start(p, 0).title = 'Mine'; }); await change(c, p => { start(p, 0).title = 'Theirs'; start(p, 0).text = 'Other words'; }); const f = await c.save(), titles = async w => { const r = await w.read(); return r.events.map((e, i) => start(r, i).title); };
      await a.mix(f); const row = a.part('both').locator('.mixrow'); assert.equal(await row.count(), 1); await row.getByText('What differs').click(); await row.locator('tbody tr').first().waitFor(); assert.match(await row.innerText(), /“Mine”\s+“Theirs”/); assert.match(await row.innerText(), /“Hello”\s+“Other words”/); assert.equal(await a.p.locator('[data-k="mix.go"]').innerText(), 'Keep mine as it is'); if (shots) await a.p.screenshot({ path: path.join(shots, 'combine-2.png') }); await a.p.setViewportSize({ width: 400, height: 850 }); assert.equal(await a.dlg.evaluate(d => d.scrollWidth > d.clientWidth + 1), false); if (process.env.AXE) { await a.p.evaluate(fs.readFileSync(process.env.AXE, 'utf8')); console.log('axe', await a.p.evaluate(() => axe.run('dialog').then(r => r.violations.map(v => v.id + ' ' + v.nodes.map(n => n.html.slice(0, 120)))))); } await a.p.setViewportSize({ width: 1500, height: 950 });
      await row.locator('select').selectOption('both'); await a.go(); assert.deepEqual(await titles(a), ['Mine', 'Two', 'Theirs (theirs)']); let r = await a.read(); assert.equal(new Set(r.events.map(e => e.data.id)).size, 3);
      await a.btn('Undo').click(); assert.deepEqual(await titles(a), ['Mine', 'Two']); await a.mix(f); await a.part('both').locator('select').selectOption('theirs'); await a.go(); assert.deepEqual(await titles(a), ['Theirs', 'Two']);
      // There is a backup from before.
      await a.btn('Backups').click(); await a.p.getByText('Before combining').first().waitFor(); await a.btn('Close').click();
      // C kept working on the version A took: no question any more.
      await change(c, p => { start(p, 0).title = 'Theirs again'; }); await a.mix(await c.save()); assert.equal(await a.part('both').count(), 0); await a.go(); assert.equal((await titles(a))[0], 'Theirs again');
    }),
    ok('nothing is deleted or brought back unless you tick it', async () => {
      const [a, c] = await two(); await change(a, p => { p.events.splice(0, 1); }); await change(c, p => { p.events.splice(1, 1); p.parts.splice(0, 1); }); const f = await c.save();
      await a.mix(f); assert.match(await a.part('left').innerText(), /One/); assert.match(await a.part('gone').innerText(), /Two/); assert.match(await a.part('gone').innerText(), /Lamps/); assert.equal(await a.p.locator('dialog input:checked').count(), 0); await a.go(); let r = await a.read(); assert.deepEqual(r.events.map(e => e.uid), ['uteam_two']); assert.equal(r.parts.length, 2);
      await a.mix(f); await a.p.getByLabel('Delete: Lamps').check(); await a.p.getByLabel('Bring back: One').check(); await a.go(); r = await a.read(); assert.deepEqual(r.events.map(e => e.uid).sort(), ['uteam_one', 'uteam_two']); assert.deepEqual(r.parts.map(x => x.uid), ['uiface']);
    }),
    ok('mods that were made apart can be put together', async () => {
      const [a, c] = await two(); await change(a, p => { p.pics = { 'uitech:icon': 'data:image/png;base64,iVBORw0KGgo=' }; }); const f = path.join(tmp, 'apart.json'), o = { format: 'orion-event-manager', formatVersion: 1, project: await c.read() }; delete o.project.seen; o.project.id = 'else'; o.project.manifest.name = 'Other mod'; o.project.events = [{ uid: 'z1', data: { ...o.project.events[0].data, id: 'team_one' } }, { uid: 'z2', data: { ...o.project.events[1].data, id: 'else_x' } }]; o.project.parts.forEach(x => { x.uid = 'z' + x.uid; }); look(o.project).badge = 'HELLO'; o.project.parts[0].data.TechName = 'Lanterns'; o.project.pics = { 'zuitech:icon': 'data:image/png;base64,iVBORw0KGgoA' }; fs.writeFileSync(f, JSON.stringify(o));
      await a.mix(f); await a.p.getByText('It is another mod, “Other mod”').waitFor(); assert.match(await a.part('both').innerText(), /Lamps\s+Technology, theirs is called “Lanterns”/); await a.part('both').locator('select').selectOption('theirs'); await a.go(); const r = await a.read();
      assert.equal(r.manifest.name, 'Team mod'); assert.deepEqual(r.events.map(e => e.data.id), ['team_one', 'team_two', 'else_x']); assert.equal(r.parts.length, 2); assert.equal(look(r).badge, 'HELLO'); assert.equal(look(r).accent, '#27c2e8'); assert.equal(r.parts[0].uid, 'uitech'); assert.equal(r.parts[0].data.TechName, 'Lanterns'); assert.deepEqual(r.pics, { 'uitech:icon': 'data:image/png;base64,iVBORw0KGgoA' });
    }),
    ok('chapters keep one title, and other files are explained', async () => {
      const [a, c] = await two(), chain = (p, title, n) => p.events.forEach((e, i) => { e.data.chain = { id: 'team_story', title, chapters: n, chapter: i + 1 }; });
      await change(a, p => chain(p, 'Story', 2)); const x = path.join(tmp, 'c.json'); fs.copyFileSync(await a.save(), x); await c.btn('Import').click(); await c.choose(() => c.btn('Files', false).click(), x); await c.btn('Combine them…').click(); await c.go(); await change(c, p => { chain(p, 'Better story', 3); }); await a.mix(await c.save()); assert.equal(await a.part('both').count(), 0); await a.go(); const r = await a.read(); assert.deepEqual(r.events.map(e => [e.data.chain.title, e.data.chain.chapters]), [['Better story', 3], ['Better story', 3]]);
      const f = path.join(tmp, 'no.json'); fs.writeFileSync(f, '{"steps":5}'); await a.btn('Import').click(); await a.choose(() => a.btn('Combine with a teammate', false).click(), f); await a.p.getByText(/not a project file|could not be read/).first().waitFor();
    }),
  ]);
  console.log(passed + ' passed'); if (errors.length) { console.log(errors.join('\n')); process.exitCode = 1; } await b.close(); srv.close();
})();
