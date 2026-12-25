  /* ================= the other parts of a mod: empires, technologies, crises, interface ================= */
  // This file is placed inside app.js by build.js, so it uses the same helpers.
  const curPart = () => P && sel.view === 'part' ? Parts.list(P).find(x => x.uid === sel.part) : null;
  const offTree = () => sel.view === 'mod' || sel.view === 'part'; // no event is open in the middle
  const opts = o => Object.entries(o).map(([k, v]) => [k, Array.isArray(v) ? v[0] : isObj(v) ? v.name : v]);
  const onlyParts = () => !P.events.length && Parts.list(P).length > 0; // a mod without events, so nothing should talk about them
  const dropParts = l => { P.parts = Parts.list(P).filter(x => !l.includes(x)); };
  function selectPart(uid) {
    dropMany(); play = lit = null; tab = tab === 'json' || tab === 'problems' ? tab : 'edit'; sel = { ...sel, view: 'part', part: uid }; render(); $('#view').scrollTop = 0;
  }
  /* Asks what to add. With set the kind is already chosen, so only the name is left to ask. */
  function newPart(kind, set) {
    const all = Object.entries(Parts.KINDS).filter(([k, v]) => !v.single || !Parts.of(P, k).length), name = h('input', { placeholder: 'Lantern Tide' }), box = h('div.tpl', { role: 'radiogroup', 'aria-label': 'What to add' }), nameBox = lab('Name', name);
    const add = k => { const x = Parts.make(P, k, k === 'interface' ? 'Interface' : name.value.trim() || 'New ' + Parts.KINDS[k].label.toLowerCase()); edit(() => { P.parts = [...Parts.list(P), x]; }); selectPart(x.uid); };
    if (set && kind === 'interface') return add(kind);
    const now = () => set ? kind : box.querySelector(':checked').value, show = () => { nameBox.hidden = ['interface', 'event'].includes(now()); };
    if (onlyParts()) all.unshift(['event', { label: 'Event', about: 'A story with choices, as a branching tree.' }]);
    if (!set) box.append(...all.map(([k, v], i) => h('label.opt', null, h('input', { type: 'radio', name: 'partkind', value: k, checked: kind ? k === kind : !i, onchange: show }), h('span', null, v.label, h('small', null, v.about)))));
    const go = () => { const k = now(); d.close(); k === 'event' ? newEvent() : add(k); };
    const d = dialog(set ? 'New ' + Parts.KINDS[kind].label.toLowerCase() : 'Add to your mod', h('div', null, set ? h('p.hint', { style: 'margin-top:0' }, Parts.KINDS[kind].about) : box, nameBox, set ? null : h('p.hint', null, 'Everything you add goes into the same mod.')), [h('button', { onclick: () => d.close() }, 'Cancel'), h('button.primary', { onclick: go }, 'Add')]);
    d.onkeydown = e => { if (e.key === 'Enter' && e.target === name) { e.preventDefault(); go(); } }; show(); if (set) name.focus();
  }
  function removePart(x) {
    const title = Parts.title(x); edit(() => {
      dropParts([x]); const key = x.data.Key;
      // Lists that name it lose the line. A choice that needs something else shows up under Problems.
      Parts.list(P).forEach(({ data: d }) => { for (const k of ['Prerequisites', 'StartingTechs', 'ExclusiveTechIds', 'UnlocksPlanetBuildings']) if (d[k]?.includes(key)) { d[k] = d[k].filter(v => v !== key); if (!d[k].length) delete d[k]; } });
      if (sel.view === 'part' && sel.part === x.uid) { const next = Parts.list(P)[0]; if (P.events.length) selectFirst(); else if (next) sel = { ...sel, part: next.uid }; else sel = { ...sel, view: 'mod' }; }
    }); toast(`“${title}” deleted.`, false, true);
  }
  // The small line below a name. It says the kind only where the heading above does not.
  const under = x => x.kind === 'interface' ? lookParts(x.data).join(', ') || 'Nothing changed yet' : Object.values(Parts.KINDS).filter(k => k.group === Parts.KINDS[x.kind].group).length > 1 ? Parts.KINDS[x.kind].label : `${x.data.Category || ''}, tier ${x.data.Tier || 1}`;
  const lookParts = d => [d.accent || d.menuText ? 'Color' : '', d.first || d.hide?.length || d.badge ? 'Main menu' : '', d.panel ? 'Map' : ''].filter(Boolean);
  function partRows(item, badge) {
    const groups = [...new Set(Object.values(Parts.KINDS).map(k => k.group))], l = Parts.list(P);
    const row = x => { const on = sel.view === 'part' && sel.part === x.uid, el = item(on, () => selectPart(x.uid), Parts.title(x), under(x), badge(p => p.part === x.uid), { 'data-part': x.uid, 'data-k': 'part.' + x.uid });
      return on ? h('div.evrow', null, el, h('button.x.evdel', { title: 'Delete', 'aria-label': 'Delete ' + Parts.title(x), onclick: () => removePart(x) }, '✕')) : el; };
    return groups.flatMap(g => { const in_ = l.filter(x => Parts.KINDS[x.kind].group === g); return in_.length ? [g === 'Interface' ? h('div.grp', { 'aria-hidden': 'true' }) : h('div.grp', null, g), ...in_.map(row)] : []; });
  }

  /* ---- fields ---- */
  const setOr = (o, k, v) => { if (v === '' || v == null || v === false) delete o[k]; else o[k] = v; };
  /* A number. With ten the file has ten times the number, such as 100 for 10%. */
  function numIn(o, k, id, al, { ten, ph, min } = {}) {
    return h('input.num', { type: 'number', step: ten ? 'any' : 1, min, 'data-k': id, 'aria-label': al, placeholder: ph, value: o[k] == null ? '' : ten ? o[k] / 10 : o[k],
      oninput: e => edit(() => { const v = e.target.value; if (v === '') { if (Array.isArray(o)) o[k] = 0; else delete o[k]; } else o[k] = Math.round(Number(v) * (ten ? 10 : 1)); }, { key: id, light: true }) });
  }
  const unit = u => h('span', null, u), check = (label, on, fn, k) => h('label.row.nw', { style: 'margin:0 0 12px' }, h('input', { type: 'checkbox', checked: !!on, 'data-k': k, onchange: e => edit(() => fn(e.target.checked)) }), h('span', null, label));
  const more = (title, open, ...x) => h('details.more', { open: open ? '' : null }, h('summary', null, title), x);
  const colorDot = c => h('span.dot', { style: `background:${({ 'hot pink': 'hotpink', 'deep blue': '#1a3fb0', 'deep purple': '#4b1a86', 'neon blue': '#2f6bff', 'near-black': '#1b1b1f', rose: '#e0607e', forest: '#1f6b35', sand: '#d6be8a', ice: '#bfe9f5', cobalt: '#0047ab', mint: '#98e6c0', ochre: '#cc7722', vermilion: '#e34234', 'sea blue': '#1f7a9c', blush: '#e8a0a8', moss: '#6b7f3a', wine: '#722f37', copper: '#b87333', periwinkle: '#a3a8f0', lemon: '#f5e94a', slate: '#64748b', emerald: '#2fae6e', amber: '#ffbf00' })[c] || String(c).replace(/ /g, '')}` });
  /* Lines with a choice and a number, such as bonuses. rows: [name, number]; put saves them. */
  function pairs(rows, table, put, k, what, { start = 100, sign } = {}) {
    const save = () => put(rows), left = Object.keys(table).filter(x => !rows.some(r => r[0] === x));
    return h('div', null, rows.map((r, i) => { const t = table[r[0]], ten = Array.isArray(t) && t[1] === true; return h('div.line', null, pick(r[0], opts(table).filter(([x]) => x === r[0] || left.includes(x)), v => edit(() => { r[0] = v; if (Array.isArray(table[v]) && table[v][2]) r[1] = table[v][2]; save(); }), k + i, what),
      h('input.num', { type: 'number', step: 'any', 'data-k': k + i + 'n', 'aria-label': 'Amount', value: r[1] == null ? '' : ten ? r[1] / 10 : r[1], oninput: e => edit(() => { r[1] = Math.round(Number(e.target.value) * (ten ? 10 : 1)); save(); }, { key: k + i + 'n', light: true }) }), ten ? unit('%') : null, del('Remove', () => { rows.splice(i, 1); save(); })); }),
      left.length ? h('button.link', { 'data-k': k + 'add', onclick: () => edit(() => { const n = left[0]; rows.push([n, Array.isArray(table[n]) && table[n][2] || (Array.isArray(table[n]) && !table[n][1] ? 1 : start)]); save(); }) }, '+ ' + what) : null);
  }
  /* Optional number lines of the file itself. */
  const fieldPairs = (d, table, k, what) => { const rows = Object.keys(table).filter(x => has(d, x)).map(x => [x, d[x]]); return pairs(rows, table, l => { Object.keys(table).forEach(x => delete d[x]); l.forEach(([x, n]) => { d[x] = n; }); }, k, what); };
  /* A technology by its name. The file gets the key of your own, the name of one of the game, or the key from another mod. */
  function techField(value, me, k, al, put, weapons) {
    const id = 'techs-' + k.replace(/\W/g, ''), own = Parts.of(P, 'tech').filter(x => x.data !== me && (!weapons || x.data.WeaponCategory)), others = P.others || [], from = t => Parts.techState(P, t);
    const read = v => { v = v.trim(); const low = v.toLowerCase(), mine = own.find(x => x.data.Key === low || Parts.title(x).toLowerCase() === low), game = Techs.find(v), o = others.find(o => o.key === low || o.name.toLowerCase() === low); return mine ? mine.data.Key : v.includes('.') ? low : game ? game.id : o ? o.key : v; };
    const says = h('div.found', { role: 'status' }), tell = t => { const s = from(t); says.className = 'found ' + s.kind; says.replaceChildren(...(!t ? ['Type a name, or choose one from the list.'] : s.kind === 'own' ? ['✓ In your mod'] : s.kind === 'game' ? [`✓ In the game, tier ${s.tier}`] : s.kind === 'other' ? [`✓ From ${s.mod}. Players need that mod too.`]
      : s.kind === 'elsewhere' ? ['From another mod. Its spelling cannot be checked, and players need that mod too.'] : s.kind === 'gone' ? ['Not in your mod any more.'] : ['⚠ Not a technology the game has. A wrong name stops all mods. ', s.near ? h('button.link', { 'data-k': k + 'near', onclick: () => edit(() => put(s.near.id)) }, `Use ${s.near.name}`) : 'For one from another mod, write its key, such as author.name.'])); };
    const s = from(value), box = h('input', { list: id, value: s.name || value, 'data-k': k, 'aria-label': al, spellcheck: 'false', placeholder: 'Heavy Railgun', oninput: e => { const v = read(e.target.value); edit(() => put(v), { key: k, light: true }); tell(v); }, onchange: () => render() });
    tell(value);
    return h('div.grow', null, h('datalist', { id }, own.map(x => h('option', { value: Parts.title(x), label: 'Your mod' })), others.filter(() => !weapons).map(o => h('option', { value: o.name, label: o.mod })), Techs.list.filter(t => !weapons || t.weapon).map(t => h('option', { value: t.name, label: 'Tier ' + t.tier }))), box, says);
  }
  function techList(d, field, k, me) {
    const l = d[field] || [];
    return h('div', null, l.map((t, i) => h('div.line.top', null, techField(t, me, k + i, 'Technology', v => { l[i] = v; }), del('Remove', () => { l.splice(i, 1); if (!l.length) delete d[field]; }))),
      h('div.row', null, h('button.link', { 'data-k': k + 'add', onclick: () => { edit(() => { d[field] = [...l, '']; }); document.querySelector(`#view [data-k="${k}${l.length}"]`)?.focus(); } }, '+ Technology'), h('button.link', { 'data-k': k + 'other', title: 'Reads the technologies of another mod, so you can choose them here', onclick: otherMod }, 'Read from another mod…')));
  }
  /* Learns the names of the technologies in someone else's mod. Nothing of that mod goes into yours. */
  function otherMod() {
    const i = h('input', { type: 'file', multiple: '', accept: '.zip,.json' });
    i.onchange = async () => {
      const seen = []; let mod = '';
      try {
        for (const f of i.files) {
          const all = /\.zip$/i.test(f.name) ? await C.unzip(await f.arrayBuffer()) : [{ name: f.name, data: new Uint8Array(await f.arrayBuffer()) }];
          for (const e of all) if (/\.json$/i.test(e.name)) { let o; try { o = C.parseLoose(new TextDecoder().decode(e.data)); } catch { continue; } if (/orion\.mod\.json$/.test(e.name)) mod = String(o?.name || ''); else if (isObj(o) && typeof o.Key === 'string' && typeof o.TechName === 'string') seen.push({ key: o.Key, name: o.TechName }); }
        }
      } catch { return toast('That file could not be read.', true); }
      if (!seen.length) return toast('No technologies with a key found in there.', true);
      edit(() => { P.others = [...(P.others || []).filter(o => !seen.some(s => s.key === o.key)), ...seen.map(s => ({ ...s, mod: mod || 'another mod' }))]; });
      toast(`${seen.length} technolog${seen.length === 1 ? 'y' : 'ies'} from ${mod || 'another mod'} can be chosen now. They stay in that mod, so players need both.`);
    };
    i.click();
  }
  const ticks = (d, field, map, label) => Object.keys(map).length ? h('div', null, h('div.lbl', null, label), Object.entries(map).map(([v, l]) => h('label.row.nw', { style: 'margin:0 0 6px' }, h('input', { type: 'checkbox', 'data-k': `p.${field}.${v}`, checked: (d[field] || []).includes(v), onchange: e => edit(() => { const n = (d[field] || []).filter(x => x !== v); if (e.target.checked) n.push(v); if (n.length) d[field] = n; else delete d[field]; }) }), h('span', null, l)))) : null;
  function pictureBox(x, slot) {
    const [label, w, hh, hint] = Parts.SLOTS[x.kind][slot], key = Parts.picKey(x, slot), now = P.pics?.[key];
    const set = url => edit(() => { const { [key]: _, ...rest } = P.pics || {}; P.pics = url ? { ...rest, [key]: url } : rest; });
    const choose = () => { const i = h('input', { type: 'file', accept: slot === 'icon' ? 'image/svg+xml,image/png,image/*' : 'image/*' }); i.onchange = async () => {
      const f = i.files[0]; if (!f) return; try {
        if (slot === 'icon' && /svg/.test(f.type)) { if (f.size > 1e6) return toast('That picture is too large. Use one below 1 MB.', true); return set('data:image/svg+xml;base64,' + b64(new Uint8Array(await f.arrayBuffer()))); }
        // Fits the whole picture in the size the game expects, without stretching it.
        const img = await createImageBitmap(f), c = h('canvas'), z = Math.min(w / img.width, hh / img.height), iw = img.width * z, ih = img.height * z; c.width = w; c.height = hh; c.getContext('2d').drawImage(img, (w - iw) / 2, slot === 'emblem' || slot === 'icon' ? (hh - ih) / 2 : hh - ih, iw, ih); set(c.toDataURL('image/png'));
      } catch { toast('That picture could not be read.', true); } }; i.click(); };
    return h('div.pic', null, now ? h('img', { src: now, alt: label }) : h('div.nopic', { 'aria-hidden': 'true' }), h('div', null, h('b', null, label), h('p.hint', null, `${hint} ${w} by ${hh}.`), h('div.row', { style: 'margin-top:6px' }, h('button', { 'data-k': 'pic.' + slot, onclick: choose }, now ? 'Change picture' : 'Choose picture'), now ? h('button.danger', { onclick: () => set(null) }, 'Remove') : null)));
  }
  const goPart = (x, l) => h('button.link', { onclick: () => selectPart(x.uid) }, l || `Open ${Parts.title(x)}`);

  /* ---- forms ---- */
  const FORMS = {
    empire(d, x) {
      const own = Parts.of(P, 'ruler').map(r => [r.data.Name, `${r.data.Name} (yours)`]), tr = (k, l, hint) => h('div', null, h('div.lbl', null, l), h('div.line', null, numIn(d, k, 'p.' + k, l, { min: 0 }), unit('of 1000')), h('p.hint', { style: 'margin:0 0 10px' }, hint));
      const ids = Object.keys(Parts.FACTION_IDS), home = d.HomeSystem, focus = has(d, 'AiMilitaryFocus');
      return [h('h2.sec', null, 'Who they are'), lab('Name', txt(d, 'FactionName', 'p.name')), lab('Description', txt(d, 'Description', 'p.desc', { area: 1, rows: 3 })), h('div.two', null, lab('First ruler', txt(d, 'LeaderName', 'p.leader', { ph: 'Tidekeeper Sahl Oren' })), lab('Letters in front of ship names', txt(d, 'ShipPrefix', 'p.pre')),
        lab('Color', h('div.line', { style: 'margin:0' }, colorDot(d.Color), pick(d.Color, Parts.COLORS.map(c => [c, c]), v => edit(() => { d.Color = v; }), 'p.color', 'Color'))), lab('Ship models', pick(d.ShipSet, opts(Parts.SHIPSETS), v => edit(() => { d.ShipSet = v; }), 'p.ships', 'Ship models'))),
      h('h2.sec', null, 'What they believe'), h('p.hint', { style: 'margin:0 0 8px' }, 'Three points: Held counts one, Extreme counts two. The name on screen comes first, the name in the file behind it.'),
      (d.Ethics = d.Ethics || []).map((e, i) => h('div.line', null, pick(e.Id, Object.entries(Parts.ETHICS).map(([k, v]) => [k, v === k ? v : `${v} (${k})`]), v => edit(() => { e.Id = v; }), 'p.eth' + i, 'Ethic'), pick(e.Level, [['Held', 'Held'], ['Extreme', 'Extreme']], v => edit(() => { e.Level = v; }), 'p.ethl' + i, 'How strong'), del('Remove', () => d.Ethics.splice(i, 1)))),
      d.Ethics.length < 3 ? h('button.link', { onclick: () => edit(() => { d.Ethics.push({ Id: Object.keys(Parts.ETHICS).find(k => !d.Ethics.some(e => e.Id === k)), Level: 'Held' }); }) }, '+ Ethic') : null,
      h('div.two', { style: 'margin-top:10px' }, lab('Government', pick(d.Government, Object.keys(Parts.GOVERNMENTS).map(g => [g, g + (Parts.governmentFits(g, d.Ethics) ? '' : ' (not with these ethics)')]), v => edit(() => { d.Government = v; }), 'p.gov', 'Government')),
        lab('Trait of the ruler', pick(d.RulerTrait, [...own, ...Object.entries(Parts.RULERS).map(([k, v]) => [k, `${k}: ${v}`])], v => edit(() => { d.RulerTrait = v; }), 'p.trait', 'Trait of the ruler')),
        lab('Origin', pick(d.Origin, opts(Parts.ORIGINS), v => edit(() => { d.Origin = v; }), 'p.origin', 'Origin')),
        d.Ethics.some(e => e.Id === 'Spiritualist') || d.Faith ? lab('State religion', pick(d.Faith || '', [['', 'The game picks one'], ...Parts.FAITHS.map(f => [f, f])], v => edit(() => setOr(d, 'Faith', v)), 'p.faith', 'State religion')) : null),
      h('h2.sec', null, 'Pictures'), pictureBox(x, 'portrait'), pictureBox(x, 'emblem'), has(Parts.FACTION_IDS, d.FactionId) ? pictureBox(x, 'standing') : null, h('p.hint', null, 'Without pictures the game shows a silhouette and no emblem.'),
      h('h2.sec', null, 'Home'), h('div.two', null, lab('Home world', pick(String(d.PreferredPlanetType), [...opts(Parts.PLANETS), ['-1', 'They like every world equally']], v => edit(() => { d.PreferredPlanetType = v === '-1' ? -1 : v; }), 'p.home', 'Home world'))),
      check('Write my own home system', home, on => { if (on) { const t = has(Parts.PLANETS, d.PreferredPlanetType) ? d.PreferredPlanetType : 'temperate'; d.HomeSystem = { Name: 'New system', StarType: 3, Planets: [{ Name: 'First', Type: 'molten', Orbit: 0 }, { Name: 'Home', Type: t, Orbit: 2 }, { Name: 'Giant', Type: 'gas_giant', Orbit: 4 }] }; } else delete d.HomeSystem; }, 'p.sys'),
      home ? h('div.group', null, h('div.two', null, lab('Name of the system', txt(home, 'Name', 'p.sysname')), lab('Star', pick(String(home.StarType), opts(Parts.STARS), v => edit(() => { home.StarType = Number(v); }), 'p.star', 'Star'))),
        h('p.hint', { style: 'margin:0 0 8px' }, 'Orbit 0 is next to the star, 8 is the furthest. A skipped orbit becomes an asteroid belt. The first planet of the home type is the capital.'),
        (home.Planets = home.Planets || []).map((pl, i) => h('div.line', null, txt(pl, 'Name', 'p.pn' + i, { al: 'Name of the planet' }), pick(pl.Type, opts(Parts.HOME_PLANETS), v => edit(() => { pl.Type = v; }), 'p.pt' + i, 'Type of the planet'), numIn(pl, 'Orbit', 'p.po' + i, 'Orbit', { min: 0 }), del('Remove planet', () => home.Planets.splice(i, 1)))),
        home.Planets.length < 9 ? h('button.link', { onclick: () => edit(() => home.Planets.push({ Name: 'New planet', Type: 'barren', Orbit: Math.min(8, Math.max(-1, ...home.Planets.map(q => q.Orbit)) + 1) })) }, '+ Planet') : null) : null,
      h('h2.sec', null, 'Character'), h('p.hint', { style: 'margin:0 0 8px' }, 'Works for the whole campaign, also when a person plays. Half the number gives half the effect.'),
      tr('Aggressiveness', 'Aggressiveness', 'At 1000: builds 40% faster and ships are 30% cheaper, but 30% less income and research. Above 500, new fleets attack on sight.'), tr('Curiosity', 'Curiosity', 'At 1000: 60% more research, but 25% longer build times and ships are 30% more expensive.'), tr('Greed', 'Greed', 'At 1000: 50% more income, but 10% less research.'),
      h('h2.sec', null, 'The first day'), h('div.lbl', null, 'Ships'), (d.StarterUnits = d.StarterUnits || []).map((u, i) => h('div.line', null, pick(u.TypeId, opts(Parts.SHIPS), v => edit(() => { u.TypeId = v; }), 'p.u' + i, 'Ship'), numIn(u, 'Count', 'p.uc' + i, 'How many', { min: 1 }), del('Remove', () => d.StarterUnits.splice(i, 1)))), h('button.link', { onclick: () => edit(() => d.StarterUnits.push({ TypeId: Object.keys(Parts.SHIPS).find(s => !d.StarterUnits.some(u => u.TypeId === s)) || 'corvette', Count: 1 })) }, '+ Ship'),
      more('Stocks, people and technologies', false, h('div.three', null, [['StartingPops', 'People'], ['StartingHappiness', 'Happiness (%)', 1], ['StartingEnergy', 'Energy'], ['StartingMinerals', 'Minerals'], ['StartingAlloys', 'Alloys'], ['StartingFood', 'Food'], ['StartingScience', 'Science']].map(([k, l, ten]) => lab(l, numIn(d, k, 'p.' + k, l, { ten, min: 0 })))), h('div.lbl', null, 'Technologies they start with'), techList(d, 'StartingTechs', 'p.st')),
      more('Strengths', false, h('p.hint', null, '100% is normal. Most empires in the game stay between 90% and 110%. Leave a field empty for normal.'), Object.entries(Parts.STRENGTHS).map(([k, l]) => h('div.line', null, h('span.grow', null, l), numIn(d, k, 'p.' + k, l, { ten: 1, ph: '100' }), unit('%')))),
      more('How the computer plays it', focus, h('p.hint', null, 'Only counts when the computer runs the empire.'), check('Say what it cares about', focus, on => Object.keys(Parts.FOCUS).forEach(k => { if (on) d[k] = 500; else delete d[k]; }), 'p.focus'),
        focus ? Object.entries(Parts.FOCUS).map(([k, l]) => h('div.line', null, h('span.grow', null, l), numIn(d, k, 'p.' + k, l, { min: 0 }), unit('of 1000'))) : null, Object.entries(Parts.AI_MORE).map(([k, [l, max]]) => h('div.line', null, h('span.grow', null, l), numIn(d, k, 'p.' + k, l, { min: 0 }), unit('of ' + max)))),
      more('Number of the empire', false, h('p.hint', null, 'Decides which standing picture the game uses. Do not change it after you publish.'), pick(String(d.FactionId), ids.map(i => [i, i]), v => edit(() => { d.FactionId = Number(v); }), 'p.fid', 'Number of the empire'))];
    },
    ruler: d => [lab('Name', h('input', { 'data-k': 'p.name', value: d.Name || '', oninput: e => edit(() => { const v = e.target.value; Parts.of(P, 'empire').forEach(m => { if (m.data.RulerTrait === d.Name) m.data.RulerTrait = v; }); d.Name = v; }, { key: 'p.name', light: true }) })), lab('Short text', txt(d, 'Blurb', 'p.blurb', { ph: 'Keeps a light on for strangers.' })),
      h('h2.sec', null, 'Effects'), h('p.hint', { style: 'margin:0 0 8px' }, 'For the whole empire, while this person rules. Below 0 makes it worse.'), pairs(Parts.codes(d.Effects), Parts.EFFECT_CODES, l => { d.Effects = Parts.codeText(l); }, 'p.ef', 'Effect', { start: 50 }),
      h('h2.sec', null, 'How it changes the computer’s mind'), h('p.hint', { style: 'margin:0 0 8px' }, 'Needs at least one line, or the trait does not load. Use numbers up to about 120.'), pairs(Parts.codes(d.Ai), Parts.AI_CODES, l => { d.Ai = Parts.codeText(l); }, 'p.ai', 'Line', { start: 40 }),
      h('p.hint', { style: 'margin-top:14px' }, 'Choose this trait in an empire under Trait of the ruler. Later rulers of other empires can get it too.')],
    governor: d => [lab('Name', txt(d, 'Name', 'p.name')), lab('Good or bad', pick(d.Polarity, [['Positive', 'Good'], ['Negative', 'Bad']], v => edit(() => { d.Polarity = v; }), 'p.pol', 'Good or bad'), h('p.hint', null, 'Only changes the color of the text.')), h('h2.sec', null, 'Effects'), fieldPairs(d, Parts.GOVERNOR, 'p.gv', 'Effect'), h('p.hint', { style: 'margin-top:14px' }, 'Every empire can get this trait. It cannot be kept for one empire.')],
    building(d) {
      const lists = ['TierJobs', 'TierEffectValues', 'TierCostMinerals', 'TierCostEnergy', 'TierCostAlloy', 'TierUpkeepMinerals', 'TierUpkeepEnergy'], n = (d.TierJobs = d.TierJobs || [1]).length, tech = Parts.of(P, 'tech').filter(t => (t.data.UnlocksPlanetBuildings || []).includes(d.Key));
      return [lab('Name', txt(d, 'Name', 'p.name')), lab('Description', txt(d, 'Description', 'p.desc', { area: 1, rows: 3, ph: 'Say what it makes at each level.' })),
        h('div.two', null, lab('Makes', pick(d.EffectType, opts(Parts.BUILDING_MAKES), v => edit(() => { d.EffectType = v; }), 'p.makes', 'Makes'), h('p.hint', null, 'The guide only names these two.')), lab('Who can build it', pick(String(d.FactionId), [['-1', 'Every empire'], ...Parts.of(P, 'empire').map(e => [e.data.Key, 'Only ' + Parts.title(e)])], v => edit(() => { d.FactionId = v === '-1' ? -1 : v; }), 'p.who', 'Who can build it')), lab('How many on one planet', numIn(d, 'MaxPerPlanet', 'p.max', 'How many on one planet', { min: 1 })), lab('Build time, in ticks', numIn(d, 'BuildTicks', 'p.ticks', 'Build time', { min: 1 }), h('p.hint', null, '60 ticks are a month.'))),
        check('Can be built from the first day', d.StartUnlocked, on => { if (on) d.StartUnlocked = true; else delete d.StartUnlocked; }, 'p.start'), tech.length ? h('p.hint', null, 'Opened by ', tech.map(t => goPart(t, Parts.title(t)))) : d.StartUnlocked ? null : h('p.hint', { style: 'margin-top:0' }, 'Choose this building in a technology, under What it opens.'),
        h('h2.sec', null, 'Levels'), h('div.tblwrap', null, h('table.tbl.lv', null, h('thead', null, h('tr', null, h('td'), Array.from({ length: n }, (_, i) => h('th', { scope: 'col' }, 'Level ' + (i + 1))))), h('tbody', null, lists.map(k => h('tr', null, h('th', { scope: 'row' }, Parts.TIER_LISTS[k]), Array.from({ length: n }, (_, i) => h('td', null, h('input.num', { type: 'number', min: 0, 'data-k': `p.${k}${i}`, 'aria-label': `${Parts.TIER_LISTS[k]}, level ${i + 1}`, value: d[k]?.[i] ?? 0, oninput: e => edit(() => { d[k] = Array.from({ length: n }, (_, j) => j === i ? Math.round(Number(e.target.value)) || 0 : d[k]?.[j] ?? 0); }, { key: `p.${k}${i}`, light: true }) })))))))),
        more('Number of the building', false, h('p.hint', null, 'The game has six free numbers. If two mods use the same one, the mod that loads later wins.'), pick(String(d.BuildingIndex), Parts.FREE_BUILDINGS.map(i => [String(i), String(i)]), v => edit(() => { d.BuildingIndex = Number(v); }), 'p.idx', 'Number of the building'))];
    },
    tech(d, x) {
      const m = k => (d.EntityModifiers || []).find(e => e.ModType === k), part = !d.IsShipComponent ? '' : ['Weapon', 'Shield', 'Armor'].find(m) || 'Weapon', usual = Parts.TIERS[d.Tier] || Parts.TIERS[1], mine = Parts.of(P, 'empire').filter(e => (e.data.ExclusiveTechIds || []).includes(d.Key)), emp = Parts.of(P, 'empire');
      const rows = (d.ModifierTypes || []).map((t, i) => [t, (d.ModifierValues || [])[i]]);
      const setPart = v => { delete d.IsShipComponent; delete d.EntityModifiers; for (const k of ['WeaponCategory', 'ComponentSize', 'WeaponRange', 'FxLike']) delete d[k]; if (!v) return; d.IsShipComponent = true; d.ComponentSize = 'Small'; d.EntityModifiers = [{ ModType: v, ModValue: 1500 }]; if (v === 'Weapon') { d.WeaponCategory = 'Kinetic'; d.WeaponRange = 46; d.EntityModifiers.push({ ModType: 'FireRate', ModValue: 10 }); d.FxLike = 'railgun'; d.Category = 'Engineering'; d.Branch = 'Weapons'; } };
      return [lab('Name', txt(d, 'TechName', 'p.name')), lab('Description', txt(d, 'Description', 'p.desc', { area: 1, rows: 3 })),
        h('div.two', null, lab('Field', pick(d.Category, Object.keys(Parts.BRANCHES).map(k => [k, k]), v => edit(() => { d.Category = v; if (!Parts.BRANCHES[v].includes(d.Branch)) d.Branch = Parts.BRANCHES[v][0]; }), 'p.cat', 'Field')), lab('Branch', pick(d.Branch, (Parts.BRANCHES[d.Category] || []).map(k => [k, k]), v => edit(() => { d.Branch = v; }), 'p.branch', 'Branch'))),
        h('h2.sec', null, 'When and for how much'), h('div.three', null, lab('Tier', pick(String(d.Tier), Object.keys(Parts.TIERS).map(k => [k, k === '1' ? '1, open from the start' : k]), v => edit(() => { const was = Parts.TIERS[d.Tier]; d.Tier = Number(v); if (was && d.ResearchCost === was[0]) d.ResearchCost = Parts.TIERS[v][0]; if (was && d.Weight === was[1]) d.Weight = Parts.TIERS[v][1]; }), 'p.tier', 'Tier')), lab('Price', numIn(d, 'ResearchCost', 'p.cost', 'Price', { min: 1 })), lab('How often it comes', numIn(d, 'Weight', 'p.weight', 'How often it comes', { min: 0 }))),
        h('p.hint', { style: 'margin-top:-6px' }, `The player pays three times the price in science. In tier ${d.Tier || 1} the game usually has a price of ${usual[0].toLocaleString('en')} and comes ${usual[1]} often.`),
        h('div.lbl', { style: 'margin-top:12px' }, 'What must come first'), techList(d, 'Prerequisites', 'p.pr', d), h('p.hint', { style: 'margin-top:0' }, 'All of them are needed.'),
        h('h2.sec', null, 'Bonuses for the whole empire'), pairs(rows, Parts.BONUSES, l => { if (l.length) { d.ModifierTypes = l.map(r => r[0]); d.ModifierValues = l.map(r => r[1]); } else { delete d.ModifierTypes; delete d.ModifierValues; } }, 'p.bo', 'Bonus'), more('More bonuses', Object.keys(Parts.TECH_MORE).some(k => has(d, k)), fieldPairs(d, Parts.TECH_MORE, 'p.mb', 'More')),
        h('h2.sec', null, 'Ship part'), lab('Gives the ship designer', pick(part, [['', 'Nothing'], ['Weapon', 'A weapon'], ['Shield', 'A shield'], ['Armor', 'Armor']], v => edit(() => setPart(v)), 'p.part', 'Gives the ship designer')),
        part ? h('div.group', null, h('div.two', null, lab('Strength', m(part) ? numIn(m(part), 'ModValue', 'p.str', 'Strength', { min: 1 }) : null, part === 'Weapon' ? h('p.hint', null, 'In the game: about 1,500 in tier 1, 2,000 in tier 2, 2,600 in tier 3, 3,000 in tier 4, 4,000 in tier 5.') : null), lab('Size', pick(d.ComponentSize, opts(Parts.SIZES), v => edit(() => { d.ComponentSize = v; }), 'p.size', 'Size')),
          part === 'Weapon' ? [lab('Kind of weapon', pick(d.WeaponCategory, opts(Parts.WEAPONS), v => edit(() => { d.WeaponCategory = v; }), 'p.wcat', 'Kind of weapon')), lab('Range', numIn(d, 'WeaponRange', 'p.range', 'Range', { min: 1 })), m('FireRate') ? lab('Time between shots', numIn(m('FireRate'), 'ModValue', 'p.rate', 'Time between shots', { min: 1 }), h('p.hint', null, '10 is normal, lower is faster.')) : null, lab('Looks like', techField(d.FxLike || '', d, 'p.fx', 'Looks like', v => setOr(d, 'FxLike', v), true), h('p.hint', null, 'The weapon whose shots it borrows.'))] : null)) : null,
        h('h2.sec', null, 'What it opens'), Parts.of(P, 'building').length ? ticks(d, 'UnlocksPlanetBuildings', Object.fromEntries(Parts.of(P, 'building').map(b => [b.data.Key, Parts.title(b)])), 'Buildings of this mod') : h('p.hint', { style: 'margin:0 0 8px' }, 'Add a planet building to your mod to open it here.'),
        more('Rare resources, megastructures and more', !!(d.UnlocksRareResources || d.UnlocksMegastructureTypes || d.GrantsTerraform || d.GrantsFederation), h('div.two', null, ticks(d, 'UnlocksRareResources', Parts.RARE, 'Rare resources'), ticks(d, 'UnlocksMegastructureTypes', Parts.MEGA, 'Megastructures')), check('Allows terraforming', d.GrantsTerraform, on => setOr(d, 'GrantsTerraform', on), 'p.terra'), check('Allows founding a federation', d.GrantsFederation, on => setOr(d, 'GrantsFederation', on), 'p.fed')),
        h('h2.sec', null, 'Who, and how often'), lab('Who can research it', pick(d.IsExclusive ? mine[0]?.data.Key || '' : 'all', [['all', 'Every empire'], ...emp.map(e => [e.data.Key, 'Only ' + Parts.title(e)])], v => edit(() => { emp.forEach(e => { const l = (e.data.ExclusiveTechIds || []).filter(k => k !== d.Key); if (e.data.Key === v) l.push(d.Key); if (l.length) e.data.ExclusiveTechIds = l; else delete e.data.ExclusiveTechIds; }); setOr(d, 'IsExclusive', v !== 'all'); }), 'p.who', 'Who can research it'), emp.length ? null : h('p.hint', null, 'Add an empire to your mod to keep it for that empire.')),
        check('Can be researched again', d.IsRepeatable, on => { if (on) { d.IsRepeatable = true; d.MaxRepeats = d.MaxRepeats || 10; } else { delete d.IsRepeatable; delete d.MaxRepeats; } }, 'p.rep'), d.IsRepeatable ? h('div.line', null, unit('At most'), numIn(d, 'MaxRepeats', 'p.reps', 'How many times', { min: 1 }), unit('times. Each time costs more.')) : null,
        h('h2.sec', null, 'Picture'), pictureBox(x, 'icon')];
    },
    crisis(d) {
      const b = Parts.BEHAVIORS[d.Behavior] || {}, st = P.events.find(e => e.data.id === d.Story), stories = P.events.filter(e => e.data.entry?.scope === 'manual');
      const write = () => { const data = Parts.story(P, { data: d }), uid = C.uid(); edit(() => { P.events.push({ uid, data, auto: false }); d.Story = data.id; }); toast('The story is in the list, as an event. Open it to write your texts.', false, true); };
      return [lab('Name', txt(d, 'Name', 'p.name')), lab('What it does', pick(d.Behavior, Object.entries(Parts.BEHAVIORS).map(([k, v]) => [k, `${v.name} (${v.late ? 'late' : 'middle'} of the game${v.invader ? ', invasion' : ''})`]), v => edit(() => { d.Behavior = v; const n = Parts.BEHAVIORS[v]; d.WarningMonths = n.late ? 60 : 36; if (!n.invader) delete d.ActorFaction; else if (!d.ActorFaction) d.ActorFaction = Parts.of(P, 'invader')[0]?.data.Key || (n.late ? 'the_devourers' : 'the_converted'); }), 'p.beh', 'What it does'), h('p.hint', null, b.about)),
        b.invader || d.ActorFaction ? lab('Invader', pick(d.ActorFaction || '', [...Parts.of(P, 'invader').map(i => [i.data.Key, Parts.title(i) + ' (yours)']), ...opts(Parts.INVADERS)], v => edit(() => { d.ActorFaction = v; }), 'p.inv', 'Invader'), h('p.hint', null, 'Add an Invader to your mod to use your own.')) : null,
        h('h2.sec', null, 'Story'), st ? h('div.linkrow', null, h('button.t', { 'data-k': 'p.openstory', onclick: () => { sel = { ...sel, view: 'event' }; select(st.uid, st.data.start); } }, 'Open the story: ' + C.evTitle(st.data))) : h('div', null, h('p.hint', { style: 'margin:0 0 8px' }, `The window where players read about the crisis and help against it.${b.borrow ? ' Without it, the game shows the story of its own crisis.' : ' This kind of crisis needs one.'}`), h('button.primary', { 'data-k': 'p.write', onclick: write }, 'Write its story')),
        stories.length > (st ? 1 : 0) || (st && b.borrow) ? lab('Use', pick(d.Story || '', [['', b.borrow ? 'The story of the game' : 'None'], ...stories.map(e => [e.data.id, C.evTitle(e.data)])], v => edit(() => setOr(d, 'Story', v)), 'p.story', 'Story')) : null,
        h('h2.sec', null, 'First sentence of the report'), h('p.hint', { style: 'margin:0 0 8px' }, 'The game picks one. Later lines make a harder start, so put the mildest first.'), (d.Variants = d.Variants || []).map((v, i) => h('div.line', null, h('input', { value: v, 'data-k': 'p.v' + i, 'aria-label': 'First sentence ' + (i + 1), placeholder: 'A red algae spreads through the water supplies.', oninput: e => edit(() => { d.Variants[i] = e.target.value; }, { key: 'p.v' + i, light: true }) }), d.Variants.length > 1 ? del('Remove', () => d.Variants.splice(i, 1)) : null)), d.Variants.length < 32 ? h('button.link', { onclick: () => edit(() => d.Variants.push('')) }, '+ Sentence') : null,
        h('h2.sec', null, 'Numbers'), Object.entries(Parts.LIMITS).filter(([k]) => k !== 'WaveInterval' || !b.invader).map(([k, [a, z, l]]) => h('div.line', null, h('span.grow', null, l), numIn(d, k, 'p.' + k, l, { min: a }), h('span.hint', { style: 'width:80px;margin:0' }, `${a} to ${z}`))),
        h('p.hint', null, `Players get ${b.late ? 'five' : 'three'} years of warning. The game sets that for this kind of crisis.`)];
    },
    invader: d => [lab('Name', txt(d, 'FactionName', 'p.name')), lab('Description', txt(d, 'Description', 'p.desc', { area: 1, rows: 3 })), h('div.two', null, lab('Color', h('div.line', { style: 'margin:0' }, colorDot(d.Color), pick(d.Color, Parts.COLORS.map(c => [c, c]), v => edit(() => { d.Color = v; }), 'p.color', 'Color'))), lab('Ship models', pick(d.ShipSet, opts(Parts.SHIPSETS), v => edit(() => { d.ShipSet = v; }), 'p.ships', 'Ship models')), lab('Ship health (%)', numIn(d, 'UnitHealthMultiplier', 'p.hp', 'Ship health', { ten: 1, min: 1 }), h('p.hint', null, '100 is normal, 120 lasts 20% longer.')), lab('Number', numIn(d, 'FactionId', 'p.fid', 'Number', { min: 9006 }), h('p.hint', null, '9006 to 9999.'))),
      h('div.lbl', null, 'Technologies its ships are built with'), techList(d, 'StartingTechs', 'p.st'), h('p.hint', null, 'Choose this invader in a crisis. The game decides how large its fleets are.')],
    interface(d) {
      const color = (k, l, hint) => h('div', null, h('div.lbl', null, l), h('div.line', { style: 'margin-bottom:4px' }, h('input.swatch', { type: 'color', 'aria-label': l, 'data-k': 'p.' + k, value: /^#[0-9a-f]{6}$/i.test(d[k]) ? d[k] : LOOK[k], oninput: e => edit(() => { d[k] = e.target.value.toUpperCase(); }, { key: 'p.' + k, light: true }), onchange: () => render() }), h('span.mono', null, d[k] || 'As in the game'), d[k] ? del('Back to the color of the game', () => { d[k] = ''; }) : null), h('p.hint', { style: 'margin:0 0 12px' }, hint));
      const note = (k, l, ph) => h('div.two', null, lab(l, txt(d, k, 'p.' + k, { ph })), lab('Where', pick(String(d[k + 'Corner']), opts(Parts.CORNERS), v => edit(() => { d[k + 'Corner'] = Number(v); }), 'p.' + k + 'c', 'Where')));
      return [lookBox(d), h('div.lookform', null, h('h2.sec', null, 'Colors'), color('accent', 'Color of the game', 'Turns the amber of the game into your color, in every shade.'), color('menuText', 'Color of the menu text', 'The buttons in the main menu.'),
        h('h2.sec', null, 'Main menu'), lab('First button', pick(d.first || '', [['', 'As in the game'], ...['button_new_game', 'button_load', 'button_multiplayer', 'button_mods', 'button_game_guide'].map(k => [k, Parts.MENU[k]])], v => edit(() => { d.first = v; }), 'p.first', 'First button')), h('div.lbl', null, 'Hide'), Parts.HIDEABLE.map(k => h('label.row.nw', { style: 'margin:0 0 6px' }, h('input', { type: 'checkbox', 'data-k': 'p.hide.' + k, checked: (d.hide || []).includes(k), onchange: e => edit(() => { d.hide = (d.hide || []).filter(v => v !== k); if (e.target.checked) d.hide.push(k); }) }), h('span', null, Parts.MENU[k]))),
        h('h2.sec', null, 'Texts of your own'), note('badge', 'In the main menu', 'MY INTERFACE'), note('panel', 'On the map', 'REMEMBER TO SURVEY'), h('p.hint', { style: 'margin:14px 0 0' }, 'Only changes what you see. A mod with nothing but this also works in multiplayer when others do not have it.'))];
    },
  };
  function partForm() {
    const x = curPart(), v = $('#view'), k = Parts.KINDS[x.kind], known = [...(Parts.KNOWN[x.kind] || [])]; v.className = 'form';
    $('#bar').replaceChildren(h('b', null, k.label), h('span.hint', { style: 'margin:0' }, k.about));
    v.replaceChildren(h('div.partform', { class: x.kind === 'interface' ? 'look' : '' }, FORMS[x.kind](x.data, x).flat(9).filter(Boolean),
      x.kind === 'interface' ? null : more('Key and extra fields', false, lab('Key', h('input.mono', { 'data-k': 'p.key', 'aria-label': 'Key', value: x.data.Key || '', spellcheck: 'false', onchange: e => { const v = e.target.value.trim().toLowerCase(); if (!/^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/.test(v) || Parts.list(P).some(y => y !== x && y.data.Key === v)) { e.target.value = x.data.Key; return toast('A key looks like yourname.part, and no two parts can have the same one.', true); } edit(() => { Parts.rekey(P, x, v); x.data.Key = v; }); } }), h('p.hint', null, 'Other files use it to point here. Never change it after you publish.')), extras(x.data, known, 'p.', k.label.toLowerCase()))));
    drawLook();
    // The picture shows the screen you are working on.
    v.querySelector('.lookform')?.addEventListener('focusin', e => { const k = e.target.dataset.k || '', to = /^p\.panel/.test(k) ? 'map' : /^p\.(badge|first|hide|menuText)/.test(k) ? 'menu' : lookAt; if (to === lookAt) return; lookAt = to; v.querySelectorAll('.lookbox .seg button').forEach(b => { const on = b.dataset.k === 'look.' + to; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); drawLook(); });
    // Open sections stay open when the form is drawn again.
    v.querySelectorAll('details.more').forEach(el => { const id = x.uid + el.firstChild.textContent; if (openMore.has(id)) el.open = true; el.ontoggle = () => el.open ? openMore.add(id) : openMore.delete(id); });
  }
  const openMore = new Set();

  /* ---- the interface as you see it: a drawing of the menu and the map that follows every change ----
     Sizes are those of the game, which is made for a screen of 1920 by 1080. */
  const LOOK = { accent: '#e79a55', menuText: '#d6e0e8' }; // the colors of the game itself
  let lookAt = 'menu', lookOn = true; try { lookOn = localStorage.getItem('orion-look') !== '0'; } catch {}
  const movable = ['button_new_game', 'button_load', 'button_multiplayer', 'button_mods', 'button_game_guide'];
  function lookBox() {
    const show = on => { lookOn = on; try { localStorage.setItem('orion-look', on ? '1' : '0'); } catch {} render(); };
    if (!lookOn) return h('div.lookbox.off', null, h('button', { 'data-k': 'look.on', onclick: () => show(true) }, 'Show preview'));
    return h('div.lookbox', null, h('div.row.nw', { style: 'margin-bottom:8px' }, h('div.seg', { role: 'group', 'aria-label': 'Preview' }, [['menu', 'Main menu'], ['map', 'Map']].map(([k, l]) => h('button', { 'data-k': 'look.' + k, 'aria-pressed': String(lookAt === k), class: lookAt === k ? 'on' : '', onclick: () => { lookAt = k; render(); } }, l))), h('span.grow'), h('button', { 'data-k': 'look.off', onclick: () => show(false) }, 'Hide preview')),
      h('div', { id: 'lookscreen', role: 'group', 'aria-label': 'Preview' }), h('div', { id: 'lookfoot' }));
  }
  /* A text on the screen: type in it, or drag it to another place. */
  function lookText(d, k, x, y) {
    const at = k + 'Corner', place = a => ({ [['left', 'left', 'right'][a % 3]]: a % 3 === 1 ? '50%' : `calc(${x} * var(--u))`, [['top', 'top', 'bottom'][Math.floor(a / 3)]]: Math.floor(a / 3) === 1 ? '50%' : `calc(${y} * var(--u))`, transform: `translate(${a % 3 === 1 ? '-50%' : 0},${Math.floor(a / 3) === 1 ? '-50%' : 0})` });
    const put = a => { el.removeAttribute('style'); Object.assign(el.style, place(a)); el.dataset.at = a; }, name = k === 'badge' ? 'Text in the main menu' : 'Text on the map';
    const field = h('input', { 'data-k': 'look.' + k, 'aria-label': name, value: d[k], size: Math.max(4, d[k].length), spellcheck: 'false', oninput: e => edit(() => { d[k] = e.target.value; }, { key: 'p.' + k, light: true }), onchange: () => render() });
    let to = null;
    const grip = h('button.grip', { 'data-k': 'look.grip.' + k, title: 'Drag to another place, or use the arrow keys', 'aria-label': `Move the text. Now: ${Parts.CORNERS[d[at]]}`,
      onpointerdown: e => { e.preventDefault(); grip.setPointerCapture(e.pointerId); to = Number(d[at]); $('#lookscreen').classList.add('drag'); },
      onpointermove: e => { if (to == null) return; const r = $('#lookscreen').getBoundingClientRect(), n = v => Math.min(2, Math.max(0, Math.floor(v * 3))); to = n((e.clientX - r.left) / r.width) + 3 * n((e.clientY - r.top) / r.height); put(to); },
      onpointerup: () => { const a = to; to = null; $('#lookscreen').classList.remove('drag'); if (a != null && a !== Number(d[at])) edit(() => { d[at] = a; }); }, onpointercancel: () => { to = null; render(); },
      onkeydown: e => { const a = Number(d[at]), m = { ArrowLeft: a % 3 ? -1 : 0, ArrowRight: a % 3 < 2 ? 1 : 0, ArrowUp: a > 2 ? -3 : 0, ArrowDown: a < 6 ? 3 : 0 }[e.key]; if (m == null) return; e.preventDefault(); e.stopPropagation(); if (m) edit(() => { d[at] = a + m; }); } }, '✥');
    const el = h('div.lt', { class: k }, field, grip); put(Number(d[at])); return el;
  }
  function drawLook() {
    const st = $('#lookscreen'), x = curPart(); if (!st || x?.kind !== 'interface') return;
    const d = x.data, hex = (v, k) => /^#[0-9a-f]{6}$/i.test(v) ? v : LOOK[k], act = document.activeElement;
    st.style.setProperty('--ac', hex(d.accent, 'accent')); st.style.setProperty('--mt', hex(d.menuText, 'menuText')); st.style.setProperty('--bt', hex(d.menuText || d.accent || '#FFFFFF', 'accent'));
    // While you type in the picture only the field in the form follows, so the cursor stays where it is.
    if (st.contains(act) && act.tagName === 'INPUT') { act.size = Math.max(4, act.value.length); for (const k of ['badge', 'panel']) { const f = document.querySelector(`#view [data-k="p.${k}"]`); if (f) f.value = d[k]; } return; }
    const hidden = d.hide || [], order = ['button_continue', 'button_new_game', 'button_load', 'button_multiplayer', 'button_mods', 'button_settings', 'button_game_guide', 'button_about'], label = { button_load: 'LOAD CAMPAIGN', button_about: 'ABOUT ORION' };
    if (d.first && d.first !== 'button_continue') order.unshift(...order.splice(order.indexOf(d.first), 1));
    const hide = k => h('button.act', { 'data-k': 'look.hide.' + k, title: 'Hide', 'aria-label': 'Hide ' + Parts.MENU[k], onclick: () => edit(() => { d.hide = [...hidden, k]; }) }, '✕');
    const row = k => h('div.mi', { class: k === 'button_continue' ? 'sel' : '', 'data-mi': k }, h('span.grow', null, label[k] || Parts.MENU[k].toUpperCase()),
      movable.includes(k) ? h('button.act', { 'data-k': 'look.first.' + k, title: d.first === k ? 'Back to its own place' : 'Put first', 'aria-label': (d.first === k ? 'Back to its own place: ' : 'Put first: ') + Parts.MENU[k], onclick: () => edit(() => { d.first = d.first === k ? '' : k; }) }, d.first === k ? '↺' : '↑') : null, Parts.HIDEABLE.includes(k) ? hide(k) : null);
    const menu = () => [h('div.mh', null, 'VERSION'), h('div.rail', null, order.filter(k => !hidden.includes(k)).map(row), h('div.mi.quit', null, 'QUIT TO DESKTOP'), hidden.includes('main_menu_discord') ? null : h('div.disc', null, h('span.grow', null, 'DISCORD'), hide('main_menu_discord'))),
      h('div.brand', { 'aria-hidden': 'true' }, h('b', null, 'ORION'), h('i')), d.badge ? lookText(d, 'badge', 40, 60) : null];
    const map = () => [h('div.mapart', { 'aria-hidden': 'true' }, [[30, 38, 15], [47, 58, 22], [66, 34, 18], [77, 66, 12]].map(([l, t, w]) => h('span.realm', { style: `left:${l}%;top:${t}%;width:${w}%` })), [[27, 34], [33, 42], [41, 52], [48, 62], [54, 55], [62, 30], [69, 38], [76, 66], [81, 62], [20, 70], [88, 25]].map(([l, t], i) => h('span.star', { class: i === 3 ? 'on' : '', style: `left:${l}%;top:${t}%` }))),
      h('div.hud', { 'aria-hidden': 'true' }, ['ENERGY', 'MINERALS', 'FOOD', 'ALLOY'].map(t => h('span', null, h('i'), t))), d.panel ? lookText(d, 'panel', 60, 60) : null];
    const key = act?.dataset?.k; st.replaceChildren(h('div.scr', { class: lookAt }, lookAt === 'menu' ? menu() : map()));
    const k = lookAt === 'menu' ? 'badge' : 'panel', back = lookAt === 'menu' ? hidden : [];
    $('#lookfoot').replaceChildren(h('div.row', null, d[k] ? null : h('button', { 'data-k': 'look.add', onclick: () => { edit(() => { d[k] = k === 'badge' ? 'MY MOD' : 'MY NOTE'; }); const f = document.querySelector(`#lookscreen [data-k="look.${k}"]`); f?.focus(); f?.select(); } }, '+ Text'), back.map(b => h('button', { 'data-k': 'look.show.' + b, onclick: () => edit(() => { d.hide = hidden.filter(v => v !== b); }) }, 'Show ' + Parts.MENU[b]))),
      h('p.hint', { style: 'margin:8px 0 0' }, (lookAt === 'menu' ? 'Point at a menu button to move or hide it. Type in your text, or drag it by its handle. ' : 'Type in your text, or drag it by its handle. ') + 'This is a drawing, so the game looks a little different.'));
    if (key && !document.activeElement?.dataset?.k) document.querySelector(`#lookscreen [data-k="${CSS.escape(key)}"], #lookfoot [data-k="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
  }
  const TESTS = {
    empire: ['Press NEW CAMPAIGN and open the EMPIRES tab.', 'Press MODS above the list. Your empire is marked MOD. Click it to play it, or press ADD IT AS AI to meet it.'], ruler: ['Give the trait to an empire of your mod.', 'In the EMPIRES tab, the panel on the right shows it.'], governor: ['Governors get traits at random, so it can take a while to see it.'],
    building: ['Start a campaign with an empire that can build it.', 'Open a planet and look in the list of buildings.'], tech: ['Export the test version. It makes your technologies cheap, and they come first.', 'Start a small galaxy, open Research and look in the field of your technology.', 'The ALL tab lists every technology. If yours is there, the mod works.'],
    crisis: ['Export the test version. It has an extra event that starts your crisis as soon as the game allows it.', 'In the RULES tab, set FIRST ONE FROM YEAR to 2225 and CHANCE OF AN EARLY CRISIS to Off.', 'Early in 2225 the report comes.'], invader: ['Choose it in a crisis, and test the crisis.'], interface: ['Enable the mod and close the MODS page. The main menu opens again with your changes.', 'The text on the map shows when you start a campaign.'],
  };
  function partPanel() {
    const x = curPart(), l = problems.filter(p => p.part === x.uid && p.lvl !== 'info'), path = Parts.pathOf(P, x);
    return [h('h2', null, Parts.title(x)), l.length ? l.map(p => h('div.inl', { class: p.lvl }, p.msg)) : h('p', null, 'No problems found.'),
      h('h3', null, 'Try it in the game'), h('ol.steps', null, TESTS[x.kind].map(t => h('li', null, t))), ['interface'].includes(x.kind) ? null : h('p.hint', null, 'In multiplayer, everyone needs the same mod. Start a new campaign after each change.'),
      h('h3', null, path ? 'File' : 'Files'), (path ? [path] : Parts.interfaceFiles(P, x.data).map(f => f[0])).map(f => h('div', null, h('code', { style: 'overflow-wrap:anywhere' }, 'content/' + f)))];
  }
  function partJson() {
    const x = curPart(); if (x.kind === 'interface') return [h('p.hint', { style: 'margin-bottom:8px' }, 'These files are made from the form.'), Parts.interfaceFiles(P, x.data).map(([n, t]) => [h('div.lbl', null, n), h('pre.code', { tabindex: 0 }, t)])];
    const text = C.pretty(x.data), a = h('textarea', { id: 'json', spellcheck: 'false', value: text, 'aria-label': 'JSON of this part' });
    const apply = () => { try { const v = C.parseLoose(a.value); if (!isObj(v)) throw new Error('Write one { … } object'); edit(() => { if (v.Key && v.Key !== x.data.Key) Parts.rekey(P, x, v.Key); x.data = v; }); toast('Applied'); } catch (e) { toast('Not applied. ' + e.message, true); } };
    return [h('p.hint', { style: 'margin-bottom:8px' }, `This is what goes in ${Parts.pathOf(P, x).split('/').pop()}. You can edit it here too.`), a, h('div.row', { style: 'margin-top:8px' }, h('button.primary', { onclick: apply }, 'Apply changes'), h('button', { onclick: () => copy(a.value) }, 'Copy'))];
  }
  /* Files of an imported mod that have no form here. They go into the export as they are. */
  function extraBox() {
    const l = Object.keys(P.extra || {}); return l.length ? [h('h3', null, 'Other files'), h('p.hint', null, 'This tool has no form for them. They go into your mod as they are.'), l.slice(0, 40).map(n => h('div.linkrow', null, h('code.grow', { style: 'overflow-wrap:anywhere' }, n), h('button.x', { title: 'Remove file', 'aria-label': 'Remove ' + n, onclick: () => { edit(() => { const { [n]: _, ...rest } = P.extra; P.extra = rest; }); toast('File removed.', false, true); } }, '✕'))), l.length > 40 ? h('p.hint', null, `and ${l.length - 40} more`) : null] : null;
  }

  /* ---- the guide for one part: a few tasks, and each one can be skipped ---- */
  const PART_GUIDE = (() => {
    const is = (...f) => (d, w) => f.some(k => JSON.stringify(d[k]) !== JSON.stringify(w[k])), filled = f => d => !!d[f]?.trim?.();
    const pic = (...s) => (d, w, x) => s.some(k => P.pics?.[Parts.picKey(x, k)]);
    // [text, done(data, a new one to compare with, part), the field to show]
    return {
      empire: ['A people to play or to meet.', [['Say who they are', filled('Description'), 'p.desc'], ['Name their first ruler', filled('LeaderName'), 'p.leader'], ['Choose their color', is('Color'), 'p.color'], ['Choose what they believe', is('Ethics', 'Government'), 'p.eth0'], ['Give the ruler a trait', is('RulerTrait'), 'p.trait'], ['Add a picture of the ruler', pic('portrait'), 'pic.portrait'], ['Set their character', is('Aggressiveness', 'Curiosity', 'Greed'), 'p.Aggressiveness']]],
      ruler: ['What a ruler is good or bad at.', [['Write a short text', filled('Blurb'), 'p.blurb'], ['Choose what it changes', is('Effects'), 'p.ef0'], ['Choose how it changes the computer’s mind', is('Ai'), 'p.ai0']]],
      governor: ['Works while this person governs a sector.', [['Choose what it changes', (d, w) => is(...Object.keys(Parts.GOVERNOR))(d, w), 'p.gv0'], ['Say if it is good or bad', is('Polarity'), 'p.pol']]],
      building: ['Something new to build on a planet.', [['Say what it makes', filled('Description'), 'p.desc'], ['Choose what it makes', is('EffectType'), 'p.makes'], ['Set the amount and the price of each level', is('TierJobs', 'TierEffectValues', 'TierCostMinerals', 'TierCostEnergy', 'TierCostAlloy', 'TierUpkeepMinerals', 'TierUpkeepEnergy'), 'p.TierEffectValues0'], ['Decide who can build it, and when', is('FactionId', 'StartUnlocked'), 'p.who']]],
      tech: ['Something new to research.', [['Say what it does', filled('Description'), 'p.desc'], ['Choose where it belongs', is('Category', 'Branch'), 'p.cat'], ['Choose how far into the game it comes', is('Tier', 'ResearchCost'), 'p.tier'], ['Choose what it gives', (d, w) => is('ModifierTypes', 'ModifierValues', 'IsShipComponent', 'UnlocksPlanetBuildings', 'UnlocksRareResources', 'UnlocksMegastructureTypes')(d, w), 'p.bo0'], ['Add a picture for the card', pic('icon'), 'pic.icon']]],
      crisis: ['A threat that every empire has to answer.', [['Choose what it does', is('Behavior'), 'p.beh'], ['Write the first sentence of the report', d => !!d.Variants?.[0]?.trim(), 'p.v0'], ['Write its story', d => !!d.Story, 'p.write'], ['Set how hard it is', is('BaseWork', 'SiteCount', 'HoldMonths', 'SpreadInterval', 'WaveInterval'), 'p.BaseWork']]],
      invader: ['The enemy of a crisis.', [['Say who they are', filled('Description'), 'p.desc'], ['Choose their color and ships', is('Color', 'ShipSet'), 'p.color'], ['Use it in a crisis', d => Parts.of(P, 'crisis').some(c => c.data.ActorFaction === d.Key), () => { const c = Parts.of(P, 'crisis').find(x => x.data.ActorFaction) || Parts.of(P, 'crisis')[0]; if (c) selectPart(c.uid); point(c ? '#view [data-k="p.inv"], #view [data-k="p.beh"]' : '#side [data-k="newpart"]'); }]]],
      interface: ['How the game looks. It never changes how it plays.', [['Choose the color of the game', is('accent', 'menuText'), 'p.accent'], ['Change the main menu', is('first', 'hide'), 'p.first'], ['Write a text of your own', d => !!(d.badge || d.panel), 'p.badge']]],
    };
  })();
  function partTour(box, x) {
    const t = tour(), skipped = t.skip?.[x.uid] || [], [goal, own] = PART_GUIDE[x.kind], fresh = Parts.make(P, x.kind, Parts.title(x)).data;
    const tasks = [...own, ['Leave nothing red', () => !problems.some(p => p.lvl === 'error' && p.part === x.uid), () => { tab = 'problems'; render(); point('#panel .prob'); }], [['tech', 'crisis'].includes(x.kind) ? 'Export the test version and try it' : 'Export it and try it in ORION', () => !!t.exported, () => point([...document.querySelectorAll('button')].find(b => b.textContent === 'Export to ORION'))]];
    const done = tasks.map(([, f]) => { try { return !!f(x.data, fresh, x); } catch { return false; } }), next = tasks.findIndex((_, i) => !done[i] && !skipped.includes(i)), key = document.activeElement?.dataset?.k;
    const show = to => typeof to === 'function' ? to() : point(`#view [data-k="${to}"]`), skip = i => { (t.skip = t.skip || {})[x.uid] = [...skipped, i]; keepTour(); renderTour(); $('#tour li.now button, #tour .won button')?.focus({ preventScroll: true }); };
    box.replaceChildren(h('h2', { style: 'margin-top:0' }, x.kind === 'interface' ? 'Interface' : `${Parts.KINDS[x.kind].label}: ${Parts.title(x)}`), h('p.hint', { style: 'margin:0 0 6px' }, goal + ' Skip what you do not need.'),
      h('ol', null, tasks.map(([text, , to], i) => h('li', { class: done[i] ? 'done' : i === next ? 'now' : '' }, h('span.tick', { 'aria-hidden': 'true' }, done[i] ? '✓' : skipped.includes(i) ? '–' : ''), h('span.grow', null, text, done[i] || skipped.includes(i) ? h('span.sr', null, done[i] ? ', done' : ', skipped') : null),
        i === next ? [h('button.link', { 'data-k': 'tour.skip', 'aria-label': 'Skip: ' + text, onclick: () => skip(i) }, 'Skip'), h('button.link', { 'data-k': 'tour.show', 'aria-label': 'Show me: ' + text, onclick: () => show(to) }, 'Show me')] : null))),
      next < 0 ? h('div.row.won', { role: 'status' }, h('b.grow', null, 'All done! Add something else, or go on by yourself.'), h('button', { onclick: () => { setMode('sandbox'); render(); } }, 'Go on in Sandbox')) : '');
    if (key && !document.activeElement?.dataset?.k) box.querySelector(`[data-k="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
  }
