// The website version: offers updates and keeps the work. Run after node build.js: node tests/update.js [folder for screenshots]
const { chromium } = require('playwright'), assert = require('assert'), path = require('path'), fs = require('fs');
const shots = process.argv[2];
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 1500, height: 900 } }), errors = []; let passed = 0;
  const ok = async (n, f) => { try { await f(); passed++; } catch (e) { console.log('FAIL', n, '\n    ', e.message); process.exitCode = 1; } };
  await ok('the website offers an update and keeps the work', async () => {
    const root = path.join(__dirname, '..'), html = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), v1 = JSON.parse(fs.readFileSync(path.join(root, 'version.json'))).version, v2 = 'newversion01';
    assert.ok(html.includes(`content="${v1}"`), 'run node build.js first');
    let page = v1, info = v1;
    const srv = require('http').createServer((q, r) => { const j = q.url.includes('version.json'); r.setHeader('content-type', j ? 'application/json' : 'text/html'); r.setHeader('cache-control', 'max-age=600'); r.end(j ? JSON.stringify({ version: info }) : html.replace(v1, page)); });
    await new Promise(r => srv.listen(0, r));
    const q = await ctx.newPage(); q.setDefaultTimeout(5000); q.on('pageerror', e => errors.push(e.stack)); const b2 = n => q.getByRole('button', { name: n }), look = () => q.evaluate(() => dispatchEvent(new Event('focus')));
    await q.goto(`http://localhost:${srv.address().port}/`); await b2('Look at an example').click(); await b2('One decision').click(); await q.waitForFunction(() => /Autosaved/.test(document.querySelector('.status').textContent)); await b2('Examples').click(); await q.getByRole('tab', { name: 'Chains' }).click(); await b2('Two-part story').click(); await q.waitForFunction(() => /Two-part/.test(document.querySelector('.proj').textContent) && /Autosaved/.test(document.querySelector('.status').textContent)); await q.locator('[data-node="s:stranded"]').click();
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
  console.log(passed, 'passed'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
