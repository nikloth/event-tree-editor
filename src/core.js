/* Core: the ORION event format. No DOM in here. */
const Core = (() => {
  const RES = ['Energy', 'Minerals', 'Alloy', 'Food', 'Influence', 'Science'];
  const MONTH = 60, YEAR = 720;
  const ID_RE = /^[a-z][a-z0-9_]{0,95}$/;
  const has = (o, k) => o != null && Object.prototype.hasOwnProperty.call(o, k);
  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const clone = v => JSON.parse(JSON.stringify(v));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const posInt = v => Number.isInteger(v) && v > 0;

  // Approval and stability run from 0 to 1,000 in the files. The game and this tool show them as 0% to 100%.
  const pct = n => `${Math.round(Number(n) || 0) / 10}%`;
  const EFFECTS = {
    add_resource: { label: 'Give resource', f: { resource: 'res', amount: 'num' }, def: { resource: 'Minerals', amount: 100 } },
    increase_approval: { label: 'Raise approval', f: { amount: 'pct' }, def: { amount: 100 } },
    decrease_approval: { label: 'Lower approval', f: { amount: 'pct' }, def: { amount: 100 } },
    increase_stability: { label: 'Raise stability', f: { amount: 'pct' }, def: { amount: 100 } },
    decrease_stability: { label: 'Lower stability', f: { amount: 'pct' }, def: { amount: 100 } },
    set_flag: { label: 'Set flag (remember this)', f: { flag: 'flag' }, def: { flag: '' } },
    clear_flag: { label: 'Remove flag', f: { flag: 'flag' }, def: { flag: '' } },
    notify: { label: 'Send short message', f: { text: 'text' }, def: { text: '' } },
    // From here on: seen in the game's own event files, not in the public guide.
    add_modifier: { label: 'Lasting bonus every month', f: { modifier: 'str', value: 'num' }, def: { modifier: 'ScienceIncomeMonthly', value: 2 }, seen: 1 },
    add_rare_resource: { label: 'Give rare resource', f: { resource: 'str', amount: 'num' }, def: { resource: 'DarkMatter', amount: 50 }, seen: 1 },
    gain_standing: { label: 'Other empires like you more', f: { opinion: 'str', value: 'num', duration_ticks: 'time' }, def: { opinion: 'GiftReceived', value: 20, duration_ticks: 7200 }, seen: 1 },
    add_site_marker: { label: 'Leave a marker at the place', f: { marker: 'flag', text: 'text' }, fixed: { on: 'site' }, def: { on: 'site', marker: '', text: '' }, seen: 1 },
    crisis_request: { label: 'Start a galactic crisis', f: { scenario: 'crisis' }, def: { scenario: '' } },
    // Only works in the story of a crisis. Shown when an event has it, but not offered for others.
    crisis_response: { label: 'Help against a galactic crisis', f: { scenario: 'crisis', response: 'reply' }, def: { scenario: '', response: 0 }, own: 1 },
  };
  /* Values the game's own events use. Others may exist, so a new one is a warning, not an error. */
  const VALUES = {
    modifier: { ScienceIncomeMonthly: 'Science each month', InfluenceIncomeMonthly: 'Influence each month', HappinessMonthly: 'Happiness each month' },
    planet_type: { Barren: 'Barren', Ocean: 'Ocean', Arctic: 'Arctic', gas_giant: 'Gas giant' },
    origin: { LostColony: 'Lost colony', SeededBiogenesis: 'Seeded biogenesis' },
    opinion: { GiftReceived: 'Gift received' }, resource: { DarkMatter: 'Dark matter' },
  };
  /* What each answer to a crisis does. The game has the costs and effects built in. */
  const REPLIES = { 0: '500 Energy for shared research', 1: '300 Alloy for shared engineering', 2: '300 Food for relief, colonies are safe for a year', 3: '200 Alloy to be left alone (Custodian Ultimatum only)', 4: 'Gain 500 Energy, the crisis gets worse (once, early)' };
  const CONDS = {
    is_ai_controlled: { label: 'Empire is run by the computer', f: {}, def: {} },
    tick_at_least: { label: 'Time passed is at least', f: { tick: 'time' }, def: { tick: YEAR } },
    has_flag: { label: 'Empire has flag', f: { flag: 'flag' }, def: { flag: '' } },
    resource_at_least: { label: 'Resource in store at least', f: { resource: 'res', amount: 'num' }, def: { resource: 'Energy', amount: 500 } },
    planet_count_at_least: { label: 'Planets owned at least', f: { count: 'num' }, def: { count: 3 } },
    at_war: { label: 'Empire is at war', f: {}, def: {} },
    approval_at_least: { label: 'Approval is at least', f: { amount: 'pct' }, def: { amount: 500 } },
    planet_type_is: { label: 'Planet type is', f: { planet_type: 'str' }, def: { planet_type: 'Barren' }, seen: 1 },
    flags_at_least: { label: 'Empire has several of these flags', f: { count: 'num', flags: 'flags' }, def: { flags: [], count: 2 }, seen: 1 },
    crisis_eligible: { label: 'A galactic crisis can start now', f: { scenario: 'crisis' }, def: { scenario: '' } },
    has_origin: { label: 'Empire has origin', f: { origin: 'str' }, def: { origin: 'LostColony' }, seen: 1 },
  };
  const SCOPES = {
    faction: 'Every month, for each empire',
    planet: "Every month, for each of an empire's planets",
    colony_founded: 'When an empire founds a colony',
    first_contact: 'When an empire meets another',
    survey: 'When a science ship surveys a planet',
    manual: 'When a galactic crisis starts it',
  };
  const KINDS = { choice: 'Decision', action: 'Message', wait: 'Wait', end: 'Ending', research: 'Science ship', branch: 'Chance' };
  const REPEATS = { once_per_empire: 'Once per empire', repeatable: 'Can happen again', once_per_site: 'Once per planet' };
  const KNOWN = {
    event: ['schema_version', 'id', 'start', 'entry', 'chain', 'variables', 'targets', 'steps'],
    entry: ['scope', 'site', 'unmarked', 'chance', 'repeat', 'cooldown_ticks', 'trigger', 'faction_id'],
    chain: ['id', 'title', 'chapters', 'labels', 'hints'],
    choice: ['id', 'text', 'preview', 'ai_weight', 'costs', 'effects', 'next'],
    step: ['kind', 'chapter', 'tone', 'title', 'text', 'ticks', 'months_from', 'weighted', 'timeout_ticks', 'fallback', 'choices', 'branches', 'effects', 'next', 'abandon'],
    branch: ['id', 'weight', 'condition', 'next'],
  };
  const STEP_BY_KIND = {
    choice: ['kind', 'chapter', 'title', 'text', 'timeout_ticks', 'fallback', 'choices', 'effects'],
    action: ['kind', 'chapter', 'tone', 'title', 'text', 'effects', 'next'],
    wait: ['kind', 'chapter', 'title', 'text', 'ticks', 'next'],
    end: ['kind', 'chapter', 'tone', 'title', 'text', 'effects'],
    research: ['kind', 'chapter', 'title', 'text', 'months_from', 'next', 'abandon'],
    branch: ['kind', 'chapter', 'weighted', 'fallback', 'branches'],
  };

  function slug(s, fallback = 'item') {
    s = String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '_').replace(/^[^a-z]+|_+$/g, '').slice(0, 96).replace(/_+$/, '');
    return s || fallback;
  }
  function unique(base, taken) {
    if (!taken.includes(base)) return base;
    for (let i = 2; ; i++) { const suf = '_' + i, n = base.slice(0, 96 - suf.length) + suf; if (!taken.includes(n)) return n; }
  }

  /* ---- a short random code in every id, so mods by different people never share one ---- */
  const CODE = '(?=[a-z]*\\d)(?=\\d*[a-z])[a-z0-9]{4}', CODED = new RegExp(`_${CODE}$`), CODED_ID = new RegExp(`^[a-z][a-z0-9_]*?_${CODE}(?=_)`);
  function withCode(name) {
    const abc = 'abcdefghijklmnopqrstuvwxyz0123456789'; let c;
    // A letter and a digit at least, so a code is not mistaken for a word or a year.
    do c = [...crypto.getRandomValues(new Uint32Array(4))].map(n => abc[n % 36]).join(''); while (!CODED.test('_' + c));
    return name.slice(0, 40).replace(/_+$/, '') + '_' + c;
  }
  /* Puts the prefix in front, in place of the same name without its code. */
  function prefixed(id, to, from = to) {
    if (id.startsWith(to + '_')) return id;
    const cut = [from, CODED.test(to) ? to.replace(/_[^_]+$/, '') : to, 'yourname'].find(x => id.startsWith(x + '_'));
    return `${to}_${cut ? id.slice(cut.length + 1) : id}`;
  }
  /* The mod's code. If it was removed from the name field, look for it in the mod id and the events before making a new one. */
  function codedPrefix(p) {
    if (CODED.test(p.prefix)) return p.prefix;
    const m = /^com\.([a-z0-9-]+)\./.exec(p.manifest.id || ''), mod = m && m[1].replace(/-/g, '_');
    if (mod && CODED.test(mod) && ID_RE.test(mod)) return mod;
    const n = {}; p.events.forEach(e => { const x = CODED_ID.exec(e.data.id)?.[0]; if (x) n[x] = (n[x] || 0) + 1; });
    const top = Object.keys(n).sort((a, b) => n[b] - n[a])[0];
    return top && n[top] * 2 >= p.events.length ? top : null;
  }
  const hasCode = (p, id) => { const c = codedPrefix(p); return !!c && String(id).startsWith(c + '_'); };
  const flagUses = (o, cb) => { if (Array.isArray(o)) o.forEach(x => flagUses(x, cb)); else if (isObj(o)) { if (/^(set|clear|has)_flag$/.test(o.type) && typeof o.flag === 'string' && o.flag) cb(o); if (o.type === 'flags_at_least' && Array.isArray(o.flags)) o.flags.forEach((f, i) => cb({ type: 'has_flag', get flag() { return o.flags[i]; }, set flag(v) { o.flags[i] = v; } })); Object.values(o).forEach(x => flagUses(x, cb)); } };
  /* Which ids would change so that all start with `to`. Flags that nothing here sets belong to the game or another mod and stay, unless they carry this mod's code. */
  function planPrefix(p, to) {
    const code = codedPrefix(p), froms = [...new Set([code, p.prefix].filter(Boolean))].sort((a, b) => b.length - a.length);
    const change = id => {
      if (/^galaxy_crisis_/.test(id)) return id; // the game wants this start for the story of a crisis
      const from = froms.find(x => id.startsWith(x + '_'));
      if (id.startsWith(to + '_') && !(from && from.length > to.length)) return id;
      return (from ? to + id.slice(from.length) : prefixed(id, to)).slice(0, 96);
    };
    const rename = all => {
      const ids = [...new Set(all.filter(Boolean))], map = {}, taken = ids.filter(x => change(x) === x);
      for (const id of ids) { const n = change(id); if (n !== id) taken.push(map[id] = unique(n, taken)); }
      return map;
    };
    const flags = []; p.events.forEach(e => flagUses(e.data, x => (x.type === 'set_flag' || (code && x.flag.startsWith(code + '_'))) && flags.push(x.flag)));
    // Keys of empires, technologies and so on look like prefix.name. Keys from elsewhere stay.
    const parts = {}, held = (p.parts || []).map(x => x.data.Key).filter(Boolean);
    for (const k of [...held]) { const from = froms.find(x => k.startsWith(x + '.')); if (from && from !== to && !(k.startsWith(to + '.') && from.length <= to.length)) held.push(parts[k] = unique(to + k.slice(from.length), held)); }
    const mid = p.manifest.id || '', part = x => `com.${x.replace(/_/g, '-')}.`, old = froms.map(part).find(x => mid.startsWith(x));
    return { prefix: to, modId: old ? part(to) + mid.slice(old.length) : mid, parts,
      events: rename(p.events.map(e => e.data.id)), flags: rename(flags), chains: rename(p.events.map(e => e.data.chain?.id)) };
  }
  const planUniqueIds = p => planPrefix(p, codedPrefix(p) || withCode(p.prefix));
  function applyUniqueIds(p, plan) {
    const to = (map, id) => has(map, id) ? map[id] : id;
    p.prefix = plan.prefix; p.manifest.id = plan.modId;
    for (const { data } of p.events) {
      data.id = to(plan.events, data.id); if (data.chain) data.chain.id = to(plan.chains, data.chain.id);
      flagUses(data, x => { x.flag = to(plan.flags, x.flag); });
    }
  }

  /* ---- JSON with // comments and trailing commas, as the game accepts ---- */
  function parseLoose(src) {
    src = src.replace(/^\ufeff/, '');
    // One pass, so that a file made to be slow cannot freeze the page. comma: where a comma stands that may turn out to be the last one of its list.
    const out = []; let i = 0, comma = -1;
    while (i < src.length) {
      const c = src[i];
      if (c === '"') {
        let j = i + 1;
        while (j < src.length && src[j] !== '"') j += src[j] === '\\' ? 2 : 1;
        out.push(src.slice(i, j + 1)); i = j + 1; comma = -1;
      } else if (c === '/' && src[i + 1] === '/') {
        while (i < src.length && src[i] !== '\n') { out.push(' '); i++; }
      } else {
        if (c === ',') comma = out.length;
        else if (!/\s/.test(c)) { if ((c === '}' || c === ']') && comma >= 0) out[comma] = ' '; comma = -1; }
        out.push(c); i++;
      }
    }
    return JSON.parse(out.join(''));
  }

  /* Throws when the structure is too broken for the editor to show. */
  function checkShape(ev) {
    const need = (ok, what) => { if (!ok) throw new Error(what); };
    const objs = (a, w) => { need(Array.isArray(a) && a.every(isObj), `${w} must be a list of objects`); };
    const trig = t => { need(isObj(t), 'trigger must be an object'); if (has(t, 'children')) { objs(t.children, 'children'); t.children.forEach(trig); } };
    need(isObj(ev), 'an event must be an object');
    need(isObj(ev.steps), '"steps" is missing or is not an object');
    if (has(ev, 'entry')) { need(isObj(ev.entry), 'entry must be an object'); if (has(ev.entry, 'trigger')) trig(ev.entry.trigger); }
    for (const k of ['variables', 'targets']) if (has(ev, k)) need(isObj(ev[k]), `${k} must be an object`);
    if (has(ev, 'chain')) need(isObj(ev.chain), 'chain must be an object');
    for (const [n, s] of Object.entries(ev.steps)) {
      need(isObj(s), `step ${n} must be an object`);
      if (has(s, 'effects')) objs(s.effects, `${n}.effects`);
      if (has(s, 'branches')) { objs(s.branches, `${n}.branches`); s.branches.forEach(b => has(b, 'condition') && trig(b.condition)); }
      if (has(s, 'choices')) {
        objs(s.choices, `${n}.choices`);
        for (const c of s.choices) for (const k of ['costs', 'effects']) if (has(c, k)) objs(c[k], `${n}.${k}`);
      }
    }
    return ev;
  }

  /* ---- walking the story ---- */
  // Finds every link of a step, also inside fields this tool does not know. The callback gets the target, the object and the field.
  function visitNext(node, cb) {
    if (Array.isArray(node)) node.forEach(n => visitNext(n, cb));
    else if (isObj(node)) for (const k of Object.keys(node)) {
      if ((k === 'next' || k === 'abandon' || (k === 'fallback' && node.kind === 'branch')) && typeof node[k] === 'string') { if (node[k]) cb(node[k], node, k); }
      else visitNext(node[k], cb);
    }
  }
  const nextsOf = step => { const r = []; visitNext(step, n => r.push(n)); return r; };
  function reachable(ev) {
    const seen = new Set(), todo = [ev.start];
    while (todo.length) { const n = todo.pop(); if (seen.has(n) || !has(ev.steps, n)) continue; seen.add(n); todo.push(...nextsOf(ev.steps[n])); }
    return seen;
  }
  function renameStep(ev, from, to) {
    const steps = {};
    for (const [k, v] of Object.entries(ev.steps)) { visitNext(v, (n, o, f) => { if (n === from) o[f] = to; }); steps[k === from ? to : k] = v; }
    ev.steps = steps;
    if (ev.start === from) ev.start = to;
  }
  function walkTrigger(t, cb, neg = false) {
    if (!isObj(t)) return;
    cb(t, neg);
    (t.children || []).forEach(c => walkTrigger(c, cb, t.type === 'negate' ? !neg : neg));
  }
  function eachEffect(ev, cb) {
    for (const [n, s] of Object.entries(ev.steps)) {
      (s.choices || []).forEach((c, i) => (c.effects || []).forEach(e => cb(e, n, i)));
      if (Array.isArray(s.effects)) s.effects.filter(isObj).forEach(e => cb(e, n, -1));
    }
  }
  function allFlags(events) {
    const f = new Set();
    events.forEach(({ data }) => {
      eachEffect(data, e => e.flag && f.add(e.flag));
      walkTrigger(data.entry?.trigger, t => { if (t.flag) f.add(t.flag); if (Array.isArray(t.flags)) t.flags.forEach(x => f.add(x)); });
    });
    return [...f].sort();
  }
  const chapterOf = ev => ev.steps[ev.start]?.chapter || 1;
  /* ---- links: an answer sets a flag, and a later event needs that flag to start ---- */
  function needs(ev) { const f = new Set(); walkTrigger(ev.entry?.trigger, (t, neg) => { if (t.type === 'has_flag' && !neg && t.flag) f.add(t.flag); }); return [...f]; }
  /* Flags of which the event needs a number, such as three of four. */
  const counted = ev => { const r = []; walkTrigger(ev.entry?.trigger, (t, neg) => { if (t.type === 'flags_at_least' && !neg && Array.isArray(t.flags)) r.push(t); }); return r; };
  const wants = ev => [...new Set([...needs(ev), ...counted(ev).flatMap(t => t.flags)])];
  const sets = c => (c.effects || []).filter(e => e.type === 'set_flag' && e.flag).map(e => e.flag);
  const answersOf = events => events.flatMap(e => Object.entries(e.data.steps).flatMap(([step, s]) => (s.choices || []).map((c, i) => ({ uid: e.uid, ev: e.data, step, i, c }))));
  // A step can set flags too, such as an ending. It is listed like an answer, without a number.
  const settersOf = events => [...answersOf(events), ...events.flatMap(e => Object.entries(e.data.steps).filter(([, s]) => (s.effects || []).some(x => x.type === 'set_flag')).map(([step, s]) => ({ uid: e.uid, ev: e.data, step, i: null, c: s })))];
  /* Answers that start this event. */
  function linksInto(events, target) { const n = wants(target.data); return settersOf(events.filter(e => e !== target)).filter(a => sets(a.c).some(f => n.includes(f))); }
  /* Events that this answer starts. */
  const linksFrom = (events, uid, c) => { const f = sets(c); return events.filter(e => e.uid !== uid && wants(e.data).some(x => f.includes(x))); };
  const swapFlag = (ev, from, to) => walkTrigger(ev.entry.trigger, (t, neg) => { if (t.type === 'has_flag' && !neg && t.flag === from) t.flag = to; });
  function link(events, a, target) {
    if (linksFrom(events, a.uid, a.c).includes(target)) return;
    const n = needs(target.data), base = slug(`${a.ev.id}_${a.c.id || a.step || 'done'}`), put = f => { (a.c.effects = a.c.effects || []).push({ type: 'set_flag', flag: f }); };
    const others = f => events.some(e => e !== target && wants(e.data).includes(f)), setters = f => settersOf(events).filter(x => sets(x.c).includes(f));
    if (n.length) {
      // The event waits for a flag already, so this answer becomes one more way to get it.
      let f = n[0];
      if (others(f)) { const nf = unique(base, allFlags(events)); setters(f).forEach(x => x.c.effects.push({ type: 'set_flag', flag: nf })); swapFlag(target.data, f, nf); f = nf; }
      return put(f);
    }
    // A flag that only this answer sets can be shared. Any other flag would let other answers start the event too.
    let f = sets(a.c).find(x => setters(x).length === 1);
    if (!f) { f = unique(base, allFlags(events)); put(f); }
    const en = target.data.entry = target.data.entry || { scope: 'faction' }, cond = { type: 'has_flag', flag: f }, t = en.trigger;
    en.trigger = !t ? cond : t.type === 'all' ? { ...t, children: [cond, ...(t.children || [])] } : { type: 'all', children: [cond, t] };
  }
  function unlink(events, a, target) {
    for (const f of wants(target.data).filter(x => sets(a.c).includes(x))) {
      const drop = () => { a.c.effects = a.c.effects.filter(e => !(e.type === 'set_flag' && e.flag === f)); if (!a.c.effects.length) delete a.c.effects; };
      if (!events.some(e => e !== target && wants(e.data).includes(f))) { drop(); continue; }
      if (!needs(target.data).includes(f)) { counted(target.data).forEach(t => { t.flags = t.flags.filter(x => x !== f); }); continue; }
      // Another event still uses this flag: give the target its own, set by the remaining answers.
      const nf = unique(slug(target.data.id + '_start'), allFlags(events));
      settersOf(events).filter(x => x.c !== a.c && sets(x.c).includes(f)).forEach(x => x.c.effects.push({ type: 'set_flag', flag: nf }));
      swapFlag(target.data, f, nf);
    }
  }

  /* ---- how long a science ship works: a variable that the first step rolls ---- */
  const rollsOf = ev => Object.values(ev.steps).flatMap(s => (s.effects || []).filter(e => e.type === 'roll_variable'));
  const monthsOf = (ev, s) => rollsOf(ev).find(e => e.variable === s.months_from) || null;
  const usesVar = (ev, v, but) => Object.values(ev.steps).some(s => s !== but && s.months_from === v);
  function setMonths(ev, n, min, max) {
    const s = ev.steps[n]; let roll = s.months_from && !usesVar(ev, s.months_from, s) ? monthsOf(ev, s) : null;
    if (!roll) {
      ev.variables = ev.variables || {}; s.months_from = unique(slug(n), Object.keys(ev.variables)); ev.variables[s.months_from] = 0;
      const first = ev.steps[ev.start] || s; roll = { type: 'roll_variable', variable: s.months_from }; (first.effects = first.effects || []).push(roll);
    }
    roll.min = min; roll.max = max;
  }
  /* Removes the variables of a step that is gone. Only ones it used itself, and that nothing else mentions. */
  function dropMonths(ev, v) {
    if (!v) return;
    const rest = clone(ev); Object.values(rest.steps).forEach(s => { if (s.effects) s.effects = s.effects.filter(e => !(e.type === 'roll_variable' && e.variable === v)); }); delete rest.variables;
    if (JSON.stringify(rest).includes(JSON.stringify(v))) return;
    Object.values(ev.steps).forEach(s => { if (!s.effects) return; s.effects = s.effects.filter(e => !(e.type === 'roll_variable' && e.variable === v)); if (!s.effects.length) delete s.effects; });
    if (ev.variables) { delete ev.variables[v]; if (!Object.keys(ev.variables).length) delete ev.variables; }
  }
  /* The rolls belong in the first step, so they move along when another step becomes the first. */
  function setStart(ev, n) {
    const old = ev.steps[ev.start], next = ev.steps[n], isRoll = e => e.type === 'roll_variable', rolls = (old?.effects || []).filter(isRoll);
    if (old && old !== next && rolls.length) { old.effects = old.effects.filter(e => !isRoll(e)); if (!old.effects.length) delete old.effects; next.effects = [...rolls, ...(next.effects || [])]; }
    if (old && old.chapter && !next.chapter) { next.chapter = old.chapter; delete old.chapter; }
    ev.start = n;
  }
  /* Where the event happens. A survey names its planet by itself, a monthly event needs a place. */
  const PLACE = '{"site":{"required":true}}';
  const hasPlace = ev => ev.entry?.scope === 'survey' || !!ev.entry?.site;
  function fixPlace(ev) {
    if (hasPlace(ev)) { ev.targets = ev.targets || {}; ev.targets.site = ev.targets.site || { required: true }; }
    else if (JSON.stringify(ev.targets) === PLACE) delete ev.targets;
  }
  function setScope(ev, v) {
    const en = ev.entry; en.scope = v;
    if (v === 'survey') { en.repeat = 'once_per_site'; en.unmarked = true; delete en.cooldown_ticks; delete en.site; }
    else { delete en.unmarked; if (en.repeat === 'once_per_site') delete en.repeat; if (v !== 'faction') delete en.site; }
    fixPlace(ev);
  }

  /* ---- copy, paste and delete several at once ---- */
  const stepsAfter = (ev, n) => { const seen = [], go = x => { if (seen.includes(x) || !has(ev.steps, x)) return; seen.push(x); nextsOf(ev.steps[x]).forEach(go); }; go(n); return seen; };
  const copySteps = (ev, names) => ({ steps: Object.fromEntries(names.map(n => [n, clone(ev.steps[n])])), months: Object.fromEntries(names.filter(n => ev.steps[n].kind === 'research').map(n => { const m = monthsOf(ev, ev.steps[n]); return [n, [m?.min || 2, m?.max || 3]]; })) });
  /* Links between the copied steps lead to the copies. Other links stay in the same event, and are dropped in another one. Returns old name -> new name. */
  function pasteSteps(ev, copied, same) {
    const old = Object.keys(ev.steps), taken = [...old], map = {};
    for (const n of Object.keys(copied.steps)) { map[n] = old.includes(n) ? unique(slug(n.replace(/_copy(_\d+)?$/, '') + '_copy'), taken) : n; taken.push(map[n]); }
    for (const [n, m] of Object.entries(map)) {
      const s = ev.steps[m] = clone(copied.steps[n]); delete s.chapter; delete s.months_from;
      if (s.effects) { s.effects = s.effects.filter(e => e.type !== 'roll_variable'); if (!s.effects.length) delete s.effects; }
      visitNext(s, (x, o, f) => { if (has(map, x)) o[f] = map[x]; else if (!same || !old.includes(x)) delete o[f]; });
      if (copied.months[n]) setMonths(ev, m, ...copied.months[n]);
    }
    return map;
  }
  /* The first step stays: an event cannot be without it. */
  function dropSteps(ev, names) {
    const gone = names.filter(n => n !== ev.start && has(ev.steps, n)), vars = gone.map(n => ev.steps[n].months_from);
    gone.forEach(n => delete ev.steps[n]); visitNext(ev.steps, (x, o, f) => { if (gone.includes(x)) delete o[f]; }); vars.forEach(v => dropMonths(ev, v));
    return gone.length;
  }
  function dropAnswers(s, list) {
    s.choices = s.choices.filter((c, i) => !list.includes(i));
    if (!s.choices.some(c => c.id === s.fallback)) { const f = s.choices.find(x => !(x.costs || []).length); if (f) s.fallback = f.id; else delete s.fallback; }
  }
  /* New ids for copied events. Flags that only link the copied events with each other get new names too, so a copied chain does not mix with the first one. */
  function copyEvents(events, p, from) {
    const list = events.map(e => ({ uid: uid(), data: clone(e.data), auto: true })), here = from === p.id;
    if (!here && events[0]?.prefix !== p.prefix) { const q = { prefix: events[0]?.prefix || '', manifest: {}, events: list }; applyUniqueIds(q, planPrefix(q, p.prefix)); }
    const rest = here ? p.events.filter(e => !events.some(x => x.uid === e.uid)) : [], used = new Set(allFlags(p.events)), set = new Set(), read = new Set(), other = new Set();
    list.forEach(e => flagUses(e.data, x => (x.type === 'set_flag' ? set : read).add(x.flag))); rest.forEach(e => flagUses(e.data, x => other.add(x.flag)));
    const flags = {}, chains = {}, ids = p.events.map(e => e.data.id), chainIds = p.events.map(e => e.data.chain?.id).filter(Boolean);
    const fresh = (x, taken) => { const n = taken.includes(x) ? unique(slug(x + '_copy'), taken) : x; taken.push(n); return n; };
    const names = [...used]; for (const f of set) if (read.has(f) && !other.has(f)) flags[f] = fresh(f, names);
    for (const c of new Set(list.map(e => e.data.chain?.id).filter(Boolean))) if (!here || (list.filter(e => e.data.chain?.id === c).length > 1 && !rest.some(e => e.data.chain?.id === c))) chains[c] = fresh(c, chainIds);
    for (const { data } of list) {
      data.id = fresh(data.id, ids);
      const c = data.chain; if (c && has(chains, c.id) && chains[c.id] !== c.id) { c.id = chains[c.id]; c.title = `${c.title || c.id} (copy)`; }
      flagUses(data, x => { if (has(flags, x.flag)) x.flag = flags[x.flag]; });
    }
    return list;
  }
  /* What a search finds: events, steps, answers and flags. */
  function search(events, q) {
    const out = [], words = q.toLowerCase().split(/\s+/).filter(Boolean); if (!words.length) return out;
    const hit = (...l) => { const t = l.filter(x => typeof x === 'string').join(' \n ').toLowerCase(); return words.every(w => t.includes(w)); };
    const fl = o => (o.effects || []).map(e => e.flag);
    for (const { uid, data } of events) {
      const t = evTitle(data);
      if (hit(t, data.id, data.chain?.title, ...allFlags([{ data: { entry: data.entry, steps: {} } }]))) out.push({ uid, node: 'entry', choice: null, text: t, where: data.id });
      for (const [n, s] of Object.entries(data.steps)) {
        if (hit(s.title, s.text, n, ...fl(s))) out.push({ uid, node: n, choice: null, text: s.title || n, where: `${KINDS[s.kind] || s.kind} in ${t}` });
        (s.choices || []).forEach((c, i) => { if (hit(c.text, c.preview, c.id, ...fl(c))) out.push({ uid, node: n, choice: i, text: c.text || c.id, where: `Answer in ${t}` }); });
      }
    }
    return out;
  }

  /* All chapters an event tells: the one it opens in, and any a later step moves on to. */
  const chaptersOf = ev => [...new Set([chapterOf(ev), ...Object.values(ev.steps).map(s => s.chapter).filter(posInt)])].sort((a, b) => a - b);
  /* Takes chapters out of a chain and moves the later ones up, so no number is missing. */
  function dropChapters(events, id, gone) {
    const now = n => n - gone.filter(g => g < n).length;
    events.filter(e => e.data.chain?.id === id).forEach(({ data }) => {
      const ch = data.chain;
      for (const f of ['labels', 'hints']) if (Array.isArray(ch[f])) ch[f] = ch[f].filter((_, i) => !gone.includes(i + 1));
      if (posInt(ch.chapters)) ch.chapters = Math.max(1, ch.chapters - gone.filter(g => g <= ch.chapters).length);
      Object.entries(data.steps).forEach(([n, s]) => { if (posInt(s.chapter)) { s.chapter = now(s.chapter); if (s.chapter === 1 && n === data.start) delete s.chapter; } });
    });
  }
  /* Chapters that only these events tell. */
  const chaptersOnlyIn = (events, evs, id) => { const told = l => l.filter(e => e.data.chain?.id === id).flatMap(e => chaptersOf(e.data)), rest = told(events.filter(e => !evs.includes(e))); return [...new Set(told(evs))].filter(n => !rest.includes(n)); };
  /* Deletes events with the links into them, and the chapters that are empty after that. Returns what is left, and the events that nothing starts any more. */
  function dropEvents(events, evs) {
    const rest = events.filter(e => !evs.includes(e)), had = rest.filter(e => linksInto(events, e).length);
    evs.forEach(e => settersOf(rest).filter(a => sets(a.c).some(f => wants(e.data).includes(f))).forEach(a => { if (linksFrom(events, a.uid, a.c).includes(e)) unlink(events, a, e); }));
    [...new Set(evs.map(e => e.data.chain?.id).filter(Boolean))].forEach(id => dropChapters(rest, id, chaptersOnlyIn(events, evs, id)));
    return { events: rest, lost: had.filter(e => !linksInto(rest, e).length) };
  }
  const evTitle = ev => ev.steps[ev.start]?.title || ev.id || 'Untitled event';

  /* ---- words for the player ---- */
  const time = t => {
    const p = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
    return !t ? '0 months' : t % YEAR === 0 ? p(t / YEAR, 'year') : t % MONTH === 0 ? p(t / MONTH, 'month') : p(t, 'tick');
  };
  function fxShort(e) {
    const a = e.amount ?? '?';
    switch (e.type) {
      case 'add_resource': return `+${a} ${e.resource}`;
      case 'increase_approval': return `Approval +${e.amount == null ? '?' : pct(e.amount)}`;
      case 'decrease_approval': return `Approval −${e.amount == null ? '?' : pct(e.amount)}`;
      case 'increase_stability': return `Stability +${e.amount == null ? '?' : pct(e.amount)}`;
      case 'decrease_stability': return `Stability −${e.amount == null ? '?' : pct(e.amount)}`;
      case 'set_flag': return '⚑ set flag';
      case 'clear_flag': return '⚐ clear flag';
      case 'notify': return '✉ message';
      case 'add_modifier': return `+${e.value ?? '?'} ${VALUES.modifier[e.modifier] || e.modifier}`;
      case 'add_rare_resource': return `+${a} ${VALUES.resource[e.resource] || e.resource}`;
      case 'gain_standing': return `Standing +${e.value ?? '?'}`;
      case 'add_site_marker': return 'Map marker';
      case 'crisis_response': return 'Crisis answer';
      case 'crisis_request': return 'Starts a crisis';
      default: return e.type || '?';
    }
  }
  function describeChoice(c) {
    const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
    const out = [], fx = c.effects || [];
    const costs = (c.costs || []).map(x => `${x.amount} ${x.resource}`);
    if (costs.length) out.push(`Costs ${list(costs)}.`);
    const g = fx.filter(e => e.type === 'add_resource').map(e => `${e.amount} ${e.resource}`);
    if (g.length) out.push(`Gain ${list(g)}.`);
    for (const e of fx) {
      const m = /^(increase|decrease)_(approval|stability)$/.exec(e.type);
      if (m) out.push(`${m[2][0].toUpperCase() + m[2].slice(1)} ${m[1] === 'increase' ? 'rises' : 'falls'} by ${pct(e.amount)}.`);
    }
    for (const e of fx) {
      if (e.type === 'add_modifier') out.push(`Gain ${e.value} ${VALUES.modifier[e.modifier] || e.modifier}.`);
      if (e.type === 'add_rare_resource') out.push(`Gain ${e.amount} ${VALUES.resource[e.resource] || e.resource}.`);
      if (e.type === 'gain_standing') out.push('Other empires think better of you.');
    }
    if (fx.some(e => e.type === 'set_flag')) out.push('This may be remembered.');
    return out.join(' ') || 'Nothing happens.';
  }
  function tally(total, choice) {
    const add = (k, n) => { total[k] = (total[k] || 0) + (Number(n) || 0); };
    (choice.costs || []).forEach(c => add(c.resource, -c.amount));
    (choice.effects || []).forEach(e => {
      if (e.type === 'add_resource') add(e.resource, e.amount);
      if (e.type === 'add_modifier') add(VALUES.modifier[e.modifier] || e.modifier, e.value);
      if (e.type === 'add_rare_resource') add(VALUES.resource[e.resource] || e.resource, e.amount);
      if (e.type === 'gain_standing') add('Standing', e.value);
      const m = /^(increase|decrease)_(approval|stability)$/.exec(e.type);
      if (m) add(m[2] === 'approval' ? 'Approval %' : 'Stability %', (m[1] === 'increase' ? 1 : -1) * (Number(e.amount) || 0) / 10);
      if (e.type === 'set_flag') total['⚑ ' + e.flag] = true;
      if (e.type === 'clear_flag') delete total['⚑ ' + e.flag];
    });
    return total;
  }
  /* The ways on from a step that is not a decision, with words for each. */
  function waysOf(ev, s) {
    if (s.kind === 'research') return [[s.next, 'The work is done'], [s.abandon, 'The ship leaves early']].filter(([n]) => n);
    if (s.kind === 'branch') {
      const bs = (s.branches || []).filter(b => b.next), sum = bs.reduce((n, b) => n + (Number(b.weight) || 0), 0), out = bs.map(b => [b.next, s.weighted ? `${Math.round((Number(b.weight) || 0) / (sum || 1) * 100)}% chance` : 'If ' + condText(b.condition)]);
      if (s.fallback && !(s.weighted && bs.some(b => b.next === s.fallback))) out.push([s.fallback, 'Otherwise']);
      return out;
    }
    return [...new Set(nextsOf(s))].map(n => [n, '']);
  }
  const condText = t => !isObj(t) ? '?' : t.type === 'negate' ? 'not: ' + condText(t.children?.[0]) : ['all', 'any'].includes(t.type) ? (t.children || []).map(condText).join(t.type === 'all' ? ' and ' : ' or ')
    : [(CONDS[t.type]?.label || t.type || '?').replace(/^./, x => x.toLowerCase()), ...Object.keys(CONDS[t.type]?.f || {}).map(k => k === 'tick' ? time(t[k]) : VALUES[k]?.[t[k]] || [].concat(t[k] ?? '?').join(', '))].join(' ');
  /* What passes in a step. A science ship takes the middle of its shortest and longest time. */
  const ticksOf = (ev, s) => { if (s.kind === 'wait') return Number(s.ticks) || 0; const m = s.kind === 'research' && monthsOf(ev, s); return m ? (Number(m.min) + Number(m.max)) / 2 * MONTH || 0 : 0; };
  /* Every way through one event. Path keys match the tree's node keys. */
  function routes(ev, max = 200) {
    const out = []; let cut = false;
    (function go(name, path, picks, total, ticks, seen) {
      if (out.length >= max) { cut = true; return; }
      const finish = (end, p = path, k = picks, t = total) => out.push({ path: p, picks: k, total: t, ticks, end });
      if (!has(ev.steps, name)) return finish('Broken link: ' + name);
      const s = ev.steps[name], here = [...path, 's:' + name];
      if (seen.includes(name)) { finish('Loops back to ' + (s.title || name), here); out[out.length - 1].loop = true; return; }
      const seen2 = [...seen, name]; total = tally({ ...total }, s);
      if (s.kind === 'choice') {
        (s.choices || []).forEach((c, i) => {
          const p = [...here, `c:${name}:${i}`], k = [...picks, c.text || c.id], t = tally({ ...total }, c);
          if (c.next) go(c.next, p, k, t, ticks, seen2);
          else if (out.length >= max) cut = true;
          else finish('Ends after the answer', p, k, t);
        });
      } else {
        const n = waysOf(ev, s), t = ticks + ticksOf(ev, s), early = x => s.kind === 'research' && x === s.abandon && x !== s.next;
        if (n.length) n.forEach(([x, w]) => go(x, here, w && n.length > 1 && !(s.kind === 'research' && x === s.next) ? [...picks, w] : picks, total, early(x) ? ticks : t, seen2));
        else { ticks = t; finish(s.title || name, here); }
      }
    })(ev.start, [], [], {}, 0, []);
    return { list: out, cut };
  }

  /* Can an event start after what was played? true, false, or null when it hangs on things the preview cannot know. */
  function canStart(ev, flags, canSet) {
    const go = t => {
      const kids = (t.children || []).map(go);
      switch (t.type) {
        case 'all': return kids.includes(false) ? false : kids.includes(null) ? null : true;
        case 'any': return kids.includes(true) ? true : kids.includes(null) ? null : false;
        case 'negate': return kids[0] == null ? null : !kids[0];
        case 'has_flag': return flags.has(t.flag) ? true : canSet.has(t.flag) ? false : null;
        case 'flags_at_least': { const l = t.flags || [], yes = l.filter(f => flags.has(f)).length, may = l.filter(f => !flags.has(f) && !canSet.has(f)).length; return yes >= t.count ? true : yes + may < t.count ? false : null; }
        case 'is_ai_controlled': return false;
        default: return null;
      }
    };
    return ev.entry?.trigger ? go(ev.entry.trigger) : true;
  }

  const flagsOf = total => new Set(Object.keys(total).filter(k => k.startsWith('⚑ ')).map(k => k.slice(2)));
  /* The flags an empire has after taking this path through an event. */
  function flagsAfter(ev, path, flags) {
    const f = new Set(flags);
    const run = l => (l || []).forEach(e => { if (e.type === 'set_flag') f.add(e.flag); if (e.type === 'clear_flag') f.delete(e.flag); });
    for (const k of path) if (k.startsWith('s:')) run(ev.steps[k.slice(2)]?.effects); else if (k.startsWith('c:')) {
      const at = k.lastIndexOf(':'), c = ev.steps[k.slice(2, at)].choices[+k.slice(at + 1)];
      run(c.effects);
    }
    return f;
  }
  const withFlags = (a, b) => new Set([...a, ...b]), stateKey = f => [...f].sort().join();
  const chainOf = (events, e) => { const id = e.data.chain?.id; return id ? events.filter(x => x.data.chain?.id === id) : [e]; };
  /* A flag the empire does not have is certainly missing, unless an event outside the chain could have set it. */
  function certain(events, chain) {
    const outside = new Set(); events.forEach(x => { if (!chain.includes(x)) eachEffect(x.data, f => f.type === 'set_flag' && outside.add(f.flag)); });
    return { has: f => !outside.has(f) };
  }
  const lastChapter = ev => Math.max(...chaptersOf(ev));
  /* Plays the chain from its first chapter up to this event. Returns every set of flags an empire can have when it starts. */
  function incoming(events, e, lost = false) {
    const chain = chainOf(events, e).sort((a, b) => chapterOf(a.data) - chapterOf(b.data)), states = new Map(chain.map(x => [x, new Map()])), known = certain(events, chain), first = chapterOf(chain[0].data);
    for (const at of [...new Set(chain.map(x => chapterOf(x.data)))]) {
      const group = chain.filter(x => chapterOf(x.data) === at), todo = [];
      for (const x of group) {
        const own = states.get(x);
        // The first chapter, or an event that can start without the earlier ones.
        if (!own.size && (lost || at === first || canStart(x.data, new Set(), known) !== false)) { const f = new Set(wants(x.data)); own.set(stateKey(f), f); }
        own.forEach(f => todo.push([x, f]));
      }
      // Events that share a chapter are alternatives, except surveys: finds on different planets come in any order.
      const find = x => x.data.entry?.scope === 'survey';
      const info = new Map(group.map(x => [x, { ends: routes(x.data, 500).list.filter(q => !q.loop), later: chain.filter(y => y !== x && (chapterOf(y.data) > lastChapter(x.data) || (chapterOf(y.data) === at && find(x) && find(y)))), done: new Set() }]));
      while (todo.length) {
        const [x, f0] = todo.pop(), { ends, later, done } = info.get(x); if (!later.length) continue;
        for (const q of ends) {
          const f = flagsAfter(x.data, q.path, f0), k = stateKey(f); if (done.has(k)) continue; done.add(k);
          for (const y of later) {
            const can = canStart(y.data, f, known), m = states.get(y); if (can === false || m.size >= 100) continue;
            const g = can === null ? withFlags(f, wants(y.data).filter(n => !known.has(n))) : f, gk = stateKey(g); if (m.has(gk)) continue;
            m.set(gk, g); if (chapterOf(y.data) === at) todo.push([y, g]);
          }
        }
      }
      if (group.includes(e)) { if (!states.get(e).size) return incoming(events, e, true); break; } // nothing leads here: show what would happen if something did
    }
    return [...states.get(e).values()];
  }
  /* What can start after this path: next lists the events. goes and ends are both true when it depends on what came before.
     counts lists events that need several flags and get one here. again: a survey can find this event on another planet. */
  function follows(events, e, path, states = incoming(events, e)) {
    const ev = e.data, chain = chainOf(events, e), ch = lastChapter(ev), known = certain(events, chain), o = { next: new Set(), goes: false, ends: false, counts: new Set(), again: false };
    const mine = flagsAfter(ev, path, []);
    for (const x of events) if (x !== e && counted(x.data).some(t => t.flags.some(n => mine.has(n)))) o.counts.add(x);
    for (const s of states) {
      const f = flagsAfter(ev, path, s); let sure = false;
      if (chain.length > 1 && ev.entry?.repeat === 'once_per_site' && canStart(ev, f, known) !== false) o.again = true;
      for (const x of events) {
        if (x === e || !(wants(x.data).some(n => mine.has(n)) || (chain.includes(x) && chapterOf(x.data) > ch))) continue;
        const can = canStart(x.data, f, known); if (can === false) continue;
        // Other start rules, such as war or a planet count, decide when it starts. Only an unknown flag makes it unsure.
        o.next.add(x); o.goes = true; if (needs(x.data).every(n => f.has(n)) && counted(x.data).every(t => t.flags.filter(n => f.has(n)).length >= t.count)) sure = true;
      }
      if (!sure) o.ends = true;
    }
    o.next = new Set([...o.next].sort((a, b) => chapterOf(a.data) - chapterOf(b.data)));
    return o;
  }
  /* For every place where an event can end: does the whole story end there, or does something follow? */
  function outcomes(events, e) {
    const map = {}, states = incoming(events, e), done = new Set();
    for (const x of routes(e.data, 500).list) {
      if (x.loop || !x.path.length) continue;
      const key = x.path[x.path.length - 1], same = key + '|' + x.path.filter(k => k.startsWith('c:') || e.data.steps[k.slice(2)]?.effects).join(); if (done.has(same)) continue; done.add(same);
      const o = map[key] = map[key] || { next: new Set(), ends: false, goes: false, counts: new Set(), again: false }, f = follows(events, e, x.path, states);
      o.goes = o.goes || f.goes; o.ends = o.ends || f.ends; o.again = o.again || f.again; f.next.forEach(n => o.next.add(n)); f.counts.forEach(n => o.counts.add(n));
    }
    return map;
  }

  /* ---- export ---- */
  function ordered(o, keys) {
    const r = {};
    for (const k of keys) if (has(o, k) && o[k] !== undefined) r[k] = o[k];
    for (const k of Object.keys(o)) if (!keys.includes(k) && o[k] !== undefined) r[k] = o[k];
    return r;
  }
  function cleanEvent(src) {
    const ev = clone(src);
    const drop = (o, ks) => ks.forEach(k => { if (o[k] === '' || (Array.isArray(o[k]) && !o[k].length)) delete o[k]; });
    for (const n of Object.keys(ev.steps)) {
      const s = ev.steps[n]; drop(s, ['title', 'text', 'next', 'abandon', 'effects']);
      if (s.branches) s.branches = s.branches.map(b => ordered(b, KNOWN.branch));
      if (s.choices) s.choices = s.choices.map(c => { drop(c, ['preview', 'next', 'costs', 'effects']); return ordered(c, KNOWN.choice); });
      ev.steps[n] = ordered(s, KNOWN.step);
    }
    if (ev.entry) ev.entry = ordered(ev.entry, KNOWN.entry);
    if (ev.chain) ev.chain = ordered(ev.chain, KNOWN.chain);
    return ordered(ev, KNOWN.event);
  }
  /* The guide's testing tip: no chance, no waiting time, so the event starts at once. */
  function testVersion(src) {
    const ev = clone(src);
    if (!ev.entry) return ev;
    delete ev.entry.chance;
    const strip = t => {
      if (t.type === 'tick_at_least') return null;
      if (t.type !== 'all') return t;
      const ch = (t.children || []).map(strip).filter(Boolean);
      return ch.length ? { ...t, children: ch } : null;
    };
    if (ev.entry.trigger) { const t = strip(ev.entry.trigger); if (t) ev.entry.trigger = t; else delete ev.entry.trigger; }
    return ev;
  }
  const pretty = o => JSON.stringify(o, null, 2) + '\n';
  function modFiles(p, test) {
    const enc = new TextEncoder(), root = p.folder + '/';
    const files = [{ name: root + 'orion.mod.json', data: enc.encode(pretty(p.manifest)) }];
    if (p.preview) files.push({ name: root + 'preview.png', data: b64bytes(p.preview.split(',')[1]) });
    for (const e of p.events) files.push({
      name: `${root}${p.manifest.contentPath}/Definitions/Events/${e.data.id}.json`,
      data: enc.encode(pretty(cleanEvent(test ? testVersion(e.data) : e.data))),
    });
    return files;
  }
  const b64bytes = b => Uint8Array.from(atob(b), c => c.charCodeAt(0));

  /* ---- zip ---- */
  const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc32 = d => { let c = ~0; for (const b of d) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return ~c >>> 0; };
  function zip(files) {
    const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
    const d = new Date(), dt = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const dd = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    for (const f of files) {
      const n = enc.encode(f.name), crc = crc32(f.data), z = f.data.length;
      const head = new DataView(new ArrayBuffer(30));
      [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x800, 2], [8, 0, 2], [10, dt, 2], [12, dd, 2], [14, crc, 4], [18, z, 4], [22, z, 4], [26, n.length, 2]]
        .forEach(([o, v, s]) => s === 4 ? head.setUint32(o, v, true) : head.setUint16(o, v, true));
      const c = new DataView(new ArrayBuffer(46));
      [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x800, 2], [12, dt, 2], [14, dd, 2], [16, crc, 4], [20, z, 4], [24, z, 4], [28, n.length, 2], [42, off, 4]]
        .forEach(([o, v, s]) => s === 4 ? c.setUint32(o, v, true) : c.setUint16(o, v, true));
      parts.push(head, n, f.data); cen.push(c, n); off += 30 + n.length + z;
    }
    const size = cen.reduce((a, x) => a + x.byteLength, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, size, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...cen, e], { type: 'application/zip' });
  }
  /* ---- files from someone else ----
     A mod for ORION is data: text, pictures, sounds, fonts and models. Anything else, such as a program, is never kept or passed on. */
  const DATA_FILE = /\.(json|jsonc|clay\w*|png|jpe?g|webp|gif|bmp|tga|dds|ktx2?|hdr|exr|svg|glb|gltf|bin|obj|mtl|fbx|ttf|otf|wav|ogg|mp3|flac|txt|md|csv|xml|ya?ml)$/i;
  const goodPath = n => typeof n === 'string' && n.length > 0 && n.length < 240 && !/[\\:*?"<>|\u0000-\u001f]/.test(n) && n.split('/').every(s => s && !/^\.|[. ]$/.test(s) && !/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s));
  const letter = n => n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
  /* Reads the text the way a browser does, so that code written with &#…; or split over lines is found too. */
  const activeSvg = t => {
    t = t.replace(/\0/g, '').replace(/&#x([0-9a-f]{1,8});?/gi, (_, n) => letter(parseInt(n, 16))).replace(/&#(\d{1,8});?/g, (_, n) => letter(+n)).replace(/&colon;/gi, ':').replace(/&(tab|newline);/gi, '');
    return /<\s*([\w-]+:)?(script|iframe|handler|listener)\b|[\s"'\/]on[a-z]+\s*=/i.test(t) || /(java|vb)script:/i.test(t.replace(/[\s\u0000-\u001f]/g, ''));
  };
  /* Says why a file must not go into a mod, or gives back an empty text. */
  function badFile(name, d) {
    if (!goodPath(name)) return 'its name is not safe to use';
    if (!DATA_FILE.test(name) && !/(^|\/)(license|licence|readme|credits|changelog|copying|notice)$/i.test(name)) return 'not a kind of file a mod needs';
    const at = (...b) => b.every((v, i) => d[i] === v), be = d.length > 3 ? ((d[0] << 24) | (d[1] << 16) | (d[2] << 8) | d[3]) >>> 0 : 0;
    if (at(0x4d, 0x5a) || at(0x7f, 0x45, 0x4c, 0x46) || at(0x23, 0x21) || [0xfeedface, 0xfeedfacf, 0xcefaedfe, 0xcffaedfe, 0xcafebabe].includes(be)) return 'a program with another name';
    if (/\.svg$/i.test(name) && activeSvg(new TextDecoder().decode(d))) return 'a picture with code in it';
    return '';
  }
  const ZIP_MOST = 256e6, ZIP_FILES = 5000;
  /* Unpacks at most `most` bytes, so a tiny file cannot fill the memory. */
  async function inflate(data, most) {
    const r = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), got = []; let n = 0;
    for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > most) { r.cancel().catch(() => {}); throw new Error('This ZIP unpacks to far more than a mod needs, so it was not opened'); } got.push(value); }
    const out = new Uint8Array(n); let at = 0; for (const g of got) { out.set(g, at); at += g.length; } return out;
  }
  async function unzip(buf) {
    const v = new DataView(buf), u = new Uint8Array(buf), dec = new TextDecoder(), out = [];
    let e = buf.byteLength - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('This is not a readable ZIP file');
    let p = v.getUint32(e + 16, true), left = ZIP_MOST;
    if (v.getUint16(e + 10, true) > ZIP_FILES) throw new Error('This ZIP holds more files than a mod needs, so it was not opened');
    for (let i = v.getUint16(e + 10, true); i > 0; i--) {
      const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), lo = v.getUint32(p + 42, true);
      const name = dec.decode(u.subarray(p + 46, p + 46 + nl)).replace(/\\/g, '/');
      p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
      if (name.endsWith('/')) continue;
      const s = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true);
      let data = u.slice(s, s + size);
      if (method === 8) data = await inflate(data, left);
      else if (method !== 0) throw new Error('Unsupported compression in ' + name);
      left -= data.length; out.push({ name, data });
    }
    return out;
  }

  /* ---- game versions ---- */
  const verNum = v => { const m = /^\s*v?(\d+)\.(\d+)(?:\.(\d+))?\s*$/.exec(v || ''); return m && [+m[1], +m[2], +(m[3] || 0)]; };
  const verCmp = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
  /* The game versions a mod says it works with, such as ">=0.3.0 <0.4.0", made to include v. With keep, older versions stay in. */
  function gameRange(old, v, keep) {
    const n = verNum(v); if (!n) return null;
    let low = n, high = [n[0], n[1] + 1, 0];
    const lo = verNum(/>=\s*([\d.]+)/.exec(old || '')?.[1]), hi = verNum(/<\s*([\d.]+)/.exec(old || '')?.[1]);
    if (keep && lo && verCmp(lo, low) < 0) low = lo;
    if (keep && hi && verCmp(hi, high) > 0) high = hi;
    return `>=${low.join('.')} <${high.join('.')}`;
  }
  /* Early versions of this tool, like the first public guide, took 10 for 10%. It is 1%. Finds such small values, and with fix makes them ten times as big. */
  function smallPercents(events, fix) {
    let n = 0; const hit = (o, defs) => { if (isObj(o) && has(defs, o.type) && defs[o.type].f.amount === 'pct' && posInt(o.amount) && o.amount <= 100) { n++; if (fix) o.amount *= 10; } };
    events.forEach(({ data }) => {
      eachEffect(data, e => hit(e, EFFECTS)); walkTrigger(data.entry?.trigger, t => hit(t, CONDS));
      Object.values(data.steps).forEach(s => {
        (s.branches || []).forEach(b => b.condition && walkTrigger(b.condition, t => hit(t, CONDS)));
        if (fix) (s.choices || []).forEach(c => { if (typeof c.preview === 'string') c.preview = c.preview.replace(/((?:approval|stability)[^.%]*? by \d+)(?![\d%]|\.\d)/gi, '$1%'); });
      });
    });
    return n;
  }
  const nextVersion = v => { const n = /^\d+\.\d+\.\d+$/.test(v || '') && verNum(v); return n ? `${n[0]}.${n[1]}.${n[2] + 1}` : null; };

  /* ---- checks ---- */
  /* Words from the skeletons in templates.js. They are a reminder for the author, not for the player. */
  const FILLER = ['Ending', 'First ending', 'Second ending', 'Second decision', 'Result', 'Good result', 'Bad result', 'Work on site', 'What the ship found', 'Left behind'];
  function validate(p) {
    const out = [];
    const add = (lvl, msg, at = {}) => out.push({ lvl, msg, ...at });
    const err = (m, at) => add('error', m, at), warn = (m, at) => add('warn', m, at);
    const idOk = (id, what, at) => {
      if (!id) err(`${what} is missing.`, at);
      else if (!ID_RE.test(id)) err(`${what} "${id}" may only use a–z, 0–9 and _, must start with a letter, and be at most 96 characters.`, at);
    };
    const fields = (o, known, what, at) => {
      for (const k of Object.keys(o)) if (!known.includes(k)) {
        const c = known.find(x => x === k.toLowerCase());
        if (c) err(`${what}: "${k}" must be written "${c}".`, at);
        else warn(`${what}: this tool does not know the field "${k}". The game stops on fields it does not know.`, at);
      }
    };
    const nulls = (v, at, path = '') => {
      if (v === null) err(`${path || 'Value'} is null. Remove the field instead.`, at);
      else if (typeof v === 'object') for (const k of Object.keys(v)) nulls(v[k], at, path ? `${path}.${k}` : k);
    };
    const params = (o, defs, what, at) => {
      const d = has(defs, o.type) ? defs[o.type] : null;
      if (!d) return o.type ? warn(`${what}: this tool does not know "${o.type}". Test it in the game.`, at) : err(`${what} has no type.`, at);
      fields(o, ['type', ...Object.keys(d.f), ...Object.keys(d.fixed || {})], what, at); if (d.seen) seenUse.add(at.uid);
      if (d.own && p.events.find(e => e.uid === at.uid)?.data.entry?.scope !== 'manual') warn(`${what}: "${d.label}" only works in the story of a crisis, which the crisis itself starts.`, at);
      for (const [k, t] of Object.entries(d.f)) {
        if (t === 'res' && !RES.includes(o[k])) err(`${what}: "${o[k] ?? ''}" is not a resource.`, at);
        if ((t === 'num' || t === 'time') && !posInt(o[k])) err(`${what}: ${k} must be a whole number above 0.`, at);
        if (t === 'pct' && !(posInt(o[k]) && o[k] <= 1000)) err(`${what}: ${k} must be between 0.1% and 100%.`, at);
        if (t === 'int' && !(Number.isInteger(o[k]) && o[k] >= 0)) err(`${what}: ${k} must be a whole number, 0 or more.`, at);
        if (t === 'crisis' && !(posInt(o[k]) || (typeof o[k] === 'string' && o[k].trim()))) err(`${what}: write the Key of the crisis.`, at);
        if (t === 'reply' && !has(REPLIES, String(o[k]))) err(`${what}: choose what the answer does.`, at);
        if (t === 'flag') idOk(o[k], `${what}: the ${k}`, at);
        if (t === 'flags') { if (!Array.isArray(o[k]) || !o[k].length) err(`${what}: add the flags to count.`, at); else { o[k].forEach(x => idOk(x, `${what}: the flag`, at)); if (o.count > o[k].length) err(`${what}: it asks for ${o.count} flags but lists only ${o[k].length}.`, at); } }
        if (t === 'str') { if (!o[k]) err(`${what}: ${k.replace('_', ' ')} is missing.`, at); else if (!has(VALUES[k], o[k])) warn(`${what}: "${o[k]}" is not a ${k.replace('_', ' ')} this tool has seen in the game. Check the spelling, capital letters too.`, at); }
        if (t === 'text' && !o[k]) err(`${what}: write a text.`, at);
      }
    };

    const m = p.manifest;
    const mod = { mod: true };
    if (!m.name) err('The mod needs a name.', mod);
    if (!m.author) warn('The mod has no author.', mod);
    if (!/^[a-z0-9]+([.-][a-z0-9]+)+$/i.test(m.id || '')) err('The mod id should look like com.yourname.my-mod.', mod);
    if (!/^\d+\.\d+\.\d+$/.test(m.version || '')) err('The version must look like 1.0.0.', mod);
    if (!m.contentPath || !/^[\w-]+(\/[\w-]+)*$/.test(m.contentPath)) err('The content path must be a plain folder name, such as content.', mod);
    if (!/^[\w-]+$/.test(p.folder || '')) err('The mod folder may only use letters, digits, - and _.', mod);
    if (!p.events.length && !(p.parts || []).length) warn('The mod is empty. Add what you want to make.', mod);
    if (!p.percent && smallPercents(p.events)) warn('Approval and stability may be ten times too small. Open Mod details to choose.', mod);
    if (!p.preview) add('info', 'No preview.png yet. You only need one to publish.', mod);

    const seenUse = new Set(), setFlags = new Set(); p.events.forEach(e => eachEffect(e.data, x => x.type === 'set_flag' && setFlags.add(x.flag)));
    const chains = {}, ids = {};
    for (const { uid, data: ev } of p.events) {
      const at = { uid, entry: true };
      idOk(ev.id, 'The event id', at);
      if (ids[ev.id]) err(`Two events use the id "${ev.id}".`, at); ids[ev.id] = 1;
      if (/^yourname/.test(ev.id)) warn('Replace "yourname" in the event id with your own name, so it is unique.', at);
      if (ev.schema_version !== 1) err('schema_version must be 1.', at);
      nulls(ev, at); fields(ev, KNOWN.event, 'Event', at);
      const en = ev.entry;
      if (!en) err('The event has no start rules (entry).', at);
      else {
        fields(en, KNOWN.entry, 'Start rules', at);
        if (!has(SCOPES, en.scope)) err(`Start rules: unknown scope "${en.scope ?? ''}".`, at);
        if (has(en, 'chance') && !(posInt(en.chance) && en.chance <= 1000)) err('Chance must be between 0.1% and 100%.', at);
        if (has(en, 'repeat') && !has(REPEATS, en.repeat)) err(`Unknown repeat "${en.repeat}".`, at);
        if (en.scope === 'manual' && !(p.parts || []).some(x => x.kind === 'crisis' && x.data.Story === ev.id)) warn(`Only a galactic crisis can start this event. Its scenario file must have the line "Story": "${ev.id}".${/^galaxy_crisis_/.test(ev.id) ? '' : ' The id should begin with galaxy_crisis_.'}`, at);
        if (has(en, 'faction_id') && !posInt(en.faction_id)) err('The number of the empire must be a whole number above 0.', at);
        if (en.scope === 'survey' || en.site) {
          seenUse.add(uid);
          if (!ev.targets?.site) err('The event needs its place under "targets". Choose Checked again to add it.', at);
        }
        if (en.repeat === 'once_per_site' && en.scope !== 'survey') err('"Once per planet" is only for events that start with a survey.', at);
        if (en.repeat === 'repeatable' && !posInt(en.cooldown_ticks)) err('A repeatable event needs a cooldown.', at);
        if (en.repeat !== 'repeatable' && has(en, 'cooldown_ticks')) warn('The cooldown is only for repeatable events.', at);
        walkTrigger(en.trigger, (t, neg) => {
          if (['all', 'any', 'negate'].includes(t.type)) {
            fields(t, ['type', 'children'], 'Condition group', at);
            const n = (t.children || []).length;
            if (!n) err('A condition group is empty.', at);
            else if (t.type === 'negate' && n > 1) err('"negate" takes one condition.', at);
          } else {
            params(t, CONDS, 'Condition', at);
            if (t.type === 'has_flag' && !neg && ID_RE.test(t.flag || '') && !setFlags.has(t.flag)) warn(`No answer sets the flag "${t.flag}", so this event cannot start. Choose an answer under Started by.`, at);
            if (t.type === 'flags_at_least' && !neg && Array.isArray(t.flags) && t.flags.filter(f => setFlags.has(f)).length < t.count) warn('Too few of these flags are ever set, so this event cannot start.', at);
            if (t.type === 'planet_type_is' && !['survey', 'planet', 'colony_founded'].includes(en.scope)) warn('A planet type only makes sense for an event that is about a planet.', at);
          }
        });
      }
      if (ev.chain) {
        const c = ev.chain; idOk(c.id, 'The chain id', at); fields(c, KNOWN.chain, 'Chain', at);
        if (!c.title) err('The chain needs a title.', at);
        if (!posInt(c.chapters)) err('The chain needs a number of chapters.', at);
        const key = JSON.stringify(Object.keys(c).sort().map(k => [k, c[k]]));
        if (chains[c.id] && chains[c.id] !== key) err(`Chain "${c.id}" has different details in another event. They must be the same.`, at);
        chains[c.id] = chains[c.id] || key;
        const ch = chapterOf(ev), from = linksInto(p.events, p.events.find(e => e.uid === uid));
        if (ch > 1 && !wants(ev).length) warn(`No answer leads to chapter ${ch}, so it can start before the earlier chapters. Choose one under Started by.`, at);
        else if (ch > 1 && from.length && from.every(a => a.ev.chain?.id === c.id && chapterOf(a.ev) >= ch)) warn(`Chapter ${ch} is only started by the same or a later chapter.`, at);
      }
      const names = Object.keys(ev.steps), seen = reachable(ev);
      if (!names.length) err('The event has no steps.', at);
      if (!has(ev.steps, ev.start)) err(`The first step "${ev.start ?? ''}" does not exist.`, at);
      for (const n of names) {
        const s = ev.steps[n], sa = { uid, step: n };
        idOk(n, 'The step name', sa);
        if (!seen.has(n)) warn('Nothing leads to this step, so the player never sees it.', sa);
        const kind = has(KINDS, s.kind) ? s.kind : null;
        if (!kind) { s.kind ? warn(`This tool does not know the step kind "${s.kind}". Test it in the game.`, sa) : err('The step has no kind.', sa); }
        else fields(s, STEP_BY_KIND[kind], 'Step', sa);
        visitNext(s, x => { if (!has(ev.steps, x)) err(`"Goes to" points to "${x}", which does not exist.`, sa); });
        if (has(s, 'chapter')) {
          if (!posInt(s.chapter)) err('The chapter must be a whole number above 0.', sa);
          else if (!ev.chain) err('A chapter needs a chain. Add the event to a chain or clear the chapter.', sa);
          else if (s.chapter > ev.chain.chapters) err(`Chapter ${s.chapter} is higher than the chain's ${ev.chain.chapters} chapters.`, sa);
        }
        if (en && !['planet', 'colony_founded', 'survey'].includes(en.scope) && JSON.stringify(s).includes('{planet_name}')) warn('{planet_name} is only documented for events that are checked per planet.', sa);
        if (en && !hasPlace(ev) && JSON.stringify(s).includes('{system_name}')) warn('{system_name} needs an event with a place, such as one that starts with a survey.', sa);
        if (kind && kind !== 'wait' && kind !== 'branch' && !s.title && !s.text) warn('The step has no title or text.', sa);
        else if (kind && !s.text && FILLER.includes(s.title)) warn('Write a text for this step, and a title of your own.', sa);
        if ((kind === 'action' || kind === 'wait') && !s.next) err('Choose which step comes next.', sa);
        if (kind === 'wait' && !posInt(s.ticks)) err('Set how long to wait.', sa);
        if (kind === 'choice' || kind === 'action' || kind === 'end') (s.effects || []).forEach(e => {
          if (e.type !== 'roll_variable') return e.type === 'remove_resource' ? err('remove_resource is refused in events. Use a cost instead.', sa) : params(e, EFFECTS, 'Effect', sa);
          fields(e, ['type', 'variable', 'min', 'max'], 'Roll', sa);
          if (!has(ev.variables || {}, e.variable)) err(`The roll uses "${e.variable}", which is not in the event's variables.`, sa);
          if (!posInt(e.min) || !posInt(e.max) || e.min > e.max) err('The shortest time must be 1 month or more, and not longer than the longest.', sa);
        });
        if (s.effects?.some(e => e.type !== 'roll_variable')) seenUse.add(uid);
        if (s.effects?.some(e => e.type === 'add_site_marker') || (s.choices || []).some(c => (c.effects || []).some(e => e.type === 'add_site_marker'))) { if (!hasPlace(ev)) err('A marker needs a place. Only events that start with a survey, or have a place, can use it.', sa); }
        if (kind === 'research') {
          seenUse.add(uid);
          if (!s.next) err('Choose which step comes when the work is done.', sa);
          if (!s.abandon) err('Choose what happens if the ship leaves early.', sa);
          if (!s.months_from || !has(ev.variables || {}, s.months_from) || !monthsOf(ev, s)) err('Set how many months the ship works.', sa);
          if (!hasPlace(ev)) err('The science ship needs a place to work. In Start rules, set Checked to “When a science ship surveys a planet”.', sa);
          if (n === ev.start) warn('Start with a decision or a message. The game rolls the number of months there first.', sa);
        }
        if (kind === 'branch') {
          seenUse.add(uid); const bs = s.branches || [], bid = {};
          if (!bs.length) err('Add at least one result.', sa);
          if (!s.fallback) err('Choose where it goes otherwise.', sa);
          bs.forEach((b, i) => {
            const w = `Result ${i + 1}`; fields(b, KNOWN.branch, w, sa); idOk(b.id, `${w}: the id`, sa); if (bid[b.id]) err(`Two results use the id "${b.id}".`, sa); bid[b.id] = 1;
            if (!b.next) err(`${w}: choose where it goes.`, sa);
            if (s.weighted ? !posInt(b.weight) : has(b, 'weight')) err(s.weighted ? `${w}: the chance must be a whole number above 0.` : `${w}: a chance only works when results go by chance.`, sa);
            if (!s.weighted) { if (!b.condition) err(`${w}: choose a condition.`, sa); else walkTrigger(b.condition, t => { if (!['all', 'any', 'negate'].includes(t.type)) params(t, CONDS, w, sa); }); }
          });
        }
        if (kind === 'choice') {
          const cs = s.choices || [], cids = {};
          if (!cs.length) err('A decision needs at least one answer.', sa);
          const fb = cs.find(c => c.id === s.fallback);
          if (cs.length && !s.fallback) err('Mark one answer as the default (fallback).', sa);
          else if (cs.length && !fb) err(`The default answer "${s.fallback}" does not exist.`, sa);
          else if (fb && (fb.costs || []).length) err('The default answer must be free. Remove its cost or choose another.', sa);
          if (has(s, 'timeout_ticks') && s.timeout_ticks !== -1 && !posInt(s.timeout_ticks)) err('Set how long the player may take, or remove the time limit.', sa);
          cs.forEach((c, i) => {
            const ca = { ...sa, choice: i };
            idOk(c.id, 'The answer id', ca); if (cids[c.id]) err(`Two answers use the id "${c.id}".`, ca); cids[c.id] = 1;
            if (!c.text) err('The answer has no text.', ca);
            if (/^(First|Second) answer$/.test(c.text)) warn('Write what the player can answer here.', ca);
            if (!c.preview) warn('No preview: the player will not know what this does.', ca);
            fields(c, KNOWN.choice, 'Answer', ca);
            if (has(c, 'ai_weight') && !posInt(c.ai_weight)) err('The number for computer empires must be a whole number above 0.', ca);
            (c.costs || []).forEach(x => {
              fields(x, ['resource', 'amount'], 'Cost', ca);
              if (x.resource === 'Science') err('Science cannot be a cost.', ca);
              else if (!RES.includes(x.resource)) err(`Cost: "${x.resource ?? ''}" is not a resource.`, ca);
              if (!posInt(x.amount)) err('Cost: amount must be a whole number above 0.', ca);
            });
            (c.effects || []).forEach(e => e.type === 'remove_resource' ? err('remove_resource is refused in events. Use a cost instead.', ca) : params(e, EFFECTS, 'Effect', ca));
          });
        }
      }
    }
    seenUse.forEach(uid => add('info', "Uses parts taken from the game's own events. The public guide does not explain them, so test this event in the game.", { uid, entry: true }));
    const rank = { error: 0, warn: 1, info: 2 };
    return out.sort((a, b) => rank[a.lvl] - rank[b.lvl]);
  }

  return { RES, MONTH, YEAR, ID_RE, EFFECTS, CONDS, VALUES, REPLIES, SCOPES, REPEATS, KINDS, KNOWN, STEP_BY_KIND, has, isObj, clone, uid, slug, unique, withCode, prefixed, codedPrefix, hasCode, planUniqueIds, planPrefix, applyUniqueIds, parseLoose, checkShape,
    visitNext, nextsOf, reachable, renameStep, walkTrigger, eachEffect, allFlags, chapterOf, chaptersOf, evTitle, time, fxShort, describeChoice, tally, routes, canStart, incoming, follows, flagsOf, outcomes, needs, wants, monthsOf, setMonths, dropMonths, setStart, stepsAfter, copySteps, pasteSteps, dropSteps, dropAnswers, copyEvents, search, setScope, hasPlace, waysOf, ticksOf, condText, answersOf, linksInto, linksFrom, link, unlink,
    ordered, cleanEvent, testVersion, pct, smallPercents, dropChapters, chaptersOnlyIn, dropEvents, verNum, gameRange, nextVersion, pretty, modFiles, zip, unzip, badFile, goodPath, activeSvg, b64bytes, validate };
})();
