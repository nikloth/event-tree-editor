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

  const EFFECTS = {
    add_resource: { label: 'Give resource', f: { resource: 'res', amount: 'num' }, def: { resource: 'Minerals', amount: 100 } },
    increase_approval: { label: 'Raise approval', f: { amount: 'num' }, def: { amount: 10 } },
    decrease_approval: { label: 'Lower approval', f: { amount: 'num' }, def: { amount: 10 } },
    increase_stability: { label: 'Raise stability', f: { amount: 'num' }, def: { amount: 10 } },
    decrease_stability: { label: 'Lower stability', f: { amount: 'num' }, def: { amount: 10 } },
    set_flag: { label: 'Set flag (remember this)', f: { flag: 'flag' }, def: { flag: '' } },
    clear_flag: { label: 'Remove flag', f: { flag: 'flag' }, def: { flag: '' } },
    notify: { label: 'Send short message', f: { text: 'text' }, def: { text: '' } },
  };
  const CONDS = {
    is_ai_controlled: { label: 'Empire is run by the computer', f: {}, def: {} },
    tick_at_least: { label: 'Time passed is at least', f: { tick: 'time' }, def: { tick: YEAR } },
    has_flag: { label: 'Empire has flag', f: { flag: 'flag' }, def: { flag: '' } },
    resource_at_least: { label: 'Resource in store at least', f: { resource: 'res', amount: 'num' }, def: { resource: 'Energy', amount: 500 } },
    planet_count_at_least: { label: 'Planets owned at least', f: { count: 'num' }, def: { count: 3 } },
    at_war: { label: 'Empire is at war', f: {}, def: {} },
    approval_at_least: { label: 'Approval is at least', f: { amount: 'num' }, def: { amount: 50 } },
  };
  const SCOPES = {
    faction: 'Every month, for each empire',
    planet: "Every month, for each of an empire's planets",
    colony_founded: 'When an empire founds a colony',
    first_contact: 'When an empire meets another',
  };
  const KINDS = { choice: 'Decision', action: 'Message', wait: 'Wait', end: 'Ending' };
  const KNOWN = {
    event: ['schema_version', 'id', 'start', 'entry', 'chain', 'steps'],
    entry: ['scope', 'chance', 'repeat', 'cooldown_ticks', 'trigger'],
    chain: ['id', 'title', 'chapters', 'labels', 'hints'],
    choice: ['id', 'text', 'preview', 'costs', 'effects', 'next'],
    step: ['kind', 'chapter', 'title', 'text', 'ticks', 'fallback', 'choices', 'next'],
  };
  const STEP_BY_KIND = {
    choice: ['kind', 'chapter', 'title', 'text', 'fallback', 'choices'],
    action: ['kind', 'chapter', 'title', 'text', 'next'],
    wait: ['kind', 'chapter', 'title', 'text', 'ticks', 'next'],
    end: ['kind', 'chapter', 'title', 'text'],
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
  const flagUses = (o, cb) => { if (Array.isArray(o)) o.forEach(x => flagUses(x, cb)); else if (isObj(o)) { if (/^(set|clear|has)_flag$/.test(o.type) && typeof o.flag === 'string' && o.flag) cb(o); Object.values(o).forEach(x => flagUses(x, cb)); } };
  /* Which ids would change to carry the code. Flags that nothing here sets belong to the game or another mod and stay. */
  function planUniqueIds(p) {
    const from = p.prefix, to = codedPrefix(p) || withCode(from);
    const rename = ids => {
      const map = {}, taken = ids.filter(x => x.startsWith(to + '_'));
      for (const id of new Set(ids)) {
        if (!id || id.startsWith(to + '_')) continue;
        const n = unique(prefixed(id, to, from).slice(0, 96), taken);
        map[id] = n; taken.push(n);
      }
      return map;
    };
    const set = []; p.events.forEach(e => flagUses(e.data, x => x.type === 'set_flag' && set.push(x.flag)));
    const old = `com.${from.replace(/_/g, '-')}.`, mid = p.manifest.id || '';
    return { prefix: to, modId: from !== to && mid.startsWith(old) ? `com.${to.replace(/_/g, '-')}.${mid.slice(old.length)}` : mid,
      events: rename(p.events.map(e => e.data.id)), flags: rename(set), chains: rename(p.events.map(e => e.data.chain?.id).filter(Boolean)) };
  }
  /* The way back: the same ids without the code. Null when the mod has none. */
  function planPlainIds(p) {
    const from = codedPrefix(p); if (!from) return null;
    const to = from.replace(/_[^_]+$/, ''), cut = ids => {
      const map = {}, taken = ids.filter(x => !x.startsWith(from + '_'));
      for (const id of new Set(ids)) if (id.startsWith(from + '_')) { const n = unique(to + id.slice(from.length), taken); map[id] = n; taken.push(n); }
      return map;
    };
    const flags = []; p.events.forEach(e => flagUses(e.data, x => flags.push(x.flag)));
    const old = `com.${from.replace(/_/g, '-')}.`, mid = p.manifest.id || '';
    return { prefix: to, modId: mid.startsWith(old) ? `com.${to.replace(/_/g, '-')}.${mid.slice(old.length)}` : mid,
      events: cut(p.events.map(e => e.data.id)), flags: cut(flags), chains: cut(p.events.map(e => e.data.chain?.id).filter(Boolean)) };
  }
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
    let out = '', i = 0;
    while (i < src.length) {
      const c = src[i];
      if (c === '"') {
        let j = i + 1;
        while (j < src.length && src[j] !== '"') j += src[j] === '\\' ? 2 : 1;
        out += src.slice(i, j + 1); i = j + 1;
      } else if (c === '/' && src[i + 1] === '/') {
        while (i < src.length && src[i] !== '\n') { out += ' '; i++; }
      } else { out += c; i++; }
    }
    // Trailing commas: second pass that again skips strings.
    out = out.replace(/"(?:\\.|[^"\\])*"|,(?=\s*[}\]])/g, m => m[0] === '"' ? m : ' ');
    return JSON.parse(out);
  }

  /* Throws when the structure is too broken for the editor to show. */
  function checkShape(ev) {
    const need = (ok, what) => { if (!ok) throw new Error(what); };
    const objs = (a, w) => { need(Array.isArray(a) && a.every(isObj), `${w} must be a list of objects`); };
    const trig = t => { need(isObj(t), 'trigger must be an object'); if (has(t, 'children')) { objs(t.children, 'children'); t.children.forEach(trig); } };
    need(isObj(ev), 'an event must be an object');
    need(isObj(ev.steps), '"steps" is missing or is not an object');
    if (has(ev, 'entry')) { need(isObj(ev.entry), 'entry must be an object'); if (has(ev.entry, 'trigger')) trig(ev.entry.trigger); }
    if (has(ev, 'chain')) need(isObj(ev.chain), 'chain must be an object');
    for (const [n, s] of Object.entries(ev.steps)) {
      need(isObj(s), `step ${n} must be an object`);
      if (has(s, 'choices')) {
        objs(s.choices, `${n}.choices`);
        for (const c of s.choices) for (const k of ['costs', 'effects']) if (has(c, k)) objs(c[k], `${n}.${k}`);
      }
    }
    return ev;
  }

  /* ---- walking the story ---- */
  // Finds every "next" of a step, also inside fields this tool does not know.
  function visitNext(node, cb) {
    if (Array.isArray(node)) node.forEach(n => visitNext(n, cb));
    else if (isObj(node)) for (const k of Object.keys(node)) {
      if (k === 'next' && typeof node[k] === 'string') { if (node[k]) cb(node[k], node); }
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
    for (const [k, v] of Object.entries(ev.steps)) { visitNext(v, (n, o) => { if (n === from) o.next = to; }); steps[k === from ? to : k] = v; }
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
      walkTrigger(data.entry?.trigger, t => t.flag && f.add(t.flag));
    });
    return [...f].sort();
  }
  const chapterOf = ev => ev.steps[ev.start]?.chapter || 1;
  /* ---- links: an answer sets a flag, and a later event needs that flag to start ---- */
  function needs(ev) { const f = new Set(); walkTrigger(ev.entry?.trigger, (t, neg) => { if (t.type === 'has_flag' && !neg && t.flag) f.add(t.flag); }); return [...f]; }
  const sets = c => (c.effects || []).filter(e => e.type === 'set_flag' && e.flag).map(e => e.flag);
  const answersOf = events => events.flatMap(e => Object.entries(e.data.steps).flatMap(([step, s]) => (s.choices || []).map((c, i) => ({ uid: e.uid, ev: e.data, step, i, c }))));
  /* Answers that start this event. */
  function linksInto(events, target) { const n = needs(target.data); return answersOf(events.filter(e => e !== target)).filter(a => sets(a.c).some(f => n.includes(f))); }
  /* Events that this answer starts. */
  const linksFrom = (events, uid, c) => { const f = sets(c); return events.filter(e => e.uid !== uid && needs(e.data).some(x => f.includes(x))); };
  const swapFlag = (ev, from, to) => walkTrigger(ev.entry.trigger, (t, neg) => { if (t.type === 'has_flag' && !neg && t.flag === from) t.flag = to; });
  function link(events, a, target) {
    if (linksFrom(events, a.uid, a.c).includes(target)) return;
    const n = needs(target.data), base = slug(`${a.ev.id}_${a.c.id}`), put = f => { (a.c.effects = a.c.effects || []).push({ type: 'set_flag', flag: f }); };
    const others = f => events.some(e => e !== target && needs(e.data).includes(f)), setters = f => answersOf(events).filter(x => sets(x.c).includes(f));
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
    for (const f of needs(target.data).filter(x => sets(a.c).includes(x))) {
      const drop = () => { a.c.effects = a.c.effects.filter(e => !(e.type === 'set_flag' && e.flag === f)); if (!a.c.effects.length) delete a.c.effects; };
      if (!events.some(e => e !== target && needs(e.data).includes(f))) { drop(); continue; }
      // Another event still uses this flag: give the target its own, set by the remaining answers.
      const nf = unique(slug(target.data.id + '_start'), allFlags(events));
      answersOf(events).filter(x => x.c !== a.c && sets(x.c).includes(f)).forEach(x => x.c.effects.push({ type: 'set_flag', flag: nf }));
      swapFlag(target.data, f, nf);
    }
  }

  /* All chapters an event tells: the one it opens in, and any a later step moves on to. */
  const chaptersOf = ev => [...new Set([chapterOf(ev), ...Object.values(ev.steps).map(s => s.chapter).filter(posInt)])].sort((a, b) => a - b);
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
      case 'increase_approval': return `Approval +${a}`;
      case 'decrease_approval': return `Approval −${a}`;
      case 'increase_stability': return `Stability +${a}`;
      case 'decrease_stability': return `Stability −${a}`;
      case 'set_flag': return '⚑ set flag';
      case 'clear_flag': return '⚐ clear flag';
      case 'notify': return '✉ message';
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
      if (m) out.push(`${m[2][0].toUpperCase() + m[2].slice(1)} ${m[1] === 'increase' ? 'rises' : 'falls'} by ${e.amount}.`);
    }
    if (fx.some(e => e.type === 'set_flag')) out.push('This may be remembered.');
    return out.join(' ') || 'Nothing happens.';
  }
  function tally(total, choice) {
    const add = (k, n) => { total[k] = (total[k] || 0) + (Number(n) || 0); };
    (choice.costs || []).forEach(c => add(c.resource, -c.amount));
    (choice.effects || []).forEach(e => {
      if (e.type === 'add_resource') add(e.resource, e.amount);
      const m = /^(increase|decrease)_(approval|stability)$/.exec(e.type);
      if (m) add(m[2] === 'approval' ? 'Approval' : 'Stability', m[1] === 'increase' ? e.amount : -e.amount);
      if (e.type === 'set_flag') total['⚑ ' + e.flag] = true;
      if (e.type === 'clear_flag') delete total['⚑ ' + e.flag];
    });
    return total;
  }
  /* Every way through one event. Path keys match the tree's node keys. */
  function routes(ev, max = 200) {
    const out = []; let cut = false;
    (function go(name, path, picks, total, ticks, seen) {
      if (out.length >= max) { cut = true; return; }
      const finish = (end, p = path, k = picks, t = total) => out.push({ path: p, picks: k, total: t, ticks, end });
      if (!has(ev.steps, name)) return finish('Broken link: ' + name);
      const s = ev.steps[name], here = [...path, 's:' + name];
      if (seen.includes(name)) { finish('Loops back to ' + (s.title || name), here); out[out.length - 1].loop = true; return; }
      const seen2 = [...seen, name];
      if (s.kind === 'choice') {
        (s.choices || []).forEach((c, i) => {
          const p = [...here, `c:${name}:${i}`], k = [...picks, c.text || c.id], t = tally({ ...total }, c);
          if (c.next) go(c.next, p, k, t, ticks, seen2);
          else if (out.length >= max) cut = true;
          else finish('Ends after the answer', p, k, t);
        });
      } else {
        const n = [...new Set(nextsOf(s))], t = ticks + (s.kind === 'wait' ? Number(s.ticks) || 0 : 0);
        if (n.length) n.forEach(x => go(x, here, picks, total, t, seen2));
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
    for (const k of path) if (k.startsWith('c:')) {
      const at = k.lastIndexOf(':'), c = ev.steps[k.slice(2, at)].choices[+k.slice(at + 1)];
      (c.effects || []).forEach(e => { if (e.type === 'set_flag') f.add(e.flag); if (e.type === 'clear_flag') f.delete(e.flag); });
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
    for (const x of chain) {
      const own = states.get(x);
      // The first chapter, or an event that can start without the earlier ones.
      if (!own.size && (lost || chapterOf(x.data) === first || canStart(x.data, new Set(), known) !== false)) { const f = new Set(needs(x.data)); own.set(stateKey(f), f); }
      if (x === e) { if (!own.size) return incoming(events, e, true); break; } // nothing leads here: show what would happen if something did
      const later = chain.filter(y => chapterOf(y.data) > lastChapter(x.data)); if (!later.length) continue;
      const done = new Set(), ends = routes(x.data, 500).list.filter(q => !q.loop);
      for (const f0 of own.values()) for (const q of ends) {
        const f = flagsAfter(x.data, q.path, f0), k = stateKey(f); if (done.has(k)) continue; done.add(k);
        for (const y of later) {
          const can = canStart(y.data, f, known), m = states.get(y); if (can === false || m.size >= 100) continue;
          const g = can === null ? withFlags(f, needs(y.data).filter(n => !known.has(n))) : f; m.set(stateKey(g), g);
        }
      }
    }
    return [...states.get(e).values()];
  }
  /* What can start after this path: next lists the events. goes and ends are both true when it depends on what came before. */
  function follows(events, e, path, states = incoming(events, e)) {
    const ev = e.data, chain = chainOf(events, e), ch = lastChapter(ev), known = certain(events, chain), o = { next: new Set(), goes: false, ends: false };
    const mine = flagsAfter(ev, path, []);
    for (const s of states) {
      const f = flagsAfter(ev, path, s); let sure = false;
      for (const x of events) {
        if (x === e || !(needs(x.data).some(n => mine.has(n)) || (chain.includes(x) && chapterOf(x.data) > ch))) continue;
        const can = canStart(x.data, f, known); if (can === false) continue;
        // Other start rules, such as war or a planet count, decide when it starts. Only an unknown flag makes it unsure.
        o.next.add(x); o.goes = true; if (needs(x.data).every(n => f.has(n))) sure = true;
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
      const key = x.path[x.path.length - 1], same = key + '|' + x.path.filter(k => k.startsWith('c:')).join(); if (done.has(same)) continue; done.add(same);
      const o = map[key] = map[key] || { next: new Set(), ends: false, goes: false }, f = follows(events, e, x.path, states);
      o.goes = o.goes || f.goes; o.ends = o.ends || f.ends; f.next.forEach(n => o.next.add(n));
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
      const s = ev.steps[n]; drop(s, ['title', 'text', 'next']);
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
  async function unzip(buf) {
    const v = new DataView(buf), u = new Uint8Array(buf), dec = new TextDecoder(), out = [];
    let e = buf.byteLength - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('This is not a readable ZIP file');
    let p = v.getUint32(e + 16, true);
    for (let i = v.getUint16(e + 10, true); i > 0; i--) {
      const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), lo = v.getUint32(p + 42, true);
      const name = dec.decode(u.subarray(p + 46, p + 46 + nl)).replace(/\\/g, '/');
      p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
      if (name.endsWith('/')) continue;
      const s = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true);
      let data = u.slice(s, s + size);
      if (method === 8) data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      else if (method !== 0) throw new Error('Unsupported compression in ' + name);
      out.push({ name, data });
    }
    return out;
  }

  /* ---- checks ---- */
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
        else warn(`${what}: field "${k}" is not in the public guide. The game stops on fields it does not know.`, at);
      }
    };
    const nulls = (v, at, path = '') => {
      if (v === null) err(`${path || 'Value'} is null. Remove the field instead.`, at);
      else if (typeof v === 'object') for (const k of Object.keys(v)) nulls(v[k], at, path ? `${path}.${k}` : k);
    };
    const params = (o, defs, what, at) => {
      const d = has(defs, o.type) ? defs[o.type] : null;
      if (!d) return o.type ? warn(`${what}: "${o.type}" is not in the public guide. Test it in the game.`, at) : err(`${what} has no type.`, at);
      fields(o, ['type', ...Object.keys(d.f)], what, at);
      for (const [k, t] of Object.entries(d.f)) {
        if (t === 'res' && !RES.includes(o[k])) err(`${what}: "${o[k] ?? ''}" is not a resource.`, at);
        if ((t === 'num' || t === 'time') && !posInt(o[k])) err(`${what}: ${k} must be a whole number above 0.`, at);
        if (t === 'flag') idOk(o[k], `${what}: the flag`, at);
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
    if (!p.events.length) warn('The mod has no events yet.', mod);
    if (!p.preview) add('info', 'No preview.png yet. You only need one to publish.', mod);

    const setFlags = new Set(); p.events.forEach(e => eachEffect(e.data, x => x.type === 'set_flag' && setFlags.add(x.flag)));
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
        if (has(en, 'repeat') && !['once_per_empire', 'repeatable'].includes(en.repeat)) err(`Unknown repeat "${en.repeat}".`, at);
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
        if (ch > 1 && !needs(ev).length) warn(`No answer leads to chapter ${ch}, so it can start before the earlier chapters. Choose one under Started by.`, at);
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
        if (!kind) { s.kind ? warn(`Step kind "${s.kind}" is not in the public guide. Test it in the game.`, sa) : err('The step has no kind.', sa); }
        else fields(s, STEP_BY_KIND[kind], 'Step', sa);
        visitNext(s, x => { if (!has(ev.steps, x)) err(`"Goes to" points to "${x}", which does not exist.`, sa); });
        if (has(s, 'chapter')) {
          if (!posInt(s.chapter)) err('The chapter must be a whole number above 0.', sa);
          else if (!ev.chain) err('A chapter needs a chain. Add the event to a chain or clear the chapter.', sa);
          else if (s.chapter > ev.chain.chapters) err(`Chapter ${s.chapter} is higher than the chain's ${ev.chain.chapters} chapters.`, sa);
        }
        if (en && !['planet', 'colony_founded'].includes(en.scope) && JSON.stringify(s).includes('{planet_name}')) warn('{planet_name} is only documented for events that are checked per planet.', sa);
        if (kind && kind !== 'wait' && !s.title && !s.text) warn('The step has no title or text.', sa);
        if ((kind === 'action' || kind === 'wait') && !s.next) err('Choose which step comes next.', sa);
        if (kind === 'wait' && !posInt(s.ticks)) err('Set how long to wait.', sa);
        if (kind === 'choice') {
          const cs = s.choices || [], cids = {};
          if (!cs.length) err('A decision needs at least one answer.', sa);
          const fb = cs.find(c => c.id === s.fallback);
          if (cs.length && !s.fallback) err('Mark one answer as the default (fallback).', sa);
          else if (cs.length && !fb) err(`The default answer "${s.fallback}" does not exist.`, sa);
          else if (fb && (fb.costs || []).length) err('The default answer must be free. Remove its cost or choose another.', sa);
          cs.forEach((c, i) => {
            const ca = { ...sa, choice: i };
            idOk(c.id, 'The answer id', ca); if (cids[c.id]) err(`Two answers use the id "${c.id}".`, ca); cids[c.id] = 1;
            if (!c.text) err('The answer has no text.', ca);
            if (!c.preview) warn('No preview: the player will not know what this does.', ca);
            fields(c, KNOWN.choice, 'Answer', ca);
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
    const rank = { error: 0, warn: 1, info: 2 };
    return out.sort((a, b) => rank[a.lvl] - rank[b.lvl]);
  }

  return { RES, MONTH, YEAR, ID_RE, EFFECTS, CONDS, SCOPES, KINDS, KNOWN, STEP_BY_KIND, has, isObj, clone, uid, slug, unique, withCode, prefixed, codedPrefix, hasCode, planUniqueIds, planPlainIds, applyUniqueIds, parseLoose, checkShape,
    visitNext, nextsOf, reachable, renameStep, walkTrigger, eachEffect, allFlags, chapterOf, chaptersOf, evTitle, time, fxShort, describeChoice, tally, routes, canStart, incoming, follows, flagsOf, outcomes, needs, answersOf, linksInto, linksFrom, link, unlink,
    ordered, cleanEvent, testVersion, pretty, modFiles, zip, unzip, validate };
})();
