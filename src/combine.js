  /* ================= combining with a teammate =================
     A project remembers fingerprints of the versions it has seen (P.seen). With those of the other file it is clear who changed what: if they have seen my version, theirs is newer. */
  const SEEN = 60, canon = v => JSON.stringify(v, (k, x) => isObj(x) ? Object.fromEntries(Object.keys(x).sort().map(q => [q, x[q]])) : x);
  function print(s) { // a short fingerprint of a text (cyrb53)
    let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  }
  /* An interface is compared in pieces, so one can work on the menu while another does the windows. */
  const LOOK_GROUPS = { look: 'Look and colors', styles: 'Styles and buttons', menu: 'Main menu', panels: 'Panels', map: 'Map and icons' }, GROUP_OF = { styles: 'styles', first: 'menu', order: 'menu', hide: 'menu', badge: 'menu', badgeCorner: 'menu', bare: 'menu', nofade: 'menu', logo: 'menu', texts: 'menu', alerts: 'map', fx: 'menu', panels: 'panels', panel: 'map', panelCorner: 'map' };
  const bare0 = v => v == null || v === '' || v === false || (typeof v === 'object' && !Object.keys(v).length), picGroup = slot => slot.startsWith('box-') ? 'panels' : slot.startsWith('map-') ? 'map' : 'look';
  const picsOf = (p, uid) => Object.entries(p.pics || {}).filter(([k]) => k.startsWith(uid + ':')).map(([k, v]) => [k.slice(uid.length + 1), v]).sort((a, b) => a[0] < b[0] ? -1 : 1);
  function lookPieces(p, x) {
    const out = Object.fromEntries(Object.keys(LOOK_GROUPS).map(g => [g, {}])), d = x.data;
    for (const [k, v] of Object.entries(d)) if (!['name', 'win'].includes(k) && !bare0(v) && !(k === 'badgeCorner' && !d.badge) && !(k === 'panelCorner' && !d.panel)) out[GROUP_OF[k] || 'look'][k] = v;
    if (!bare0(d.win?.MainMenu)) out.menu.win = d.win.MainMenu; for (const [slot, v] of picsOf(p, x.uid)) (out[picGroup(slot)].pictures ||= {})[slot] = v;
    return [...Object.entries(out).map(([g, v]) => ({ key: `${x.uid}#${g}`, look: g, uid: x.uid, kind: 'Interface', name: LOOK_GROUPS[g], raw: v, empty: bare0(v) })),
      ...Object.entries(d.win || {}).filter(([w, v]) => w !== 'MainMenu' && !bare0(v)).map(([w, v]) => ({ key: `${x.uid}#win:${w}`, win: w, uid: x.uid, kind: 'Interface', name: 'Window: ' + humanName(w), raw: v }))];
  }
  function piecesOf(p) {
    const l = [{ key: 'mod', kind: 'Mod', name: 'Mod details', raw: { ...p.manifest, folder: p.folder, ...(p.preview ? { picture: p.preview } : {}) } },
      ...p.events.map(e => ({ key: e.uid, ev: e, kind: 'Event', name: C.evTitle(e.data) || e.data.id, raw: e.data })),
      ...Parts.list(p).flatMap(x => x.kind === 'interface' ? lookPieces(p, x) : [{ key: x.uid, part: x, kind: Parts.KINDS[x.kind].label, name: Parts.title(x), raw: { ...x.data, ...(picsOf(p, x.uid).length ? { pictures: Object.fromEntries(picsOf(p, x.uid)) } : {}) } }]),
      ...Object.entries(p.extra || {}).map(([n, v]) => ({ key: 'file:' + n, file: n, kind: 'File', name: n, raw: v }))];
    l.forEach(t => { t.print = print(canon(t.raw)); }); return l;
  }
  function mixSeen(a = {}, b = {}) { const out = {}; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (!(k in Object.prototype)) out[k] = [...new Set([...(a[k] || []), ...(b[k] || [])])].slice(-SEEN); return out; }
  const seenNow = p => mixSeen(p.seen, Object.fromEntries(piecesOf(p).map(t => [t.key, [t.print]])));

  /* Things that are the same although they were made apart: the same event id, the same key, the one interface. Theirs get the name mine has. */
  function pairUp(mine, their) {
    const p = clone(their), move = (from, to) => {
      const swap = k => k === from ? to : k.startsWith(from + ':') || k.startsWith(from + '#') ? to + k.slice(from.length) : k, keys = o => o && Object.fromEntries(Object.entries(o).map(([k, v]) => [swap(k), v]));
      if (p.pics) p.pics = keys(p.pics); if (p.seen) p.seen = keys(p.seen); if (p.sent) p.sent = keys(p.sent);
    };
    const pair = (mineL, theirL, same) => { const a = new Set(mineL.map(x => x.uid)), b = new Set(theirL.map(x => x.uid)); for (const t of theirL) if (!a.has(t.uid)) { const m = mineL.find(m => !b.has(m.uid) && same(m, t)); if (m) { move(t.uid, m.uid); b.add(m.uid); t.uid = m.uid; } } };
    pair(mine.events, p.events, (m, t) => m.data.id === t.data.id);
    pair(Parts.list(mine), Parts.list(p), (m, t) => m.kind === t.kind && (m.kind === 'interface' || (t.base ? m.base === t.base : !m.base && !!t.data.Key && m.data.Key === t.data.Key)));
    return p;
  }
  /* What to do with each difference. new, theirs: take it. both: choose. mine: I changed it after they had it. left: I deleted it. gone: they no longer have it. */
  function compareMods(mine, their) {
    const a = new Map(piecesOf(mine).map(t => [t.key, t])), sa = mine.seen || {}, sb = their.seen || {}, rows = [], knew = (s, t) => (s[t.key] || []).includes(t.print), before = (s, t) => (s[t.key] || []).some(q => q !== t.print); let same = 0, only = 0;
    for (const t of piecesOf(their)) {
      const m = a.get(t.key); a.delete(t.key);
      if (!m) { if (!t.empty) rows.push({ t, is: sa[t.key]?.length ? 'left' : 'new' }); continue; }
      if (m.print === t.print) { same++; continue; }
      const they = knew(sb, m) || (m.empty && !before(sa, m)), me = knew(sa, t) || (t.empty && !before(sb, t));
      rows.push({ t, m, is: t.key === 'mod' && mine.id !== their.id ? 'mine' : they === me ? 'both' : they ? 'theirs' : 'mine' });
    }
    a.forEach(m => { if (m.empty) return; if (sb[m.key]?.length && !m.look) rows.push({ m, is: 'gone' }); else only++; });
    return { rows, same, only };
  }

  /* ---- what differs, in words ---- */
  function differences(m, t) {
    const out = [], say = v => v === undefined ? 'nothing' : typeof v === 'string' ? (/^data:|^[\w+/=]{200,}$/.test(v) ? 'another picture or file' : `“${v.length > 70 ? v.slice(0, 70) + '…' : v}”`) : typeof v === 'object' ? (Array.isArray(v) ? amount(v.length, 'thing') : 'added') : String(v);
    const walk = (a, b, at) => {
      if (canon(a) === canon(b)) return; const deep = v => v && typeof v === 'object';
      if (deep(a) && deep(b)) { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const step = (a[k] || b[k])?.title && at[at.length - 1] === 'steps' ? `“${(a[k] || b[k]).title}”` : Array.isArray(a) ? String(Number(k) + 1) : k; walk(a[k], b[k], [...at.filter(q => q !== 'steps'), step]); } }
      else out.push([at.map(q => q.replace(/_/g, ' ')).join(' › ') || 'All of it', say(a), say(b)]);
    };
    walk(m.raw, t.raw, []); return out;
  }

  /* ---- taking it over ---- */
  function takePiece(from, r, how) {
    const { t } = r, uid = (t || r.m).uid;
    const lookPart = () => { let x = Parts.of(P, 'interface')[0]; if (!x) { x = Parts.make(P, 'interface', 'Interface'); x.uid = uid; P.parts = [...Parts.list(P), x]; } return x; };
    const put = (list, all, id, x) => { const i = list.findIndex(y => y.uid === id); if (i >= 0) list[i] = x; else if (r.is === 'new') list.push(x); else list.splice(Math.min(list.length, all.findIndex(y => y.uid === id)), 0, x); };
    if (r.is === 'gone') {
      const m = r.m; if (m.ev) P.events = P.events.filter(e => e.uid !== m.key); else if (m.part) { P.parts = Parts.list(P).filter(x => x.uid !== m.key); if (P.pics) P.pics = Object.fromEntries(Object.entries(P.pics).filter(([k]) => !k.startsWith(m.key + ':'))); }
      else if (m.win) { const x = lookPart(); delete x.data.win[m.win]; if (!Object.keys(x.data.win).length) delete x.data.win; } else if (m.file) { P.extra = { ...P.extra }; delete P.extra[m.file]; } return;
    }
    if (t.key === 'mod') return bringBack(from, t);
    if (t.file) { P.extra = { ...P.extra, [t.file]: from.extra[t.file] }; return; }
    if (t.ev) {
      const e = clone(t.ev); if (how === 'both') { e.uid = C.uid(); e.auto = false; const s = e.data.steps[e.data.start]; if (s?.title) s.title += ' (theirs)'; }
      const others = P.events.filter(x => x.uid !== e.uid).map(x => x.data.id); if (others.includes(e.data.id)) e.data.id = C.unique(e.data.id, others);
      else if (how !== 'both' && from.sent?.[e.uid] && !P.sent?.[e.uid]) P.sent = { ...P.sent, [e.uid]: from.sent[e.uid] };
      how === 'both' ? P.events.push(e) : put(P.events, from.events, e.uid, e); return;
    }
    const swapPics = (id, mine) => { P.pics = { ...Object.fromEntries(Object.entries(P.pics || {}).filter(([k]) => !(k.startsWith(id + ':') && mine(k.slice(id.length + 1))))), ...Object.fromEntries(picsOf(from, uid || id).filter(([s]) => mine(s)).map(([s, v]) => [id + ':' + s, v])) }; if (!Object.keys(P.pics).length) delete P.pics; };
    if (t.part) { const x = clone(t.part), l = [...Parts.list(P)]; put(l, Parts.list(from), x.uid, x); P.parts = l; swapPics(x.uid, () => true); return; }
    const x = lookPart(), d = x.data, src = Parts.list(from).find(y => y.uid === uid).data, win = w => { if (src.win?.[w]) d.win = { ...d.win, [w]: clone(src.win[w]) }; else if (d.win) { delete d.win[w]; if (!Object.keys(d.win).length) delete d.win; } if (from.wins?.[w] && !P.wins?.[w]) P.wins = { ...P.wins, [w]: from.wins[w] }; };
    if (t.win) return win(t.win);
    const fields = Object.keys({ ...d, ...src }).filter(k => !['name', 'win'].includes(k) && (GROUP_OF[k] || 'look') === t.look); fields.forEach(k => { if (src[k] === undefined) delete d[k]; else d[k] = clone(src[k]); }); if (t.look === 'menu') { win('MainMenu'); d.hide ||= []; }
    swapPics(x.uid, s => picGroup(s) === t.look);
  }
  /* The chapters of a story share a title and a length. Theirs count when every chapter we both have came from them. */
  function mendChains(from, took) {
    for (const id of new Set(from.events.filter(e => took.has(e.uid) && e.data.chain).map(e => e.data.chain.id))) {
      const theirs = from.events.find(e => e.data.chain?.id === id).data.chain, mine = P.events.filter(e => e.data.chain?.id === id), kept = mine.find(e => !took.has(e.uid)), left = mine.filter(e => !took.has(e.uid) && from.events.some(x => x.uid === e.uid)).length;
      const c = { ...clone(kept && left ? kept.data.chain : theirs), chapters: Math.max(...mine.map(e => e.data.chain.chapters || 1)) }; mine.forEach(e => { e.data.chain = clone(c); });
    }
  }

  function combineDialog(their, fileName) {
    const from = pairUp(P, their), { rows, same, only } = compareMods(P, from), of = k => rows.filter(r => r.is === k), pickOf = new Map(rows.map(r => [r, ['new', 'theirs'].includes(r.is) ? 'theirs' : 'mine']));
    const nameOf = r => (r.m || r.t).name || 'No name', kindOf = r => (r.m || r.t).kind + (r.m && r.t && r.m.name !== r.t.name ? `, theirs is called “${r.t.name}”` : '');
    const detail = r => { if (!r.m || !r.t) return null; const box = h('details.differ', { ontoggle: e => { if (!e.target.open || box.children.length > 1) return; const l = differences(r.m, r.t); box.append(h('table.tbl', null, h('thead', null, h('tr', null, ['Where', 'Yours', 'Theirs'].map(x => h('th', null, x)))), h('tbody', null, l.slice(0, 12).map(([a, b, c]) => h('tr', null, h('td.hint', null, a), h('td', null, b), h('td', null, c))))), ...(l.length > 12 ? [h('p.hint', null, `And ${l.length - 12} more.`)] : [])); } }, h('summary', null, 'What differs')); return box; };
    const tick = (r, label) => h('div.mixrow', null, h('label.row.nw', null, h('input', { type: 'checkbox', 'aria-label': `${label}: ${nameOf(r)}`, checked: pickOf.get(r) === 'theirs', onchange: e => { pickOf.set(r, e.target.checked ? 'theirs' : 'mine'); count(); } }), h('span.grow', null, h('b', null, nameOf(r)), h('small', null, kindOf(r)))), detail(r));
    const choose = r => h('div.mixrow', null, h('div.row.nw', null, h('span.grow', null, h('b', null, nameOf(r)), h('small', null, kindOf(r))), pick('mine', [['mine', 'Keep mine'], ['theirs', 'Take theirs'], ...(r.t.ev && !r.t.ev.data.chain ? [['both', 'Keep both']] : [])], v => { pickOf.set(r, v); count(); }, null, `What to do with ${nameOf(r)}`)), detail(r));
    const part = (k, title, hint, row) => { const l = of(k); return l.length ? h('section.mix', { 'data-mix': k }, h('div.row', null, h('h3.grow', null, `${title} (${l.length})`), l.length > 2 ? h('button', { onclick: e => { const on = [...pickOf].some(([r, v]) => r.is === k && v !== 'theirs'), s = e.currentTarget.closest('section'); l.forEach(r => pickOf.set(r, on ? 'theirs' : 'mine')); s.querySelectorAll('input').forEach(i => { i.checked = on; }); s.querySelectorAll('select').forEach(i => { i.value = on ? 'theirs' : 'mine'; }); count(); } }, k === 'both' ? 'Theirs or mine for all' : 'All or none') : null), h('p.hint', null, hint), l.map(row)) : null; };
    const go = h('button.primary', { 'data-k': 'mix.go', onclick: () => run() }), count = () => { const n = [...pickOf.values()].filter(v => v !== 'mine').length; go.textContent = n ? `Combine ${amount(n, 'change')}` : 'Keep mine as it is'; };
    const old = of('mine');
    const d = dialog('Combine with a teammate', h('div', null, h('p', null, `${fileName}${their.updated ? `, last changed ${when(their.updated)}` : ''}.${their.id !== P.id ? ` It is another mod, “${their.manifest.name}”. What you take is added to yours.` : ''}`),
      rows.length ? null : h('p', null, 'Nothing to combine. Your mod already has everything in this file.'),
      part('both', 'You both changed', 'Choose which one to use.', choose), part('new', 'New from them', 'Untick what you do not want.', r => tick(r, 'Add')), part('theirs', 'Changed by them', 'You did not change these since they got them.', r => tick(r, 'Take theirs')),
      part('left', 'You do not have these any more', 'They still have them. Tick what you want back.', r => tick(r, 'Bring back')), part('gone', 'They do not have these any more', 'Tick what you want to delete from yours too.', r => tick(r, 'Delete')),
      old.length ? h('details.more', null, h('summary', null, `Yours is kept (${old.length})`), h('p.hint', null, their.id === P.id ? 'You changed these after they got them. Tick to take their version anyway.' : 'Tick to take their version instead.'), old.map(r => tick(r, 'Take theirs'))) : null,
      h('p.hint', null, [same ? `${amount(same, 'thing is', 'things are')} the same.` : '', only ? `${amount(only, 'thing is', 'things are')} only in yours and ${only === 1 ? 'stays' : 'stay'}.` : '', 'A backup is made first.'].filter(Boolean).join(' '))),
    [h('button', { onclick: () => d.close() }, 'Cancel'), rows.length ? go : null]);
    const run = async () => {
      go.disabled = true; const take = rows.filter(r => pickOf.get(r) !== 'mine'), was = P.seen || {}, before = P; d.close();
      const seen = mixSeen(mixSeen(seenNow(P), from.seen), Object.fromEntries(piecesOf(from).map(t => [t.key, [t.print]])));
      if (!take.length) { P.seen = seen; autosave(); return toast('Your mod stays as it is.'); }
      await snapshot('Before combining', false).catch(() => {}); if (P !== before) return toast('Another mod was opened, so nothing was combined.', true);
      edit(() => { const took = new Set(); take.forEach(r => { takePiece(from, r, pickOf.get(r)); if (r.t?.ev && pickOf.get(r) === 'theirs') took.add(r.t.key); }); mendChains(from, took); keepSentIds(); P.seen = seen; dropMany(); if ((sel.view === 'event' && !curEv()) || (sel.view === 'part' && !curPart())) selectFirst(); });
      undo[undo.length - 1].seen = was; // undoing it also forgets what was seen, so the file can be combined again
      const red = validate(P).filter(x => x.lvl === 'error').length; toast(`Combined ${amount(take.length, 'change')}.${red ? ` ${amount(red, 'thing')} to fix, see Problems.` : ''}`, false, true);
    };
    count(); return d;
  }
