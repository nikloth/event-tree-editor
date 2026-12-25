  /* ================= keeping the work safe =================
     A bin for deleted mods, which backups stay, what changed between them, one thing back from a backup, and a backup folder on disk. */
  const DAY = 864e5, BIN_DAYS = 30, amount = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

  /* ---- the bin ---- */
  // A mod in the bin keeps its place in the store with a date, so nothing is copied and its backups stay with it.
  async function setBin(id, on) {
    if (on && P && P.id === id) { await autosave(); await saving; if (saveBad || blocked) return toast('Your last changes could not be saved, so the mod was not moved.', true); await writeFolder(); }
    await new Promise((ok, no) => {
      const t = db.transaction('projects', 'readwrite'), s = t.objectStore('projects'), g = s.get(id);
      g.onsuccess = () => { const p = g.result; if (!p) return; if (on) p.binned = Date.now(); else delete p.binned; p.rev = (p.rev || 0) + 1; s.put(p); };
      t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error);
    });
    if (on && P && P.id === id) { clearTimeout(saveT); saveT = null; P = null; render(); }
  }
  async function wipe(id) {
    const sn = await snapsOf(id); await tx('snaps', 'readwrite', o => sn.forEach(s => o.delete(s.id)));
    await tx('handles', 'readwrite', o => { o.delete(id); o.delete('file:' + id); }); await tx('projects', 'readwrite', o => o.delete(id));
  }
  async function emptyOldBin() { for (const p of await getAll('projects')) if (p.binned && Date.now() - p.binned > BIN_DAYS * DAY) await wipe(p.id); }

  /* ---- which backups stay ---- */
  /* The newest `all`, then the last one of each day for 30 days, then the last one of each week for a year. Gives back the ones to delete. Newest first. */
  function tooMany(list, all, now = Date.now()) {
    const seen = new Set();
    return list.filter((s, i) => {
      if (i < all) return false;
      const age = now - s.time, d = new Date(s.time), day = Math.floor((s.time - d.getTimezoneOffset() * 6e4) / DAY), k = age < 30 * DAY ? 'd' + day : 'w' + Math.floor((day + 3) / 7);
      if (age > 365 * DAY || seen.has(k)) return true; seen.add(k); return false;
    });
  }

  /* ---- what changed ---- */
  const thingsOf = p => [
    { key: 'mod', kind: 'Mod details', name: p.manifest.name, val: () => JSON.stringify([p.manifest, p.folder]) + (p.preview || '') },
    ...p.events.map(e => ({ key: e.uid, ev: e, kind: 'Event', name: C.evTitle(e.data) || e.data.id, val: () => JSON.stringify(e.data) })),
    ...Parts.list(p).map(x => ({ key: x.uid, part: x, kind: Parts.KINDS[x.kind].label, name: Parts.title(x), val: () => JSON.stringify(x.data) + Object.entries(p.pics || {}).filter(([k]) => k.startsWith(x.uid + ':')).sort().join() })),
  ];
  function changesFrom(a, b) {
    const old = new Map(thingsOf(a).map(t => [t.key, t])), out = {}, add = (what, t) => { const k = (t.key === 'mod' ? 'mod' : t.ev ? 'event' : 'part'); (out[what] = out[what] || {})[k] = (out[what][k] || 0) + 1; };
    for (const t of thingsOf(b)) { const o = old.get(t.key); old.delete(t.key); if (!o) add('added', t); else if (o.val() !== t.val()) add('changed', t); }
    old.forEach(t => add('removed', t));
    return ['added', 'changed', 'removed'].filter(w => out[w]).map(w => { const { event: e, part: q, mod } = out[w], l = [e && amount(e, 'event'), q && amount(q, 'part'), mod && 'mod details'].filter(Boolean); return `${l.join(' and ')} ${w}`; }).join(', ');
  }

  /* ---- one thing back from a backup ---- */
  const panelKeys = n => (n.items || []).map(t => t.id);
  function insideDialog(s) {
    const body = h('div'), d = dialog('Inside this backup', h('div', null, h('p.hint', null, `${s.label}, ${when(s.time)}. Bring back what you need. Everything else in your mod stays as it is.`), body), [h('button', { onclick: () => { d.close(); backupsDialog(); } }, 'Back'), h('button', { onclick: () => d.close() }, 'Close')]);
    const back = async (name, fn, more = '') => { await snapshot('Before bringing back', false).catch(() => {}); edit(fn); draw(); body.querySelector('[role=status]').textContent = `“${name}” is back. Undo takes it away again.${more}`; };
    const story = t => t.ev?.data.chain ? ' It is a chapter of a longer story, so its numbers and links may differ from the chapters you have now. If Problems shows something, use this version of the other chapters too.' : '';
    const row = (t, state, act, label) => h('tr', null, h('td', null, h('b', null, t.name || 'No name'), h('div.hint', null, `${t.kind} · ${state}`)), h('td', { style: 'text-align:right' }, act && h('button', { 'aria-label': `${label}: ${t.name}`, onclick: act }, label)));
    const draw = () => {
      const now = new Map(thingsOf(P).map(t => [t.key, t])), miss = [], diff = []; let same = 0;
      for (const t of thingsOf(s.data)) {
        const o = now.get(t.key); if (o && o.val() === t.val()) { same++; continue; }
        if (!o) miss.push(row(t, 'Not in your mod now', () => back(t.name, () => bringBack(s.data, t), story(t)), 'Bring back')); else diff.push(row(t, 'Different now', () => back(t.name, () => bringBack(s.data, t), story(t)), 'Use this version'));
        if (o && t.part?.kind === 'interface') (t.part.data.panels || []).forEach((n, i) => {
          const cur = (o.part.data.panels || []).find(m => panelKeys(m).some(k => panelKeys(n).includes(k))), at = { kind: 'Panel', name: (n.items || []).find(x => x.text)?.text || `Panel ${i + 1}` };
          if (cur ? JSON.stringify(cur) === JSON.stringify(n) : (o.part.data.panels || []).some(m => JSON.stringify(m) === JSON.stringify(n))) return;
          (cur ? diff : miss).push(row(at, cur ? 'Different now' : 'Not in your mod now', () => back(at.name, () => bringPanel(s.data, t.part, n, i)), cur ? 'Use this version' : 'Bring back'));
        });
      }
      body.replaceChildren(h('p', { role: 'status', style: 'min-height:1.4em;margin:0 0 6px' }), ...[miss, diff].filter(l => l.length).map(l => h('table.tbl', null, l)), h('p.hint', null, miss.length + diff.length ? (same ? `${amount(same, 'other thing is', 'other things are')} the same in your mod.` : '') : 'Everything in this backup is the same in your mod now.'));
    };
    draw();
  }
  const withPics = (from, starts) => { const l = Object.entries(from.pics || {}).filter(([k]) => starts(k)); if (l.length) P.pics = { ...P.pics, ...Object.fromEntries(l) }; };
  function bringBack(from, t) {
    if (t.key === 'mod') { P.manifest = clone(from.manifest); P.folder = from.folder; P.preview = from.preview || null; return; }
    const putIn = (list, all, uid, x) => { const i = list.findIndex(y => y.uid === uid); if (i >= 0) list[i] = x; else list.splice(Math.min(list.length, all.findIndex(y => y.uid === uid)), 0, x); };
    if (t.ev) {
      const e = clone(t.ev), others = P.events.filter(x => x.uid !== e.uid).map(x => x.data.id); if (others.includes(e.data.id)) e.data.id = C.unique(e.data.id, others);
      // The chapters of a story share its title and number of chapters.
      const now = e.data.chain && P.events.find(x => x.uid !== e.uid && x.data.chain?.id === e.data.chain.id)?.data.chain;
      if (now) { e.data.chain = { ...clone(now), chapters: Math.max(now.chapters || 1, e.data.chain.chapters || 1) }; syncChain(e.data.chain); }
      putIn(P.events, from.events, e.uid, e); keepSentIds(); sel = { view: 'event', uid: e.uid, node: 'entry', choice: null }; dropMany(); return;
    }
    const x = clone(t.part), l = [...Parts.list(P)]; putIn(l, Parts.list(from), x.uid, x); P.parts = l;
    if (P.pics) P.pics = Object.fromEntries(Object.entries(P.pics).filter(([k]) => !k.startsWith(x.uid + ':'))); withPics(from, k => k.startsWith(x.uid + ':'));
    for (const w of Object.keys(x.data.win || {})) if (from.wins?.[w] && !P.wins?.[w]) P.wins = { ...P.wins, [w]: from.wins[w] };
    sel = { ...sel, view: 'part', part: x.uid };
  }
  function bringPanel(from, part, n, at) {
    const x = Parts.list(P).find(y => y.uid === part.uid), l = [...(x.data.panels || [])], i = l.findIndex(m => panelKeys(m).some(k => panelKeys(n).includes(k)));
    if (i >= 0) l[i] = clone(n); else l.splice(Math.min(l.length, at), 0, clone(n)); x.data.panels = l;
    withPics(from, k => panelKeys(n).some(id => k === Parts.picKey(x, 'box-' + id))); sel = { ...sel, view: 'part', part: x.uid };
  }

  /* ---- the backup folder on disk ---- */
  const canFolder = () => !!window.showDirectoryPicker && !!db;
  let folder = null, folderState = 'off', folderAt = 0, folderWhy = '', folderT = null, writing = Promise.resolve(); const toWrite = new Map(); // state: off, on, paused, bad
  async function startFolder() {
    if (!canFolder()) return; folder = await tx('handles', 'readonly', o => o.get('#folder')).catch(() => null) || null; if (!folder) return;
    folderState = await folder.queryPermission({ mode: 'readwrite' }).catch(() => '') === 'granted' ? 'on' : 'paused'; renderTop();
  }
  async function pickFolder() {
    let f; try { f = await showDirectoryPicker({ id: 'orion-backups', mode: 'readwrite' }); } catch (e) { if (e.name !== 'AbortError') toast('That folder cannot be used. Choose another one.', true); return false; }
    if (/^mods$/i.test(f.name)) { toast('ORION reads everything in its Mods folder. Choose another folder, such as one in Documents.', true); return false; }
    await tx('handles', 'readwrite', o => o.put(f, '#folder')); folder = f; return allToFolder();
  }
  async function resumeFolder() { try { if (await folder.requestPermission({ mode: 'readwrite' }) !== 'granted') return false; } catch { return false; } return allToFolder(); }
  async function allToFolder() {
    folderState = 'on'; if (P) await autosave(); for (const p of await getAll('projects')) if (!p.binned) toWrite.set(p.id, p);
    await writeFolder(); renderTop(); if (folderState === 'on') toast(`Your mods are now also kept in the folder “${folder.name}”.`); else toast(folderWhy, true); return folderState === 'on';
  }
  async function dropFolder() { await writeFolder(); await tx('handles', 'readwrite', o => o.delete('#folder')); folder = null; folderState = 'off'; toWrite.clear(); renderTop(); }
  function toFolder(p) { if (!folder || folderState === 'paused') return; toWrite.set(p.id, p); if (!folderT) folderT = setTimeout(writeFolder, 10e3); }
  function writeFolder() { clearTimeout(folderT); folderT = null; return writing = writing.then(doWrite); }
  const two = n => String(n).padStart(2, '0'), hourOf = t => { const d = new Date(t); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}h`; };
  async function doWrite() {
    if (!folder || folderState === 'paused') return; const was = folderState;
    for (const [id, p] of [...toWrite]) {
      try {
        const name = safeName(p.folder), dir = await folder.getDirectoryHandle(`${name}-${id.slice(-4)}`, { create: true }), text = projectText(p);
        const put = async n => { const w = await (await dir.getFileHandle(n, { create: true })).createWritable(); await w.write(text); await w.close(); };
        await put(name + '.orion-project.json'); await put(`${name}-${hourOf(Date.now())}.orion-project.json`);
        if (toWrite.get(id) === p) toWrite.delete(id); folderState = 'on'; folderAt = Date.now(); folderWhy = '';
        // Only files this tool named itself are ever thinned out.
        const mine = []; for await (const n of dir.keys()) { const m = n.match(/-(\d{4})-(\d\d)-(\d\d)-(\d\d)h\.orion-project\.json$/); if (m) mine.push({ n, time: +new Date(+m[1], m[2] - 1, +m[3], +m[4]) }); }
        for (const x of tooMany(mine.sort((a, b) => b.time - a.time), 40)) await dir.removeEntry(x.n).catch(() => {});
      } catch (e) {
        folderState = e.name === 'NotAllowedError' ? 'paused' : 'bad'; folderWhy = e.name === 'NotFoundError' ? `The backup folder “${folder.name}” is gone. Choose it again under Backups.` : `The backup folder “${folder.name}” could not be written to. ${e.message || ''}`; break;
      }
    }
    if (was !== folderState) renderTop(); else status(saveState, saveBad);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden && toWrite.size) writeFolder(); });
  function folderBox(again) {
    if (!canFolder()) return h('p.hint', null, 'This browser cannot keep a backup folder on your computer. Chrome and Edge can. Here, press Save file when you finish working.');
    const go = f => async () => { if (await f() !== false) again(); };
    return h('div.folderbox', null, h('b', null, 'Backup folder on your computer'),
      h('p.hint', null, { off: 'The backups below disappear if the data of this browser is cleared. Choose a folder once, and all your mods are kept there too. A folder in OneDrive or Dropbox also survives a broken computer.', on: `All your mods are kept in “${folder?.name}”, with older copies next to them.${folderAt ? ' Last written ' + ago(folderAt) + '.' : ''} To get one back, use Import and choose its file.`, paused: `The browser needs your permission again before it can write to “${folder?.name}”.`, bad: folderWhy }[folderState]),
      h('div.row', null, folderState === 'paused' ? h('button.primary', { onclick: go(resumeFolder) }, 'Turn on again') : null, h('button', { class: folderState === 'off' || folderState === 'bad' ? 'primary' : '', onclick: go(pickFolder) }, folder ? 'Choose another folder…' : 'Choose folder…'), folder ? h('button', { onclick: go(dropFolder) }, 'Stop using it') : null));
  }

  /* ---- a reminder when the work is only in the browser ---- */
  let riskFrom = 0; const RISK_AFTER = 20 * 6e4;
  const later = () => { try { return Number(localStorage.getItem('orion-later')) || 0; } catch { return 0; } };
  const atRisk = () => !!P && !!db && folderState !== 'on' && fileDirty && !!riskFrom && Date.now() - riskFrom > RISK_AFTER && Date.now() > later();
  const riskBar = () => !P ? null : folderState === 'paused' || folderState === 'bad' ? h('div.risk', null, h('span', null, folderState === 'paused' ? 'The backup folder is paused. The browser needs your permission again.' : folderWhy), h('button', { 'data-k': 'risk.go', onclick: folderState === 'paused' ? resumeFolder : backupsDialog }, folderState === 'paused' ? 'Turn on again' : 'Open Backups'))
    : atRisk() ? h('div.risk', null, h('span', null, fileAt ? 'Your newest changes are only in this browser.' : 'This mod is only in this browser. If its data is cleared, the mod is gone.'), canFolder() ? h('button', { 'data-k': 'risk.go', onclick: pickFolder }, 'Choose a backup folder…') : null, h('button', { 'data-k': 'risk.save', onclick: () => saveFile(false).then(renderTop) }, 'Save file'), h('button', { 'data-k': 'risk.later', onclick: () => { try { localStorage.setItem('orion-later', Date.now() + DAY); } catch {} renderTop(); } }, 'Not today')) : null;
  setInterval(() => { if (atRisk() && !document.querySelector('.risk') && !document.querySelector('dialog')) renderTop(); }, 30e3);
