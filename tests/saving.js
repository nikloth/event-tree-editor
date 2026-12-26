// The bin, which backups stay, one thing back from a backup, the backup folder and the reminder. Run after node build.js: node tests/saving.js [folder for screenshots]
const { chromium } = require('playwright'), assert = require('assert'), path = require('path'), fs = require('fs');
const shots = process.argv[2], DAY = 864e5;
(async () => {
  const srv = require('http').createServer((q, r) => { const j = q.url.includes('version.json'); r.setHeader('content-type', j ? 'application/json' : 'text/html'); r.end(fs.readFileSync(path.join(__dirname, '..', j ? 'version.json' : 'index.html'))); });
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch(), errors = []; let passed = 0;
  const ok = async (name, f, init) => {
    const ctx = await b.newContext({ viewport: { width: 1500, height: 900 } }), p = await ctx.newPage(); p.setDefaultTimeout(6000); p.on('pageerror', e => errors.push(e.stack)); if (init) await p.addInitScript(init);
    const btn = (n, exact = true) => p.getByRole('button', { name: n, exact }), t = { btn, ctx,
      saved: () => p.waitForFunction(() => /Autosaved|Autosave on/.test(document.querySelector('.status')?.textContent)),
      all: store => p.evaluate(s => new Promise(ok => { const r = indexedDB.open('orion-event-manager'); r.onsuccess = () => { r.result.transaction(s).objectStore(s).getAll().onsuccess = e => { r.result.close(); ok(e.target.result); }; }; }), store),
      put: (store, list) => p.evaluate(([s, l]) => new Promise(ok => { const r = indexedDB.open('orion-event-manager'); r.onsuccess = () => { const x = r.result.transaction(s, 'readwrite'); l.forEach(v => x.objectStore(s).put(v)); x.oncomplete = () => { r.result.close(); ok(); }; }; }), [store, list]),
      shot: n => shots && p.screenshot({ path: path.join(shots, n + '.png') }) };
    try { await p.goto(url); await btn('Look at an example').click(); await btn('One decision', false).click(); await p.locator('.node').first().waitFor(); await t.saved(); await f(p, t); passed++; } catch (e) { console.log('FAIL', name, '\n    ', e.message); process.exitCode = 1; } await ctx.close();
  };
  // Stands in for the folder window, with a real folder in the private storage of the browser.
  const disk = () => { window.showDirectoryPicker = async () => { const r = await navigator.storage.getDirectory(); return r.getDirectoryHandle(window.pick || 'Backups here', { create: true }); };
    const h = FileSystemHandle.prototype; h.queryPermission = async () => localStorage.getItem('perm') || 'granted'; h.requestPermission = async () => { localStorage.setItem('perm', 'granted'); return 'granted'; }; };
  const files = p => p.evaluate(async () => { const out = {}, walk = async (d, at) => { for await (const [n, x] of d.entries()) x.kind === 'directory' ? await walk(x, at + n + '/') : out[at + n] = await (await x.getFile()).text(); }; await walk(await navigator.storage.getDirectory(), ''); return out; });

  await Promise.all([
    ok('a mod made to do harm cannot run code or reach another site', async (p, t) => {
      const X = '"><img src=x onerror="window.PWN=1"><script>window.PWN=1</' + 'script>', out = [], other = require('http').createServer((q, r) => { out.push(q.url); r.end(); }); await new Promise(r => other.listen(0, r)); other.unref(); // another website, which counts its visitors
      const at = `http://localhost:${other.address().port}/`, U = `red;background:url(${at}a.png)`, V = `url(${at}b.png)`;
      const data = { name: X, accent: U, menuText: U, badge: X, badgeCorner: 2, panel: '', panelCorner: 6, hide: [], first: '', styles: { menu: { Background: V, Border: U }, button: { Background: V, Text: U }, window: { Background: V } }, win: { MainMenu: { button_load: { Background: V } } }, panels: [{ screen: 'MainMenu', at: 4, bg: V, items: [{ id: 'a', t: 'text', text: X, color: V }, { id: 'b', t: 'pic' }] }] };
      const file = { format: 'orion-event-manager', formatVersion: 1, saved: '2026-01-01T00:00:00.000Z', project: { id: 'evilmod', prefix: 'evil', folder: 'evil', preview: null, updated: 1, events: [], percent: {}, manifest: { id: 'com.evil.evil', name: X, author: X, description: X, version: '1.0.0', gameVersion: '>=0.3.0 <0.4.0', modApiVersion: '^1.0.0', contentPath: 'content', dependencies: [] }, parts: [{ uid: 'evilpart', kind: 'interface', data }], pics: { 'evilpart:box-b': at + 'c.png' } } };
      const ctx = await b.newContext({ viewport: { width: 1700, height: 1000 } }); p = await ctx.newPage(); p.setDefaultTimeout(6000); await p.goto(url); const [c] = await Promise.all([p.waitForEvent('filechooser'), p.getByRole('button', { name: 'Open project or ZIP' }).click()]); await c.setFiles({ name: 'evil.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
      await p.locator('#lookscreen').waitFor(); for (const q of ['win', 'map', 'menu']) { await p.locator(`[data-k="look.${q}"]`).click(); await p.waitForTimeout(150); }
      assert.equal(await p.evaluate(() => window.PWN), undefined); assert.deepEqual(out, []); await ctx.close(); other.close();
    }),
    ok('a deleted mod goes to the bin, comes back whole, and leaves after 30 days', async (p, t) => {
      await p.locator('[data-node="s:found"]').click(); await p.getByLabel('Title', { exact: true }).fill('Typed just before'); await t.btn('Mods').click();
      await p.getByRole('button', { name: /^Delete Example/ }).click(); await p.getByText('30 days left').waitFor(); await t.shot('bin'); let [m] = await t.all('projects'); assert.ok(m.binned); assert.match(JSON.stringify(m), /Typed just before/);
      await p.reload(); await t.btn('Mods').first().click(); await p.getByRole('button', { name: /^Put back/ }).click(); await p.getByRole('button', { name: 'Open', exact: true }).click(); await p.locator('.node').first().waitFor(); await t.saved(); assert.match(await p.locator('#side').innerText(), /Typed just before/); assert.equal((await t.all('projects'))[0].binned, undefined);
      // An example that is in the bin can be opened again, and the old version stays under Backups.
      await t.btn('Mods').click(); await p.getByRole('button', { name: /^Delete Example/ }).click(); await p.getByText('30 days left').waitFor(); await t.btn('Close').click(); await t.btn('Look at an example').click(); await t.btn('One decision', false).click(); await t.saved(); assert.ok((await t.all('snaps')).some(s => s.label === 'Before starting again'));
      await t.btn('Mods').click(); await p.getByRole('button', { name: /^Delete Example/ }).click(); await p.getByText('30 days left').waitFor(); [m] = await t.all('projects'); await t.put('projects', [{ ...m, binned: Date.now() - 31 * DAY }]);
      await p.reload(); await t.btn('Look at an example').waitFor(); assert.equal((await t.all('projects')).length, 0); assert.equal((await t.all('snaps')).length, 0);
    }),
    ok('deleting for good asks first', async (p, t) => {
      await t.btn('Mods').click(); await p.getByRole('button', { name: /^Delete Example/ }).click(); await p.getByRole('button', { name: /^Delete for good:/ }).click(); await t.btn('Cancel').click(); assert.equal((await t.all('projects')).length, 1);
      await p.getByRole('button', { name: /^Delete for good:/ }).click(); await t.btn('Delete for good').last().click(); await p.getByText('No mods in this browser yet').waitFor(); assert.equal((await t.all('projects')).length, 0); assert.equal((await t.all('snaps')).length, 0);
    }),
    ok('old automatic backups become one a day, then one a week; your own all stay', async (p, t) => {
      const [m] = await t.all('projects'), now = Date.now(), snap = (time, i, label = 'Automatic', auto = true) => ({ id: 'x' + label + i, project: m.id, time, label, auto, data: { ...m, folder: 'f' + i } });
      const l = [...Array(50)].map((_, i) => snap(now - 6e4 * (i + 1), i)); for (let d = 2; d < 420; d++) for (const h of [0, 1]) l.push(snap(now - d * DAY - h * 6e4, d + '-' + h)); l.push(snap(now - 300 * DAY, 1, 'Mine', false), snap(now - 500 * DAY, 2, 'Mine', false)); await t.put('snaps', l);
      await p.locator('[data-node="s:found"]').click(); await p.getByLabel('Title', { exact: true }).fill('New title'); await t.saved(); await p.reload(); await p.locator('.node').first().waitFor(); await p.waitForTimeout(600);
      const left = await t.all('snaps'), age = s => (now - s.time) / DAY, auto = left.filter(s => s.auto), month = auto.filter(s => age(s) > 1.9 && age(s) < 29), year = auto.filter(s => age(s) >= 31); assert.equal(left.filter(s => s.label === 'Mine').length, 2);
      assert.ok(auto.filter(s => age(s) < 1).length >= 39); const days = month.map(s => new Date(s.time).toDateString()); assert.equal(new Set(days).size, days.length); assert.ok(days.length >= 26); assert.ok(year.length >= 46 && year.length <= 50, String(year.length)); assert.ok(auto.every(s => age(s) < 366));
    }),
    ok('backups say what changed, and one event comes back without losing newer work', async (p, t) => {
      await t.btn('Examples').click(); await p.getByRole('tab', { name: 'Chains' }).click(); await t.btn('Two-part story', false).click(); await p.waitForFunction(() => /Two-part/.test(document.querySelector('.proj').textContent)); await t.saved(); await t.btn('Backups').click(); await p.getByPlaceholder('Name, for example').fill('Good one'); await t.btn('Back up now').click(); await p.getByText('Good one').waitFor(); await t.btn('Close').click();
      const names = async () => (await t.all('projects')).find(x => /Two/.test(x.manifest.name)).events.map(e => e.uid + e.data.id), before = await names(); await p.locator('#side').getByRole('button', { name: /^Delete chapter 2/ }).click().catch(async () => { await p.locator('#side .item', { hasText: 'Returns' }).click(); await p.locator('#panel').getByRole('button', { name: /^Delete chapter/ }).click(); }); await p.locator('[data-node^="s:"]').first().click(); await p.getByLabel('Title', { exact: true }).fill('Newer work'); await t.saved(); assert.equal((await names()).length, before.length - 1);
      await t.btn('Backups').click(); await p.getByPlaceholder('Name, for example').fill('Broken'); await t.btn('Back up now').click(); const r = p.locator('tr', { hasText: 'Broken' }); await r.getByText('1 event changed, 1 event removed since the one before').waitFor(); await t.shot('backups-changes');
      await p.locator('tr', { hasText: 'Good one' }).getByRole('button', { name: 'Look inside' }).click(); await p.getByText('Not in your mod now').waitFor(); await t.shot('inside'); await p.getByRole('button', { name: /^Bring back:/ }).click(); await p.getByText('is back. Undo').waitFor(); await t.btn('Close').click(); await t.saved();
      const now = await names(); assert.equal(now.length, before.length); assert.equal(now[1], before[1]); assert.match(JSON.stringify(await t.all('projects')), /Newer work/); assert.doesNotMatch(await p.locator('#side').innerText(), /to fix/); await t.btn('Undo').click(); await p.waitForTimeout(700); assert.equal((await names()).length, before.length - 1);
    }),
    ok('one panel of an interface comes back', async (p, t) => {
      await t.btn('Mods').click(); await t.btn('New mod').first().click(); await p.getByLabel('Mod name').fill('Look'); await p.locator('dialog').getByLabel('Start with', { exact: true }).selectOption('interface'); await t.btn('Create mod').click(); await t.btn('Add').click(); await p.getByRole('tab', { name: 'Panels' }).click(); await t.btn('+ Panel').click(); await p.locator('[data-k="p.pn0.0.text"]').fill('RADAR'); await t.saved();
      await t.btn('Backups').click(); await p.getByPlaceholder('Name, for example').fill('With panel'); await t.btn('Back up now').click(); await p.getByText('With panel').waitFor(); await t.btn('Close').click();
      const part = async () => (await t.all('projects')).find(x => x.parts).parts.find(x => x.kind === 'interface').data; await p.locator('#lookscreen [data-sel="pn:0"]').click({ position: { x: 3, y: 3 } }); await t.shot('pn'); await p.keyboard.press('Delete'); await p.locator('#lookscreen [data-sel="pn:0"]').waitFor({ state: 'detached' }); await p.getByRole('tab', { name: 'Design' }).click(); await p.locator('[data-k="p.accent"]').first().fill('#00ff00'); await p.waitForTimeout(600); await t.saved(); assert.ok(!(await part()).panels?.length);
      await t.btn('Backups').click(); await p.locator('tr', { hasText: 'With panel' }).getByRole('button', { name: 'Look inside' }).click(); await p.getByRole('button', { name: 'Bring back: RADAR' }).click(); await t.btn('Close').click(); await p.waitForTimeout(600); const d = await part(); assert.equal(d.panels[0].items[0].text, 'RADAR'); assert.match(d.accent, /00ff00/i);
    }),
    ok('the backup folder keeps every mod, says when it is paused, and its file opens again', async (p, t) => {
      await t.btn('Examples').click(); await t.btn('Two-part story', false).count() || await p.getByRole('tab', { name: 'Chains' }).click(); await t.btn('Two-part story', false).click(); await t.saved();
      await t.btn('Backups').click(); await t.shot('folder-off'); await p.evaluate(() => { window.pick = 'Mods'; }); await t.btn('Choose folder…').click(); await p.getByText('ORION reads everything in its Mods folder').waitFor(); await p.evaluate(() => { window.pick = 'Backups here'; }); await t.btn('Choose folder…').click(); await p.getByText('All your mods are kept in “Backups here”').waitFor(); await t.shot('folder-on');
      let f = await files(p), k = Object.keys(f); assert.equal(k.filter(n => /\/example[^/]*\.orion-project\.json$/.test(n) && !/h\.orion/.test(n)).length, 2, k.join()); assert.equal(k.filter(n => /-\d{4}-\d\d-\d\d-\d\dh\.orion-project\.json$/.test(n)).length, 2); await t.btn('Close').click(); assert.match(await p.locator('.status').innerText(), /backup folder on/);
      await p.locator('[data-node^="s:"]').first().click(); await p.getByLabel('Title', { exact: true }).fill('On the disk'); await p.waitForFunction(() => /Autosaved/.test(document.querySelector('.status').textContent)); await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await p.waitForTimeout(500);
      f = await files(p); const [name, text] = Object.entries(f).find(([n, x]) => /On the disk/.test(x) && !/h\.orion/.test(n)); assert.ok(name);
      await p.evaluate(() => { localStorage.setItem('perm', 'prompt'); }); await p.reload(); await p.getByText('The backup folder is paused').waitFor(); await t.shot('paused'); await t.btn('Turn on again').click(); await p.locator('.risk').waitFor({ state: 'detached' });
      await t.btn('Backups').click(); await t.btn('Stop using it').click(); await t.btn('Choose folder…').waitFor(); await t.btn('Close').click(); assert.equal(Object.keys(await files(p)).length, k.length);
      // Everything in the browser is gone: the file brings the mod back.
      const q = await (await b.newContext()).newPage(); await q.goto(url); const [c] = await Promise.all([q.waitForEvent('filechooser'), q.getByRole('button', { name: /Open|Import/ }).first().click()]); await c.setFiles({ name: 'x.orion-project.json', mimeType: 'application/json', buffer: Buffer.from(text) }); await q.getByText('On the disk').first().waitFor(); await q.context().close();
    }, disk),
    ok('a folder that is gone is said out loud, and the work stays saved', async (p, t) => {
      await t.btn('Backups').click(); await t.btn('Choose folder…').click(); await p.getByText('All your mods are kept in “Backups here”').waitFor(); await t.btn('Close').click(); await p.evaluate(async () => { await (await navigator.storage.getDirectory()).removeEntry('Backups here', { recursive: true }); });
      await p.locator('[data-node="s:found"]').click(); await p.getByLabel('Title', { exact: true }).fill('Still here'); await p.waitForTimeout(600); await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await p.getByText('is gone. Choose it again').waitFor(); assert.match(JSON.stringify(await t.all('projects')), /Still here/);
    }, disk),
    ok('the reminder comes for a mod that is only in the browser, and goes after saving', async (p, t) => {
      const [m] = await t.all('projects'); await t.put('projects', [{ ...m, rev: m.rev + 1, events: [0, 1, 2].map(i => ({ ...m.events[0], uid: 'u' + i, data: { ...m.events[0].data, id: 'e' + i } })) }]); await p.reload(); await p.getByText('This mod is only in this browser').waitFor(); await t.shot('risk');
      await t.btn('Not today').click(); assert.equal(await p.locator('.risk').count(), 0); await p.evaluate(() => localStorage.removeItem('orion-later')); await p.reload(); await p.locator('.risk').waitFor(); await p.evaluate(() => { window.showSaveFilePicker = undefined; }); await Promise.all([p.waitForEvent('download'), p.locator('[data-k="risk.save"]').click()]); await p.locator('.risk').waitFor({ state: 'detached' });
      await p.waitForTimeout(300); await p.reload(); await p.locator('.node').first().waitFor(); await p.waitForTimeout(300); assert.equal(await p.locator('.risk').count(), 0); assert.match(await p.locator('.status').innerText(), /file saved/);
    }),
    ok('the newest mod opens when the browser forgot which one was open', async (p, t) => {
      await p.evaluate(() => localStorage.removeItem('orion-last')); await p.reload(); await p.locator('.node').first().waitFor(); assert.match(await p.locator('.proj').innerText(), /One decision/);
    }),
    ok('a backup that does not fit does not look like lost work', async (p, t) => {
      await p.evaluate(() => { const put = IDBObjectStore.prototype.put, now = Date.now; IDBObjectStore.prototype.put = function (...a) { if (this.name === 'snaps') throw new DOMException('full', 'QuotaExceededError'); return put.apply(this, a); }; Date.now = () => now() + 11 * 6e4; });
      await p.locator('[data-node="s:found"]').click(); await p.getByLabel('Title', { exact: true }).fill('Big mod'); await p.getByText('Autosaved, but there is no room').waitFor(); assert.match(JSON.stringify(await t.all('projects')), /Big mod/);
    }),
  ]);
  if (errors.length) { console.log('FAIL errors in the page', errors.join('\n')); process.exitCode = 1; } else passed++;
  console.log(passed, 'passed'); await b.close(); srv.closeAllConnections(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
