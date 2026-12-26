/* App: storage, editing and drawing. */
(() => {
  const C = Core, { has, isObj, clone } = C;
  const $ = s => document.querySelector(s);
  function h(tag, props, ...kids) {
    const [t, ...cls] = tag.split('.'), el = document.createElement(t || 'div');
    if (cls.length) el.className = cls.join(' ');
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) el[k] = v;
      else if (k === 'class') el.className += ' ' + v;
      else if (k === 'style') el.style.cssText = v;
      else if (['value', 'checked', 'disabled'].includes(k)) continue;
      else el.setAttribute(k, v);
    }
    el.append(...kids.flat(9).filter(x => x != null && x !== false));
    for (const k of ['value', 'checked', 'disabled']) if (props && props[k] != null) el[k] = props[k];
    return el;
  }
  let toastT;
  function toast(msg, bad, back) {
    const t = $('#toast'); t.replaceChildren(msg); t.className = bad ? 'bad' : ''; clearTimeout(toastT);
    if (back) t.append(' ', h('button', { 'aria-label': 'Undo this', onclick: () => { t.replaceChildren(); travel(undo, redo); } }, 'Undo'));
    toastT = setTimeout(() => t.replaceChildren(), back ? 9000 : bad ? 7000 : 3500);
  }
  const when = t => new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  const clock = t => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  /* ================= storage ================= */
  let db = null;
  const openDb = () => new Promise((ok, no) => {
    const r = indexedDB.open('orion-event-manager', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('projects', { keyPath: 'id' });
      r.result.createObjectStore('snaps', { keyPath: 'id' }).createIndex('project', 'project');
      r.result.createObjectStore('handles');
    };
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  const tx = (store, mode, fn) => new Promise((ok, no) => {
    if (!db) return no(new Error('no browser storage'));
    const t = db.transaction(store, mode), r = fn(t.objectStore(store));
    t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error);
  });
  const getAll = s => tx(s, 'readonly', o => o.getAll());
  const snapsOf = id => tx('snaps', 'readonly', o => o.index('project').getAll(id)).then(a => a.sort((x, y) => y.time - x.time));

  let P = null;              // open project
  let sel = { view: 'event', uid: null, node: 'entry', choice: null };
  let tab = 'edit', zoom = 1, play = null, lit = null, problems = [];
  let undo = [], redo = [], lastKey = null, lastAt = 0;
  let saveT = null, saveState = '', saveBad = false, fileAt = 0, fileDirty = true, lastSnap = 0, blocked = false;

  /* Several boxes of the event sel.uid, by their data-node, or several events. Empty when only one thing is selected. */
  let many = new Set(), manyEv = new Set(), picking = false, clip = null, anchor = null;
  const dropMany = () => { many = new Set(); manyEv = new Set(); };
  const validate = p => [...C.validate(p), ...Parts.validate(p)];
  const curEv = () => P && P.events.find(e => e.uid === sel.uid);
  const freeze = () => { const { preview, pics, extra, wins, seen, ...rest } = P; return { json: JSON.stringify(rest), preview, pics, extra, wins, sel: { ...sel } }; };

  /* Every change goes through here. key groups typing into one undo step. */
  function edit(fn, { key = null, light = false } = {}) {
    const now = Date.now();
    if (!(key && key === lastKey && now - lastAt < 1500)) { undo.push(freeze()); if (undo.length > 200) undo.shift(); }
    lastKey = key; lastAt = now; redo = [];
    fn(); changed(); lookChanged(); light ? renderLight() : render();
  }
  function changed() {
    $('#toast button')?.remove(); // it would undo this change, not the one it was made for
    P.updated = Date.now(); fileDirty = true; riskFrom = riskFrom || Date.now();
    if (play) play = null; lit = null;
    unsavedAt = unsavedAt || Date.now(); clearTimeout(saveT); saveT = setTimeout(autosave, Math.max(0, Math.min(400, unsavedAt + 2000 - Date.now()))); // also while you keep typing
    status('Saving…');
  }
  function travel(from, to) {
    if (!from.length) return;
    to.push(freeze()); const s = from.pop(), rev = P.rev, seen = s.seen || P.seen; if (s.seen) to[to.length - 1].seen = P.seen;
    P = { ...JSON.parse(s.json), preview: s.preview, ...(s.pics ? { pics: s.pics } : {}), ...(s.extra ? { extra: s.extra } : {}), ...(s.wins ? { wins: s.wins } : {}), ...(seen ? { seen } : {}), rev, sent: P.sent }; keepSentIds(); sel = s.sel; lastKey = null; dropMany(); changed(); render();
  }
  function status(t, bad) { saveState = t; saveBad = !!bad; const e = $('#top .status'); if (e) { e.textContent = statusText(); e.classList.toggle('bad', saveBad); } }
  const ago = t => new Date(t).toDateString() === new Date().toDateString() ? clock(t) : when(t);
  const statusText = () => saveState + (P && !saveBad ? (fileAt ? (fileDirty ? ` · file from ${ago(fileAt)}, newer changes not in it` : ` · file saved ${ago(fileAt)}`) : folderState === 'on' ? '' : ' · no project file yet') + (folderState === 'on' ? ' · backup folder on' : '') : '');

  let saving = Promise.resolve();
  let unsavedAt = 0;
  function autosave() { clearTimeout(saveT); saveT = null; unsavedAt = 0; return saving = saving.then(doSave); }
  async function doSave() {
    if (!P || blocked) return;
    const p = P, base = p.rev || 0, copy = clone(p); copy.rev = base + 1;
    let clash = false;
    try {
      await new Promise((ok, no) => {
        if (!db) return no(new Error('This browser gives no storage. Use Save file.'));
        const t = db.transaction('projects', 'readwrite'), s = t.objectStore('projects'), g = s.get(p.id);
        g.onsuccess = () => { if (g.result && (g.result.rev || 0) !== base) clash = true; else s.put(copy); };
        t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error);
      });
      if (clash) {
        blocked = true; status('Not saved: open in another tab', true);
        const a = await ask('This project was changed in another tab', 'Which version do you want to keep? The other one goes to Backups.', [['Use this tab', 'mine', 1], ['Load the other', 'theirs']]);
        const other = await tx('projects', 'readonly', o => o.get(p.id));
        blocked = false;
        if (a === 'mine' && other) { await putSnap(other, 'Version from the other tab', false); P.rev = other.rev || 0; return doSave(); }
        if (a === 'theirs' && other) { await putSnap(P, 'Version from this tab', false); return openProject(other, true); }
        if (!other) { P.rev = 0; return doSave(); }
        blocked = true; return status('Not saved: open in another tab. Reload this page.', true);
      }
      p.rev = base + 1;
      if (P && P.id === p.id && P !== p) P.rev = p.rev;
      if (P && P.id === p.id && !saveT) status('Autosaved ' + clock(Date.now()));
      toFolder(P && P.id === p.id ? P : p);
      // The work itself is saved here. A backup that does not fit must not look like lost work.
      if (Date.now() - lastSnap > 10 * 60e3) await snapshot('Automatic', true).catch(() => status('Autosaved, but there is no room for a backup. Use Save file.', true));
    } catch (e) { status('Not saved in browser. Use Save file. ' + (e?.message || ''), true); }
  }
  async function putSnap(p, label, auto) {
    const { rev, binned, ...data } = clone(p);
    await tx('snaps', 'readwrite', o => o.put({ id: C.uid(), project: p.id, time: Date.now(), label, auto, data }));
  }
  async function snapshot(label, auto) {
    if (!db || !P) return false;
    P.seen = seenNow(P); const list = await snapsOf(P.id);
    lastSnap = Date.now();
    const body = p => JSON.stringify({ ...p, rev: 0, updated: 0, seen: 0 });
    if (auto && list[0] && body(list[0].data) === body(P)) return false;
    await putSnap(P, label, auto);
    const old = tooMany(list.filter(s => s.auto), 39);
    if (old.length) await tx('snaps', 'readwrite', o => old.forEach(s => o.delete(s.id)));
    return true;
  }
  addEventListener('pagehide', () => { if (saveT) autosave(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && saveT) autosave(); });
  addEventListener('beforeunload', e => { if (saveT || saveBad) { if (saveT) autosave(); e.preventDefault(); } });

  /* ---- project file on disk ---- */
  // This and the database name keep the tool's first name: changing them would lose people's saved mods.
  const FORMAT = 'orion-event-manager';
  const projectText = p => { const { rev, binned, ...d } = p; return JSON.stringify({ format: FORMAT, formatVersion: 1, saved: new Date().toISOString(), project: { ...d, seen: seenNow(p) } }, null, 2); };
  const safeName = s => (s || 'mod').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '') || 'mod';
  function download(name, blob) {
    const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60e3);
  }
  async function saveFile(asNew) {
    if (!P) return;
    const p = P, name = safeName(p.folder) + '.orion-project.json'; p.seen = seenNow(p); // what teammates get
    let did = false;
    if (window.showSaveFilePicker) {
      try {
        let hnd = asNew ? null : await tx('handles', 'readonly', o => o.get(p.id)).catch(() => null);
        if (hnd && (await hnd.queryPermission({ mode: 'readwrite' })) !== 'granted' && (await hnd.requestPermission({ mode: 'readwrite' })) !== 'granted') hnd = null;
        if (!hnd) hnd = await showSaveFilePicker({ suggestedName: name, types: [{ description: 'ORION project', accept: { 'application/json': ['.json'] } }] });
        const stamp = p.updated, w = await hnd.createWritable(); await w.write(projectText(p)); await w.close();
        await tx('handles', 'readwrite', o => o.put(hnd, p.id)).catch(() => {});
        did = true; fileDirty = P.updated !== stamp; toast('Saved to ' + hnd.name);
      } catch (e) {
        if (e.name === 'AbortError') return;
        if (!asNew) await tx('handles', 'readwrite', o => o.delete(p.id)).catch(() => {});
      }
    }
    if (!did) { download(name, new Blob([projectText(p)], { type: 'application/json' })); fileDirty = false; toast('Project file sent to your downloads'); }
    fileAt = Date.now(); riskFrom = fileDirty ? fileAt : 0; if (P === p) renderTour();
    if (db) await tx('handles', 'readwrite', o => o.put({ at: fileAt, stamp: fileDirty ? 0 : p.updated }, 'file:' + p.id)).catch(() => {});
    await autosave(); await snapshot('Saved', false).catch(() => {});
    status(saveState, saveBad);
  }

  /* ================= dialogs ================= */
  function dialog(title, body, foot = []) {
    const d = h('dialog', { onclose: () => d.remove() }, h('h2', null, title), body, h('div.foot', null, foot));
    const close = d.close.bind(d); d.close = () => { close(); d.remove(); }; // gone at once, also when another window opens next
    document.body.append(d); d.showModal(); return d;
  }
  const ask = (title, text, btns) => new Promise(ok => {
    let r = null;
    const d = dialog(title, h('p', null, text), btns.map(([l, v, pri]) => h('button', { class: pri ? 'primary' : '', onclick: () => { r = v; d.close(); } }, l)));
    d.onclose = () => { d.remove(); ok(r); };
  });

  // A random code in the ids is the modder's choice. The last choice is remembered for the next mod.
  const wantsCode = () => { try { return localStorage.getItem('orion-code') === '1'; } catch { return false; } };
  const idStart = () => { try { return localStorage.getItem('orion-key') || 'mod'; } catch { return 'mod'; } };
  const cutTo = (x, n) => x.slice(0, n).replace(/_+$/, '');
  /* Both names are kept short enough to leave room for the event's title. */
  const idName = (kind, author, mod) => { const a = C.slug(author, 'modder'), m = C.slug(mod, 'my_mod'); return kind === 'both' ? cutTo(a, 20) + '_' + cutTo(m, 24) : cutTo(kind === 'mod' ? m : a, 40); };
  /* What the ids start with: the author, the mod or both. `author` and `mod` are functions, so the key follows what is typed. `now` is the mod's current key with a code, which is kept. */
  function idChoice(author, mod, name, coded, now) {
    const four = now ? now.slice(-4) : C.withCode('x').slice(2);
    const eg = h('p.hint'), code = h('input', { type: 'checkbox', checked: coded, onchange: () => draw() });
    const sel1 = h('select', { 'aria-label': 'Ids start with', onchange: () => draw() }, [['mod', 'Mod name'], ['both', 'Author and mod name'], ['author', 'Author name']].map(([v, l]) => h('option', { value: v }, l))); sel1.value = name;
    const base = () => idName(sel1.value, author(), mod());
    const make = () => base() + (code.checked ? '_' + four : '');
    const draw = () => {
      eg.replaceChildren('Key: ', h('code', { style: 'overflow-wrap:anywhere' }, make()));
    };
    draw();
    return { draw, make,
      remember: () => { try { localStorage.setItem('orion-code', code.checked ? '1' : '0'); localStorage.setItem('orion-key', sel1.value); } catch {} },
      el: h('div', null, h('div.lbl', null, 'Ids start with'), h('div', { style: 'margin-bottom:12px' }, sel1),
        h('label.opt', null, code, h('span', null, 'Add a random code to the ids', h('small', null, 'Optional. Keeps your ids apart from other mods.'))), eg) };
  }
  function newProject(kind) {
    const name = h('input', { placeholder: 'Voices from the Rim' }), author = h('input', { placeholder: 'Your name', value: localStorage.getItem('orion-author') || '' });
    const ids = idChoice(() => author.value, () => name.value, idStart(), wantsCode());
    const radio = v => h('input', { type: 'radio', name: 'mode', value: v, checked: v === (firstTime() ? 'guided' : mode) }), gu = radio('guided'), sa = radio('sandbox');
    const opt = (x, t, sub) => h('label.opt', null, x, h('span', null, t, h('small', null, sub)));
    const first = h('select', { 'aria-label': 'Start with' }, [['event', 'An event'], ['empire', 'An empire'], ['tech', 'A technology'], ['crisis', 'A crisis'], ['interface', 'Interface'], ['', 'Empty']].map(([v, l]) => h('option', { value: v }, l))); if (typeof kind === 'string') first.value = kind;
    const go = () => {
      const start = first.value; setMode(gu.checked ? 'guided' : 'sandbox');
      const n = name.value.trim() || 'My mod', a = author.value.trim() || 'Your name';
      try { localStorage.setItem('orion-author', author.value.trim()); } catch {}
      ids.remember();
      const pre = ids.make(), folder = C.slug(n, 'my_mod').replace(/_/g, '-');
      const p = blankProject(n, a, pre, folder);
      d.close(); openProject(p, false).then(() => start === 'event' ? newEvent() : start && newPart(start, true));
    };
    const d = dialog('New mod', h('div', null, h('label.f', null, h('span', null, 'Mod name'), name),
      h('label.f', null, h('span', null, 'Author'), author),
      lab('Start with', first, h('p.hint', null, 'You can add the others later.')),
      h('div', { role: 'radiogroup', 'aria-label': 'How to start', style: 'margin-bottom:12px' }, opt(gu, 'Guided', 'Shows you what to do next, for whatever you make.'), opt(sa, 'Sandbox', 'Start right away with the whole tool.'), h('p.hint', null, 'You can switch at the top at any time.')),
      h('details.more', { open: wantsCode() || idStart() !== 'mod' ? '' : null }, h('summary', null, 'Ids, for advanced modders'), h('p.hint', { style: 'margin:0 0 10px' }, 'The game tells mods apart by these. The suggestion works, so you can leave this as it is.'), ids.el)),
      [h('button', { onclick: () => d.close() }, 'Cancel'), h('button.primary', { onclick: go }, 'Create mod')]);
    name.oninput = author.oninput = ids.draw;
    d.onkeydown = e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') go(); };
  }
  const blankProject = (n, a, pre, folder) => ({
    id: C.uid(), prefix: pre, folder, preview: null, updated: Date.now(), events: [], percent: true,
    manifest: { id: `com.${pre.replace(/_/g, '-')}.${folder}`, name: n, author: a, description: '', version: '1.0.0', gameVersion: '>=0.3.0 <0.4.0', modApiVersion: '^1.0.0', contentPath: 'content', dependencies: [] },
  });

  /* The id of a new event follows its title. It stops at the first real export, because saved games then use the id. */
  const idFollows = e => !!e.auto && !has(P.sent || {}, e.uid);
  // Undo or a backup can reach back to before the export. An id that players may already have stays.
  const keepSentIds = () => P.events.forEach(e => { if (e.auto && has(P.sent || {}, e.uid)) e.data.id = P.sent[e.uid]; });
  function followTitle(e) {
    const t = C.slug(C.evTitle(e.data), ''); if (!idFollows(e) || !t || !e.data.steps[e.data.start]?.title) return;
    const id = C.unique(C.slug(C.prefixed(t, P.prefix), 'event'), P.events.filter(x => x !== e).map(x => x.data.id));
    if (id !== e.data.id) edit(() => { e.data.id = id; }, { key: lastKey });
  }
  /* Events made before ids followed titles: only those still called "new event", in a mod that was never exported. */
  async function adoptNewEvents(p) {
    const left = p.events.filter(e => e.auto === undefined && C.hasCode(p, e.data.id) && /_[a-z0-9]{4}_new_event(_\d+)?$/.test(e.data.id));
    if (!left.length || p.sent || !db || (await snapsOf(p.id)).some(s => /^Export /.test(s.label))) return;
    left.forEach(e => { e.auto = true; });
  }
  async function openProject(p, stored) {
    if (saveT) await autosave();
    if (stored) await adoptNewEvents(p).catch(() => {});
    if (p.pics) p.pics = Object.fromEntries(Object.entries(p.pics).filter(([k]) => Parts.list(p).some(x => k.startsWith(x.uid + ':')))); // pictures of deleted parts
    const back = !!p.binned, onDisk = stored && db ? await tx('handles', 'readonly', o => o.get('file:' + p.id)).catch(() => null) : null; delete p.binned;
    if (toWrite.size) writeFolder();
    P = p; if (!stored) P.rev = 0;
    undo = []; redo = []; lastKey = null; play = lit = null; dropMany(); picking = false; $('#find').value = ''; fileAt = onDisk?.at || 0; fileDirty = !onDisk || onDisk.stamp !== P.updated; riskFrom = !fileDirty || !stored ? 0 : P.events.length + Parts.list(P).length > 2 ? 1 : Date.now(); tab = 'edit'; zoom = 1; blocked = false;
    const f = P.events[0], x0 = Parts.list(P)[0]; sel = !f && x0 ? { view: 'part', part: x0.uid, uid: null, node: null, choice: null } : f ? { view: 'event', uid: f.uid, node: 'entry', choice: null } : { view: 'mod', uid: null, node: null, choice: null };
    try { localStorage.setItem('orion-last', P.id); } catch {}
    status(stored ? 'Autosave on' : 'Saving…');
    render(); fit();
    if (!stored) { lastSnap = Date.now(); await autosave(); } else { if (back) await autosave(); await snapshot('When opened', true).catch(() => {}); if (P === p) P.events.forEach(followTitle); }
  }
  let exKind = 'Events', exTab = 'Basics'; // stay while the page is open
  function examplesDialog() {
    // First what the example makes, then for events what it shows.
    const kinds = ['Events', 'Empires', 'Technologies', 'Crises', 'Interface'], groups = ['Basics', 'Ways to start', 'Chains', 'Science ships'], top = h('div.extabs', { role: 'tablist', 'aria-label': 'What the examples make' }), sub = h('div.extabs.sub', { role: 'tablist', 'aria-label': 'Kinds of events' }), list = h('div.exlist', { role: 'tabpanel', id: 'exlist' });
    const tabs = (bar, all, now, pickTab) => bar.replaceChildren(...all.map((x, i) => h('button', { role: 'tab', 'aria-selected': String(x === now), 'aria-controls': 'exlist', tabindex: x === now ? 0 : -1, class: x === now ? 'on' : '', onclick: () => pickTab(x),
      onkeydown: e => { const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: all.length - 1 }[e.key]; if (to === undefined) return; e.preventDefault(); pickTab(all[(to + all.length) % all.length]); } }, x)));
    const show = focus => {
      const ev = exKind === 'Events'; list.setAttribute('aria-label', ev ? exTab : exKind); sub.hidden = !ev;
      tabs(top, kinds, exKind, x => { exKind = x; show(top); }); tabs(sub, groups, exTab, x => { exTab = x; show(sub); });
      list.replaceChildren(...Examples.filter(x => (x.kind || 'Events') === exKind && (!ev || x.group === exTab)).map(x => h('button.pick', { onclick: () => { d.close(); openExample(x); } }, h('b', null, x.name), h('small', null, x.about), h('small', null, 'Shows: ' + x.shows))));
      if (focus) focus.querySelector('.on').focus();
    };
    const d = dialog('Examples', h('div', null, h('p', null, 'Finished mods to open, play and change. Each opens as its own mod, so your work stays as it is.'), top, sub, list),
    [h('button', { onclick: () => d.close() }, 'Close')]);
    show();
  }
  /* What is in a mod, such as "2 events, 1 empire". */
  function contents(p) {
    const n = {}, many = { event: 'events', empire: 'empires', 'ruler trait': 'ruler traits', 'governor trait': 'governor traits', 'planet building': 'planet buildings', technology: 'technologies', crisis: 'crises', invader: 'invaders', interface: 'interfaces' };
    if (p.events.length) n.event = p.events.length; Parts.list(p).forEach(x => { const l = Parts.KINDS[x.kind].label.toLowerCase(); n[l] = (n[l] || 0) + 1; });
    return Object.entries(n).map(([k, i]) => k === 'interface' ? 'interface' : `${i} ${i === 1 ? k : many[k]}`).join(', ') || 'Empty';
  }
  async function openExample(x) {
    await writeFolder();
    const p = blankProject('Example: ' + x.name, 'Orion\'s Community Toolbelt', 'example', 'example-' + x.key);
    p.id = 'example-' + x.key; p.manifest.description = x.about; p.events = x.events.map(e => ({ uid: C.uid(), data: clone(e) }));
    const own = idName('mod', '', p.manifest.name); C.applyUniqueIds(p, C.planPrefix(p, wantsCode() ? C.withCode(own) : own)); // the same rule as for a new mod
    x.build?.(p);
    if (saveT) await autosave(); await saving;
    const old = db && await tx('projects', 'readonly', o => o.get(p.id)).catch(() => null);
    if (old?.binned) { await putSnap(old, 'Before starting again', false); p.rev = old.rev; await openProject(p, true); return changed(); }
    if (old) {
      const a = await ask('You have opened this example before', 'Go on with your version, or start again from the original? Your version goes to Backups.', [['Cancel', null], ['Start again', 'new'], ['Open my version', 'old', 1]]);
      if (!a) return;
      if (a === 'old') return openProject(old, true);
      await putSnap(old, 'Before starting again', false); p.rev = old.rev; await openProject(p, true); return changed();
    }
    return openProject(p, false);
  }
  async function projectsDialog() {
    if (saveT) await autosave();
    const every = db ? (await getAll('projects')).sort((a, b) => b.updated - a.updated) : [], list = every.filter(p => !p.binned), bin = every.filter(p => p.binned).sort((a, b) => b.binned - a.binned);
    const again = fn => async () => { await fn(); d.close(); projectsDialog(); };
    const d = dialog('Your mods', h('div', null,
      list.length ? h('table.tbl', null, list.map(p => h('tr', null,
        h('td', null, h('b', null, p.manifest.name || p.folder), h('div.hint', null, `${contents(p)} · ${when(p.updated)}`)),
        h('td', { style: 'text-align:right' }, P && P.id === p.id ? h('span.hint', null, 'Open now ') : h('button', { onclick: () => { d.close(); openProject(p, true); } }, 'Open'), ' ',
          h('button.danger', { 'aria-label': `Delete ${p.manifest.name || p.folder}`, onclick: again(() => setBin(p.id, true)) }, 'Delete')))))
        : h('p', null, bin.length ? 'All your mods are in the bin.' : 'No mods in this browser yet.'),
      bin.length ? [h('h2.sec', null, 'Bin'), h('p.hint', null, `Deleted mods stay here for ${BIN_DAYS} days with their backups.`), h('table.tbl', null, bin.map(p => h('tr', null,
        h('td', null, h('b', null, p.manifest.name || p.folder), h('div.hint', null, `${contents(p)} · ${amount(Math.max(1, Math.ceil(BIN_DAYS - (Date.now() - p.binned) / DAY)), 'day')} left`)),
        h('td', { style: 'text-align:right' }, h('button', { 'aria-label': `Put back ${p.manifest.name || p.folder}`, onclick: again(() => setBin(p.id, false)) }, 'Put back'), ' ',
          h('button.danger', { 'aria-label': `Delete for good: ${p.manifest.name || p.folder}`, onclick: again(async () => { if (await ask(`Delete "${p.manifest.name}" for good?`, 'The mod and all its backups leave this browser. Files on your computer stay.', [['Cancel', 0], ['Delete for good', 1, 1]]) === 1) await wipe(p.id); }) }, 'Delete for good')))))] : null),
    [h('button', { onclick: () => d.close() }, 'Close'), h('button', { onclick: () => { d.close(); pickFiles(); } }, 'Open or import file…'), h('button.primary', { onclick: () => { d.close(); newProject(); } }, 'New mod')]);
  }
  async function backupsDialog() {
    if (!db) return toast('This browser gives no storage, so there are no backups. Use Save file.', true);
    await autosave();
    const list = await snapsOf(P.id), label = h('input', { placeholder: 'Name, for example: before rewrite' });
    const d = dialog('Backups', h('div', null, folderBox(() => { d.close(); backupsDialog(); }),
      h('div.row.nw', { style: 'margin-bottom:12px' }, label, h('button.primary', { onclick: async () => { await snapshot(label.value.trim() || 'Backup', false); d.close(); backupsDialog(); } }, 'Back up now')),
      h('p.hint', null, 'Backups are made by themselves when you open a mod, before an update, every 10 minutes while you work, on every save and on export. Older ones are thinned out to one a day, then one a week. Those you make yourself stay.'),
      h('table.tbl', null, list.map((s, i) => h('tr', null,
        h('td', null, h('b', null, s.label), h('div.hint', null, `${when(s.time)} · ${contents(s.data)}`), h('div.hint', null, list[i + 1] ? (changesFrom(list[i + 1].data, s.data) || 'Nothing new') + ' since the one before' : 'The oldest one')),
        h('td.acts', null,
          h('button', { onclick: async () => { d.close(); await snapshot('Before restore', false); edit(() => { const rev = P.rev; P = { ...clone(s.data), rev, sent: P.sent, seen: P.seen }; keepSentIds(); if (!curEv()) selectFirst(); }); toast('Backup restored.', false, true); } }, 'Restore'), ' ',
          h('button', { onclick: () => { d.close(); insideDialog(s); } }, 'Look inside'), ' ',
          h('button', { onclick: () => download(`${safeName(P.folder)}-${new Date(s.time).toISOString().slice(0, 16).replace(/[:T]/g, '-')}.orion-project.json`, new Blob([projectText(s.data)])) }, 'Download'), ' ',
          h('button.x', { title: 'Delete backup', 'aria-label': 'Delete backup', onclick: async () => { await tx('snaps', 'readwrite', o => o.delete(s.id)); d.close(); backupsDialog(); } }, '✕')))))),
    [h('button', { onclick: () => d.close() }, 'Close')]);
  }
  const testable = () => P.events.length || Parts.of(P, 'tech').length || Parts.of(P, 'crisis').length; // for the rest it would be the same as the real one
  /* What is at the top of the ZIP: the folder of the mod, or its files, for those who unpack into a folder of its own. */
  const flat = () => { try { return localStorage.getItem('orion-zip') === 'flat'; } catch { return false; } };
  async function exportDialog() {
    await sketchLoad;
    problems = validate(P);
    const errs = problems.filter(p => p.lvl === 'error'), warns = problems.filter(p => p.lvl === 'warn');
    const mk = async test => {
      // Broken or equal names would make files that overwrite each other or land elsewhere.
      const ids = P.events.map(e => e.data.id);
      if (!/^[\w-]+$/.test(P.folder) || !/^[\w-]+(\/[\w-]+)*$/.test(P.manifest.contentPath || '') || ids.some(i => !/^[\w-]+$/.test(i || '')) || new Set(ids).size < ids.length)
        return toast('Fix the event ids and the mod folder first: each event becomes a file with that name.', true);
      const root = `${P.folder}/${P.manifest.contentPath}/`, partFiles = Parts.files(P, test).map(([n, d]) => ({ name: root + n, data: typeof d === 'string' ? new TextEncoder().encode(d) : d }));
      if (new Set(partFiles.map(f => f.name.toLowerCase())).size < partFiles.length || partFiles.some(f => /(^|\/)\.\.?(\/|$)|[\\:*?"<>|]/.test(f.name) || /\/\//.test(f.name))) return toast('Fix the problems first: two parts would get the same file, or a name cannot be a file name.', true);
      const harm = partFiles.map(f => [f.name.slice(root.length), C.badFile(f.name.slice(root.length), f.data)]).filter(f => f[1]); if (harm.length) return dialogClose('Not exported', ['These files do not belong in a mod for ORION. Remove them first, under Mod details or where you added them.', ...harm.map(([n, why]) => `${n}: ${why}`)]);
      download(`${P.folder}${test ? '-TEST' : ''}-${safeName(P.manifest.version)}.zip`, C.zip([...C.modFiles(P, test), ...partFiles].map(f => flat() ? { ...f, name: f.name.slice(P.folder.length + 1) } : f)));
      tour().exported = 1; keepTour(); renderTour();
      if (!test) { P.sent = { ...P.sent, ...Object.fromEntries(P.events.map(e => [e.uid, e.data.id])) }; changed(); render(); } // from here on their ids stay as they are
      await snapshot(test ? 'Test export' : 'Export ' + P.manifest.version, false).catch(() => {});
      toast('ZIP sent to your downloads');
    };
    const paths = [['Windows', '%LOCALAPPDATA%\\Crayon\\ORION\\Mods'], ['macOS', '~/Library/Application Support/Crayon/ORION/Mods'], ['Linux', '~/.local/share/Crayon/ORION/Mods']];
    const d = dialog('Export to ORION', h('div', null,
      h('div.modline', null, h('div.grow', null, h('b', null, P.manifest.name || P.folder), h('small', null, `Version ${P.manifest.version || '?'}${modGaps().includes('author') ? '' : ` by ${P.manifest.author}`}${modGaps().length ? `. No ${modGaps().join(' or ')} yet.` : ''}`)), h('button', { onclick: () => { d.close(); openMod(); } }, 'Change mod details')),
      Parts.of(P, 'interface').some(x => !Parts.interfaceFiles(P, x.data).length) ? h('div.inl.warn', null, 'Your interface changes nothing yet. Choose a look, a color or a text first, or it looks like the mod does not work.') : null,
      errs.length ? h('div.inl', null, `${errs.length} problem${errs.length > 1 ? 's' : ''} to fix. One mistake can stop all enabled mods from loading.`)
        : h('p', null, warns.length ? `Ready to export, with ${warns.length} thing${warns.length > 1 ? 's' : ''} to check.` : 'No problems found. Ready to export.'),
      problems.filter(p => p.lvl !== 'info').slice(0, 8).map(p => probBtn(p, () => d.close())),
      h('div.row', { style: 'margin:16px 0' },
        h('button.primary', { onclick: () => mk(false) }, errs.length ? 'Export ZIP anyway' : 'Export ZIP'),
        testable() ? h('button', { onclick: () => mk(true) }, 'Export test version') : null),
      !testable() ? null : h('p.hint', null, 'In the test version you see your work sooner.' + (P.events.length ? ' Events start as early as they can in a new campaign. Wait steps and other conditions stay.' : '') + (Parts.of(P, 'tech').length ? ' Technologies are cheap and come first.' : '') + (Parts.of(P, 'crisis').length ? ' An extra event starts your crisis as soon as the game allows it.' : '') + ' Do not publish it.'),
      h('h3', null, 'Put it in the game'),
      h('div.lbl', { id: 'ziptop' }, 'What the ZIP has inside'),
      h('div.seg', { role: 'group', 'aria-labelledby': 'ziptop', style: 'margin-bottom:8px' }, [['folder', 'The mod folder'], ['flat', 'Only its files']].map(([v, l]) => { const on = flat() === (v === 'flat'); return h('button', { 'data-k': 'zip.' + v, class: on ? 'on' : '', 'aria-pressed': String(on), onclick: () => { try { localStorage.setItem('orion-zip', v); } catch {} d.close(); exportDialog().then(() => $('dialog [data-k="zip.' + v + '"]')?.focus()); } }, l); })),
      flat() ? h('p', null, `Unpack the ZIP into a folder of its own, so that you get Mods/${P.folder}/orion.mod.json. `, h('b', null, 'Many computers make that folder for you.'))
        : h('p', null, `Unpack the ZIP in your Mods folder, so that you get Mods/${P.folder}/orion.mod.json. `, h('b', null, 'If your computer made an extra folder around it, move the inner one out, or choose “Only its files” above.')), h('p', null, 'Open MODS in ORION and enable the mod. ' + (Parts.of(P, 'interface').length ? 'Close the MODS page to see your changes to the interface. ' : '') + (P.events.length || Parts.list(P).some(x => x.kind !== 'interface') ? 'Start a new campaign for the rest. ' : '') + 'If something is wrong, a message stands under the description of the mod.'),
      paths.map(([os, p]) => h('div.line', null, h('span', { style: 'width:70px' }, os), h('code.grow', null, p), h('button', { onclick: () => copy(p) }, 'Copy')))),
    [h('button', { onclick: () => d.close() }, 'Close')]);
  }
  const copy = t => (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('Copied'), () => toast('Could not copy. Select the text and copy it by hand.', true));

  /* ================= import ================= */
  function pickFiles(folder, mix) {
    const i = h('input', { type: 'file', multiple: mix ? null : '' }); if (folder) i.webkitdirectory = true; else i.accept = '.json,.zip';
    i.onchange = async () => importFiles(await Promise.all([...i.files].map(async f => ({ name: f.webkitRelativePath || f.name, data: new Uint8Array(await f.arrayBuffer()) }))), mix);
    i.click();
  }
  async function importFiles(files, mix) {
    const bad = [], blocked = [], evs = [], parts = [], extra = {}; let manifest = null, root = '', png = null, proj = null, other = 0, kept = 0; const manifest0 = f => { try { return f && C.parseLoose(new TextDecoder().decode(f.data)); } catch { return null; } };
    try {
      let all = [];
      for (const f of files) all.push(...(/\.zip$/i.test(f.name) ? await C.unzip(f.data.buffer) : [f]));
      all = all.filter(f => !/(^|\/)(__MACOSX|\.(?!\.)[^/]*|Thumbs\.db|desktop\.ini)(\/|$)/.test(f.name));
      const mans = all.filter(f => /(^|\/)orion\.mod\.json$/.test(f.name));
      if (mans.length > 1) return toast('That holds more than one mod. Import one mod folder at a time.', true);
      if (mans[0]) { root = mans[0].name.replace(/[^/]*$/, ''); all = all.filter(f => f.name.startsWith(root)); }
      for (const f of all) {
        if (/(^|\/)preview\.png$/i.test(f.name)) { if (f.data[0] === 0x89 && f.data[1] === 0x50) png = f.data; else blocked.push(`${f.name}: not a PNG picture`); continue; }
        const inside = mans[0] ? f.name.slice(root.length) : f.name, base = (manifest0(mans[0])?.contentPath || 'content') + '/', keep = () => { const why = mans[0] && C.badFile(inside, f.data); if (why) { blocked.push(`${inside}: ${why}`); return; } if (mans[0] && inside.startsWith(base) && f.data.length < 8.4e6 && (kept += f.data.length) < 24e6) extra[inside.slice(base.length)] = b64(f.data); else other++; };
        if (mans[0] && !C.goodPath(inside)) { blocked.push(`${inside}: ${C.badFile(inside, f.data)}`); continue; }
        if (!/\.json$/i.test(f.name)) { keep(); continue; }
        try {
          const o = C.parseLoose(new TextDecoder().decode(f.data));
          if (o && o.format === FORMAT) { proj = o.project; blocked.push(...checkProject(proj)); proj.sent = proj.sent || {}; }
          else if (/(^|\/)orion\.mod\.json$/.test(f.name)) { if (!isObj(o)) throw new Error('not a mod file'); manifest = o; }
          else if (Parts.kindOf(f.name, o) && !o.steps && o.Key) parts.push({ uid: C.uid(), kind: Parts.kindOf(f.name, o), data: o });
          else if (!o?.steps && Parts.idName[Parts.kindOf(f.name, o)] && has(o, Parts.idName[Parts.kindOf(f.name, o)])) { const kind = Parts.kindOf(f.name, o); parts.push({ uid: C.uid(), kind, data: o, base: mans[0] && inside.startsWith(base) ? inside.slice(base.length) : `${Parts.KINDS[kind].dir}/${f.name.split('/').pop()}` }); }
          else if (mans[0] && !f.name.includes('Definitions/Events/') && (f.name.includes('/') || !isObj(o?.steps))) keep();
          else if (isObj(o) && !o.steps && (has(o, 'FactionId') || has(o, 'TypeId'))) throw new Error(`this describes ${has(o, 'FactionId') ? 'an empire of the game itself' : 'a ship'}, not an event. Only empires with a line "Key" can be opened here.`);
          else evs.push({ uid: C.uid(), data: C.checkShape(o), auto: false });
        } catch (e) { bad.push(`${f.name}: ${e.message}`); }
      }
    } catch (e) { return toast('Could not read the file: ' + e.message, true); }
    if (bad.length) dialogClose('Some files could not be read', bad);
    if (blocked.length) dialogClose('Left out to keep you safe', ['These do not belong in a mod for ORION, so they are not in it now. If one of them is a program, or you do not trust whoever made the mod, do not use it.', ...blocked.slice(0, 20), ...(blocked.length > 20 ? [`And ${blocked.length - 20} more.`] : [])]);
    if (mix && !proj) return bad.length ? null : toast('That is not a project file. Ask your teammate to press Save file and send you the file it makes.', true);
    if (mix && P) return combineDialog(proj, files[0].name);
    if (proj) {
      const have = db && await tx('projects', 'readonly', o => o.get(proj.id));
      if (have?.binned) { await putSnap(have, 'Before opening a file', false); proj.rev = have.rev; proj.sent = { ...proj.sent, ...have.sent }; await openProject(proj, true); return changed(); }
      if (have) {
        const a = await ask(`"${proj.manifest.name}" is already here`, `The one in this browser was changed ${when(have.updated)}, the file ${when(proj.updated)}.`, [['Cancel', null], ['Open as a copy', 'copy'], ['Replace with the file', 'rep'], ['Combine them…', 'mix', 1]]);
        if (!a) return;
        if (a === 'mix') { if (saveT) await autosave(); await saving; if (P?.id !== proj.id) await openProject(await tx('projects', 'readonly', o => o.get(proj.id)), true); return combineDialog(proj, files[0].name); }
        if (a === 'rep') {
          if (saveT) await autosave(); await saving;
          const now = await tx('projects', 'readonly', o => o.get(proj.id));
          await putSnap(now, 'Before opening a file', false);
          proj.rev = now.rev; proj.sent = { ...proj.sent, ...now.sent }; proj.seen = mixSeen(now.seen, proj.seen); await openProject(proj, true); changed(); return;
        }
        proj.id = C.uid(); proj.manifest.name += ' (copy)';
      }
      return openProject(proj, false);
    }
    if (manifest) {
      const own = C.slug(manifest.author, 'modder'), pre = C.codedPrefix({ prefix: own, manifest, events: evs }) || own, folder = safeName(root.replace(/\/$/, '').split('/').pop() || manifest.name);
      const p = blankProject(manifest.name || folder, manifest.author || '', pre, folder); delete p.percent; // may come from an early version of this tool
      p.manifest = { ...manifest, contentPath: manifest.contentPath || 'content' }; p.events = evs; p.sent = Object.fromEntries(evs.map(e => [e.uid, e.data.id]));
      if (png) p.preview = 'data:image/png;base64,' + b64(png);
      if (parts.length) p.parts = parts; if (Object.keys(extra).length) p.extra = extra; Parts.adoptPictures(p);
      await openProject(p, false);
      const ex = Object.keys(p.extra || {}).length;
      return toast(`Imported ${evs.length} event${evs.length === 1 ? '' : 's'}${parts.length ? ` and ${parts.length} other part${parts.length === 1 ? '' : 's'}` : ''}.` + (ex ? ` ${ex} more file${ex > 1 ? 's stay' : ' stays'} in the mod, see Mod details.` : '') + (other ? ` ${other} file${other > 1 ? 's are' : ' is'} not kept.` : ''), other > 0);
    }
    if (evs.length || parts.length) {
      const fresh = parts.filter(x => !(P && Parts.list(P).some(y => x.base ? y.base === x.base : y.data.Key === x.data.Key))), twice = parts.length - fresh.length; if (!evs.length && !fresh.length) return toast('Those parts are already in this mod.', true);
      if (!P) await openProject({ ...blankProject('Imported events', '', wantsCode() ? C.withCode('modder') : 'modder', 'imported-events'), percent: false }, false);
      edit(() => { P.events.push(...evs); if (fresh.length) P.parts = [...Parts.list(P), ...fresh]; sel = evs.length ? { view: 'event', uid: evs[0].uid, node: 'entry', choice: null } : { ...sel, view: 'part', part: fresh[0].uid }; }); if (evs.length) fit();
      return toast(`Added ${evs.length ? `${evs.length} event${evs.length === 1 ? '' : 's'}` : ''}${evs.length && fresh.length ? ' and ' : ''}${fresh.length ? `${fresh.length} part${fresh.length === 1 ? '' : 's'}` : ''}.` + (twice ? ` ${twice} already here.` : ''));
    }
    if (!bad.length) toast('Nothing for ORION found there.', true);
  }
  function checkProject(p) {
    if (!isObj(p) || !isObj(p.manifest) || !Array.isArray(p.events) || !p.id || typeof p.id !== 'string') throw new Error('the project file is damaged');
    p.events.forEach(e => { if (!isObj(e) || !e.uid) throw new Error('the project file is damaged'); C.checkShape(e.data); });
    if (p.parts !== undefined && (!Array.isArray(p.parts) || p.parts.some(x => !isObj(x) || !x.uid || !has(Parts.KINDS, x.kind) || !isObj(x.data) || (x.base !== undefined && !(C.goodPath(x.base) && /\.json$/i.test(x.base)))))) throw new Error('the project file is damaged');
    for (const k of ['pics', 'extra', 'wins']) if (p[k] !== undefined && !isObj(p[k])) delete p[k];
    // Only what a mod can hold. Gives back what was left out, and why.
    const out = [], raw = b => { try { return C.b64bytes(b); } catch { return null; } };
    if (p.pics) p.pics = Object.fromEntries(Object.entries(p.pics).filter(([k, v]) => {
      const m = /^data:(?:image\/(png|svg\+xml)|font\/(ttf|otf));base64,/.exec(v), slot = k.slice(k.indexOf(':') + 1), d = m && raw(v.slice(m[0].length)), why = !d ? 'not a picture or a font' : C.badFile(/^(art|map)-/.test(slot) ? slot.slice(4) + (slot[0] === 'm' ? '.svg' : '') : 'x.' + (m[2] || (m[1] === 'png' ? 'png' : 'svg')), d);
      if (why) out.push(`${slot}: ${why}`); return !why;
    }));
    if (p.extra) p.extra = Object.fromEntries(Object.entries(p.extra).filter(([n, b]) => { const d = typeof b === 'string' && raw(b), why = d ? C.badFile(n, d) : 'cannot be read'; if (why) out.push(`${n}: ${why}`); return !why; }));
    if (p.seen !== undefined) p.seen = isObj(p.seen) ? Object.fromEntries(Object.entries(p.seen).filter(([k, v]) => !(k in Object.prototype) && Array.isArray(v)).map(([k, v]) => [k, v.filter(q => typeof q === 'string' && q.length < 20).slice(-60)])) : {};
    // Names that JavaScript uses itself would break the page.
    const own = o => { for (const k of Object.keys(o)) if (k in Object.prototype) delete o[k]; };
    if (p.wins) own(p.wins); for (const x of p.parts || []) if (x.kind === 'interface') { if (isObj(x.data.win)) { own(x.data.win); for (const k of Object.keys(x.data.win)) isObj(x.data.win[k]) ? own(x.data.win[k]) : delete x.data.win[k]; } else delete x.data.win; if (isObj(x.data.styles)) own(x.data.styles); else delete x.data.styles; out.push(...Parts.cleanLook(x.data)); }
    for (const k of Object.keys(p.wins || {})) isObj(p.wins[k]) ? Parts.cleanWindow(p.wins[k]) : delete p.wins[k];
    if (p.preview && !/^data:image\/png;base64,iVBOR/.test(p.preview)) p.preview = null;
    return out;
  }
  const dialogClose = (t, lines) => { const d = dialog(t, h('div', null, lines.map(l => h('div.inl', null, l))), [h('button', { onclick: () => d.close() }, 'Close')]); };
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
  function pickImage() {
    const i = h('input', { type: 'file', accept: 'image/*' });
    i.onchange = async () => {
      const f = i.files[0]; if (!f) return;
      try {
        if (f.type === 'image/png' && f.size < 1e6) { const s = b64(new Uint8Array(await f.arrayBuffer())); return edit(() => { P.preview = 'data:image/png;base64,' + s; }); }
        const img = await createImageBitmap(f); let w = Math.min(1280, img.width), url;
        do { const c = h('canvas'); c.width = w; c.height = Math.max(1, Math.round(img.height * w / img.width)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); url = c.toDataURL('image/png'); w = Math.round(w * .8); } while (url.length * .75 >= 1e6 && w > 40);
        edit(() => { P.preview = url; }); toast('Converted to a PNG under 1 MB');
      } catch { toast('That picture could not be read.', true); }
    };
    i.click();
  }
  addEventListener('dragover', e => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
  addEventListener('drop', async e => {
    if (!e.dataTransfer?.files.length) return; e.preventDefault();
    try { importFiles(await Promise.all([...e.dataTransfer.files].map(async f => ({ name: f.name, data: new Uint8Array(await f.arrayBuffer()) })))); }
    catch { toast('Drop files or a ZIP. For a folder, use Import folder.', true); }
  });

  /* ================= making things ================= */
  const evIds = () => P.events.map(e => e.data.id);
  const freshId = base => C.unique(C.slug(C.prefixed(base, P.prefix), 'event'), evIds());
  const human = () => ({ type: 'negate', children: [{ type: 'is_ai_controlled' }] });
  const answer = (id, text, x = {}) => ({ id, text, preview: '', ...x });
  function eventFrom(id, key = 'empty', entry = {}) {
    const t = Templates.find(x => x.key === key), ev = { schema_version: 1, id, start: 'start', entry: { scope: 'faction', ...entry }, steps: t.steps() };
    if (t.scope) { C.setScope(ev, t.scope); ev.entry.chance = 100; }
    Object.entries(t.months || {}).forEach(([n, m]) => C.setMonths(ev, n, ...m));
    return ev;
  }
  /* Empty or a skeleton to fill in. */
  function templateBox() {
    const box = h('div', null, h('div.lbl', null, 'Start with'), h('div.tpl', { role: 'radiogroup', 'aria-label': 'Start with' }, Templates.map((t, i) =>
      h('label.opt', null, h('input', { type: 'radio', name: 'evtpl', value: t.key, checked: !i }), h('span', null, t.name, h('small', null, t.about))))),
      h('p.hint', { style: 'margin-top:0' }, 'Empty gives you one blank decision. The others give you the steps, and you write the texts.'));
    return [box, () => box.querySelector(':checked').value];
  }
  function newEvent() {
    const used = P.events.map(e => C.evTitle(e.data)); let def = 'New Event'; for (let i = 2; used.includes(def); i++) def = 'New Event ' + i;
    const name = h('input', { placeholder: def, oninput: () => { ctitle.placeholder = name.value.trim() || def; } });
    const old = chains(), kind = v => h('input', { type: 'radio', name: 'evkind', value: v, checked: v === 'single', onchange: () => show() });
    const single = kind('single'), chain = kind('chain'), ctitle = h('input', { placeholder: def }), count = h('input', { type: 'number', min: 2, step: 1, value: 2 });
    const which = h('select', { onchange: () => show() }, h('option', { value: '' }, 'A new chain'), old.map((c, i) => h('option', { value: i }, 'Add to: ' + (c.title || c.id))));
    const fresh = h('div.two', null, lab('Chain title', ctitle), lab('Number of chapters', count, h('p.hint', null, 'You can change this later.')));
    const more = h('div.group', { style: 'margin:0 0 12px 6px' }, old.length ? lab('Which chain?', which) : null, fresh), ok = h('button.primary', { onclick: () => create() });
    const [tpl, tplKey] = templateBox();
    const show = () => { const add = chain.checked && which.value !== ''; tpl.hidden = add; more.hidden = !chain.checked; fresh.hidden = add; ok.textContent = add ? 'Next' : 'Create event'; };
    const create = () => {
      const title = name.value.trim() || def;
      if (chain.checked && which.value !== '') {
        const c = old[which.value], told = chainEvents(c.id).flatMap(e => C.chaptersOf(e.data)); let ch = 1; while (told.includes(ch)) ch++;
        d.close(); return newChapter(c, ch, name.value.trim());
      }
      const ev = eventFrom(freshId(title), tplKey()), id = C.uid(), n = Math.round(Number(count.value)); d.close();
      ev.steps[ev.start].title = title;
      if (chain.checked) ev.chain = { id: C.unique(C.slug(ev.id + '_chain'), old.map(c => c.id)), title: ctitle.value.trim() || title, chapters: n >= 1 ? n : 2 };
      edit(() => { P.events.push({ uid: id, data: ev, auto: true }); sel = { view: 'event', uid: id, node: ev.start, choice: null }; tab = 'edit'; }); fit();
      if (ev.chain) toast('This is chapter 1. The other chapters wait in the list on the left.');
    };
    const opt = (r, t, sub) => h('label.opt', null, r, h('span', null, t, h('small', null, sub)));
    const d = dialog('New event', h('div', null, lab('Event title', name),
      h('div', { class: 'tpl', role: 'radiogroup', 'aria-label': 'Kind of event', style: 'margin-bottom:12px' }, opt(single, 'Single event', 'One story that stands on its own.'), opt(chain, 'Chain', 'Several events, one per chapter.')), more, tpl,
      h('p.hint', null, 'New to this? ', h('button.link', { onclick: () => { d.close(); examplesDialog(); } }, 'Look at an example'))),
    [h('button', { onclick: () => d.close() }, 'Cancel'), ok]);
    d.onkeydown = e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); create(); } };
    show(); name.focus();
  }
  /* A science ship needs months, a place and a way out. A chance needs results to go to. */
  function complete(ev, n, before) {
    const s = ev.steps[n], fresh = (title, text) => { const m = C.unique(C.slug(title), Object.keys(ev.steps)); ev.steps[m] = { kind: 'end', title, text }; return m; };
    if (s.kind === 'research') {
      if (!s.months_from) C.setMonths(ev, n, 2, 3);
      s.abandon = s.abandon || Object.values(ev.steps).find(x => x.kind === 'research' && x.abandon)?.abandon || fresh('Left Behind', 'Your ship moves on before the work is done.');
      if (!C.hasPlace(ev) && ev.entry && ['faction', 'planet'].includes(ev.entry.scope)) { C.setScope(ev, 'survey'); toast('This event now starts when a science ship surveys a planet.'); }
    }
    if (s.kind === 'branch' && !s.branches) {
      const good = s.next || fresh('Good Result', ''), bad = fresh('Bad Result', ''); delete s.next;
      Object.assign(s, { weighted: true, fallback: good, branches: [{ id: 'good', weight: 50, next: good }, { id: 'bad', weight: 50, next: bad }] });
    }
    if (before) C.dropMonths(ev, before);
  }
  function addStep(ev, link, kind = 'choice', field = 'next') {
    const names = Object.keys(ev.steps), n = C.unique('step_' + (names.length + 1), names);
    ev.steps[n] = { kind }; if (kind === 'choice') setKind(ev.steps[n], 'choice', true); else Object.assign(ev.steps[n], kind === 'branch' ? {} : { title: '', text: '' });
    if (kind === 'wait') ev.steps[n].ticks = 360;
    complete(ev, n); if (link) link[field] = n;
    sel = { ...sel, node: n, choice: null }; tab = 'edit';
    return n;
  }
  function setKind(s, k, fresh) {
    const next = s.next || [...(s.choices || []), ...(s.branches || [])].map(c => c.next).find(Boolean), rolls = (s.effects || []).filter(e => e.type === 'roll_variable');
    s.kind = k;
    for (const f of ['fallback', 'choices', 'timeout_ticks', 'ticks', 'next', 'months_from', 'abandon', 'weighted', 'branches', 'effects', 'tone']) if (!C.STEP_BY_KIND[k].includes(f)) delete s[f];
    if (!Array.isArray(s.choices)) delete s.fallback;
    if (rolls.length && !s.effects) s.effects = rolls; // the months of science ships are rolled in the first step
    if (k === 'choice' && !s.choices) { s.choices = [answer('choice_1', 'First answer', next ? { next } : {}), answer('choice_2', 'Second answer', { preview: 'Nothing happens.' })]; s.fallback = 'choice_2'; }
    if (['action', 'wait', 'research', 'branch'].includes(k) && next) s.next = next;
    if (k === 'branch') { delete s.title; delete s.text; }
    if (k === 'wait') s.ticks = 360;
    if (fresh) { s.title = ''; s.text = ''; }
  }
  /* Makes the event for chapter ch. With an answer given, only empires that picked it get the event. */
  function addChapter(ev, c, ch, title, tpl) {
    const id = C.uid();
    edit(() => {
      const nid = freshId(C.slug(title, '') || ev.id.replace(/_part_?\d+$/, '') + '_part' + ch);
      if (!ev.chain) ev.chain = { id: C.unique(C.slug(ev.id + '_chain'), chains().map(x => x.id)), title: C.evTitle(ev), chapters: 1 };
      ev.chain.chapters = Math.max(ev.chain.chapters || 1, ch); syncChain(ev.chain);
      const n = eventFrom(nid, tpl, { chance: 100 });
      n.chain = clone(ev.chain); n.steps.start = { ...n.steps.start, ...(ch > 1 ? { chapter: ch } : {}), title: title || `${C.evTitle(ev)}, part ${ch}` };
      P.events.push({ uid: id, data: n, auto: true }); if (c) C.link(P.events, { uid: P.events.find(e => e.data === ev).uid, ev, c }, P.events[P.events.length - 1]);
      sel = { view: sel.view === 'all' ? 'all' : 'chain', uid: id, node: 'start', choice: null }; tab = 'edit';
    });
    fit(); toast(c ? 'New event made. It starts only for empires that picked this answer.' : 'New event made.');
  }
  const continueLater = (ev, step, i) => addChapter(ev, i == null ? ev.steps[step] : ev.steps[step].choices[i], C.chapterOf(ev) + 1);
  function newChapter(chain, ch, title = '') {
    const evs = chainEvents(chain.id), before = evs.filter(e => C.chapterOf(e.data) < ch).reverse(), answers = [];
    before.forEach(({ data }) => Object.values(data.steps).forEach(s => (s.choices || []).forEach(c => answers.push({ data, c, label: `Chapter ${C.chapterOf(data)}: ${c.text || c.id}` }))));
    const def = `${chain.title || C.evTitle(evs[0].data)}, part ${ch}`, name = h('input', { placeholder: def, value: title });
    const from = h('select', null, answers.map((a, i) => h('option', { value: i }, a.label)), h('option', { value: '' }, 'No answer, it can start by itself'));
    // Next to an existing event, start with an answer that leads nowhere yet.
    const twin = evs.some(e => C.chapterOf(e.data) === ch), free = twin ? answers.findIndex(a => !a.c.next && !C.linksFrom(P.events, evs.find(e => e.data === a.data).uid, a.c).length) : -1;
    if (free >= 0) from.value = free;
    const [tpl, tplKey] = templateBox();
    const go = () => { const a = from.value === '' ? null : answers[from.value]; d.close(); addChapter(a ? a.data : (before[0] || evs[0]).data, a && a.c, ch, name.value.trim() || def, tplKey()); };
    const d = dialog(twin ? `Another chapter ${ch}` : `Create chapter ${ch}`, h('div', null, twin ? h('p', null, `Give each answer its own chapter ${ch}. The player gets the one their answer leads to.`) : null, h('label.f', null, h('span', null, 'Event title'), name),
      ch > 1 ? h('label.f', null, h('span', null, 'Which answer leads here?'), from, h('p.hint', null, answers.length ? 'Only empires that picked this answer get the new event.' : 'The earlier chapters have no answers yet, so the event can start by itself. Add an answer there first to link them.')) : null, tpl),
    [h('button', { onclick: () => d.close() }, 'Cancel'), h('button.primary', { onclick: go }, 'Create event')]);
    d.onkeydown = e => { if (e.key === 'Enter' && e.target === name) { e.preventDefault(); go(); } };
    name.focus();
  }
  const chainEvents = id => P.events.filter(e => e.data.chain && e.data.chain.id === id).sort((a, b) => C.chapterOf(a.data) - C.chapterOf(b.data));
  const chapterText = ev => { const c = C.chaptersOf(ev); return (c.length > 1 ? 'Chapters ' : 'Chapter ') + c.join(', '); };
  const chains = () => { const m = new Map(); P.events.forEach(e => { const c = e.data.chain; if (c && c.id && !m.has(c.id)) m.set(c.id, c); }); return [...m.values()]; };
  const syncChain = c => P.events.forEach(e => { if (e.data.chain && e.data.chain.id === c.id && e.data.chain !== c) e.data.chain = clone(c); });
  function selectFirst() { const f = P.events[0], x0 = Parts.list(P)[0]; sel = !f && x0 ? { view: 'part', part: x0.uid, uid: null, node: null, choice: null } : f ? { view: 'event', uid: f.uid, node: 'entry', choice: null } : { view: 'mod', uid: null, node: null, choice: null }; }
  function select(uid, node, choice = null) {
    const e = P.events.find(x => x.uid === uid); if (!e) return;
    dropMany(); anchor = uid;
    if (node !== 'entry' && !has(e.data.steps, node)) node = has(e.data.steps, sel.node) ? sel.node : 'entry';
    const switched = uid !== sel.uid || offTree();
    if (uid !== sel.uid) { play = null; lit = null; }
    const from = curEv(), sameChain = from && from.data.chain && e.data.chain && from.data.chain.id === e.data.chain.id;
    sel = { view: sel.view === 'all' ? 'all' : sel.view === 'chain' && sameChain ? 'chain' : 'event', uid, node, choice };
    if (node === 'entry' || choice != null || tab === 'json' || tab === 'problems') tab = 'edit'; else if (tab !== 'play') tab = 'edit';
    render(); if (switched && sel.view === 'event') fit();
    // Stacked layout: the panel sits below the tree, so bring it up.
    if (matchMedia('(max-width:820px)').matches) $('#right').scrollIntoView({ block: 'start' });
  }

  /* ================= drawing: frame ================= */
  let pointer = false, pending = false;
  addEventListener('pointerdown', () => { pointer = true; }, true);
  const release = () => setTimeout(() => { pointer = false; if (pending) { pending = false; render(); } }, 0);
  addEventListener('click', () => { pointer = false; }, true); // the click has found its target, so drawing is safe again
  addEventListener('keydown', e => { if (e.key === 'Tab') { pointer = true; release(); } }, true); // the same for Tab: draw when the next field has the cursor
  addEventListener('pointerup', release, true); addEventListener('pointercancel', release, true); addEventListener('dragend', release, true);

  function render() {
    document.body.classList.toggle('nomod', !P);
    // A field commits on blur, which is in the middle of a click elsewhere. Wait, or the click is lost.
    if (pointer) { pending = true; return; }
    const act = document.activeElement, key = act?.dataset?.k, pos = act?.selectionStart, end = act?.selectionEnd, pn = $('#panel'), top = pn.scrollTop, same = pn.dataset.at, inTree = !!act?.closest?.('#view');
    if (P && many.size) { const st = curEv()?.data.steps || {}; many = new Set([...many].filter(k => { const b = boxOf(k); return has(st, b.step) && (b.i == null || st[b.step].choices?.[b.i]); })); }
    if (P) manyEv = new Set([...manyEv].filter(u => P.events.some(e => e.uid === u)));
    $('#find').hidden = !P;
    renderTop(); 
    if (P && sel.view === 'part' && !curPart()) sel = { ...sel, view: curEv() ? 'event' : 'mod' };
    if (P && sel.uid && !curEv() && !offTree()) selectFirst();
    if (P && ((sel.view === 'part' && (tab === 'play' || tab === 'routes')) || (sel.view === 'mod' && onlyParts() && !['edit', 'problems'].includes(tab)))) tab = 'edit';
    if (P && tab === 'help' && !isLook()) tab = 'edit';
    if (P && curEv() && sel.node !== 'entry' && !has(curEv().data.steps, sel.node)) sel.node = 'entry';
    renderLight(true); renderPanel(); renderTour(); reveal(); if (blink) blinkAt()?.classList.add('here');
    pn.dataset.at = [P?.id, sel.view === 'part' ? sel.part : sel.uid, sel.node, tab].join('|'); pn.scrollTop = pn.dataset.at === same ? top : 0;
    if (key) {
      // A new title renames its step, and the names of the fields with it.
      const at = k => document.querySelector(`[data-k="${CSS.escape(k)}"]`), e = at(key) || (/^s\./.test(key) ? at(`s.${sel.node}.${key.split('.').pop()}`) : null); if (e) { e.focus({ preventScroll: true }); try { if (pos != null) e.setSelectionRange(pos, end); } catch {} } }
    // Drawing replaces the boxes, so give the keyboard its place back.
    if (inTree && !$('#view').contains(document.activeElement)) document.querySelector('.node.sel')?.focus({ preventScroll: true });
  }
  function renderLight(full) {
    if (!P) { $('#tour').hidden = true; $('#events').replaceChildren(); $('#modbox').replaceChildren(); $('#bar').replaceChildren(); $('#tabs').replaceChildren(); return welcome(); }
    problems = validate(P);
    $('#crises').replaceChildren(...Parts.of(P, 'crisis').map(x => h('option', { value: x.data.Key }, x.data.Name)));
    $('#flags').replaceChildren(...C.allFlags(P.events).map(f => h('option', { value: f })));
    renderSide(); renderTabs();
    if (sel.view === 'mod') { if (full) renderMod(); } else if (sel.view === 'part') { if (full) partForm(); else { if (tab === (isLook() ? 'help' : 'edit')) $('#panel').replaceChildren(...partPanel().flat(9).filter(Boolean)); drawLook(); } } else renderTree();
    if (!full) { fillProblems(); renderTour(); const pj = $('#top .proj button'); if (pj) pj.textContent = P.manifest.name || P.folder; document.querySelectorAll('#top [data-u]').forEach(b => { b.disabled = !(b.dataset.u === 'u' ? undo : redo).length; }); }
  }
  function renderTop() {
    const upd = newer ? [h('button.update', { title: 'Saves your work and loads the new version', onclick: applyUpdate }, 'Update available')] : [];
    $('#top').replaceChildren(
      h('button', { onclick: projectsDialog }, 'Mods'), h('button', { onclick: examplesDialog }, 'Examples'),
      ...(P ? [
        h('h1.proj', null, h('button', { 'data-k': 'projname', title: 'Mod details', onclick: openMod }, P.manifest.name || P.folder)), h('span.status', { class: saveBad ? 'bad' : '' }, statusText()), ...upd,
        h('div.seg', { role: 'group', 'aria-label': 'Mode' }, [['guided', 'Guided', 'Learn step by step. Everything stays open.'], ['sandbox', 'Sandbox', 'The whole tool without the guide']].map(([m, l, t]) => h('button', { 'data-k': 'mode.' + m, title: t, 'aria-pressed': String(mode === m), class: mode === m ? 'on' : '', onclick: () => { setMode(m); render(); } }, l))),
        h('button', { 'data-u': 'u', 'data-k': 'undo', title: 'Undo (Ctrl+Z)', disabled: !undo.length, onclick: () => travel(undo, redo) }, 'Undo'),
        h('button', { 'data-u': 'r', 'data-k': 'redo', title: 'Redo (Ctrl+Y)', disabled: !redo.length, onclick: () => travel(redo, undo) }, 'Redo'),
        h('button', { onclick: importMenu }, 'Import'),
        h('button', { onclick: backupsDialog }, 'Backups'),
        h('button', { title: 'Save a project file on your computer (Ctrl+S). Shift-click to choose a new file.', onclick: e => saveFile(e.shiftKey) }, 'Save file'),
        h('button.primary', { onclick: exportDialog }, 'Export to ORION')] : [h('span.status', { class: saveBad ? 'bad' : '' }, saveBad ? saveState : ''), ...upd]), ...[riskBar()].filter(Boolean));
  }
  function importMenu() {
    const d = dialog('Import', h('div', null,
      h('button.pick', { onclick: () => { d.close(); pickFiles(); } }, 'Files', h('small', null, 'JSON files of events, empires, technologies and crises are added to this mod. A project file or a mod ZIP opens as its own mod.')),
      h('button.pick', { onclick: () => { d.close(); pickFiles(true); } }, 'Mod folder', h('small', null, 'Opens an existing ORION mod folder with everything in it.')),
      P ? h('button.pick', { onclick: () => { d.close(); pickFiles(false, true); } }, 'Combine with a teammate', h('small', null, 'Brings the work of a teammate into this mod. Choose the project file they made with Save file. You see what changed and choose what to take.')) : null), [h('button', { onclick: () => d.close() }, 'Cancel')]);
  }
  const unofficial = () => h('p.hint.unofficial', null, 'Unofficial fan-made tool for ORION. Not made or endorsed by LowOrbitGames. Vibe coded with AI. ', h('button.link', { onclick: licenseDialog }, 'About and license'), h('button.link', { onclick: keysDialog }, 'Keyboard shortcuts'));
  function licenseDialog() {
    const d = dialog('About and license', h('div', null, h('p', null, "This tool was made entirely with Claude, Anthropic's AI. The author just sat back and ate popcorn whilst prompting."), h('p', null, 'In other words, it is vibe coded. It is tested, but it can still have mistakes, so keep copies of your work and try your mod in ORION before you share it. If you don\'t like that, or feel unsure about it, please don\'t use the tool. That is completely fine.'), h('p', null, 'Your mods, backups and settings are saved in the browser on your computer. There are no cookies and no tracking, and nothing is uploaded. Anyone who can use this browser on your computer can open them. The page comes from GitHub, which can see your IP address like any website.'), h('p', null, 'Mods you make with this tool are yours. You can copy the built-in examples into your own mods without credit.'), h('p', null, 'The tool itself is free to use, change and share under the MIT license:'),
      h('p.hint', { style: 'white-space:pre-wrap' }, $('#license').textContent.trim())), [h('button', { onclick: () => d.close() }, 'Close')]);
  }
  const seenVibe = () => { try { return !!localStorage.getItem('orion-vibe'); } catch { return false; } };
  function welcome() {
    $('#view').className = 'form'; $('#panel').replaceChildren();
    $('#view').replaceChildren(h('div', null, h('h1', null, 'Orion\'s Community Toolbelt'), h('p', null, 'Make mods for ORION: events as a branching tree, empires, technologies, crises and the interface. Try your stories here, and export a mod for the game.'),
      seenVibe() ? null : h('div.vibe', { role: 'note' }, h('b', null, 'This tool is vibe coded'), h('p', null, 'All of its code was written by AI. It is tested, but it can still have mistakes. If you don\'t like that, or feel unsure about it, please don\'t use it.'), h('button', { 'data-k': 'vibe.ok', onclick: () => { try { localStorage.setItem('orion-vibe', '1'); } catch {} $('#view .vibe').remove(); $('#view .primary').focus(); } }, 'I understand')),
      h('h2', null, 'What do you want to make?'), h('div.starts', null, [['event', 'An event', 'A story with choices, drawn as a tree.'], ['empire', 'An empire', 'A people with a ruler and beliefs.'], ['tech', 'A technology', 'A bonus, a ship part or an unlock.'], ['crisis', 'A crisis', 'A threat for the whole galaxy.'], ['interface', 'A new look', 'Colors, buttons, windows and bars.']].map(([k, l, about]) => h('button.start', { 'data-k': 'start.' + k, onclick: () => newProject(k) }, h('b', null, l), h('small', null, about)))),
      h('div.recent', { hidden: true }),
      h('div.row', { style: 'margin-top:14px' }, h('button.primary', { onclick: newProject }, 'New mod'), h('button', { onclick: examplesDialog }, 'Look at an example'), h('button', { onclick: () => pickFiles() }, 'Open project or ZIP'), h('button', { onclick: () => pickFiles(true) }, 'Open mod folder'), h('button', { onclick: projectsDialog }, 'Your mods')),
      h('div.stored', null, h('b', null, 'Your mods are saved in the browser on your computer'), h('p', null, 'Nothing is uploaded, and there are no cookies and no tracking. If you clear the browser\'s data for this site, your mods are gone too. Use Save file, or choose a folder under Backups, to keep them safe.')), unofficial())); recentMods();
  }
  /* The last mods, one click away. */
  async function recentMods() {
    const l = db ? (await getAll('projects').catch(() => [])).filter(p => !p.binned).sort((a, b) => b.updated - a.updated).slice(0, 4) : [], box = document.querySelector('#view .recent'); if (!l.length || !box) return;
    box.hidden = false; box.replaceChildren(h('h2', null, 'Go on with'), h('div.starts', null, l.map(p => h('button.start', { onclick: () => openProject(p, true) }, h('b', null, p.manifest.name || p.folder), h('small', null, 'Changed ' + new Date(p.updated).toLocaleDateString())))));
  }
  function openMod() { dropMany(); play = lit = null; tab = 'edit'; sel = { ...sel, view: 'mod' }; render(); $('#view').scrollTop = 0; }
  /* Not needed by the game, but players see them. */
  const modGaps = () => [['author', !P.manifest.author || P.manifest.author === 'Your name'], ['description', !P.manifest.description]].filter(x => x[1]).map(x => x[0]);
  let shownEv = null;
  const delLabel = e => { const id = e.data.chain?.id, n = id ? C.chaptersOnlyIn(P.events, [e], id) : []; return n.length ? `Delete chapter ${n.join(', ')}` : 'Delete event'; };
  function renderSide() {
    const it = (on, fn, a, b, badge, x) => h('button.item', { class: on ? 'on' : '', 'aria-current': on ? 'true' : null, onclick: fn, ...x }, a, h('small', null, h('span', null, b), badge));
    const badge = f => { const l = problems.filter(f), e = l.filter(p => p.lvl === 'error').length, w = l.filter(p => p.lvl === 'warn').length; return e ? h('span.badge', null, `${e} to fix`) : w ? h('span.badge.w', null, `${w} to check`) : null; };
    const evItem = e => it(manyEv.size ? manyEv.has(e.uid) : sel.uid === e.uid && !offTree(), x => pickEvent(x, e.uid) || select(e.uid, 'entry'), C.evTitle(e.data), e.data.chain ? chapterText(e.data) : e.data.id, badge(p => p.uid === e.uid), { 'data-ev': e.uid, 'data-k': 'ev.' + e.uid });
    const loose = P.events.filter(e => !e.data.chain), isOpen = e => !manyEv.size && sel.uid === e.uid && !offTree();
    const delBtn = e => h('button.x.evdel', { title: delLabel(e), 'aria-label': `${delLabel(e)}: ${C.evTitle(e.data)}`, onclick: () => removeEvents([e]) }, '✕');
    const evRow = e => isOpen(e) ? h('div.evrow', null, evItem(e), delBtn(e)) : evItem(e);
    $('#modbox').replaceChildren(
      h('button.item.modcard', { 'data-k': 'moddetails', class: sel.view === 'mod' ? 'on' : '', 'aria-current': sel.view === 'mod' ? 'true' : null, title: 'Name, author, description, version and ids', onclick: openMod },
        h('span.row.nw', null, h('b.grow', null, P.manifest.name || P.folder), h('span.edit', null, 'Mod details')),
        h('small', null, h('span', null, `Version ${P.manifest.version || '?'}${modGaps().length ? `, no ${modGaps().join(' or ')} yet` : ''}`), badge(p => p.mod))));
    const q = $('#find').value.trim();
    if (q) {
      const found = C.search(P.events, q), max = 60;
      const hits = Parts.search(P, q);
      return $('#events').replaceChildren(h('p.hint', { role: 'status' }, found.length + hits.length ? `${found.length + hits.length} found` : 'Nothing found.'), ...hits.map(x => it(sel.view === 'part' && sel.part === x.uid, () => selectPart(x.uid), Parts.title(x), Parts.KINDS[x.kind].label, null, { 'data-k': 'foundpart.' + x.uid })), ...found.slice(0, max).map((x, i) => it(sel.uid === x.uid && sel.node === x.node && sel.choice === x.choice, () => select(x.uid, x.node, x.choice), x.text, x.where, null, { 'data-k': 'found.' + i })), ...(found.length > max ? [h('p.hint', null, 'Type more to see the rest.')] : []));
    }
    $('#events').replaceChildren(
      ...chains().map(c => {
        const evs = chainEvents(c.id), told = new Set(evs.flatMap(e => C.chaptersOf(e.data))), rows = evs.map(e => [C.chapterOf(e.data), evItem(e)]);
        // Chapters that no event tells yet, so a gap in the story is easy to see.
        for (let i = 1; i <= Math.min(c.chapters || 0, 30); i++) if (!told.has(i)) rows.push([i, h('button.item.gap', { onclick: () => newChapter(c, i) }, '+ Create event', h('small', null, `Chapter ${i} is empty`)), 0, h('button.x.evdel', { title: `Remove empty chapter ${i}`, 'aria-label': `Remove empty chapter ${i}`, onclick: () => { edit(() => C.dropChapters(P.events, c.id, [i])); toast(`Chapter ${i} removed.`, false, true); } }, '✕')]);
        // With every chapter written, offer the next one. It raises the chain's number of chapters by itself.
        const next = Math.max(c.chapters || 0, ...told) + 1;
        if (rows.length === evs.length) rows.push([next, h('button.item.addch', { onclick: () => newChapter(c, next) }, '+ Add chapter'), 1]);
        // A second event for a chapter, for a story that splits on an earlier answer. One + for each chapter number.
        const another = {}; evs.forEach(e => { const n = C.chapterOf(e.data); if (n > 1) another[n] = e; });
        rows.forEach((row, i) => { const e = evs[i], n = row[0]; if (e && another[n] === e) row[3] = h('button.x.twin', { title: `Another chapter ${n}`, 'aria-label': `Another chapter ${n}`, onclick: () => newChapter(c, n) }, '+'); if (e && isOpen(e)) row[4] = delBtn(e); });
        return h('section.chain', { 'aria-label': 'Chain: ' + (c.title || c.id) },
          h('button.chead', { title: 'Show the whole chain', onclick: () => { sel = { ...sel, view: 'chain', uid: curEv()?.data.chain?.id === c.id ? sel.uid : evs[0].uid, node: curEv()?.data.chain?.id === c.id ? sel.node : 'entry' }; play = lit = null; render(); fit(); } }, h('b', null, c.title || c.id), h('small', null, `Chain, ${c.chapters || '?'} chapter${c.chapters === 1 ? '' : 's'}`)),
          rows.sort((a, b) => a[0] - b[0]).map(([n, el, more, twin, del]) => h('div.chrow', null, h('span.chno', { 'aria-hidden': 'true', class: more ? 'more' : '' }, String(n)), el, twin, del)));
      }),
      ...(loose.length && (chains().length || Parts.list(P).length) ? [h('div.grp', null, chains().length ? 'Single events' : 'Events')] : []), ...loose.map(evRow),
      ...P.events.filter(e => e.data.chain && !e.data.chain.id).map(evRow),
      ...partRows(it, badge),
      h('div.addev', { class: onlyParts() ? 'one' : '' }, onlyParts() ? null : h('button.primary', { 'data-k': 'newevent', onclick: newEvent }, '+ New event'), h('button', { class: onlyParts() ? 'primary' : '', 'data-k': 'newpart', title: 'Empire, technology, crisis, interface and more', onclick: () => newPart() }, '+ Add more…')), unofficial());
    // Bring an event into view when it has just been chosen, also a new one at the end of a long list.
    const now = sel.view === 'mod' ? 'mod' : sel.view === 'part' ? sel.part : sel.uid; if (now !== shownEv) { shownEv = now; $('#events .item.on[data-ev], #events .item.on[data-part]')?.scrollIntoView({ block: 'nearest' }); }
  }
  function renderTabs() {
    $('#panel').setAttribute('aria-labelledby', 'tab-' + tab);
    const n = problems.filter(p => p.lvl !== 'info').length;
    $('#tabs').replaceChildren(...[['edit', sel.view === 'part' && !isLook() ? 'Help' : 'Edit'], ...(isLook() ? [['help', 'Help']] : []), ['play', 'Play event'], ['routes', 'Compare'], ['problems', n ? `Problems (${n})` : 'Problems'], ['json', 'JSON']].filter(([k]) => sel.view === 'part' ? !['play', 'routes'].includes(k) : P.events.length || !Parts.list(P).length || ['edit', 'problems'].includes(k)).map(([k, l]) =>
      h('button', { role: 'tab', id: 'tab-' + k, 'data-k': 'tab.' + k, 'aria-selected': String(tab === k), 'aria-controls': 'panel', tabindex: tab === k ? 0 : -1, class: tab === k ? 'on' : '', onclick: () => { tab = k; if (k !== 'play') play = null; if (k !== 'routes') lit = null; render(); } }, l)));
  }

/*SUITE*/

  /* ================= drawing: tree ================= */
  // Trees grow downwards: "level" is the row, "cc" the middle of a box from left to right.
  const ROW = 126, W = 208, HS = 88, HA = 78, GAP = 18;
  function layout(ev) {
    const steps = ev.steps, kidsOf = n => { const s = steps[n]; return s.kind === 'choice' && s.choices ? null : [...new Set(C.nextsOf(s))].filter(x => has(steps, x)); };
    // Longest way from the start decides the column, so a shared ending sits after everything that leads to it.
    const order = [], mark = {}, col = {}, back = new Set();
    const outs = n => { const k = kidsOf(n); return k ? k.map(x => [x, 1]) : [...(steps[n].choices || []).filter(c => c.next && has(steps, c.next)).map(c => [c.next, 2]), ...[...new Set((() => { const { choices, ...r } = steps[n]; return C.nextsOf(r); })())].filter(x => has(steps, x)).map(x => [x, 1])]; };
    const dfs = n => { mark[n] = 1; outs(n).forEach(([x]) => { if (!mark[x]) dfs(x); else if (mark[x] === 1) back.add(n + '>' + x); }); mark[n] = 2; order.unshift(n); };
    const roots = [];
    const root = n => { if (has(steps, n) && !mark[n]) { order.length = 0; dfs(n); roots.push(n); col[n] = 1; order.forEach(a => { col[a] = col[a] || 1; outs(a).forEach(([b, w]) => { if (!back.has(a + '>' + b)) col[b] = Math.max(col[b] || 1, col[a] + w); }); }); } };
    root(ev.start); Object.keys(steps).filter(n => !C.reachable(ev).has(n)).forEach(root);
    const nodes = [], edges = [], done = {}; let x = 0, max = 1;
    const put = n => {
      if (done[n]) return null; done[n] = 1;
      const s = steps[n], me = { key: 's:' + n, step: n, level: col[n], h: HS }, under = [], x0 = x; max = Math.max(max, col[n]);
      const extra = s.kind === 'choice' && s.choices ? outs(n).filter(o => o[1] === 1).map(o => o[0]) : kidsOf(n);
      if (s.kind === 'choice') (s.choices || []).forEach((c, i) => {
        const a = { key: `c:${n}:${i}`, step: n, choice: i, level: col[n] + 1, h: HA }, at = x, to = c.next && has(steps, c.next); max = Math.max(max, col[n] + 1);
        a.cc = (to ? put(c.next) : null) ?? at + W / 2; x = Math.max(x, a.cc + W / 2 + GAP);
        nodes.push(a); under.push(a.cc); edges.push([me.key, a.key]);
        if (to) edges.push([a.key, 's:' + c.next, back.has(n + '>' + c.next)]);
      });
      extra.forEach(k => { const cc = put(k); if (cc != null) under.push(cc); edges.push([me.key, 's:' + k, back.has(n + '>' + k)]); });
      me.cc = under.length ? (under[0] + under[under.length - 1]) / 2 : x0 + W / 2;
      x = Math.max(x, me.cc + W / 2 + GAP);
      nodes.push(me); return me.cc;
    };
    roots.forEach(r => { const cc = put(r); if (r === ev.start) { nodes.push({ key: 'entry', entry: 1, level: 0, h: HS, cc }); edges.push(['entry', 's:' + r]); } });
    if (!has(steps, ev.start)) { nodes.push({ key: 'entry', entry: 1, level: 0, h: HS, cc: W / 2 }); x = Math.max(x, W + GAP); }
    return { nodes, edges, w: x, h: (max + 1) * ROW };
  }
  function renderTree() {
    const v = $('#view'), cur = curEv(), chain = cur && cur.data.chain;
    if (sel.view === 'chain' && !chain) sel.view = 'event';
    const sorted = () => { const seen = new Set(); return P.events.flatMap(e => { const id = e.data.chain?.id; if (!id) return [e]; if (seen.has(id)) return []; seen.add(id); return chainEvents(id); }); };
    const all = sel.view !== 'event', list = sel.view === 'all' ? sorted() : sel.view === 'chain' ? chainEvents(chain.id) : [cur].filter(Boolean);
    const viewBtn = (id, label) => h('button', { 'data-k': 'view.' + id, 'aria-pressed': String(sel.view === id), class: sel.view === id ? 'on' : '', onclick: () => { sel.view = id; render(); fit(); } }, label);
    v.className = '';
    $('#bar').replaceChildren(...[
      h('div.seg', null, viewBtn('event', 'This event'), chain ? viewBtn('chain', 'Whole chain') : null, viewBtn('all', 'All events')),
      h('div.seg', null, h('button', { 'aria-label': 'Zoom out', onclick: () => setZoom(zoom / 1.2) }, '−'), h('button', { onclick: fit }, 'Fit'), h('button', { 'aria-label': 'Zoom in', onclick: () => setZoom(zoom * 1.2) }, '+')),
      h('button.pickmode', { 'data-k': 'picking', 'aria-pressed': String(picking), class: picking ? 'on' : '', title: 'Click boxes or drag around them. Without this button: Ctrl+click, or Shift+drag.', onclick: () => { picking = !picking; if (!picking) dropMany(); render(); } }, picking ? 'Done selecting' : 'Select several'),
      clip ? h('button', { 'data-k': 'paste', title: 'Ctrl+V', onclick: paste }, `Paste ${clipText()}`) : null,
      h('div.legend', null, Object.entries(C.KINDS).map(([k, l]) => h('span.k-' + k, null, h('i'), l))),
      ...(chain ? [h('div.chapters', null, h('b', null, chain.title || chain.id), chainEvents(chain.id).map(e => h('button', { class: e.uid === sel.uid ? 'on' : '', onclick: () => select(e.uid, 'entry') }, h('span.chno', null, C.chaptersOf(e.data).join(', ')), C.evTitle(e.data))))] : [])].filter(Boolean));
    const stage = h('div', { id: 'stage' }), NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    stage.append(svg);
    const at = {}, y0 = all ? 84 : 24, HEAD = 58; let left = 24, height = 0;
    const line = (d, color, w, dash, cls) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('fill', 'none'); p.setAttribute('stroke', color); p.setAttribute('stroke-width', w); if (dash) p.setAttribute('stroke-dasharray', dash); if (cls) p.setAttribute('class', cls); svg.append(p); };
    for (const { uid, data: ev } of list) {
      const L = layout(ev), outs = C.outcomes(P.events, P.events.find(e => e.uid === uid)), mine = uid === sel.uid, on = play ? play.paths[uid] || null : mine ? lit : null;
      if (all) svg.before(h('div.frame', { class: (ev.chain ? 'inchain' : '') + (mine ? ' cur' : ''), style: `left:${left - 14}px;top:14px;width:${L.w - GAP + 28}px;height:${HEAD + L.h + 6}px` },
        h('div.fh', null, ev.chain ? h('span.chno', null, C.chaptersOf(ev).join(', ')) : null, h('div', null, h('b', null, C.evTitle(ev)), h('small', null, ev.chain ? `${chapterText(ev)} of ${ev.chain.chapters}, ${ev.chain.title}` : 'Single event')))));
      const pos = {}; L.nodes.forEach(n => { pos[n.key] = n; n.ax = left + n.cc - W / 2; n.ay = y0 + n.level * ROW + HS / 2; at[uid + n.key] = n; });
      for (const [a, b, isBack] of L.edges) {
        const p = pos[a], q = pos[b], x1 = p.ax + W / 2, x2 = q.ax + W / 2, y1 = p.ay + p.h / 2, y2 = q.ay - q.h / 2, m = Math.max(20, (y2 - y1) / 2), rx = Math.max(p.ax, q.ax) + W + 30;
        const from = ev.steps[a.slice(2)], early = from?.kind === 'research' && b === 's:' + from.abandon && from.abandon !== from.next; // the ship leaves before the work is done
        const good = on && on.length && (a === 'entry' || on.some((k, j) => k === a && on[j + 1] === b));
        line(isBack ? `M${p.ax + W},${p.ay} C${rx},${p.ay} ${rx},${q.ay} ${q.ax + W},${q.ay}` : `M${x1},${y1} C${x1},${y1 + m} ${x2},${y2 - m} ${x2},${y2}`,
          good ? '#e2c05f' : early ? '#3a474f' : '#4a5b65', good ? 3 : 1.5, isBack ? '5 4' : early ? '2 5' : null);
      }
      for (const n of L.nodes) stage.append(...nodeEls(uid, ev, n, on, outs));
      left += L.w + 50; height = Math.max(height, L.h);
    }
    // Which answer unlocks which event.
    if (all) for (const b of list) {
      const need = []; C.walkTrigger(b.data.entry?.trigger, (t, neg) => { if (t.type === 'has_flag' && !neg) need.push(t.flag); if (t.type === 'flags_at_least' && !neg) need.push(...(t.flags || [])); });
      for (const a of list) C.eachEffect(a.data, (e, s, i) => {
        if (e.type !== 'set_flag' || !need.includes(e.flag)) return;
        const p = at[a.uid + (i < 0 ? 's:' + s : `c:${s}:${i}`)], q = at[b.uid + 'entry']; if (!p || !q) return;
        const f = q.ax > p.ax, x1 = f ? p.ax + W : p.ax, x2 = f ? q.ax : q.ax + W, m = (f ? 1 : -1) * Math.max(60, Math.abs(x2 - x1) / 2);
        line(`M${x1},${p.ay} C${x1 + m},${p.ay} ${x2 - m},${q.ay} ${x2},${q.ay}`, '#a9a2e0', 2, '7 5', 'flaglink');
      });
    }
    const keep = [v.scrollLeft, v.scrollTop], world = h('div', { id: 'world' }, stage);
    const ww = left, hh = y0 + height + 10; world.dataset.w = ww; world.dataset.h = hh; stage.style.width = ww + 'px'; stage.style.height = hh + 'px';
    v.replaceChildren(list.length ? world : h('div.empty', null, 'Make an event to see its tree here.')); setZoom(zoom, true); [v.scrollLeft, v.scrollTop] = keep;
  }
  /* A chapter number is enough, unless two events of the chain share it. */
  const sharesChapter = e => P.events.some(x => x !== e && x.data.chain?.id === e.data.chain.id && C.chapterOf(x.data) === C.chapterOf(e.data));
  const nextName = e => e.data.chain && !sharesChapter(e) ? `chapter ${C.chapterOf(e.data)}` : `“${C.evTitle(e.data)}”`;
  /* o comes from C.outcomes. The same words are used in the tree, the answer form and Compare. */
  function outcomeText(o, ev) {
    if (!o) return null;
    const list = l => [...l].map(nextName).filter((x, i, a) => a.indexOf(x) === i).slice(0, 2).join(' or ').replace(/^(chapter \d+ or )chapter /, '$1'), next = list(o.next);
    if (o.ends && o.counts.size) return { cls: 'maybe', text: `→ Counts towards ${list(o.counts)}`, why: 'That event needs several finds like this one.' };
    if (o.ends && o.again) return { cls: 'maybe', text: '↻ Can be found again', why: 'A survey of another planet can start this event again.' };
    return !o.goes ? { cls: 'fin', text: ev.chain ? '■ Whole story ends' : '■ Story ends' } : !o.ends ? { cls: 'starts', text: `→ Goes on to ${next}` } : { cls: 'maybe', text: `◆ Ends or goes to ${next}`, why: 'It depends on the answers picked before this.' };
  }
  const outcomeEl = (o, ev, short) => {
    const t = outcomeText(o, ev); if (!t) return null;
    // Boxes in the tree are narrow, so a title there stands without the words before it.
    return h('span.out', { class: t.cls, title: [t.text, t.why].filter(Boolean).join('. ') }, short && t.cls === 'starts' ? t.text.replace(/Goes on to (?=“)/, '') : t.text);
  };
  const stepTitle = (ev, n) => { const s = ev.steps[n]; return s.title || (s.kind === 'branch' ? (s.weighted ? 'Chance decides' : 'Depends on the empire') : n); };
  const monthsText = (ev, s) => { const m = C.monthsOf(ev, s); return !m ? '? months' : m.min === m.max ? C.time(m.min * C.MONTH) : `${m.min ?? '?'}–${m.max ?? '?'} months`; };
  function nodeEls(uid, ev, n, path, outs) {
    const mine = uid === sel.uid, box = (y, hh) => `left:${n.ax}px;top:${y - hh / 2}px;height:${hh}px`;
    const dim = path && path.length && !n.entry && !path.includes(n.key) ? ' dim' : path && path.length ? ' lit' : '';
    const bad = f => problems.some(p => p.lvl === 'error' && p.uid === uid && f(p)) ? ' bad' : '';
    const plus = (x, y, title, fn) => h('button.plus', { style: `left:${x - 12}px;top:${y - 12}px`, 'aria-label': title, onclick: () => { sel.uid = uid; fn(); } }, '+');
    if (n.entry) {
      const en = ev.entry || {}, bits = [], from = C.linksInto(P.events, P.events.find(e => e.uid === uid)); C.walkTrigger(en.trigger, t => { if (!['all', 'any', 'negate'].includes(t.type)) bits.push(t); });
      return [h('button.node.entry.k-entry', { style: box(n.ay, n.h), 'data-node': 'entry', 'data-uid': uid, 'data-k': `n.${uid}.entry`, class: (mine && !many.size && sel.node === 'entry' ? 'sel' : '') + bad(p => p.entry), onclick: () => select(uid, 'entry') },
        h('b', null, 'Start rules'), from.length ? h('span.txt.starts', { style: '-webkit-line-clamp:1' }, `After “${from[0].i == null ? from[0].c.title || from[0].step : from[0].c.text || from[0].c.id}”${from.length > 1 ? ` or ${from.length - 1} more` : ''}`) : h('span.txt', { style: '-webkit-line-clamp:1' }, en.scope === 'manual' ? 'Started by the game' : en.scope === 'planet' ? 'Each planet, monthly' : en.scope === 'faction' ? 'Each empire, monthly' : en.scope === 'colony_founded' ? 'Colony founded' : en.scope === 'first_contact' ? 'First contact' : en.scope === 'survey' ? 'Science ship survey' : en.scope || '?'),
        h('span.txt', null, `${en.scope === 'manual' ? 'A crisis starts it' : en.chance ? en.chance / 10 + '% chance' : 'Always'}, ${bits.length ? `${bits.length} condition${bits.length > 1 ? 's' : ''}` : 'no conditions'}${en.repeat === 'repeatable' ? ', repeats' : ''}`))];
    }
    const s = ev.steps[n.step], isOn = mine && (many.size ? many.has(n.key) : sel.node === n.step && sel.choice === (n.choice ?? null));
    const fxOf = c => { const starts = C.linksFrom(P.events, uid, c); return [...(c.costs || []).map(x => h('span.down', null, `−${x.amount} ${x.resource}`)), ...(c.effects || []).filter(e => e.type !== 'roll_variable' && ( c.next || e.type !== 'set_flag' || !starts.some(x => C.wants(x.data).includes(e.flag)))).map(e => h('span', { class: e.type === 'set_flag' ? 'starts' : /^decrease/.test(e.type) ? 'down' : /^(add_r|add_m|gain|increase)/.test(e.type) ? 'up' : '' }, (e.type === 'set_flag' && starts.find(x => C.wants(x.data).includes(e.flag))) ? '→ ' + nextName(starts.find(x => C.wants(x.data).includes(e.flag))) : C.fxShort(e)))].flatMap((x, i) => i ? [', ', x] : [x]); };
    if (n.choice != null) {
      const c = s.choices[n.choice], fx = fxOf(c);
      const out = [h('button.node.ans', { style: box(n.ay, n.h), 'data-node': n.key, 'data-uid': uid, 'data-k': `n.${uid}.${n.key}`, 'aria-pressed': String(isOn), title: c.text, class: (isOn ? 'sel' : '') + dim + bad(p => p.step === n.step && p.choice === n.choice), onclick: x => pickBox(x, uid, n.key) || select(uid, n.step, n.choice) },
        h('b', null, c.text || '(no text)'), h('span.txt', null, fx.length ? fx : 'No effect'), c.next ? null : outcomeEl(outs[n.key], ev, true))];
      if (!c.next) out.push(plus(n.ax + W / 2, n.ay + n.h / 2 + 18, 'Add a step after this answer', () => edit(() => addStep(ev, c, 'end'))));
      return out;
    }
    const k = has(C.KINDS, s.kind) ? s.kind : 'other';
    const out = [h('button.node.step.k-' + k, { style: box(n.ay, n.h), 'data-node': n.key, 'data-uid': uid, 'data-k': `n.${uid}.${n.key}`, 'aria-pressed': String(isOn), title: s.text || '', class: (isOn ? 'sel' : '') + dim + bad(p => p.step === n.step), onclick: x => pickBox(x, uid, n.key) || select(uid, n.step) },
      h('span.kind', null, C.KINDS[s.kind] || s.kind || '?', s.kind === 'wait' ? h('span', null, C.time(s.ticks)) : s.kind === 'research' ? h('span', null, monthsText(ev, s)) : s.chapter ? h('span', null, 'Chapter ' + s.chapter) : null), h('b', null, stepTitle(ev, n.step)), h('span.txt', { style: outs[n.key] ? '-webkit-line-clamp:1' : null }, fxOf(s).length ? fxOf(s) : s.kind === 'branch' ? C.waysOf(ev, s).map(([x, w]) => `${w.replace(' chance', '')}: ${ev.steps[x]?.title || x}`).join(', ') : s.text || (s.kind === 'wait' ? '' : 'No text yet')), outcomeEl(outs[n.key], ev, true))];
    if (s.kind === 'choice') out.push(plus(n.ax + W - 20, n.ay + n.h / 2, 'Add an answer', () => edit(() => addChoice(ev, n.step))));
    if (['action', 'wait', 'research'].includes(s.kind) && !s.next) out.push(plus(n.ax + W / 2, n.ay + n.h / 2 + 18, 'Add the next step', () => edit(() => addStep(ev, s, 'end'))));
    return out;
  }
  function addChoice(ev, n) {
    const s = ev.steps[n]; s.choices = s.choices || [];
    const id = C.unique('choice_' + (s.choices.length + 1), s.choices.map(c => c.id));
    s.choices.push(answer(id, 'New answer', { preview: 'Nothing happens.' })); if (!s.fallback) s.fallback = id;
    sel = { ...sel, node: n, choice: s.choices.length - 1 }; tab = 'edit';
  }
  function setZoom(z, quiet) {
    const w = $('#world'), v = $('#view'); if (!w) return;
    const old = zoom, cx = (v.scrollLeft + v.clientWidth / 2) / old, cy = (v.scrollTop + v.clientHeight / 2) / old;
    zoom = Math.min(2, Math.max(.2, z)); $('#stage').style.transform = `scale(${zoom})`; $('#stage').style.setProperty('--plus', Math.min(1.6, Math.max(1, 1 / zoom))); // the + stays big enough to hit
    w.style.width = w.dataset.w * zoom + 'px'; w.style.height = w.dataset.h * zoom + 'px';
    if (!quiet) { v.scrollLeft = cx * zoom - v.clientWidth / 2; v.scrollTop = cy * zoom - v.clientHeight / 2; }
  }
  function fit() {
    const w = $('#world'), v = $('#view'); if (!w) return;
    setZoom(Math.max(.65, Math.min(1, v.clientWidth / w.dataset.w, v.clientHeight / w.dataset.h)), true);
    v.scrollTop = 0; const e = document.querySelector('[data-node=entry]'); v.scrollLeft = sel.view !== 'event' || !e ? 0 : (e.offsetLeft + W / 2) * zoom - v.clientWidth / 2;
  }
  // Keeps the selected box on screen when the selection moves, also to a box that was just made.
  let shown = '';
  function reveal() {
    const k = [sel.uid, sel.node, sel.choice].join('|'); if (k === shown) return; shown = k;
    const e = document.querySelector('.node.sel'), v = $('#view'); if (!e) return;
    const a = e.getBoundingClientRect(), b = v.getBoundingClientRect(), pad = 24;
    v.scrollLeft += a.left < b.left ? a.left - b.left - pad : a.right > b.right ? a.right - b.right + pad : 0;
    v.scrollTop += a.top < b.top ? a.top - b.top - pad : a.bottom > b.bottom ? a.bottom - b.bottom + pad : 0;
  }
  const view = $('#view');
  view.addEventListener('wheel', e => { if (e.ctrlKey && $('#world')) { e.preventDefault(); setZoom(zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)); } }, { passive: false });
  view.addEventListener('pointerdown', e => {
    if (e.button || e.target.closest('button') || view.classList.contains('form') || e.offsetX > view.clientWidth && e.target === view) return;
    if (picking || e.shiftKey) return dragBox(e);
    const x0 = e.clientX, y0 = e.clientY;
    const x = e.clientX + view.scrollLeft, y = e.clientY + view.scrollTop; view.classList.add('pan');
    const mv = m => { view.scrollLeft = x - m.clientX; view.scrollTop = y - m.clientY; };
    const up = m => { if (many.size && m.type === 'pointerup' && Math.hypot(m.clientX - x0, m.clientY - y0) < 4) { dropMany(); render(); }
      view.classList.remove('pan'); removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
    addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });

  /* ================= several at once ================= */
  const boxOf = k => { if (k[0] === 's') return { step: k.slice(2), i: null }; const at = k.lastIndexOf(':'); return { step: k.slice(2, at), i: +k.slice(at + 1) }; };
  const oneBox = () => sel.view === 'mod' || sel.node === 'entry' || !sel.node ? null : sel.choice == null ? 's:' + sel.node : `c:${sel.node}:${sel.choice}`;
  /* What a command works on: the marked boxes, or else the selected one. Answers of a marked step go with their step. */
  function marked() {
    const one = oneBox(), l = [...(many.size ? many : one ? [one] : [])].map(boxOf), steps = l.filter(b => b.i == null).map(b => b.step);
    return { steps, answers: l.filter(b => b.i != null && !steps.includes(b.step)) };
  }
  const markedEv = () => manyEv.size ? P.events.filter(e => manyEv.has(e.uid)) : [];
  const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
  const said = ({ steps, answers }) => [steps.length ? count(steps.length, 'step') : '', answers.length ? count(answers.length, 'answer') : ''].filter(Boolean).join(' and ');
  const clipText = () => clip.events ? count(clip.events.length, 'event') : clip.steps ? count(Object.keys(clip.steps.steps).length, 'step') : count(clip.answers.length, 'answer');
  function mark(uid, keys, add) {
    if (uid !== sel.uid) { sel = { ...sel, uid, node: 'entry', choice: null }; many = new Set(); }
    if (!add) many = new Set(); manyEv = new Set(); keys.forEach(k => many.add(k)); play = lit = null; tab = 'edit'; render();
  }
  /* A click with Ctrl, Cmd or Shift, or in select mode, adds or removes a box. Returns true when it did. */
  function pickBox(x, uid, k) {
    if (!(picking || x.ctrlKey || x.metaKey || x.shiftKey)) return false;
    if (uid !== sel.uid && many.size) { toast('Select boxes in one event at a time. To select whole events, use the list on the left.'); return true; }
    if (!many.size && !picking && uid === sel.uid && oneBox() && oneBox() !== k) many.add(oneBox());
    if (many.has(k)) { many.delete(k); if (!picking && many.size === 1) { const b = boxOf([...many][0]); select(uid, b.step, b.i); } else mark(uid, [], true); }
    else mark(uid, [k], true);
    return true;
  }
  function pickEvent(x, uid) {
    if (!(x.ctrlKey || x.metaKey || x.shiftKey)) return false;
    const l = [...document.querySelectorAll('#side [data-ev]')].map(b => b.dataset.ev), from = l.indexOf(anchor ?? sel.uid), to = l.indexOf(uid);
    if (!manyEv.size && !offTree() && sel.uid) manyEv.add(sel.uid);
    if (x.shiftKey && from >= 0) l.slice(Math.min(from, to), Math.max(from, to) + 1).forEach(u => manyEv.add(u));
    else { if (manyEv.has(uid)) manyEv.delete(uid); else manyEv.add(uid); anchor = uid; }
    many = new Set(); play = lit = null; tab = 'edit'; if (manyEv.size === 1) select([...manyEv][0], 'entry'); else render();
    return true;
  }
  function dragBox(e) {
    e.preventDefault(); const frame = h('div.marq'); document.body.append(frame); let r = null;
    const mv = m => { r = { l: Math.min(e.clientX, m.clientX), t: Math.min(e.clientY, m.clientY), r: Math.max(e.clientX, m.clientX), b: Math.max(e.clientY, m.clientY) }; frame.style.cssText = `left:${r.l}px;top:${r.t}px;width:${r.r - r.l}px;height:${r.b - r.t}px`; };
    const up = m => {
      frame.remove(); removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      if (m.type !== 'pointerup') return;
      mv(m); // the last bit of the movement can be missing
      if (!r || (r.r - r.l < 4 && r.b - r.t < 4)) { dropMany(); return render(); }
      const hits = [...view.querySelectorAll('.node:not(.entry)')].filter(n => { const a = n.getBoundingClientRect(); return a.left < r.r && a.right > r.l && a.top < r.b && a.bottom > r.t; });
      const uid = hits.some(n => n.dataset.uid === sel.uid) ? sel.uid : hits[0]?.dataset.uid; if (uid) mark(uid, hits.filter(n => n.dataset.uid === uid).map(n => n.dataset.node), true);
    };
    addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  }
  function copyMarked() {
    const evs = markedEv(), ev = curEv()?.data, m = marked();
    if (evs.length || (!many.size && sel.node === 'entry' && ev && !offTree())) clip = { from: P.id, events: clone((evs.length ? evs : [curEv()]).map(e => ({ uid: e.uid, data: e.data, prefix: P.prefix }))) };
    else if (m.steps.length) clip = { from: P.id, uid: sel.uid, steps: C.copySteps(ev, m.steps) };
    else if (m.answers.length) clip = { from: P.id, uid: sel.uid, answers: m.answers.map(b => clone(ev.steps[b.step].choices[b.i])) };
    else return false;
    render(); toast(`${clipText()} copied. ${clip.events ? 'Paste here or in another mod.' : clip.steps ? 'Paste in this event or another one.' : 'Select a decision, then paste.'}`); return true;
  }
  const addAnswers = (s, list) => { s.choices = s.choices || []; return list.map(a => { const c = clone(a); c.id = C.unique(c.id || 'choice', s.choices.map(x => x.id)); s.choices.push(c); if (!s.fallback && !(c.costs || []).length) s.fallback = c.id; return s.choices.length - 1; }); };
  function putSteps(copied, same, link) {
    const ev = curEv().data; let map;
    edit(() => {
      map = C.pasteSteps(ev, copied, same); const names = Object.values(map); names.forEach(n => { if (ev.steps[n].kind === 'research') complete(ev, n); });
      // Start with a step that no other copied step leads to.
      const led = new Set(names.flatMap(n => C.nextsOf(ev.steps[n]).filter(x => x !== n))); if (link) link.next = names.find(n => !led.has(n)) || names[0];
      dropMany(); if (names.length > 1) many = new Set(names.map(n => 's:' + n)); sel = { ...sel, node: names[0], choice: null }; tab = 'edit';
    });
    return Object.keys(map).length;
  }
  function putEvents(events, from) {
    const list = C.copyEvents(events, P, from);
    edit(() => { P.events.push(...list); dropMany(); if (list.length > 1) manyEv = new Set(list.map(e => e.uid)); sel = { ...sel, view: sel.view === 'all' ? 'all' : 'event', uid: list[0].uid, node: 'entry', choice: null }; tab = 'edit'; }); fit();
  }
  function paste() {
    if (!clip) return false;
    if (clip.events) { putEvents(clip.events, clip.from); toast(`${clipText()} pasted.`, false, true); return true; }
    const ev = curEv()?.data, s = ev?.steps[sel.node]; if (!ev || sel.view === 'mod') { toast('Open an event first, then paste.'); return true; }
    if (clip.answers) {
      if (s?.kind !== 'choice') { toast('Select a decision first. The copied answers go there.'); return true; }
      const same = clip.from === P.id && clip.uid === sel.uid, list = clone(clip.answers); if (!same) list.forEach(c => delete c.next); list.forEach(c => { if (c.next && !has(ev.steps, c.next)) delete c.next; });
      edit(() => { const at = addAnswers(s, list); dropMany(); if (at.length > 1) many = new Set(at.map(i => `c:${sel.node}:${i}`)); sel.choice = at[0]; tab = 'edit'; });
      toast(`${clipText()} pasted.`, false, true); return true;
    }
    // With an open end selected, the pasted steps go there.
    const end = many.size || !s ? null : sel.choice != null ? s.choices?.[sel.choice] : ['action', 'wait', 'research'].includes(s.kind) ? s : null, link = end && !end.next ? end : null;
    putSteps(clip.steps, clip.from === P.id && clip.uid === sel.uid, link); toast(`${clipText()} pasted. ${link ? 'The selected box now leads there.' : 'Nothing leads there yet.'}`, false, true); return true;
  }
  function duplicate() {
    const evs = markedEv(), ev = curEv()?.data, m = marked();
    if (evs.length || (!many.size && sel.node === 'entry' && ev && !offTree())) { const l = evs.length ? evs : [curEv()]; putEvents(l, P.id); toast(`${count(l.length, 'event')} duplicated.`, false, true); return true; }
    if (m.steps.length) { putSteps(C.copySteps(ev, m.steps), true, null); toast(`${count(m.steps.length, 'step')} duplicated. Nothing leads to ${m.steps.length === 1 ? 'it' : 'them'} yet.`, false, true); return true; }
    if (!m.answers.length) return false;
    edit(() => { const by = {}, on = []; m.answers.forEach(b => (by[b.step] = by[b.step] || []).push(ev.steps[b.step].choices[b.i])); for (const n in by) addAnswers(ev.steps[n], by[n]).forEach(i => on.push([n, i])); dropMany(); if (on.length > 1) many = new Set(on.map(([n, i]) => `c:${n}:${i}`)); sel = { ...sel, node: on[0][0], choice: on[0][1] }; });
    toast(`${count(m.answers.length, 'answer')} duplicated.`, false, true); return true;
  }
  /* Cutting keeps the links and the place in the chain, because the events may come back. */
  function removeEvents(evs, cut) {
    const solo = evs.length === 1 && evs[0].data.chain?.id, nums = solo ? C.chaptersOnlyIn(P.events, evs, solo) : []; let lost = [];
    edit(() => { if (cut) P.events = P.events.filter(e => !evs.includes(e)); else { const x = C.dropEvents(P.events, evs); P.events = x.events; lost = x.lost; } dropMany(); if (!curEv()) selectFirst(); }); fit();
    toast((!cut && nums.length ? `Chapter ${nums.join(', ')} deleted.` : evs.length === 1 ? 'Event deleted.' : `${count(evs.length, 'event')} deleted.`) + (lost.length ? ` Nothing starts ${lost.map(e => `“${C.evTitle(e.data)}”`).join(' and ')} now, see Problems.` : ''), false, true);
  }
  function removeMany(cut) {
    const evs = markedEv(), ev = curEv()?.data, m = marked();
    if (evs.length) { removeEvents(evs, cut === true); return true; }
    if (!ev || !(m.steps.length + m.answers.length)) return false;
    const first = m.steps.includes(ev.start), steps = m.steps.filter(n => n !== ev.start);
    if (!steps.length && !m.answers.length) { toast('The first step stays. Make another step the first one before you delete this.'); return true; }
    edit(() => {
      const by = {}; m.answers.forEach(b => (by[b.step] = by[b.step] || []).push(b.i)); for (const n in by) C.dropAnswers(ev.steps[n], by[n]);
      C.dropSteps(ev, steps); dropMany(); sel = { ...sel, node: m.answers.length && !steps.length ? m.answers[0].step : has(ev.steps, ev.start) ? ev.start : 'entry', choice: null };
    });
    const t = said({ steps, answers: m.answers }); toast(`${t[0].toUpperCase() + t.slice(1)} deleted.${first ? ' The first step stays.' : ''}`, false, true); return true;
  }
  const manyButtons = () => h('div.row', { style: 'margin:12px 0 16px' }, h('button', { title: 'Ctrl+D', onclick: duplicate }, 'Duplicate'), h('button', { title: 'Ctrl+C', onclick: copyMarked }, 'Copy'), h('button.danger', { title: 'Delete key', onclick: removeMany }, 'Delete'), h('button', { title: 'Esc', onclick: () => { dropMany(); render(); } }, 'Clear selection'));
  const manyList = l => h('div', null, l.slice(0, 12).map(([t, go]) => h('div.linkrow', null, h('button.t', { onclick: go }, t))), l.length > 12 ? h('p.hint', null, `and ${l.length - 12} more`) : null);
  function boxesPanel(ev) {
    const m = marked(), open = [...m.answers.map(b => ev.steps[b.step].choices[b.i]), ...m.steps.map(n => ev.steps[n]).filter(s => ['action', 'wait', 'research'].includes(s.kind))];
    const go = v => edit(() => { let to = v; if (v[0] === '+') { const keep = sel; to = addStep(ev, null, v.slice(1)); sel = keep; } open.forEach(o => { if (v === '__end') delete o.next; else if (o !== ev.steps[to]) o.next = to; }); });
    const names = [...m.steps.map(n => [`${C.KINDS[ev.steps[n].kind] || 'Step'}: ${stepTitle(ev, n)}`, () => select(sel.uid, n)]), ...m.answers.map(b => ['Answer: ' + (ev.steps[b.step].choices[b.i].text || '(no text)'), () => select(sel.uid, b.step, b.i)])];
    return [h('h2', null, said(m) + ' selected'), manyButtons(),
      open.length > 1 ? lab(`Then goes to, for ${open.length} of the selected boxes`, pick(open.every(o => (o.next || '__end') === (open[0].next || '__end')) ? open[0].next || '__end' : '', [...(open.every(o => (o.next || '') === (open[0].next || '')) ? [] : [['', 'Different steps']]), ['__end', 'Nothing, it ends here'], ...Object.keys(ev.steps).map(n => [n, stepTitle(ev, n)]), ...Object.keys(C.KINDS).map(x => ['+' + x, `+ New: ${C.KINDS[x].toLowerCase()}`])], v => v && go(v), 'many.next', 'Then goes to')) : null,
      manyList(names), h('p.hint', null, 'Ctrl+click a box to add or remove it. Shift+drag selects an area.')].filter(Boolean);
  }
  function eventsPanel() {
    const l = markedEv();
    return [h('h2', null, count(l.length, 'event') + ' selected'), manyButtons(), manyList(l.map(e => [C.evTitle(e.data), () => select(e.uid, 'entry')])),
      h('p.hint', null, 'Copied events can be pasted into another mod. Links between them stay, and their ids get the start of that mod.')];
  }
  function keysDialog() {
    const mac = /Mac|iP/.test(navigator.platform), c = mac ? 'Cmd' : 'Ctrl';
    const rows = [[`${c}+click`, 'Add or remove a box, or an event in the list'], ['Shift+drag', 'Select all boxes in an area'], [`${c}+A`, 'Select all steps of the event'], [`${c}+C, ${c}+X, ${c}+V`, 'Copy, cut and paste'], [`${c}+D`, 'Duplicate'], ['Delete', 'Delete what is selected'], ['Arrow keys', 'Move between boxes in the tree'], ['Enter', 'Edit the selected box'], ['Esc', 'Clear the selection'], [`${c}+F`, 'Find in this mod'], [`${c}+Z, ${c}+Y`, 'Undo and redo'], [`${c}+S`, 'Save a project file'], [`${c}+scroll`, 'Zoom'], ...(Parts.of(P, 'interface').length ? [['Arrow keys', 'In the interface preview: move a panel 1 pixel, with Shift 10'], ['Alt+drag', 'In the interface preview: move a panel without snapping'], ['Double-click', 'In the interface preview: edit a text of a panel']] : []), ['?', 'Show this list']];
    const d = dialog('Keyboard shortcuts', h('table.tbl', null, h('tbody', null, rows.map(([a, b]) => h('tr', null, h('td', null, h('code', null, a)), h('td', null, b))))), [h('button', { onclick: () => d.close() }, 'Close')]);
  }
  /* The nearest box in a direction. Left and right stay in the row. */
  function step(dir) {
    const cur = view.querySelector('.node.sel') || view.querySelector('.node'); if (!cur) return;
    const c = n => { const r = n.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, [x, y] = c(cur), side = dir[0] !== 0; let best = null, low = Infinity;
    for (const n of view.querySelectorAll('.node')) {
      if (n === cur) continue; const [a, b] = c(n), dx = (a - x) / zoom, dy = (b - y) / zoom, on = side ? dx * dir[0] : dy * dir[1], off = Math.abs(side ? dy : dx);
      if (on < 20 || (side && off > 40)) continue; const cost = side ? on : on * 3 + off; if (cost < low) { low = cost; best = n; }
    }
    if (!best) return; const k = best.dataset.node, b = k === 'entry' ? { step: 'entry', i: null } : boxOf(k); select(best.dataset.uid, b.step, b.i); view.querySelector('.node.sel')?.focus({ preventScroll: true });
  }
  $('#find').oninput = () => renderSide();
  $('#find').onkeydown = e => { if (e.key === 'Escape') { e.target.value = ''; renderSide(); } else if (e.key === 'Enter' && e.target.value.trim()) $('#events .item')?.click(); };

  /* ================= fields ================= */
  const lab = (l, ...x) => h('label.f', null, h('span', null, l), x);
  const txt = (o, p, k, opt = {}) => h(opt.area ? 'textarea' : 'input', { 'data-k': k, value: o[p] ?? '', placeholder: opt.ph, rows: opt.rows, 'aria-label': opt.al,
    oninput: e => edit(() => { o[p] = e.target.value; }, { key: k, light: true }), onchange: opt.done });
  const num = (o, p, k, al) => h('input.num', { type: 'number', min: 1, step: 1, 'data-k': k, value: o[p] ?? '', 'aria-label': al || p,
    oninput: e => edit(() => { if (e.target.value === '') delete o[p]; else o[p] = Number(e.target.value); }, { key: k, light: true }) });
  const pick = (val, opts, fn, k, al) => h('select', { 'data-k': k, 'aria-label': al, value: val, onchange: e => fn(e.target.value) },
    (opts.some(o => o[0] === val) ? opts : [[val, val ? `${val} (unknown)` : 'Choose…'], ...opts]).map(([v, l]) => h('option', { value: v ?? '' }, l)));
  const name = (val, k, fn, al, list) => h('input.mono', { 'data-k': k, value: val ?? '', list, spellcheck: 'false', 'aria-label': al,
    onchange: e => { const v = C.slug(e.target.value, ''); if (v === val) e.target.value = val; else fn(v); } });
  function timeIn(o, p, k) {
    const t = o[p]; let unit = !t || t % C.YEAR === 0 ? C.YEAR : t % C.MONTH === 0 ? C.MONTH : 1;
    const n = h('input.num', { type: 'number', min: 0, step: 'any', 'data-k': k, value: t ? t / unit : '', 'aria-label': 'Time' });
    const set = () => edit(() => { const v = Math.round(n.value * unit); if (n.value === '') delete o[p]; else o[p] = v; }, { key: k, light: true });
    n.oninput = set;
    return [n, h('select', { 'aria-label': 'Unit', value: unit, 'data-k': k + 'u', onchange: e => { unit = +e.target.value; set(); } }, [[C.YEAR, 'years'], [C.MONTH, 'months'], [1, 'ticks']].map(([v, l]) => h('option', { value: v }, l)))];
  }
  const resIn = (o, k, sci = true) => pick(o.resource, C.RES.filter(r => sci || r !== 'Science').map(r => [r, r]), v => edit(() => { o.resource = v; }), k, 'Resource');
  const del = (title, fn) => h('button.x', { title, 'aria-label': title, onclick: () => edit(fn) }, '✕');
  const WORDS = { scenario: 'Key of the crisis', response: 'What it does', modifier: 'Bonus', value: 'Amount', amount: 'Amount', resource: 'Resource', opinion: 'Reason', duration_ticks: 'For how long', marker: 'Marker id', planet_type: 'Planet type', origin: 'Origin', count: 'How many', flags: 'Flags, with commas between' };
  function param(o, p, t, k) {
    if (t === 'pct') return [h('input.num', { type: 'number', min: 0.1, max: 100, step: 'any', 'data-k': k + p, value: o[p] == null ? '' : o[p] / 10, 'aria-label': 'Percent', oninput: e => edit(() => { if (e.target.value === '') delete o[p]; else o[p] = Math.round(e.target.value * 10); }, { key: k + p, light: true }) }), h('span', null, '%'), has(C.EFFECTS, o.type) ? h('span.hint', { style: 'margin:0' }, 'Fades by a quarter every month.') : null];
    // The game's own crises have a number, those of mods a Key.
    if (t === 'crisis') return h('input.mono', { 'data-k': k + p, value: o[p] ?? '', list: 'crises', placeholder: 'yourname.crisis', title: 'The line "Key" in the file of the crisis', 'aria-label': WORDS[p], spellcheck: 'false', oninput: e => edit(() => { const v = e.target.value.trim(); o[p] = /^\d+$/.test(v) ? Number(v) : v; }, { key: k + p, light: true }) });
    if (t === 'reply') return pick(String(o[p] ?? ''), Object.entries(C.REPLIES), v => edit(() => { o[p] = Number(v); }), k + p, WORDS[p]);
    if (t === 'num' || t === 'int') return num(o, p, k + p); if (t === 'res') return resIn(o, k + p); if (t === 'time') return timeIn(o, p, k + p);
    if (t === 'flag') return name(o[p], k + p, v => edit(() => { o[p] = v; }), p === 'flag' ? 'Flag' : WORDS[p], p === 'flag' ? 'flags' : null);
    if (t === 'flags') return h('input.mono', { 'data-k': k + p, value: (o[p] || []).join(', '), 'aria-label': 'Flags', spellcheck: 'false', onchange: e => edit(() => { o[p] = [...new Set(e.target.value.split(/[\s,]+/).map(x => C.slug(x, '')).filter(Boolean))]; }) });
    // Names from the game. Another one can be typed, for what this tool has not seen yet.
    if (t === 'str') return pick(o[p], [...Object.entries(C.VALUES[p]), ['__own', 'Other…']], async v => {
      if (v !== '__own') return edit(() => { o[p] = v; });
      const box = h('input', { 'aria-label': 'Name in the game' }), d = dialog('Another ' + WORDS[p].toLowerCase(), h('div', null, h('p', null, 'Write it exactly as the game does, capital letters too. A wrong name can stop all mods from loading.'), box),
        [h('button', { onclick: () => { d.close(); render(); } }, 'Cancel'), h('button.primary', { onclick: () => { const v2 = box.value.trim(); d.close(); if (v2) edit(() => { o[p] = v2; }); else render(); } }, 'Use it')]); box.focus();
    }, k + p, WORDS[p]);
    return txt(o, p, k + p, { ph: 'Something happened.', al: 'Message' });
  }
  const params = (o, def, k) => !def.seen ? Object.entries(def.f).map(([p, t]) => param(o, p, t, k))
    : h('div.grow', null, Object.entries(def.f).map(([p, t]) => [h('div.lbl', null, p === 'text' ? 'Text' : WORDS[p]), h('div.line', null, param(o, p, t, k))]));
  function rawBox(value, k, apply) {
    return h('textarea.mono', { 'data-k': k, rows: 3, spellcheck: 'false', 'aria-label': 'JSON', value: JSON.stringify(value, null, 2),
      onchange: e => { try { const v = C.parseLoose(e.target.value); if (!isObj(v)) throw new Error('Write one { … } object'); edit(() => apply(v)); } catch (x) { toast('Not applied. ' + x.message, true); } } });
  }
  const typeOpts = (defs, now) => [...Object.entries(defs).filter(([k, d]) => !d.own || k === now || curEv()?.data.entry?.scope === 'manual').map(([k, d]) => [k, d.label]), ['__raw', 'Other (write JSON)']];
  function typed(list, i, defs, k, what) {
    const o = list[i], d = has(defs, o.type) ? defs[o.type] : null;
    const type = v => edit(() => { list[i] = v === '__raw' ? { type: 'type_name' } : { type: v, ...clone(defs[v].def) }; });
    return h('div', null, h('div.line', null, pick(d ? o.type : '__raw', typeOpts(defs, o.type), type, k + 't', what), del('Remove', () => list.splice(i, 1))),
      d ? (Object.keys(d.f).length ? h('div.line', { style: 'padding-left:14px' }, params(o, d, k)) : null) : rawBox(o, k + 'raw', v => { list[i] = v; }));
  }
  /* Fields this tool does not know stay editable here. */
  let advOpen = false; // stays as the person left it, also when the panel is drawn again
  const extraKeys = (o, known) => Object.keys(o).filter(x => !known.includes(x));
  function advanced(force, ...kids) {
    const d = h('details.adv', { open: advOpen || force ? '' : null }, h('summary', { onclick: () => { advOpen = !d.open; } }, 'Advanced'), kids);
    return d;
  }
  function extras(o, known, k, what) {
    const ex = {}; Object.keys(o).filter(x => !known.includes(x)).forEach(x => { ex[x] = o[x]; });
    return h('div', { style: 'margin-top:12px' }, h('div.lbl', null, `Extra fields of ${what}`), h('p.hint', null, 'For features that this tool has no form for.'),
      rawBox(ex, k + 'extra', v => {
        const clash = Object.keys(v).find(x => known.includes(x)); if (clash) return toast(`"${clash}" has its own field above.`, true);
        const t = { ...clone(o), ...v }; Object.keys(ex).forEach(x => { if (!has(v, x)) delete t[x]; });
        Object.keys(ex).forEach(x => delete o[x]); Object.assign(o, v);
      }));
  }
  const slot = (where) => h('div', { 'data-slot': JSON.stringify(where) });
  function fillProblems() {
    document.querySelectorAll('#panel [data-slot]').forEach(s => {
      const w = JSON.parse(s.dataset.slot);
      s.replaceChildren(...problems.filter(p => p.lvl !== 'info' && p.uid === sel.uid && (w.entry ? p.entry : p.step === w.step && (p.choice ?? null) === (w.choice ?? null))).map(p => h('div.inl', { class: p.lvl }, p.msg)));
    });
  }
  const probBtn = (p, before) => h('button.prob', { class: p.lvl, onclick: () => { before && before(); if (p.mod) { sel = { ...sel, view: 'mod' }; render(); } else if (p.part) { tab = 'edit'; selectPart(p.part); } else { tab = 'edit'; select(p.uid, p.entry ? 'entry' : p.step, p.choice ?? null); } } }, p.msg,
    h('small', null, p.mod ? 'Mod details' : p.part ? Parts.title(Parts.list(P).find(x => x.uid === p.part)) : `${C.evTitle(P.events.find(e => e.uid === p.uid).data)}, ${p.entry ? 'start rules' : 'step ' + p.step + (p.choice != null ? `, answer ${p.choice + 1}` : '')}`));

  /* ================= drawing: right panel ================= */
  const isLook = () => sel.view === 'part' && curPart()?.kind === 'interface';
  function renderPanel() {
    const pn = $('#panel'); if (!P) return pn.replaceChildren();
    const e = curEv();
    if (tab === 'edit' && manyEv.size) return pn.replaceChildren(...eventsPanel());
    if (tab === 'edit' && many.size) return pn.replaceChildren(...boxesPanel(e.data));
    if (tab === 'problems') return pn.replaceChildren(...(problems.length ? problems.map(p => probBtn(p)) : [h('p', null, 'No problems found.')]), h('p.hint', null, 'Checked against the public guide for ORION 0.3.5 and events from the game itself. The game has the last word.'));
    if (isLook() && tab === 'edit') return; // made together with the picture
    if (sel.view === 'part') return pn.replaceChildren(...(tab === 'json' ? partJson() : partPanel()).flat(9).filter(Boolean));
    if (sel.view === 'mod' && tab === 'edit') return pn.replaceChildren(h('p.hint', { style: 'margin:0' }, e ? 'You are changing the mod details. Choose something on the left to work on it.' : 'You are changing the mod details. Add what you want to make on the left: an event, an empire or something else.'));
    if (!e) return pn.replaceChildren(h('p.hint', null, 'Choose something on the left, or add what you want to make.'));
    pn.replaceChildren(...({ edit: sel.node === 'entry' ? entryPanel : stepPanel, play: playPanel, routes: routesPanel, json: jsonPanel }[tab])(e.data, e).flat(9).filter(Boolean));
    fillProblems();
  }

  function trigger(ev) {
    const en = ev.entry;
    const isGroup = t => t.type === 'all' || t.type === 'any';
    const row = (t, set, k) => {
      const neg = t.type === 'negate' && t.children?.length === 1 && t.children[0].type !== 'negate', x = neg ? t.children[0] : t;
      const put = v => set(neg ? { type: 'negate', children: [v] } : v);
      const not = pick(neg ? 'not' : 'is', [['is', 'If'], ['not', 'If not']], v => edit(() => set(v === 'not' ? { type: 'negate', children: [x] } : x)), k + 'n', 'If or if not'); not.style.cssText = 'flex:none;width:76px';
      const head = r => h('div.line', null, not, r, del('Remove condition', () => set(null)));
      if (isGroup(x)) return h('div.group', null, head(pick(x.type, [['all', 'all of these'], ['any', 'any of these']], v => edit(() => { x.type = v; }), k + 'g', 'Group')), kids(x, k));
      const d = has(C.CONDS, x.type) ? C.CONDS[x.type] : null;
      return h('div', null, head(pick(d ? x.type : '__raw', [...typeOpts(C.CONDS), ['all', 'Group: all of…'], ['any', 'Group: any of…']],
        v => edit(() => put(v === 'all' || v === 'any' ? { type: v, children: d ? [x] : [] } : v === '__raw' ? { type: 'type_name' } : { type: v, ...clone(C.CONDS[v].def) })), k + 't', 'Condition')),
        d ? (Object.keys(d.f).length ? h('div.line', { style: 'padding-left:82px' }, params(x, d, k)) : null) : rawBox(x, k + 'raw', put));
    };
    const kids = (g, k) => { const ch = g.children = g.children || []; return [ch.map((c, i) => row(c, v => { v ? ch[i] = v : ch.splice(i, 1); }, k + i + '.')), h('button.link', { onclick: () => edit(() => ch.push({ type: 'tick_at_least', tick: C.YEAR })) }, '+ Condition')]; };
    const add = c => edit(() => { const t = en.trigger; en.trigger = !t ? c : t.type === 'all' ? ((t.children = t.children || []).push(c), t) : { type: 'all', children: [t, c] }; });
    const t = en.trigger, setRoot = v => { if (v) en.trigger = v; else delete en.trigger; };
    let hasHuman = false; C.walkTrigger(t, (x, n) => { if (x.type === 'is_ai_controlled' && n) hasHuman = true; });
    return h('div', null,
      !t ? h('p.hint', null, 'No conditions: every empire can get this event.')
        : t.type === 'all' && t.children ? [h('p.hint', { style: 'margin-bottom:8px' }, 'All of these must be true.'), t.children.map((c, i) => row(c, v => { v ? t.children[i] = v : t.children.splice(i, 1); if (!t.children.length) setRoot(null); else if (t.children.length === 1) setRoot(t.children[0]); }, 't' + i + '.'))]
          : row(t, setRoot, 't.'),
      h('div.row', null, h('button.link', { onclick: () => add({ type: 'tick_at_least', tick: C.YEAR }) }, '+ Condition'), hasHuman ? null : h('button.link', { onclick: () => add(human()) }, '+ Only human players')));
  }
  // Both halves of an event stay one click away, also when the tree is scrolled.
  const lastStep = {};
  function editSwitch(ev) {
    const on = sel.node === 'entry', back = has(ev.steps, lastStep[sel.uid]) ? lastStep[sel.uid] : ev.start; if (!on) lastStep[sel.uid] = sel.node;
    return h('div.seg.wide', null, h('button', { class: on ? 'on' : '', onclick: () => select(sel.uid, 'entry') }, 'Start rules'),
      h('button', { class: on ? '' : 'on', disabled: !has(ev.steps, back), onclick: () => (on || sel.choice != null) && select(sel.uid, back) }, on ? 'Story step' : 'Step: ' + (ev.steps[sel.node].title || sel.node)));
  }
  function idBox(ev, e) {
    const box = name(ev.id, 'evid', v => changeId(e, v, 'Change the event id?'), 'Event id');
    // Only a mod that uses codes points out an id without one.
    const pre = C.codedPrefix(P) || P.prefix, coded = !!C.codedPrefix(P), fits = x => x.startsWith(pre + '_');
    const note = h('div.inl.warn', { hidden: !coded || fits(ev.id) }, `This id does not have the code of your other events, ${pre}.`);
    box.oninput = () => { note.hidden = !coded || fits(C.slug(box.value, '')); };
    const make = () => {
      const typed = C.slug(box.value, ''), others = P.events.filter(x => x !== e).map(x => x.data.id);
      // Text that was not confirmed yet is only a hint here, so it must not ask for a change of its own.
      box.value = ev.id; note.hidden = !coded || fits(ev.id);
      const base = fits(typed) ? (typed === ev.id ? C.slug(C.evTitle(ev), 'event') : typed) : typed || ev.id, id = C.unique(C.prefixed(base, pre).slice(0, 96), others);
      if (id === ev.id) return toast(typed === ev.id ? 'This id already fits the event.' : 'The old id is back.');
      changeId(e, id, coded ? 'Generate a unique id?' : 'Change the event id?', pre);
    };
    return [lab('Event id and file name', box, h('p.hint', null, idFollows(e) ? 'Follows the title until you export the mod. Saved games use this id, so it stays the same after that.' : 'Unique across all mods. Do not change it after you publish: saved games use it.')), note,
      // Pressing the button must not take the focus first: that would confirm half-typed text.
      h('div.row', { style: 'margin:8px 0 14px' }, h('button', { onpointerdown: x => x.preventDefault(), onmousedown: x => x.preventDefault(), onclick: make }, coded ? 'Generate unique id' : 'Make id from title'))];
  }
  async function changeId(e, id, title, pre) {
    const old = e.data.id;
    if (!id) { render(); return toast('An event needs an id. The old one is back.', true); }
    const sure = await ask(title, `${old} becomes ${id}. Are you sure? If you have published this mod, saved games that use the event lose track of it.`, [['Cancel', 0], ['Change id', 1, 1]]);
    if (sure !== 1) return render();
    edit(() => { e.data.id = id; Parts.of(P, 'crisis').forEach(x => { if (x.data.Story === old) x.data.Story = id; }); if (pre) P.prefix = pre; else e.auto = false; }); toast('Id changed.', false, true);
  }
  function entryPanel(ev, e) {
    ev.entry = ev.entry || { scope: 'faction' };
    const en = ev.entry, ch = ev.chain, cs = chains();
    const pct = h('input.num', { type: 'number', min: .1, max: 100, step: .1, 'data-k': 'chance', placeholder: '100', value: en.chance != null ? en.chance / 10 : '', 'aria-label': 'Chance in percent',
      oninput: x => { edit(() => { const v = Math.round(x.target.value * 10); if (x.target.value === '' || v === 1000) delete en.chance; else en.chance = v; }, { key: 'chance', light: true }); hint.textContent = chanceHint(); } });
    const chanceHint = () => !en.chance ? 'Always starts when it can.' : en.scope === 'survey' ? 'For each survey that fits the conditions.' : `On average after about ${C.time(Math.max(1, Math.round(1000 / en.chance)) * C.MONTH)} of checks.`;
    const hint = h('span.hint', null, chanceHint());
    return [editSwitch(ev), slot({ entry: true }), h('h2', null, 'Start rules'), h('p.hint', { style: 'margin:-8px 0 14px' }, 'When does this event start, and for whom?'), startedByBox(e),
      lab('Checked', pick(en.scope, Object.entries(C.SCOPES).filter(([v]) => v !== 'manual' || en.scope === v), v => edit(() => C.setScope(ev, v)), 'scope')),
      en.site || (en.scope === 'faction' && Object.values(ev.steps).some(s => s.kind === 'research')) ? lab('Place', pick(en.site || '', [['', 'No place'], ['galactic_core', 'The black hole at the heart of the galaxy']], v => edit(() => { if (v) en.site = v; else delete en.site; C.setScope(ev, en.scope); }), 'site')) : null,
      en.scope === 'manual' ? null : lab('Only for one empire', Parts.of(P, 'empire').length ? pick(en.faction_id == null ? '' : String(en.faction_id), [['', 'Every empire'], ...Parts.of(P, 'empire').map(x => [String(x.data.FactionId), Parts.title(x)])], v => edit(() => { if (v) en.faction_id = Number(v); else delete en.faction_id; }), 'fidp', 'Only for one empire') : null, Parts.of(P, 'empire').length ? null : h('input', { type: 'number', min: 1, step: 1, 'data-k': 'fid', placeholder: 'Every empire', value: en.faction_id ?? '', oninput: x => edit(() => { const v = Number(x.target.value); if (v) en.faction_id = v; else delete en.faction_id; }, { key: 'fid', light: true }) }), h('p.hint', null, 'Optional. The line FactionId in the file of that empire.')),
      h('div.lbl', null, 'Chance each time (%)'), h('div.line', { style: 'margin-bottom:12px' }, pct, hint),
      lab('How often', pick(en.repeat || 'once_per_empire', Object.entries(C.REPEATS).filter(([v]) => v !== 'once_per_site' || en.scope === 'survey'), v => edit(() => { if (v === 'repeatable') { en.repeat = v; en.cooldown_ticks = en.cooldown_ticks || 1440; } else { if (v === 'once_per_site') en.repeat = v; else delete en.repeat; delete en.cooldown_ticks; } }), 'repeat')),
      en.repeat === 'repeatable' ? [h('div.lbl', null, 'Wait between two starts'), h('div.line', null, timeIn(en, 'cooldown_ticks', 'cool'))] : null,
      h('h3', null, 'Conditions'), trigger(ev),
      h('h3', null, 'Chain'),
      lab('Part of a longer story', pick(ch ? ch.id : '', [['', 'No, a single event'], ...cs.map(c => [c.id, c.title || c.id]), ['__new', 'New chain…']], v => edit(() => {
        if (!v) { delete ev.chain; Object.values(ev.steps).forEach(s => delete s.chapter); }
        else ev.chain = v === '__new' ? { id: C.unique(C.slug(ev.id + '_chain'), cs.map(c => c.id)), title: C.evTitle(ev), chapters: 2 } 
          : clone(cs.find(c => c.id === v));
        if (v && v !== '__new' && has(ev.steps, ev.start)) {
          const told = P.events.filter(x => x !== e && x.data.chain?.id === v).flatMap(x => C.chaptersOf(x.data)); let n = 1; while (told.includes(n)) n++;
          Object.values(ev.steps).forEach(s => delete s.chapter); if (n > 1) ev.steps[ev.start].chapter = n;
          if (n > (ev.chain.chapters || 0)) { ev.chain.chapters = n; syncChain(ev.chain); }
        }
      }), 'chain')),
      ch ? [lab('Chain title', h('input', { 'data-k': 'ctitle', value: ch.title || '', oninput: x => edit(() => { ch.title = x.target.value; syncChain(ch); }, { key: 'ctitle', light: true }) })),
        h('div.two', null, lab('Chapters in total', h('input', { type: 'number', min: 1, 'data-k': 'cchap', value: ch.chapters ?? '', oninput: x => edit(() => { ch.chapters = Number(x.target.value); syncChain(ch); }, { key: 'cchap', light: true }) })),
          has(ev.steps, ev.start) ? lab('This event opens in chapter', h('input', { type: 'number', min: 1, 'data-k': 'echap', value: C.chapterOf(ev), oninput: x => edit(() => { const s = ev.steps[ev.start], v = Number(x.target.value); if (v > 1) s.chapter = v; else delete s.chapter; }, { key: 'echap', light: true }) })) : null),
        h('p.hint', null, 'Title and chapters change in every event of the chain together.')] : null,
      h('h3', null, 'Event'),
      idBox(ev, e),
      h('div.row', null, h('button', { title: 'Ctrl+D', onclick: () => { manyEv = new Set([e.uid]); duplicate(); } }, 'Duplicate event'),
        h('button.danger', { onclick: () => removeEvents([e]) }, delLabel(e))),
      advanced(extraKeys(ev, C.KNOWN.event).length || extraKeys(en, C.KNOWN.entry).length, en.scope === 'survey' ? h('label.row.nw', null, h('input', { type: 'checkbox', checked: !!en.unmarked, onchange: x => edit(() => { if (x.target.checked) en.unmarked = true; else delete en.unmarked; }) }), h('span', null, 'Unmarked, like the surveys in the game itself')) : null, extras(en, C.KNOWN.entry, 'en', 'the start rules'), extras(ev, C.KNOWN.event, 'ev', 'the event'))];
  }

  function nextPick(ev, o, me, k, endLabel, f = 'next', al = 'Then goes to') {
    return pick(o[f] || '', [['', endLabel], ...Object.keys(ev.steps).filter(n => n !== me).map(n => [n, stepTitle(ev, n) === n ? n : `${stepTitle(ev, n)} (${n})`]), ...Object.keys(C.KINDS).map(x => ['+' + x, `+ New: ${C.KINDS[x].toLowerCase()}`])],
      v => edit(() => { if (!v) delete o[f]; else if (v[0] === '+') addStep(ev, o, v.slice(1), f); else o[f] = v; }), k, al);
  }
  function effectsBox(ev, o, k) {
    const list = o.effects || [], auto = e => e.type === 'roll_variable' && Object.values(ev.steps).some(s => s.months_from === e.variable);
    return [h('div.lbl', { style: 'margin-top:8px' }, 'What happens'), list.map((x, j) => auto(x) ? null : typed(list, j, C.EFFECTS, `${k}e${j}`, 'Effect')),
      h('button.link', { onclick: () => edit(() => { (o.effects = o.effects || []).push({ type: 'add_resource', resource: 'Minerals', amount: 100 }); }) }, '+ Effect'), h('div', { style: 'height:10px' })];
  }
  function researchBox(ev, n, s, k) {
    const m = C.monthsOf(ev, s) || {}, box = (p, al) => h('input.num', { type: 'number', min: 1, step: 1, 'data-k': k + p, value: m[p] ?? '', 'aria-label': al, onchange: e => edit(() => { const v = Math.max(1, Math.round(Number(e.target.value)) || 1), o = { min: m.min || v, max: m.max || v, [p]: v }; if (o.min > o.max) o[p === 'min' ? 'max' : 'min'] = v; C.setMonths(ev, n, o.min, o.max); }) });
    return [h('p.hint', null, 'The science ship stays at the planet and works. It cannot do anything else until it is done.'), h('div.lbl', null, 'Months of work'), h('div.line', { style: 'margin-bottom:12px' }, box('min', 'Shortest'), h('span', null, 'to'), box('max', 'Longest'), h('span.hint', null, 'The game picks a number between them.'))];
  }
  function branchBox(ev, n, s, k) {
    // The percentages follow while you type, for all results together.
    const bs = s.branches || [], share = b => { const sum = bs.reduce((a, x) => a + (Number(x.weight) || 0), 0); return `= ${sum ? Math.round((Number(b.weight) || 0) / sum * 100) : 0}% chance`; };
    const hints = bs.map(b => h('span.hint.grow', { style: 'margin:0' }, share(b)));
    const mode = w => edit(() => { if (w) s.weighted = true; else delete s.weighted; bs.forEach(b => { if (w) { delete b.condition; b.weight = b.weight || 50; } else { delete b.weight; b.condition = b.condition || clone({ type: 'planet_count_at_least', ...C.CONDS.planet_count_at_least.def }); } }); });
    return [h('p.hint', null, 'The player does not see this step. The story goes straight on to one of the results.'),
      lab('What decides', pick(s.weighted ? 'w' : 'c', [['w', 'Chance'], ['c', 'Conditions, first one that is true']], v => mode(v === 'w'), k + 'mode')),
      h('h3', null, 'Results'), bs.map((b, i) => h('div.card', null, h('div.body', { style: 'border:0' },
        h('div.line', { oninput: () => hints.forEach((x, j) => { x.textContent = share(bs[j]); }) }, s.weighted ? [num(b, 'weight', `${k}b${i}w`, 'Chance of result ' + (i + 1)), hints[i]] : h('span.grow', null, 'Result ' + (i + 1)), del('Remove result', () => bs.splice(i, 1))),
        s.weighted ? null : h('div', null, (() => { const box = [b.condition], neg = b.condition?.type === 'negate' && b.condition.children?.length === 1, t = neg ? b.condition.children : box;
          const x = t[0], d = x && has(C.CONDS, x.type) ? C.CONDS[x.type] : null, put = v => { b.condition = neg ? { type: 'negate', children: [v] } : v; };
          return [h('div.line', null, pick(neg ? 'not' : 'is', [['is', 'If'], ['not', 'If not']], v => edit(() => { b.condition = v === 'not' ? { type: 'negate', children: [x] } : x; }), `${k}b${i}n`, 'If or if not'), pick(d ? x.type : '__raw', typeOpts(C.CONDS), v => edit(() => put(v === '__raw' ? { type: 'type_name' } : { type: v, ...clone(C.CONDS[v].def) })), `${k}b${i}c`, 'Condition')),
            d ? h('div.line', null, params(x, d, `${k}b${i}p`)) : rawBox(x || {}, `${k}b${i}raw`, put)]; })()),
        lab('Then goes to', nextPick(ev, b, n, `${k}b${i}next`, 'Choose…'))))),
      h('button', { onclick: () => edit(() => { const b = { id: C.unique('result_' + (bs.length + 1), bs.map(x => x.id)) }; if (s.weighted) b.weight = 50; else b.condition = { type: 'planet_count_at_least', ...clone(C.CONDS.planet_count_at_least.def) }; (s.branches = s.branches || []).push(b); }) }, '+ Add result'), h('div', { style: 'height:14px' }),
      lab(s.weighted ? 'If the game cannot roll' : 'If none is true', nextPick(ev, s, n, k + 'fb', 'Choose…', 'fallback', 'Otherwise goes to'))];
  }
  const tokens = (o, k, place) => h('div.row', { style: 'margin:-8px 0 12px' }, [['{faction_name}', 'Empire name'], ['{planet_name}', 'Planet name'], ...(place ? [['{system_name}', 'System name']] : [])].map(([t, l]) => h('button.link', { title: 'Insert ' + t, onclick: () => {
    const a = document.querySelector(`[data-k="${k}"]`), v = o.text || '', i = a?.selectionStart ?? v.length, j = a?.selectionEnd ?? i; edit(() => { o.text = v.slice(0, i) + t + v.slice(j); }); const b = document.querySelector(`[data-k="${k}"]`); b?.focus(); b?.setSelectionRange(i + t.length, i + t.length); } }, '+ ' + l)));
  function stepPanel(ev) {
    const n = sel.node, s = ev.steps[n], k = `s.${n}.`;
    const rename = v => { if (!v || (v !== n && has(ev.steps, v))) { toast(v ? 'Another step has that name.' : 'Use letters a–z, digits and _.', true); return render(); } edit(() => { C.renameStep(ev, n, v); if (sel.node === n) sel.node = v; }); };
    const autoName = () => { if (/^step_\d+$/.test(n) && s.title && has(ev.steps, n) && ev.steps[n] === s) { const v = C.unique(C.slug(s.title, n).slice(0, 40), Object.keys(ev.steps)); if (v !== n) edit(() => { C.renameStep(ev, n, v); if (sel.node === n) sel.node = v; }, { key: k + 'title' }); } if (sel.node === ev.start) followTitle(curEv()); };
    if (s.kind === 'choice' && s.choices?.[sel.choice]) return answerPanel(ev, n, s, s.choices[sel.choice], sel.choice);
    const known = has(C.KINDS, s.kind) ? C.KNOWN.step : ['kind', 'chapter', 'title', 'text'];
    return [editSwitch(ev), 
      h('div.lbl', null, 'Kind of step'), h('div.kinds', null, Object.entries(C.KINDS).map(([v, l]) => h('button', { 'data-k': k + 'kind.' + v, 'aria-pressed': String(s.kind === v), class: s.kind === v ? 'on' : '', onclick: () => s.kind !== v && edit(() => { const m = s.months_from; setKind(s, v); if (v === 'research') s.months_from = m; complete(ev, n, v === 'research' ? null : m); sel.choice = null; }) }, l))),
      has(C.KINDS, s.kind) ? null : h('p', null, `Step kind: ${s.kind || 'none'}`),
      slot({ step: n }),
      s.kind === 'wait' ? [h('div.lbl', null, 'Wait for'), h('div.line', { style: 'margin-bottom:12px' }, timeIn(s, 'ticks', k + 'ticks'))] : null,
      s.kind === 'research' ? researchBox(ev, n, s, k) : s.kind === 'branch' ? branchBox(ev, n, s, k) : null,
      s.kind === 'branch' ? null : lab(s.kind === 'wait' ? 'Title (optional)' : 'Title', txt(s, 'title', k + 'title', { ph: 'Drifting Cargo', done: autoName })),
      s.kind === 'branch' ? null : lab(s.kind === 'wait' ? 'Text (optional)' : 'Text', txt(s, 'text', k + 'text', { area: 1, rows: s.kind === 'wait' ? 2 : 5, ph: 'Patrol ships of {faction_name} have found something…' })), s.kind === 'branch' ? null : tokens(s, k + 'text', C.hasPlace(ev)),
      ['action', 'wait', 'research'].includes(s.kind) ? lab(s.kind === 'research' ? 'When the work is done' : 'Then goes to', nextPick(ev, s, n, k + 'next', 'Choose…', 'next', s.kind === 'research' ? 'When the work is done' : 'Then goes to')) : null,
      s.kind === 'research' ? lab('If the ship leaves early', nextPick(ev, s, n, k + 'abandon', 'Choose…', 'abandon', 'If the ship leaves early')) : null,
      s.kind === 'action' || s.kind === 'end' ? effectsBox(ev, s, k) : null,
      s.kind === 'end' ? startsBox(ev, n, s, null, k) : null,
      s.kind === 'choice' ? [h('h3', null, 'Answers'), (s.choices || []).map((c, i) => answerRow(ev, n, s, c, i)), h('button', { onclick: () => edit(() => addChoice(ev, n)) }, '+ Add answer'),
        h('label.row.nw', { style: 'margin:14px 0 8px' }, h('input', { type: 'checkbox', checked: has(s, 'timeout_ticks') && s.timeout_ticks !== -1, 'data-k': k + 'timeout', onchange: x => edit(() => { if (x.target.checked) s.timeout_ticks = 180; else delete s.timeout_ticks; }) }), h('span', null, 'Give the player a time limit')),
        has(s, 'timeout_ticks') && s.timeout_ticks !== -1 ? [h('div.line', null, timeIn(s, 'timeout_ticks', k + 'limit')), h('p.hint', null, 'When the time runs out, the game picks the default answer.')] : null] : null,
      advanced(extraKeys(s, known).length,
        lab('Step name', name(n, k + 'name', rename, 'Step name'), h('p.hint', null, 'Only used inside the file. Links follow when you rename.')),
        ev.chain ? lab('Chapter from this step on (optional)', num(s, 'chapter', k + 'chapter')) : null,
        h('div.row', null, ev.start === n ? h('span.hint', null, 'This is the first step.') : h('button', { onclick: () => edit(() => C.setStart(ev, n)) }, 'Make this the first step')),
        extras(s, known, k, 'this step')),
      h('div.row', { style: 'margin-top:16px' }, h('button.danger', { disabled: ev.start === n, title: ev.start === n ? 'Make another step the first one before you delete this' : '', onclick: removeMany }, 'Delete step'),
        h('button', { title: 'Ctrl+D', onclick: duplicate }, 'Duplicate step'), h('button', { title: 'Ctrl+C', onclick: copyMarked }, 'Copy step'),
        C.stepsAfter(ev, n).length > 1 ? h('button', { title: 'Selects this step and every step that can come after it', onclick: () => { many = new Set(C.stepsAfter(ev, n).map(x => 's:' + x)); render(); } }, 'Select with all after it') : null)];
  }
  const evLabel = e => (e.data.chain ? `Chapter ${C.chapterOf(e.data)}: ` : '') + C.evTitle(e.data);
  const answerLabel = a => a.i == null ? `${a.ev.chain ? `Chapter ${C.chapterOf(a.ev)}` : C.evTitle(a.ev)}: ${a.c.title || a.step}` : `${a.ev.chain ? `Chapter ${C.chapterOf(a.ev)}` : C.evTitle(a.ev)}: ${a.c.text || a.c.id}`;
  const linkRow = (text, go, off, al) => h('div.linkrow', null, h('button.t', { onclick: go }, text), h('button.x', { title: al, 'aria-label': al, onclick: off }, '✕'));
  /* Later events this answer starts. */
  function startsBox(ev, n, c, i, k) {
    const what = i == null ? c.title || n : c.text || c.id, it = i == null ? 'ending' : 'answer';
    const a = { uid: sel.uid, ev, c }, on = C.linksFrom(P.events, sel.uid, c), ch = C.chapterOf(ev), same = e => ev.chain && e.data.chain?.id === ev.chain.id;
    const rest = P.events.filter(e => e.uid !== sel.uid && !on.includes(e) && C.needs(e.data).length < 2 && !(same(e) && C.chapterOf(e.data) <= ch)).sort((x, y) => (same(y) ? 1 : 0) - (same(x) ? 1 : 0) || C.chapterOf(x.data) - C.chapterOf(y.data));
    const outcome = events => c.next ? null : outcomeText(C.outcomes(events, events.find(e => e.uid === sel.uid))[i == null ? `s:${n}` : `c:${n}:${i}`], ev), out = outcome(P.events);
    // What the first option means: how things end when this answer starts nothing.
    let bare = out;
    if (on.length && !c.next) { const copy = clone(P.events), me = copy.find(e => e.uid === sel.uid); on.forEach(e => C.unlink(copy, { uid: sel.uid, ev: me.data, c: i == null ? me.data.steps[n] : me.data.steps[n].choices[i] }, copy.find(x => x.uid === e.uid))); bare = outcome(copy); }
    const none = c.next ? (ev.chain ? 'None from this ' + it : 'Nothing') : bare?.cls === 'fin' ? bare.text : ev.chain ? 'None from this ' + it : 'Nothing';
    const one = on.length < 2, now = one && on[0], add = e => { edit(() => C.link(P.events, a, e)); toast(`“${what}” now starts ${evLabel(e)}`); };
    const pick = v => {
      const e = P.events.find(y => y.uid === v.replace('also:', ''));
      if (v === '+') { render(); return continueLater(ev, n, i); }
      if (v.startsWith('also:') || !one) return e && add(e);
      if (!v) { edit(() => C.unlink(P.events, a, now)); return toast(`“${what}” no longer starts ${evLabel(now)}`); }
      edit(() => { if (now) C.unlink(P.events, a, now); C.link(P.events, a, e); }); toast(`“${what}” now starts ${evLabel(e)}`);
    };
    const opts = (list, pre = '') => list.map(e => h('option', { value: pre + e.uid }, evLabel(e))), fresh = `+ New event${ev.chain ? ` for chapter ${ch + 1}` : ''}`;
    return h('div.linkbox', null, h('div.lbl', null, ev.chain ? 'Next chapter' : 'Starts another event later'),
      one ? null : on.map(e => linkRow('→ ' + evLabel(e), () => select(e.uid, 'entry'), () => edit(() => C.unlink(P.events, a, e)), 'Remove link')),
      h('select', { 'data-k': k + 'starts', 'aria-label': 'Starts event', value: now ? now.uid : '', onchange: x => pick(x.target.value) },
        one ? [h('option', { value: '' }, none), opts(now ? [now, ...rest].sort((x, y) => C.chapterOf(x.data) - C.chapterOf(y.data)) : rest), now ? h('optgroup', { label: 'Start as well' }, opts(rest, 'also:'), h('option', { value: '+' }, fresh)) : h('option', { value: '+' }, fresh)]
          : [h('option', { value: '' }, 'Start one more…'), opts(rest), h('option', { value: '+' }, fresh)]),
      now ? h('button.link', { onclick: () => select(now.uid, 'entry') }, 'Open ' + evLabel(now)) : null,
      out && (out.cls !== 'fin' || on.length) ? h('p.hint', null, `After this ${it}: `, h('span.out', { class: out.cls, style: 'display:inline' }, out.text), out.why ? '. ' + out.why : !on.length ? '. That chapter can start by itself, because no answer is chosen under its Started by.' : '') : null);
  }
  /* Answers in other events that start this one. */
  function startedByBox(e) {
    const into = C.linksInto(P.events, e), n = C.needs(e.data), ch = C.chapterOf(e.data), chain = e.data.chain, many = C.wants(e.data).length > n.length;
    const order = x => chain && x.ev.chain?.id === chain.id ? 0 : 1;
    const can = C.answersOf(P.events.filter(x => x !== e)).filter(a => !into.some(y => y.c === a.c) && !(chain && a.ev.chain?.id === chain.id && C.chapterOf(a.ev) >= ch)).sort((x, y) => order(x) - order(y));
    if (!into.length && !can.length && !n.length && !(chain && ch > 1)) return null;
    return h('div.linkbox', null, h('div.lbl', null, 'Started by'),
      into.map(a => linkRow('← ' + answerLabel(a), () => select(a.uid, a.step, a.i), () => edit(() => C.unlink(P.events, a, e)), 'Remove link')),
      many ? h('p.hint', null, 'This event counts several flags. Change them under Conditions.') : n.length > 1 ? h('p.hint', null, 'This event waits for more than one flag. Change them under Conditions.') : can.length ? h('select', { 'data-k': 'startedby', 'aria-label': 'Started by answer', value: '', onchange: x => { const a = can[x.target.value]; if (a) edit(() => C.link(P.events, a, e)); } },
        h('option', { value: '' }, into.length ? 'Add another answer…' : n.length ? 'Choose an answer…' : 'No answer, it starts by itself'), can.map((a, i) => h('option', { value: i }, answerLabel(a)))) : null,
      many ? null : h('p.hint', null, into.length > 1 ? 'Any one of these is enough.' : into.length ? into[0].i == null ? 'The event can only start after the story got here.' : 'The event can only start after the player picks this answer.' : n.length ? 'No answer starts this event, so it never happens.' : 'It follows only the rules below. Pick an answer here if it should wait for one.'));
  }
  /* Puts answer i in place j. An answer that is open stays open. */
  const moveAnswer = (s, i, j) => { if (i === j || j < 0 || j >= s.choices.length) return; const open = s.choices[sel.choice]; edit(() => { s.choices.splice(j, 0, s.choices.splice(i, 1)[0]); if (open) sel.choice = s.choices.indexOf(open); }); };
  const dropAnswer = (s, c, i) => { C.dropAnswers(s, [i]); sel.choice = null; };
  let dragged = null;
  /* One line per answer in the step. The answer itself opens in its own view. */
  function answerRow(ev, n, s, c, i) {
    const wrong = problems.some(p => p.lvl === 'error' && p.uid === sel.uid && p.step === n && p.choice === i);
    const arrow = (t, d, to) => h('button.x.mv', { title: t, 'aria-label': `${t}: ${c.text || 'answer ' + (i + 1)}`, 'data-k': `mv.${n}.${c.id}.${d}`, 'aria-disabled': to < 0 || to >= s.choices.length ? 'true' : null, onclick: () => moveAnswer(s, i, to) }, d);
    const card = h('div.card', { draggable: 'true' }, h('div.head', null, h('span.grip', { 'aria-hidden': 'true', title: 'Drag to change the order' }, '⠿'), h('button.t', { onclick: () => select(sel.uid, n, i) }, c.text || '(no text)'), wrong ? h('span.badge', null, 'to fix') : null, s.fallback === c.id ? h('span.hint', { style: 'margin:0' }, 'default') : null,
      s.choices.length > 1 ? [arrow('Move up', '↑', i - 1), arrow('Move down', '↓', i + 1)] : null, del('Delete answer', () => dropAnswer(s, c, i))));
    // Dropping on the upper half of a card puts the answer before it, on the lower half after it.
    const spot = e => { const b = card.getBoundingClientRect(), after = e.clientY > b.top + b.height / 2; return { after, to: i + (after ? 1 : 0) - (dragged.i < i + (after ? 1 : 0) ? 1 : 0) }; }, clear = () => card.classList.remove('before', 'after');
    card.ondragstart = e => { dragged = { s, i }; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', c.text || c.id); card.classList.add('drag'); };
    card.ondragover = e => { if (dragged?.s !== s) return; e.preventDefault(); clear(); const p = spot(e); if (p.to !== dragged.i) card.classList.add(p.after ? 'after' : 'before'); };
    card.ondragleave = clear; card.ondragend = () => { dragged = null; card.classList.remove('drag'); };
    card.ondrop = e => { if (dragged?.s !== s) return; e.preventDefault(); const { to } = spot(e), from = dragged.i; clear(); dragged = null; moveAnswer(s, from, to); };
    return card;
  }
  /* How often a computer empire picks this answer, compared to the others. */
  function aiBox(s, c, k) {
    const w = x => has(x, 'ai_weight') ? Math.max(0, x.ai_weight) : 1, hint = h('span.hint'), say = () => {
      const all = s.choices.reduce((n, x) => n + w(x), 0); hint.textContent = all ? `About ${Math.round(w(c) / all * 100)}% pick this one, if they can pay for every answer.` : '';
    };
    const box = num(c, 'ai_weight', k + 'ai', 'How often computer empires pick this'); box.placeholder = '1'; box.addEventListener('input', say); say();
    return [h('div.lbl', { style: 'margin-top:12px' }, 'How often computer empires pick this'), h('div.line', null, box, hint)];
  }
  function answerPanel(ev, n, s, c, i) {
    const k = `c.${n}.${i}.`, setId = v => { if (!v) return render(); const u = C.unique(v, s.choices.filter(x => x !== c).map(x => x.id)); edit(() => { if (s.fallback === c.id) s.fallback = u; c.id = u; }); };
    const list = (p, make) => edit(() => { (c[p] = c[p] || []).push(make); });
    return [editSwitch(ev),
      h('div.line', null, h('button.link', { style: 'text-align:left', onclick: () => select(sel.uid, n) }, '← Back to ' + (s.title || n))),
      h('h2', null, `Answer ${i + 1} of ${s.choices.length}`), slot({ step: n, choice: i }),
      s.fallback === c.id && (c.costs || []).length ? h('div.inl', null, 'This is the default answer, so it must be free. Remove the cost, or make another answer the default.') : null,
      lab('What the player clicks', txt(c, 'text', k + 'text', { done: () => { if (/^choice_\d+$/.test(c.id) && c.text && !/^(New|First|Second) answer$/.test(c.text)) setId(C.slug(c.text, c.id).slice(0, 40).replace(/_+$/, '')); } })),
      lab('Then goes to', nextPick(ev, c, null, k + 'next', ev.chain ? 'This chapter ends here' : 'The story ends here')),
      startsBox(ev, n, c, i, k),
      h('div.lbl', null, 'Costs'), (c.costs || []).map((x, j) => h('div.line', null, num(x, 'amount', `${k}k${j}a`, 'Amount'), resIn(x, `${k}k${j}r`, false), del('Remove cost', () => c.costs.splice(j, 1)))),
      h('button.link', { onclick: () => list('costs', { resource: 'Energy', amount: 100 }) }, '+ Cost'),
      h('div.lbl', { style: 'margin-top:8px' }, 'What happens'), (c.effects || []).map((x, j) => typed(c.effects, j, C.EFFECTS, `${k}e${j}`, 'Effect')),
      h('button.link', { onclick: () => list('effects', { type: 'add_resource', resource: 'Minerals', amount: 100 }) }, '+ Effect'),
      h('div', { style: 'height:10px' }),
      lab('Preview, shown before the player confirms', txt(c, 'preview', k + 'preview')),
      h('div', { style: 'margin:-8px 0 10px' }, h('button.link', { onclick: () => edit(() => { c.preview = C.describeChoice(c); }) }, 'Write it from costs and effects')),
      h('label.row.nw', null, h('input', { type: 'radio', name: 'fb' + n, checked: s.fallback === c.id, 'data-k': k + 'fb', onchange: () => edit(() => { s.fallback = c.id; }) }), h('span', null, 'Default answer. The game picks it if a time limit runs out. Must be free.')),
      aiBox(s, c, k),
      h('div.row', { style: 'margin-top:14px' }, h('button', { onclick: () => edit(() => addChoice(ev, n)) }, '+ Add answer')),
      advanced(extraKeys(c, C.KNOWN.choice).length, lab('Answer id', name(c.id, k + 'id', setId, 'Answer id')), extras(c, C.KNOWN.choice, k, 'this answer')),
      h('div.row', { style: 'margin-top:16px' }, h('button.danger', { onclick: removeMany }, 'Delete answer'), h('button', { title: 'Ctrl+D', onclick: duplicate }, 'Duplicate answer'), h('button', { title: 'Ctrl+C', onclick: copyMarked }, 'Copy answer'),
        i ? h('button', { onclick: () => moveAnswer(s, i, i - 1) }, 'Move up') : null, i < s.choices.length - 1 ? h('button', { onclick: () => moveAnswer(s, i, i + 1) }, 'Move down') : null)];
  }
  /* ---- guided and sandbox ---- */
  // Guided is the whole tool with a list of small tasks on top. It never locks anything, so switching is always safe.
  let mode = 'sandbox'; try { mode = localStorage.getItem('orion-mode') || mode; } catch {}
  const firstTime = () => { try { return !localStorage.getItem('orion-mode'); } catch { return false; } };
  function setMode(m) { mode = m; try { localStorage.setItem('orion-mode', m); } catch {} }
  /* What cannot be read from the mod itself: the open level, what was played, and what was looked at. Kept for each mod. */
  let tours = {}; try { tours = JSON.parse(localStorage.getItem('orion-tour')) || {}; } catch {}
  const tour = () => tours[P.id] = tours[P.id] || { at: 0, played: {} };
  function keepTour() { const ids = Object.keys(tours); if (ids.length > 60) ids.slice(0, ids.length - 60).forEach(x => delete tours[x]); try { localStorage.setItem('orion-tour', JSON.stringify(tours)); } catch {} }
  function noteTour() {
    const t = tour(), was = JSON.stringify(t);
    if (tab === 'play' && play) {
      const at = t.played[play.uid] = t.played[play.uid] || { ends: [] }, s = curEv()?.data.steps[play.step], end = play.path[play.path.length - 1];
      if (play.path.length > 1) at.tried = 1; if (play.played.length > 1) t.across = 1;
      if (play.path.length > 1 && (!s || s.kind === 'end') && !at.ends.includes(end)) at.ends.push(end);
    }
    if (fileAt) t.saved = 1;
    if (JSON.stringify(t) !== was) keepTour();
  }
  /* Shows where something is: opens the place, scrolls there and makes it blink. */
  let blink = null, blinkT;
  const blinkAt = () => typeof blink === 'string' ? document.querySelector(blink) : blink?.();
  function point(find) {
    document.querySelectorAll('.here').forEach(e => e.classList.remove('here'));
    if (sides.right) setSides({ right: false });
    blink = find; clearTimeout(blinkT); blinkT = setTimeout(() => { blink = null; document.querySelectorAll('.here').forEach(e => e.classList.remove('here')); }, 2600);
    const shut = blinkAt()?.closest('[data-sec][hidden]'); if (shut) openTab(shut.dataset.sec);
    const e = blinkAt(); if (!e) return;
    e.scrollIntoView({ block: 'center', inline: 'nearest' }); e.classList.add('here'); if (e.matches('input,textarea,select,button')) e.focus({ preventScroll: true });
  }
  const button = t => () => [...document.querySelectorAll('#panel button, #bar button, #top button')].find(b => b.textContent.trim() === t);
  /* Why a task matters and how to do it, shown under the one you are at. */
  const HOW = {
    'Make an event': 'An event is one story the player meets. Start with an empty one, or with a template that has the steps ready.',
    'Write a text that says what happened': 'Two or three sentences are enough. Say what happened and why it matters. “+ Empire name” puts in the name of the player’s empire.',
    'Give the player two answers': 'Good answers are both tempting. An easy one that costs little and a bold one that can pay off is a safe start.',
    'Let an answer give or cost something': 'An effect is what an answer does: give energy, take minerals, make people happier. The game shows it to the player.',
    'Press Play event and pick an answer': 'Plays the story here, as the player reads it. Nothing in your mod changes.',
    'Let an answer lead to a new step': 'Under “Then” of an answer, choose what comes next. The tree in the middle grows with it.',
    'Give the story two different endings': 'Let two answers lead to an ending of their own, so the choice matters.',
    'Give both endings a title and a text': 'An ending tells the player what came of their choice.',
    'Play it twice and reach two endings': 'Play it, choose the other way the second time, and check that both make sense.',
    'Set the chance to less than 100%': 'The game rolls once a month. With a low chance the event comes as a surprise instead of at once.',
    'Add a condition': 'Decides who gets the event. For example only empires at war, or only after ten years.',
    'Leave nothing red under Problems': 'Red means that the game would refuse it. Press a problem to go to the place where it is.',
    'Let an answer or an ending start a new event': 'The new event becomes the next chapter. It can come at once or months later.',
    'Write a text for the new event': 'Remind the player what they chose. Months may have passed in the game.',
    'Give the new event an answer': 'Even one answer, such as “Continue”, lets the player close the window.',
    'Play from the first event into the next one': 'At the end of the first event, press the button of the next chapter.',
    'Add a Science ship step': 'The story waits until a science ship has done the work at the planet.',
    'Let a Chance step follow': 'Luck decides which way the story goes. You set how likely each way is.',
    'Give an ending a reward': 'A step can have effects of its own, not only an answer.',
    'Say what your mod is about': 'One or two sentences. Players read them in the MODS page of the game.',
    'Save a project file on your computer': 'Your work is in this browser. A file is your copy if the browser is ever cleared, and you can open it on another computer.',
    'Export to ORION': 'Makes the ZIP for the game. The window tells where to put it and how to turn it on.',
    'Say who they are': 'Players read this when they choose an empire or meet it.',
    'Name their first ruler': 'Leave it empty and the game makes up a name.',
    'Choose their faction color': 'The color of their borders and ships on the map.',
    'Choose what they believe': 'Ethics decide which governments they can have, and how the AI plays them.',
    'Give the ruler a trait': 'A small strength or weakness for the whole empire. You can also make one of your own.',
    'Add a picture of the ruler': 'A PNG or JPG. Without one, the game uses a portrait of its own.',
    'Set aggressiveness, curiosity and greed': 'Only for when the AI plays them.',
    'Write a short text': 'One line that says what kind of person this is.',
    'Choose what it changes': 'Choose a bonus and how much. A good trait often has a price as well.',
    'Choose the AI behavior': 'Without at least one line the game does not load the trait.',
    'Choose the trait type': 'The game shows good traits in green and bad ones in red.',
    'Say what it makes': 'Players read this in the list of buildings.',
    'Choose what it makes': 'One thing for each building.',
    'Set the amount and the price of each level': 'Compare with a building of the game, so it is neither useless nor too strong.',
    'Decide who can build it, and when': 'Everyone, or only an empire of your mod. It can also wait for a technology.',
    'Say what it does': 'Players read this on the card in Research.',
    'Choose its field and branch': 'Decides in which list the card shows up.',
    'Choose its tier and research cost': 'A higher tier comes later in the game and should cost more.',
    'Choose a bonus, a ship part or an unlock': 'Without one, researching it does nothing.',
    'Add a picture for the card': 'Without one, the card shows a plain picture.',
    'Choose the type of crisis': 'It decides how the crisis works: an invasion, something that spreads, or an ultimatum.',
    'Write an opening line for the report': 'The first sentence players read when the crisis is announced.',
    'Write its story': 'An event of its own, where players find out more and help against it.',
    'Set the numbers that make it hard or easy': 'The normal numbers work. Change one at a time and try it.',
    'Choose their faction color and ships': 'Something that stands out from the empires on the map.',
    'Choose a look or a color': 'A look sets every color at once. Try them all, you can always undo.',
    'Restyle every window': 'One checkbox gives all windows the same calm design, made from your colors. It takes the place of a look.',
    'Change the main menu': 'Drag the buttons in the picture into another order, or give Continue a running light under Effects.',
    'Design a button': 'Press a kind of button. Players look for the main button first, so make it the clearest one.',
    'Look at the galaxy and a system': 'Galaxy map and System map show what players see most. Go back to them after each change.',
    'Decide where the bars are': 'The menu, the resources and the time can go to another side. Drag them in the picture, or choose here.',
    'Choose where the alerts show up': 'Pick a place, or drag the box in the picture. The one next to the ship panel is never covered by it.',
    'Change something in a window': 'Find a window, then click a part of it in the picture. Your changes there count only for that window.',
    'Add a text or a panel of your own': 'A small window with your own texts, buttons or pictures. Drag it to its place.',
    'Leave nothing red': 'Red means that the game would refuse it. Press a problem to go to the place where it is.',
    'Export it and try it in ORION': 'Makes the ZIP for the game. The window tells where to put it and how to turn it on.',
    'Export the test version and try it': 'The test version makes it show up early, so you do not have to play for hours. Export the normal one to share.',
    'Use it in a crisis': 'An invader only shows up through a crisis.',
  };
  const LEVELS = (() => {
    const list = ev => Object.entries(ev.steps), asks = ev => ev.steps[ev.start]?.kind === 'choice' ? ev.start : (list(ev).find(([, s]) => s.kind === 'choice') || [])[0];
    const answers = ev => list(ev).flatMap(([n, s]) => (s.choices || []).map((c, i) => ({ n, i, c }))), pays = c => (c.costs || []).length || (c.effects || []).some(e => !/_flag$|^roll/.test(e.type));
    const ends = ev => { const r = C.reachable(ev); return list(ev).filter(([n, s]) => s.kind === 'end' && r.has(n)).length; };
    const told = ev => list(ev).filter(([, s]) => s.kind === 'end' && s.title && s.text);
    const played = e => tour().played[e?.uid] || { ends: [] }, sceneOf = kind => ev => list(ev).find(([, s]) => s.kind === kind);
    const toStep = (e, n, at) => { sel = { ...sel, view: offTree() ? 'event' : sel.view }; tab = 'edit'; select(e.uid, n); point(at); }, toAnswer = (e, a, at) => { sel = { ...sel, view: offTree() ? 'event' : sel.view }; tab = 'edit'; if (a) select(e.uid, a.n, a.i); else select(e.uid, asks(e.data) || e.data.start); point(a ? at : button('+ Add answer')); };
    const toPlay = e => { sel = { ...sel, view: offTree() ? 'event' : sel.view }; select(e.uid, 'entry'); tab = 'play'; play = null; render(); point('.game'); };
    const open = ev => answers(ev).find(a => !a.c.next), made = e => !!e;
    const first = [ 'Make an event', made, () => newEvent() ];
    return [
      { name: 'Your first decision', goal: 'An event tells the player something and asks what to do.', tasks: [first,
        ['Write a text that says what happened', e => !!e.data.steps[asks(e.data) || e.data.start]?.text, e => toStep(e, asks(e.data) || e.data.start, '#panel textarea')],
        ['Give the player two answers', e => (e.data.steps[asks(e.data)]?.choices || []).length > 1, e => toStep(e, asks(e.data) || e.data.start, button('+ Add answer'))],
        ['Let an answer give or cost something', e => answers(e.data).some(a => pays(a.c)), e => toAnswer(e, answers(e.data)[0], button('+ Effect'))],
        ['Press Play event and pick an answer', e => !!played(e).tried, toPlay]] },
      { name: 'A story that branches', goal: 'Answers can lead to new steps, so every choice tells a different story.', tasks: [first,
        ['Let an answer lead to a new step', e => answers(e.data).some(a => a.c.next), e => toAnswer(e, open(e.data) || answers(e.data)[0], '#panel [data-k$=".next"]')],
        ['Give the story two different endings', e => ends(e.data) > 1, e => toAnswer(e, open(e.data) || answers(e.data)[0], '#panel [data-k$=".next"]')],
        ['Give both endings a title and a text', e => told(e.data).length > 1, e => { const n = list(e.data).find(([, s]) => s.kind === 'end' && !(s.title && s.text)); if (n) toStep(e, n[0], n[1].title ? '#panel textarea' : '#panel [data-k$=".title"]'); }],
        ['Play it twice and reach two endings', e => played(e).ends.length > 1, toPlay]] },
      { name: 'When does it start?', goal: 'Start rules decide when the event shows up, and for whom.', tasks: [first,
        ['Set the chance to less than 100%', e => !!e.data.entry?.chance, e => toStep(e, 'entry', '#panel [data-k="chance"]')],
        ['Add a condition', e => { let n = 0; C.walkTrigger(e.data.entry?.trigger, t => { if (!['all', 'any', 'negate'].includes(t.type)) n++; }); return n > 0; }, e => toStep(e, 'entry', button('+ Condition'))],
        ['Leave nothing red under Problems', e => !problems.some(p => p.lvl === 'error' && p.uid === e.uid), () => { tab = 'problems'; render(); point('#panel .prob'); }]] },
      { name: 'The next chapter', goal: 'An answer or an ending can start a whole new event later.', tasks: [first,
        ['Let an answer or an ending start a new event', () => P.events.some(x => C.linksInto(P.events, x).length), e => { const n = sceneOf('end')(e.data)?.[0], a = open(e.data); if (n) toStep(e, n, '.linkbox select'); else toAnswer(e, a || answers(e.data)[0], '.linkbox select'); }],
        ['Write a text for the new event', () => P.events.some(x => C.linksInto(P.events, x).length && x.data.steps[x.data.start]?.text), () => { const x = P.events.find(y => C.linksInto(P.events, y).length); if (x) toStep(x, x.data.start, '#panel textarea'); }],
        ['Give the new event an answer', () => P.events.some(x => C.linksInto(P.events, x).length && answers(x.data).length), () => { const x = P.events.find(y => C.linksInto(P.events, y).length); if (x) toStep(x, asks(x.data) || x.data.start, button('+ Add answer')); }],
        ['Play from the first event into the next one', () => !!tour().across, e => toPlay(P.events.find(x => C.linksFrom && answers(x.data).some(a => C.linksFrom(P.events, x.uid, a.c).length) || list(x.data).some(([, s]) => C.linksFrom(P.events, x.uid, s).length)) || e)]] },
      { name: 'Science ship and chance', bonus: 1, goal: 'A science ship can stay and work at a planet, and luck can decide what it finds.', tasks: [first,
        ['Add a Science ship step', e => !!sceneOf('research')(e.data), e => toAnswer(e, open(e.data) || answers(e.data)[0], '#panel [data-k$=".next"]')],
        ['Let a Chance step follow', e => !!sceneOf('branch')(e.data), e => { const n = sceneOf('research')(e.data)?.[0]; if (n) toStep(e, n, '#panel [data-k$=".next"]'); else toAnswer(e, open(e.data) || answers(e.data)[0], '#panel [data-k$=".next"]'); }],
        ['Give an ending a reward', e => list(e.data).some(([, s]) => s.kind === 'end' && pays(s)), e => { const n = sceneOf('end')(e.data)?.[0]; if (n) toStep(e, n, button('+ Effect')); }]] },
      { name: 'Into the game', goal: 'Turn it into a mod that ORION can load.', tasks: [first,
        ['Leave nothing red under Problems', () => !problems.some(p => p.lvl === 'error'), () => { tab = 'problems'; render(); point('#panel .prob'); }],
        ['Say what your mod is about', () => !!P.manifest.description, () => { sel = { ...sel, view: 'mod' }; render(); point('#view [data-k="m.description"]'); }],
        ['Save a project file on your computer', () => !!(fileAt || tour().saved), () => point(button('Save file'))],
        ['Export to ORION', () => !!tour().exported, () => point(button('Export to ORION'))]] },
    ];
  })();
  /* The tasks of a level are about one event: the one that is furthest, and the open one when it is a tie. */
  function levelState(l) {
    const evs = [curEv(), ...P.events].filter(Boolean), score = e => l.tasks.map(t => { try { return !!t[1](e); } catch { return false; } });
    let e = evs[0], done = e ? score(e) : l.tasks.map(() => false), n = done.filter(Boolean).length;
    for (const x of evs.slice(1)) { const d = score(x), m = d.filter(Boolean).length; if (m > n) { e = x; done = d; n = m; } }
    return { e, done, all: n === l.tasks.length };
  }
  /* One task: its text opens the place at any time, so the order is only a suggestion. */
  const taskRow = (text, done, now, open, extra, skipped) => h('li', { class: done ? 'done' : now ? 'now' : '' }, h('span.tick', { 'aria-hidden': 'true' }, done ? '✓' : skipped ? '–' : ''), h('div.grow', null, h('button.task', { 'data-k': 'task.' + text, title: 'Show me where', 'aria-label': `${text}: show me where${done ? ', done' : skipped ? ', skipped' : ''}`, onclick: open }, text), now && HOW[text] ? h('p.hint', { style: 'margin:0 0 4px' }, HOW[text]) : null), now ? extra : null);
  /* The guide can be folded to one line. */
  let tourShut = false; try { tourShut = localStorage.getItem('orion-guide') === 'shut'; } catch {}
  const tourHead = (title, n, of) => h('div.row.nw', null, h('h2.grow', { style: 'margin:0' }, title), h('span.hint', { style: 'margin:0;white-space:nowrap' }, `${n} of ${of} done`), h('button.x', { 'data-k': 'tour.fold', 'aria-expanded': String(!tourShut), title: tourShut ? 'Show the guide' : 'Fold the guide', 'aria-label': tourShut ? 'Show the guide' : 'Fold the guide', onclick: () => { tourShut = !tourShut; try { localStorage.setItem('orion-guide', tourShut ? 'shut' : ''); } catch {} renderTour(); } }, tourShut ? '▾' : '▴'));
  /* ---- the panels at the sides: fold them, or drag the edge of the right one ---- */
  const WIDE = [320, 440, 900], sides = (() => { try { return JSON.parse(localStorage.getItem('orion-sides')) || {}; } catch { return {}; } })();
  function setSides(v) {
    Object.assign(sides, v); try { localStorage.setItem('orion-sides', JSON.stringify(sides)); } catch {}
    const w = Number.isFinite(sides.w) ? Math.min(WIDE[2], Math.max(WIDE[0], sides.w)) : null; if (w) document.body.style.setProperty('--rw', w + 'px'); else document.body.style.removeProperty('--rw');
    for (const [k, id, l, shut, open] of [['left', '#foldleft', 'the list', '«', '»'], ['right', '#foldright', 'the panel', '»', '«']]) { const off = !!sides[k], b = $(id); document.body.classList.toggle('no' + k, off); b.textContent = off ? open : shut; b.title = off ? 'Show ' + l : 'Fold ' + l; b.setAttribute('aria-label', b.title); b.setAttribute('aria-expanded', String(!off)); }
    const e = $('#edge'); e.setAttribute('aria-valuemin', WIDE[0]); e.setAttribute('aria-valuemax', WIDE[2]); e.setAttribute('aria-valuenow', w || WIDE[1]);
  }
  function startSides() {
    $('#foldleft').onclick = () => setSides({ left: !sides.left }); $('#foldright').onclick = () => setSides({ right: !sides.right });
    // A folded panel keeps its tabs in the strip, and pressing one opens it again.
    $('#tabs').addEventListener('click', () => { if (sides.right) setSides({ right: false }); }, true);
    const e = $('#edge'), room = v => Math.round(Math.min(v, innerWidth - (sides.left ? 40 : 230) - 360)); let from = null;
    e.onpointerdown = v => { v.preventDefault(); e.focus({ preventScroll: true }); e.setPointerCapture(v.pointerId); from = [v.clientX, $('#right').getBoundingClientRect().width]; };
    e.onpointermove = v => { if (from) document.body.style.setProperty('--rw', Math.max(WIDE[0], Math.min(WIDE[2], room(from[1] + from[0] - v.clientX))) + 'px'); };
    e.onpointerup = v => { if (!from) return; const w = room(from[1] + from[0] - v.clientX), moved = Math.abs(v.clientX - from[0]) > 2; from = null; if (moved) setSides({ w }); }; e.onpointercancel = () => { from = null; setSides({}); };
    e.ondblclick = () => setSides({ w: null }); e.onkeydown = v => { const s = { ArrowLeft: 40, ArrowRight: -40 }[v.key]; if (!s) return; v.preventDefault(); v.stopPropagation(); setSides({ w: Math.max(WIDE[0], room($('#right').getBoundingClientRect().width + s)) }); };
    setSides({});
  }
  function renderTour() {
    const box = $('#tour'); box.hidden = !P || mode !== 'guided'; if (box.hidden) return box.replaceChildren(); box.classList.toggle('shut', tourShut);
    if (P.id.startsWith('example-')) return box.replaceChildren(h('p.hint', { style: 'margin:0' }, 'This is a finished example to look around in. The guide goes on in your own mod. ', h('button.link', { onclick: projectsDialog }, 'Open my mods')));
    noteTour();
    if (sel.view === 'part' && curPart()) return partTour(box, curPart());
    if (!P.events.length && Parts.list(P).length) return box.replaceChildren(h('p.hint', { style: 'margin:0' }, 'The guide follows what you open. Choose something on the left, or add something new.'));
    const t = tour(), at = Math.min(t.at, LEVELS.length - 1), l = LEVELS[at], states = LEVELS.map(levelState), st = states[at], next = st.done.indexOf(false), key = document.activeElement?.dataset?.k;
    const go = i => { t.at = i; keepTour(); renderTour(); };
    box.replaceChildren(tourHead(`Level ${at + 1}: ${l.name}`, st.done.filter(Boolean).length, l.tasks.length), ...(tourShut ? [] : [
      h('div.levels', { role: 'group', 'aria-label': 'Levels' }, LEVELS.map((x, i) => h('button', { 'data-k': 'level.' + i, title: x.name, 'aria-label': `Level ${i + 1}: ${x.name}${states[i].all ? ', done' : ''}`, 'aria-pressed': String(i === at), class: (i === at ? 'on ' : '') + (states[i].all ? 'done' : ''), onclick: () => go(i) }, states[i].all ? '✓' : String(i + 1)))),
      h('p.hint', { style: 'margin:0 0 6px' }, l.bonus ? 'Bonus. ' : '', l.goal, P.events.length ? '' : ' Making something else? Press “+ Add more…” and the guide follows.'),
      h('ol', null, l.tasks.map(([text, , show], i) => i === 0 && st.done[0] ? null : taskRow(text, st.done[i], i === next, () => st.e || i === 0 ? show(st.e) : newEvent(), h('button.link', { 'data-k': 'show', onclick: () => show(st.e) }, 'Show me')))),
      st.all ? h('div.row.won', { role: 'status' }, h('b.grow', null, at < LEVELS.length - 1 ? 'Level complete!' : states.every(x => x.all) ? 'You finished every level!' : 'Level complete! Your mod is ready to try in ORION.'),
        at < LEVELS.length - 1 ? h('button.primary', { 'data-k': 'nextlevel', onclick: () => go(at + 1) }, 'Next level') : h('button', { onclick: () => { setMode('sandbox'); render(); } }, 'Go on in Sandbox')) : '']));
    if (key && !document.activeElement?.dataset?.k) box.querySelector(`[data-k="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
  }

  /* ---- play ---- */
  const names = { f: 'The Solar Union', p: 'Nova Prima', s: 'Kepler Reach' };
  const fill = t => (t || '').replaceAll('{faction_name}', names.f).replaceAll('{planet_name}', names.p).replaceAll('{system_name}', names.s);
  const totals = t => { const e = Object.entries(t).filter(([, v]) => v !== 0); return h('div.tot', null, e.length ? e.map(([k, v]) => v === true ? h('span.f', null, k) : h('span', { class: v > 0 ? 'p' : 'm' }, `${k.replace(/ %$/, '')} ${v > 0 ? '+' : '−'}${Math.round(Math.abs(v) * 10) / 10}${/ %$/.test(k) ? '%' : ''}`)) : h('span.hint', { style: 'margin:0' }, 'No gain or loss')); };
  const about = t => C.time(t < C.MONTH ? t : Math.round(t / C.MONTH) * C.MONTH); // a science ship can take a half month on average
  function playPanel(ev) {
    // Playing can go on into later chapters, so their texts count too.
    const texts = JSON.stringify(P.events.filter(e => e.data === ev || (ev.chain && e.data.chain?.id === ev.chain.id)).map(e => e.data));
    const used = [['{faction_name}', 'Empire', 'f'], ['{planet_name}', 'Planet', 'p'], ['{system_name}', 'System', 's']].filter(([t]) => texts.includes(t));
    const begin = uid => { const d = P.events.find(e => e.uid === uid).data; return { uid, step: has(d.steps, d.start) ? d.start : null, path: has(d.steps, d.start) ? ['s:' + d.start] : [] }; };
    // Steps can give things too, as soon as the story gets there.
    const gain = (t, uid, n) => C.tally({ ...t }, P.events.find(e => e.uid === uid).data.steps[n] || {});
    const start = uid => { const b = begin(uid); return { ...b, first: uid, played: [uid], paths: { [uid]: b.path }, total: gain({}, uid, b.step), ticks: 0, hist: [] }; };
    if (!play) { play = start(sel.uid); renderTree(); }
    const s = play.step && has(ev.steps, play.step) ? ev.steps[play.step] : null;
    const show = uid => { const moved = uid !== sel.uid; if (moved) sel = { ...sel, uid, node: 'entry', choice: null }; render(); if (moved && sel.view === 'event') fit();
      const k = play.path[play.path.length - 1], nd = k && document.querySelector(`[data-uid="${uid}"][data-node="${CSS.escape(k)}"]`); nd?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); };
    const keep = () => { const { hist, ...now } = play; return [...hist, now]; };
    const go = (next, add = [], t = play.total, w = 0) => { const path = [...play.path, ...add, ...(next ? ['s:' + next] : [])]; play = { ...play, step: next || null, path, paths: { ...play.paths, [play.uid]: path }, total: next ? gain(t, play.uid, next) : t, ticks: play.ticks + w, hist: keep() }; show(play.uid); };
    const goEvent = uid => { const b = begin(uid); play = { ...play, ...b, played: [...play.played, uid], paths: { ...play.paths, [uid]: b.path }, total: gain(play.total, uid, b.step), hist: keep() }; show(uid); };
    const nx = s ? C.waysOf(ev, s) : [];
    const ended = () => {
      const flags = new Set(Object.keys(play.total).filter(k => k.startsWith('⚑ ')).map(k => k.slice(2))), chapter = e => C.chapterOf(e.data);
      const inChain = e => ev.chain && e.data.chain?.id === ev.chain.id, firstCh = chapter(P.events.find(e => e.uid === play.first)), ch = ev.chain ? Math.max(...C.chaptersOf(ev)) : 0;
      // A flag is certainly not set yet when only played events or later chapters could set it.
      const maybe = new Set(); P.events.forEach(e => C.eachEffect(e.data, x => { if (x.type === 'set_flag') { if (!play.played.includes(e.uid) && !(inChain(e) && chapter(e) >= firstCh)) maybe.add(x.flag); } }));
      const canSet = { has: f => !maybe.has(f) }, open = []; let shut = [];
      for (const e of P.events) {
        if (play.played.includes(e.uid)) continue;
        const mine = C.wants(e.data).some(f => flags.has(f)), can = C.canStart(e.data, flags, canSet);
        if (can === false) { if (inChain(e) && chapter(e) > ch) shut.push({ e }); }
        else if (mine || (inChain(e) && chapter(e) >= ch)) open.push({ e, can, mine });
      }
      const soon = Math.min(...shut.map(x => chapter(x.e))); shut = open.length ? [] : shut.filter(x => chapter(x.e) === soon);
      const label = e => (e.data.chain ? `chapter ${C.chapterOf(e.data)}: ` : '') + C.evTitle(e.data), by = (a, b) => C.chapterOf(a.e.data) - C.chapterOf(b.e.data);
      const gap = ev.chain && ch < ev.chain.chapters && !P.events.some(e => e.data.chain?.id === ev.chain.id && C.chaptersOf(e.data).some(c => c > ch));
      return [h('span.hint', null, open.length ? (ev.chain ? 'This chapter ends here.' : 'This event ends here.') : 'The story ends here.'),
        open.sort(by).map(({ e, can, mine }) => h('button.nextch', { onclick: () => goEvent(e.uid) }, 'Continue to ' + label(e), h('small', null, (mine ? 'Unlocked by your answers.' : 'Can start by itself.') + (can === null ? ' It has other start rules that the game will check.' : '')))),
        shut.sort(by).map(({ e }) => h('span.hint', null, `${label(e)[0].toUpperCase() + label(e).slice(1)} does not start after these answers. `, h('button.link', { onclick: () => { tab = 'edit'; select(e.uid, 'entry'); } }, 'See what starts it'))),
        gap ? h('span.hint', null, `Chapter ${ch + 1} has no event yet.`) : null];
    };
    return [
      play.played.length > 1 || ev.chain ? h('div.lbl', null, ev.chain ? `${ev.chain.title}, ${chapterText(ev).toLowerCase()} of ${ev.chain.chapters}` : C.evTitle(ev)) : null,
      h('div.game', null, s ? [h('div.gt', null, fill(s.title) || (s.kind === 'wait' ? 'Time passes' : s.kind === 'branch' ? (s.weighted ? 'Chance decides' : 'Depends on the empire') : play.step)), h('div.gb', null, fill(s.text) || (s.kind === 'wait' ? `${C.time(s.ticks)} go by.` : s.kind === 'branch' ? 'The player does not see this. Pick a result to follow it.' : ''), s.kind === 'research' ? h('small.hint', { style: 'display:block' }, `The science ship works for ${monthsText(ev, s)}.`) : null),
        h('div.ga', null, s.kind === 'choice' ? (s.choices || []).map((c, i) => h('button', { onclick: () => go(c.next, [`c:${play.step}:${i}`], C.tally({ ...play.total }, c)) }, c.text || '(no text)', h('small', null, c.preview || ''), (c.costs || []).length ? h('small', null, 'Cost: ' + c.costs.map(x => `${x.amount} ${x.resource}`).join(', ')) : null))
          : nx.length ? nx.map(([x, w]) => h('button', { onclick: () => go(x, [], play.total, s.kind === 'research' && x === s.abandon ? 0 : C.ticksOf(ev, s)) }, w && s.kind === 'branch' ? [w, h('small', null, ev.steps[x]?.title || x)] : w ? w : nx.length > 1 ? 'Go to ' + (ev.steps[x]?.title || x) : s.kind === 'wait' ? 'Skip ahead' : 'Continue')) : ended())]
        : h('div.ga', { style: 'padding-top:14px' }, ended())),
      h('h2.sofar', null, 'So far' + (play.ticks ? `, ${about(play.ticks)} later` : '')), totals(play.total),
      h('div.row', { style: 'margin-top:14px' }, h('button', { disabled: !play.hist.length, onclick: () => { const h0 = play.hist; play = { ...h0[h0.length - 1], hist: h0.slice(0, -1) }; show(play.uid); } }, 'Back one step'), h('button', { onclick: () => { play = start(play.first); show(play.uid); } }, 'Start over')),
      used.length ? h('details', null, h('summary', null, `Simulated ${used.map(u => u[1].toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' and $1')} name${used.length > 1 ? 's' : ''} in the preview`),
        used.map(([, l, k]) => lab(l, h('input', { value: names[k], onchange: e => { names[k] = e.target.value; render(); } })))) : null,
      h('p.hint', null, 'The preview skips start rules and waiting times.')];
  }
  /* ---- compare ---- */
  function routesPanel(ev) {
    const r = C.routes(ev), me = P.events.find(e => e.data === ev);
    const states = C.incoming(P.events, me), after = x => C.follows(P.events, me, x.path, states);
    return [h('h2', null, `${r.list.length}${r.cut ? '+' : ''} way${r.list.length === 1 ? '' : 's'} through`), h('p.hint', { style: 'margin-bottom:12px' }, 'What each set of answers adds up to. Click one to light it up in the tree.'),
      r.list.map(x => { const on = lit && lit.join() === x.path.join(); return h('button.route', { class: on ? 'on' : '', onclick: () => { lit = on ? null : x.path; render(); } }, h('b', null, x.picks.join(' → ') || 'No choices'), totals(x.total), h('small', null, `${x.end}${x.ticks ? `, after ${about(x.ticks)}` : ''}`), x.loop ? null : outcomeEl(after(x), ev)); }),
      r.cut ? h('p.hint', null, `Only the first ${r.list.length} are listed.`) : null];
  }
  /* ---- json ---- */
  function jsonPanel(ev, e) {
    const text = C.pretty(C.cleanEvent(ev)), a = h('textarea', { id: 'json', spellcheck: 'false', value: text, 'aria-label': 'Event JSON' });
    const apply = () => { try { const v = C.checkShape(C.parseLoose(a.value)); edit(() => { if (v.id !== e.data.id) e.auto = false; e.data = v; }); toast('Applied'); } catch (x) { toast('Not applied. ' + x.message, true); } };
    return [h('p.hint', { style: 'margin-bottom:8px' }, `This is what goes in ${ev.id}.json. You can edit it here too.`), a,
      h('div.row', { style: 'margin-top:8px' }, h('button.primary', { onclick: apply }, 'Apply changes'), h('button', { onclick: () => copy(a.value) }, 'Copy'), h('button', { onclick: () => download(safeName(ev.id) + '.json', new Blob([text], { type: 'application/json' })) }, 'Download'))];
  }
  /* ---- mod details ---- */
  function uniqueBox() {
    const coded = C.codedPrefix(P), plan = C.planUniqueIds(P);
    const rowsOf = q => { const a = [q.events, q.chains, q.flags].flatMap((m, i) => Object.entries(m).map(([x, y]) => [['Event', 'Chain', 'Flag'][i], x, y])); Object.entries(q.parts || {}).forEach(([x, y]) => a.push([Parts.KINDS[Parts.list(P).find(z => z.data.Key === x).kind].label, x, y])); if (q.modId !== P.manifest.id) a.unshift(['Mod', P.manifest.id, q.modId]); return a; };
    const run = (q, title, done) => {
      const d = dialog(title, h('div', null, h('p', null, h('b', null, 'Only do this before you publish. '), 'Saved games that already use this mod lose track of what is in it. After testing it in the game, start a new campaign.'),
        h('p.hint', null, 'Your texts stay the same, and everything still points to the right thing. A backup is made first.'),
        h('div', { style: 'max-height:45vh;overflow:auto' }, h('table', null, rowsOf(q).map(([t, a, b]) => h('tr', null, h('td', null, t), h('td', null, h('code', null, a), h('br'), h('code', { style: 'color:var(--green)' }, '→ ' + b))))))),
        [h('button', { onclick: () => d.close() }, 'Cancel'), h('button.primary', { onclick: async () => { d.close(); await snapshot('Before new ids', false).catch(() => {}); edit(() => { C.applyUniqueIds(P, q); Object.entries(q.parts || {}).forEach(([x, y]) => { const z = Parts.list(P).find(z => z.data.Key === x); if (z) { Parts.rekey(P, z, y); z.data.Key = y; } }); Parts.of(P, 'crisis').forEach(x => { if (has(q.events, x.data.Story)) x.data.Story = q.events[x.data.Story]; }); P.events.forEach(e => { if (!idFollows(e)) e.auto = false; }); }); toast(done, false, true); } }, 'Change ids')]);
    };
    const btn = (l, fn) => h('button', { onclick: fn }, l), add = () => run(plan, 'Make ids unique', 'The ids have a code now.'), row = (...b) => h('div.row', { style: 'margin-top:8px' }, b);
    const choose = btn('Change what ids start with…', () => {
      const now = P.prefix.replace(coded === P.prefix ? /_?[^_]+$/ : /$^/, ''), kind = ['mod', 'author', 'both'].find(x => now === idName(x, P.manifest.author, P.manifest.name)) || 'mod';
      const c = idChoice(() => P.manifest.author || '', () => P.manifest.name || '', kind, !!coded, coded);
      const d = dialog('What ids start with', c.el, [h('button', { onclick: () => d.close() }, 'Cancel'), h('button.primary', { onclick: () => {
        d.close(); const q = C.planPrefix(P, c.make());
        if (!rowsOf(q).length && q.prefix === P.prefix) return toast('The ids already start with that.');
        run(q, 'Change the ids?', `Ids start with ${q.prefix} now.`);
      } }, 'Continue')]);
    });
    const head = h('h3', null, 'What ids start with');
    if (!coded) return [head, h('p.hint', null, `Ids start with ${P.prefix}, without a random code. That works well, as long as no other mod uses the same name.`), row(btn('Make ids unique…', add), choose)];
    if (rowsOf(plan).length) return [head, h('p.hint', null, `Ids start with ${coded}, but some do not have it yet.`), row(btn('Make ids unique…', add), choose)];
    if (plan.prefix !== P.prefix) return [head, h('p.hint', null, `“Start of new ids” lost its random code. What you have made still uses ${plan.prefix}.`), row(btn('Restore code', async () => { if (await ask('Restore the code?', `New ids will start with ${plan.prefix} again. Those you already have do not change.`, [['Cancel', 0], ['Restore code', 1, 1]]) === 1) { edit(() => { P.prefix = plan.prefix; }); toast('Code restored'); } }), choose)];
    return [head, h('p.hint', null, `Every id in this mod starts with ${coded}. The random code keeps them apart from other mods.`), row(choose)];
  }
  /* One place for everything a new game version asks of a mod. Ids, texts and steps stay as they are. */
  function gameUpdate() {
    const m = P.manifest, next = C.nextVersion(m.version), shared = Object.keys(P.sent || {}).length > 0;
    const ver = h('input', { placeholder: '0.4.0', spellcheck: 'false', oninput: () => show() }), keep = h('input', { type: 'checkbox', checked: true, onchange: () => show() }), raise = h('input', { type: 'checkbox', checked: shared && !!next, disabled: !next, onchange: () => show() });
    const out = h('div', { role: 'status' }), ok = h('button.primary', { onclick: () => go() }, 'Update mod');
    const plan = () => { const range = C.gameRange(m.gameVersion, ver.value, keep.checked); return range && { range, version: raise.checked ? next : m.version }; };
    const row = (l, a, b) => h('tr', null, h('td', null, l), h('td', null, a === b ? [h('span.mono', null, a), h('span.hint', null, ' stays the same')] : [h('span.mono', null, a || '(empty)'), ' → ', h('b.mono', null, b)]));
    const show = () => {
      const x = plan(), bad = problems.filter(p => p.lvl === 'error').length, n = P.events.length;
      ok.disabled = !x || (x.range === m.gameVersion && x.version === m.version);
      out.replaceChildren(...(!ver.value.trim() ? [] : !x ? [h('div.inl', null, 'Write the version as numbers, such as 0.4.0.')] : [h('table.tbl', null, row('Works with ORION', m.gameVersion, x.range), row('Version of your mod', m.version, x.version)),
        ok.disabled ? h('p', null, `Nothing to update: the mod already allows ORION ${ver.value.trim()}.`) : null,
        h('p.hint', null, `${n} event${n === 1 ? '' : 's'} checked: ${bad ? `${bad} problem${bad === 1 ? '' : 's'} to fix, see Problems.` : 'nothing to fix.'} This tool cannot know what a new game version changes, so test the mod in ORION before you publish it.`)].filter(Boolean)));
    };
    const go = async () => {
      const x = plan(); if (!x || ok.disabled) return; d.close(); await snapshot('Before a game update', false).catch(() => {});
      edit(() => { P.manifest.gameVersion = x.range; P.manifest.version = x.version; }); toast('The mod now allows ORION ' + ver.value.trim() + '. The old version is under Backups.');
    };
    const box = (i, t, sub) => h('label.opt', null, i, h('span', null, t, h('small', null, sub)));
    const d = dialog('Update for a new game version', h('div', null, lab('Which version of ORION do you have now?', ver, h('p.hint', null, 'The main menu of the game shows it.')),
      box(keep, 'Keep it working on older versions too', 'Turn this off if the mod uses something that only the new version has.'),
      box(raise, next ? `Raise the version of your mod to ${next}` : 'Raise the version of your mod', next ? 'Needed when players already have the mod, so they get the update.' : 'The version of your mod must look like 1.0.0 first.'), out,
      h('p.hint', null, 'Your texts and ids do not change, so saved games keep working with them.')),
    [h('button', { onclick: () => d.close() }, 'Cancel'), ok]);
    d.onkeydown = e => { if (e.key === 'Enter' && e.target === ver) { e.preventDefault(); go(); } };
    show(); ver.focus();
  }
  function renderMod() {
    const m = P.manifest, v = $('#view'); v.className = 'form'; $('#bar').replaceChildren(h('b', null, 'Mod details'));
    const f = (l, k, x) => lab(l, txt(m, k, 'm.' + k, x));
    v.replaceChildren(h('div', null,
      f('Name', 'name'), f('Author', 'author'), f('Description', 'description', { area: 1, rows: 3 }),
      h('div.two', null, f('Version, raise it for each update', 'version'), lab('Mod folder', h('input', { 'data-k': 'folder', value: P.folder, oninput: e => edit(() => { P.folder = e.target.value.trim(); }, { key: 'folder', light: true }) })),
        f('Mod id', 'id'), lab('Start of new ids', name(P.prefix, 'prefix', x => edit(() => { P.prefix = x || 'modder'; }))),
        f('Game version', 'gameVersion'), f('Mod API version', 'modApiVersion')),
      !P.percent && C.smallPercents(P.events) ? h('div.inl', { style: 'margin-top:16px' }, h('b', null, 'Approval and stability may be too small'), h('p', null, 'The game counts them from 0 to 1,000, so 10 is only 1%. The values in this mod are small, so check if they are meant that way.'),
        h('div.row', null, h('button.primary', { onclick: async () => { await snapshot('Before changing percentages', false).catch(() => {}); let n = 0; edit(() => { n = C.smallPercents(P.events, true); P.percent = true; }); toast(`${n} value${n === 1 ? '' : 's'} changed, such as 1% to 10%.`, false, true); } }, 'Make them 10 times as big'), h('button', { onclick: () => { edit(() => { P.percent = true; }); toast('The values stay as they are.', false, true); } }, 'Keep them'))) : null,
      h('h2.sec', null, 'New version of ORION'), h('p.hint', null, 'Has the game been updated? This marks the mod as working with the new version and checks everything in it. You see every change first.'),
      h('div.row', { style: 'margin-top:8px' }, h('button', { 'data-k': 'gameupdate', onclick: gameUpdate }, 'Update for a new game version…')),
      uniqueBox(), extraBox(),
      h('h3', null, 'Preview picture'), h('p.hint', null, 'Only needed for the Workshop. Large pictures are made smaller, to stay under 1 MB.'),
      P.preview ? h('img', { src: P.preview, alt: 'Preview', style: 'max-width:320px;display:block;margin:10px 0;border:1px solid var(--line)' }) : null,
      h('div.row', { style: 'margin-top:8px' }, h('button', { onclick: pickImage }, P.preview ? 'Change picture' : 'Choose picture'), P.preview ? h('button.danger', { onclick: () => edit(() => { P.preview = null; }) }, 'Remove') : null)));
  }

  /* ================= updates (website only) ================= */
  const VERSION = $('meta[name=app-version]')?.content;
  let newer = null;
  const UPDATE_LABEL = 'Before an update';
  /* First start of a new version: back up every mod before this version changes anything. */
  async function backupBeforeNewVersion() {
    let last = null; try { last = localStorage.getItem('orion-version'); } catch {}
    if (!db || last === VERSION) return;
    const body = p => JSON.stringify({ ...p, rev: 0, updated: 0, seen: 0 });
    for (const p of (await getAll('projects')).filter(p => !p.binned)) {
      const list = await snapsOf(p.id);
      if (!list[0] || body(list[0].data) !== body(p)) await putSnap(p, UPDATE_LABEL, false);
      const old = list.filter(s => s.label === UPDATE_LABEL).slice(9);
      if (old.length) await tx('snaps', 'readwrite', o => old.forEach(s => o.delete(s.id)));
    }
    try { localStorage.setItem('orion-version', VERSION); } catch {}
  }
  async function checkUpdate() {
    if (!/^https?:$/.test(location.protocol)) return; // a downloaded copy never calls out
    try {
      const r = await fetch('version.json', { cache: 'no-store' }), v = r.ok && (await r.json()).version;
      const was = newer; newer = v && v !== VERSION ? v : null;
      if (was !== newer) renderTop();
    } catch { /* offline: try again later */ }
  }
  async function applyUpdate() {
    const j = $('#json'), e = curEv();
    if (j && e && j.value !== C.pretty(C.cleanEvent(e.data)) && await ask('Your JSON changes are not applied', 'They are lost if you update now.', [['Go back', 0], ['Update anyway', 1]]) !== 1) return;
    if (P) await autosave();
    if (saveBad || blocked) return toast('Your work could not be saved in this browser. Use Save file first, then reload the page.', true);
    try {
      // Refreshes the browser's own copy, so the reload does not bring the old page back.
      const r = await fetch(location.href.split('#')[0], { cache: 'reload' });
      if (!r.ok || !(await r.text()).includes(`content="${newer}"`)) return toast('The new version is still on its way. Try again in a few minutes.');
    } catch { return toast('No connection. Try again later.', true); }
    location.reload();
  }
  setInterval(checkUpdate, 10 * 60e3); addEventListener('focus', checkUpdate);

  /* ================= keys and start ================= */
  addEventListener('keydown', e => {
    if (!P || document.querySelector('dialog')) return;
    const k = e.key.toLowerCase(), act = document.activeElement, typing = act?.matches('textarea,select,input:not([type=radio]):not([type=checkbox])'), free = !act || act === document.body || !!act.closest('#view') || !!act.closest('#side'), done = x => { if (x !== false) e.preventDefault(); };
    if (act?.getAttribute('role') === 'tab' && ['arrowleft', 'arrowright'].includes(k)) { const l = [...$('#tabs').children], n = l[(l.indexOf(act) + (k === 'arrowright' ? 1 : l.length - 1)) % l.length]; n.focus(); n.click(); return done(); }
    if (e.ctrlKey || e.metaKey) {
      if (e.altKey) return;
      if (k === 's') { done(); if (act?.id !== 'json') act?.blur(); return saveFile(e.shiftKey); }
      if (act?.id === 'json') return;
      if (k === 'f' && act?.id !== 'find') { done(); $('#find').focus(); return $('#find').select(); } // twice opens the search of the browser
      if (act?.id === 'find') return;
      if (k === 'z' && !e.shiftKey) { done(); return travel(undo, redo); }
      if (k === 'y' || (k === 'z' && e.shiftKey)) { done(); return travel(redo, undo); }
      if (typing || offTree() && !manyEv.size && k !== 'v') return;
      if (k === 'd') return done(duplicate());
      if (k === 'v') return done(paste());
      if ((k === 'c' || k === 'x') && !String(getSelection())) { const ok = copyMarked(); done(ok); if (ok && k === 'x') { if (clip.events && !manyEv.size) manyEv = new Set([sel.uid]); removeMany(true); } return; }
      if (k === 'a' && curEv()) { done(); return mark(sel.uid, Object.keys(curEv().data.steps).map(n => 's:' + n)); }
      return;
    }
    if (typing || e.altKey) return;
    if (k === 'escape' && (many.size || manyEv.size || picking)) { dropMany(); picking = false; return render(); }
    if (k === '?') { done(); return keysDialog(); }
    if (!free || offTree() && !manyEv.size) return;
    if (k === 'delete' || (k === 'backspace' && /Mac/.test(navigator.platform))) { if (act?.closest('#side') && !manyEv.size) return; return done(removeMany()); }
    const dir = { arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0] }[k]; if (dir && !act?.closest('#side')) { done(); return step(dir); }
    if (k === 'enter' && act?.matches('.node.sel') && !many.size && !e.shiftKey) { done(); if (tab !== 'edit') { tab = 'edit'; play = null; render(); } $('#panel').querySelector('input:not([type=radio]):not([type=checkbox]),textarea,select')?.focus(); }
  });
  startSides();
  (async () => {
    try { db = await openDb(); navigator.storage?.persist?.().catch(() => {}); } catch { status('This browser gives no storage. Use Save file often.', true); }
    await backupBeforeNewVersion().catch(e => toast('Could not make a backup for this new version. Use Save file. ' + (e?.message || ''), true));
    let last = null; try { last = localStorage.getItem('orion-last'); } catch {}
    // Without a note of the last one, the newest mod opens, so nobody thinks their work is gone.
    const p = !db ? null : last ? await tx('projects', 'readonly', o => o.get(last)).catch(() => null) : (await getAll('projects').catch(() => [])).filter(x => !x.binned).sort((x, y) => y.updated - x.updated)[0];
    await emptyOldBin().catch(() => {}); await startFolder().catch(() => {});
    if (p && !p.binned) await openProject(p, true); else render();
    checkUpdate();
  })();
})();
