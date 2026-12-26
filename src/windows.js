  /* ================= the windows of the game, as sketches =================
     tools/sketch-windows.js makes them: sizes, places, styles and the names of parts. The words in them are made from those names. */
  let sketches = {}, sketchFor = '', sketchReady = false;
  const sketchLoad = (async () => {
    try {
      const raw = C.b64bytes($('#windows').textContent.trim()), o = JSON.parse(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text());
      sketches = Parts.sketchBook.all = o.windows; sketchFor = o.version;
    } catch { /* an old browser: the windows can still be opened from the game folder */ }
    sketchReady = true;
  })();
  const winWords = new Set(), CASE = { Lan: 'LAN', Ui: 'UI', Hud: 'HUD', Fps: 'FPS' };
  const humanName = w => { const l = w.replace(/([a-z])([A-Z])/g, '$1 $2').split(' ').map((s, i) => CASE[s] || (i ? s.toLowerCase() : s)); return l.join(' '); };
  /* The words for a part come from its name: fleet_return_home becomes RETURN HOME. */
  function partWords(o, w, common) {
    const n = o.n || '', digit = /_(\d+)(?:_[a-z]+)?$/.exec(n);
    if (o.x === 3) return /percent|pct/.test(n) ? '50%' : '12'; if (o.x === 4) return /close/.test(n) ? '✕' : /prev|back|left/.test(n) ? '‹' : /slash|sep/.test(n) ? '/' : '›';
    if (o.x === 5) return '--'; if (o.x === 6) return '+'; if (o.x === 7) return '−'; if (/context/.test(n) && /guide|help/.test(n)) return '? HELP';
    const own = w.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(' '), up = t => o.x === 2 ? t.toUpperCase() : t[0].toUpperCase() + t.slice(1);
    if (/^(Title|Headline|Display|Heading|HeadingLight)$/.test(o.role || '') && /title$/.test(n) && n.split('_').length < 4) return up(humanName(w));
    const all = String(n || o.role || 'text').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[_\s]+/).filter(s => s && !/^\d+$/.test(s)); if (/_code$/.test(n) && all.length > 1 && o.x === 2) return all[all.length - 2].slice(0, 3).toUpperCase();
    let l = all.filter((s, i) => !(i === 0 && all.length > 1 && common.has(s))).filter(s => !/^(btn|button|label|text|title|caption|name|value|strip|heading|code)$/.test(s) && !own.some(q => q.startsWith(s) || s.startsWith(q)));
    if (!l.length) l = [all.findLast(s => !own.includes(s)) || own[0]];
    // What only says where the text is, as in “columns price”, is no part of the word.
    const col = all.findIndex(s => /^(columns?|group)$/.test(s)); if (col >= 0 && col < all.length - 1) l = all.slice(col + 1).filter((s, i) => !i || s !== 'text'); else if (l.length > 1) l = l.filter((s, i) => i === l.length - 1 || !/^(columns|header|group|treaty|portrait|assessment)$/.test(s)); if (l.length === 1 && l[0] === 'no') l = ['no.'];
    const last = l[l.length - 1]; return up(l.slice(-2).join(' ') + (digit && /^(tab|field|order|card|slot|side|resource|option|step|stage)$/.test(last) ? ' ' + (Number(digit[1]) + 1) : ''));
  }
  const sayWords = (root, w) => {
    const all = [], count = {}; Parts.eachEl(root, o => { if (typeof o.x === 'number') { all.push(o); const s = String(o.n || '').split('_')[0].toLowerCase(); count[s] = (count[s] || 0) + 1; } });
    const common = new Set(Object.keys(count).filter(s => all.length > 5 && count[s] > all.length * .2)); all.forEach(o => { o.x = partWords(o, w, common); });
  };
  /* A window by its name: from the file you opened, or else the sketch. */
  function winOf(w) {
    if (has(P?.wins || {}, w)) return P.wins[w]; if (!has(sketches, w)) return null;
    if (!winWords.has(w)) { sayWords(sketches[w], w); winWords.add(w); } return sketches[w];
  }
  const winKnown = w => has(P?.wins || {}, w) || has(sketches, w);
  const WIN_GROUPS = [
    ['Menus and settings', /^(About|LoadGame|Mods|Multiplayer|NewGame|Settings|InGameSettings|EmpireCreator|CampaignLoading|LanHosting|PauseMenu|ProblemReport|Steam|CommandGuide$|BootStatus|Victory$|GamePlayers|MainMenu)/],
    ['Bars and map', /^(ResourceBar|NavigationBar|SpeedControls|ShortcutStrip|Outliner$|Map|Galaxy|ClaimMap|Sector|SystemOverview|SystemWorldLabel|Tutorial|ContextOrders|HoverPopup$|PlanetHoverPopup|Information|WorldInd|Autosave|TransmissionHud|WarExhaustionHud|WarOccupation|GameChat|ChatBox|DragSel|OperationMapLabel|MinefieldMarker|StoryMarker)/],
    ['Empire, research and events', /^(EmpireGovernment|Election|Research|Situation|Story)/],
    ['Planets and stations', /^(Planet(?!ary)|Colony|Biosecurity|GroundInvasion|Megastructure|Station|DefenseStation)/],
    ['Fleets and ships', /^(Fleet|Ship|Unit|Operations|Tactical|Minefield|Logistics|ExpansionPlanner|PlanetaryGun)/],
    ['Trade', /^(Commerce|Market|GalacticMarket|DomesticMarket|AssetTrade|InternalCommerce|Trade)/],
    ['Diplomacy and war', /^(Contacts|Diplom|Embassy|Espionage|Federation|War|Peace|Subject|Observer|EmpireComms|CampaignComms|Transmission|Institution|Coalition|Negotiation)/],
    ['For developers', /^Developer/],
  ], WIN_PIECES = 'Rows, cards and other pieces', WIN_MINE = 'Opened by you';
  const partCount = o => 1 + (o.c || []).reduce((n, k) => n + partCount(k), 0), winSizes = {};
  /* A piece is drawn many times inside a window, such as a row of a list. */
  const isPiece = w => { const o = sketches[w]; if (!o || o.f) return false; const [a] = o.w || [0], [b, bv] = o.h || [0]; return !(a === 2 && b === 2) && !(b === 3 && bv > 300) && !(a === 1 && b === 1 && (winSizes[w] = winSizes[w] || partCount(o)) > 50); };
  let winList = null;
  function winGroups() {
    const out = Object.fromEntries([...WIN_GROUPS.map(g => g[0]), WIN_PIECES].map(k => [k, []])), own = Object.keys(P.wins || {}).filter(w => !has(sketches, w));
    if (!winList && sketchReady) winList = Object.keys(sketches).map(w => [w, isPiece(w) ? WIN_PIECES : (WIN_GROUPS.find(g => g[1].test(w)) || WIN_GROUPS[1])[0]]).sort((a, b) => humanName(a[0]).localeCompare(humanName(b[0])));
    (winList || []).forEach(([w, g]) => out[g].push(w)); if (own.length) out[WIN_MINE] = [...new Set(own)];
    return Object.entries(out).filter(([, l]) => l.length);
  }
  /* What the game puts into its lists, as far as the names tell. */
  const WIN_ROWS = [
    [/^bio_\w+_rows$/, 'BiosecurityRow'], [/^commerce_partner_rows/, 'CommercePartnerRow'], [/^commerce_shipment_rows/, 'CommerceShipmentRow'], [/^cr_contact_rows/, 'ContactRegisterRow'], [/^agreement_all_rows/, 'ContactAgreementRow'], [/^context_order_rows/, 'ContextOrderAction'], [/^comms_list/, 'CommsRow'], [/^selection_(list|rows)/, 'SelectionDetailRow'], [/^dev_profile_rows/, 'DeveloperProfileRow'],
    [/^neg_inbox_list/, 'NegotiationRecordRow'], [/^expansion_table_rows/, 'ExpansionPlannerRow'], [/^fedproject_terms/, 'FederationProjectTerm'], [/^fedproject_members/, 'FederationProjectMember'], [/^combat_ship_rows/, 'FleetCombatShip'], [/^fm_card_rows/, 'FleetManagementRow'], [/^fm_ship_rows/, 'FleetCompositionRow'], [/^fm_design_rows/, 'FleetDesignRow'], [/^fm_place_rows/, 'FleetPlaceRow'],
    [/^cr_refit_group/, 'FleetRefitGroup'], [/^cr_refit_yard/, 'FleetRefitYard'], [/^market_book/, 'MarketBookRow'], [/^market_order_entry/, 'MarketOrderRow'], [/^market_history/, 'MarketHistoryRow'], [/^market_member/, 'MarketMemberRow'], [/^market_candidate/, 'MarketCandidateRow'], [/^game_players_rows/, 'GamePlayerRow'], [/^rows$/, 'HoverPopupRow'], [/^msg_pref/, 'MessagePreferenceRow'], [/^load_tree/, 'SaveTreeRow'],
    [/^logistics_roster/, 'LogisticsFreighterRow'], [/^mega_sys/, 'MegastructureSystemRow'], [/^mega_sec/, 'MegastructureSectionRow'], [/^mods_rows/, 'ModCatalogRow'], [/^setup_slot_rows/, 'SetupSlotRow'], [/^setup_empire_rows/, 'SetupEmpireRow'], [/^setup_name_rows/, 'SetupNameRow'], [/^setup_emblem_rows/, 'SetupEmblemRow'], [/^setup_facts_/, 'SetupFact'], [/^ops_roster/, 'OperationRosterRow'], [/^ops_rows_/, 'OperationReportRow'],
    [/^outliner_(planet|unit|station)_host/, 'OutlinerSection'], [/virtual_rows$/, 'OutlinerRow'], [/^colony_terraform/, 'PlanetTerraformOption'], [/^planet_district/, 'PlanetDistrictCard'], [/^planet_queue/, 'PlanetQueueRow'], [/^colony_options/, 'PlanetBuildingOption'], [/^colony_carriers/, 'PlanetTroopCarrierRow'], [/^gun_targets/, 'PlanetaryGunTargetRow'], [/^research_cards_/, 'ResearchCard'], [/^research_known_/, 'ResearchKnownRow'],
    [/^sd_saved/, 'ShipSavedDesignRow'], [/^(sd_part|ship_parts)_rows/, 'ShipPartRow'], [/^ship_stat_popup/, 'ShipStatLine'], [/^situation_list/, 'SituationListRow'], [/^situation_options/, 'SituationResponse'], [/^situation_journal/, 'SituationFinding'], [/^station_production/, 'StationProductionRow'], [/^steam_browser_row/, 'SteamLobbyRow'], [/^story_window_answers/, 'StoryAnswer'], [/^bilateral_list/, 'TradeItem'],
    [/^bilateral_proposal/, 'TradeDraftLine'], [/^victory_list/, 'VictoryStanding'], [/^war_list/, 'DiplomacyWarRow'], [/^asset_list/, 'AssetTradeRow'], [/^agreement_list/, 'NegotiationRecordRow'], [/^commerce_agreements_list/, 'TradeAgreementLine'], [/^topbar_cells/, 'ResourceCard'], [/^topbar_capacity_cells/, 'CapacityCard'],
  ];
  const rowsIn = o => !o.c && o.n && !o.t && has(sketches, WIN_ROWS.find(r => r[0].test(o.n))?.[1] || ' ') ? WIN_ROWS.find(r => r[0].test(o.n))[1] : null;

  /* Places that hold a whole other window of the game. */
  const WIN_HOSTS = { commerce_trade_host: 'TradeComposer', commerce_delivery_host: 'CommerceDeliveriesView', commerce_policy_host: 'CommercePolicyView', policy_body: 'CommercePolicyView', commerce_internal_market_host: 'InternalCommerceView', internal_market_body: 'InternalCommerceView', market_founding_body: 'MarketCharterView', contacts_page_trade: 'TradeComposer', contacts_page_feature: 'Embassy', steam_chat_host: 'ChatBox', General: 'PlanetGeneral', 'Planet Management': 'PlanetManagement', Population: 'PlanetPopulation', Troops: 'PlanetTroops' };
  const hostIn = o => !o.c && has(WIN_HOSTS, o.n || '') && has(sketches, WIN_HOSTS[o.n]) ? WIN_HOSTS[o.n] : null;
  // Shown although the game hides it at first: a list that gets example rows, and every part of a page that would be empty.
  const startsHidden = o => !o.v && !rowsIn(o) && !(o.c || []).some(rowsIn), seen = o => (o.x ? 1 : 0) + (o.c || []).reduce((n, k) => n + (startsHidden(k) ? 0 : seen(k)), 0), winEmpty = {};
  /* Pages: big parts that take the same place, of which the game shows one at a time. */
  const pageCache = new WeakMap(), winPage = {};
  function pagesOf(w) {
    const root = winOf(w); if (!root) return []; if (pageCache.has(root)) return pageCache.get(root);
    const out = [], walk = (o, path) => {
      const big = (o.c || []).filter(k => k.n && !k.t && !k.f && (k.w || [])[0] === 1 && ((k.h || [])[0] === 1 || (!k.h && /page|view|pane|section|center/.test(k.n) && (/_page_\d+$/.test(k.n) || !/_\d+$|row/.test(k.n)))) && !/(^|_)(row|card|cand|att|camp|pol|build)_?\d*(_|$)/.test(k.n) && (partCount(k) > 5 || hostIn(k))), set = (big.some(k => !k.v) && big.filter(k => k.v).length < 2) || (big.length > 1 && big.every(hostIn)) ? big : [];
      for (const k of o.c || []) { const i = set.indexOf(k); if (i >= 0) { const at = [...path, [o, k]]; out.push({ o: k, set, up: o, at, list: set.length < 13 }); walk(k, at); } else walk(k, path); }
    }; walk(root, []); pageCache.set(root, out); return out;
  }
  /* Which of the pages in one place shows: the one you chose, else the one the game starts with, else the first. */
  function pageShown(w, o) { const g = pagesOf(w).find(g => g.o === o); if (!g) return null; const now = g.set.find(k => (winPage[w] || []).some(q => q[1] === k)) || g.set.find(k => k.v) || g.set[0]; return now === o; }
  function pagePicker(w) {
    // Of a long row of the same, such as the articles of the guide, one is enough.
    const l = pagesOf(w).filter(g => g.list && g.at.every(([, k]) => { const q = pagesOf(w).find(q => q.o === k); return q.list || pageShown(w, k); })); if (l.length < 2) return null;
    const chosen = (winPage[w] || []).at(-1)?.[1], now = Math.max(0, chosen ? l.findIndex(g => g.o === chosen) : l.findIndex(g => pageShown(w, g.o)));
    const own = w.toLowerCase(), name = o => { const s = o.n.toLowerCase().split('_').filter(q => !/^(page|view|body|panel|content|tab|scroll|\d+)$/.test(q)); return (s.length > 1 && (own.includes(s[0]) || s[0].length < 5) ? s.slice(1) : s).join(' '); }, twice = g => !name(g.o) || g.set.filter(k => name(k) === name(g.o)).length > 1, title = g => twice(g) ? `page ${g.set.indexOf(g.o) + 1}` : name(g.o);
    return h('label.row.nw.pagepick', null, h('span', null, 'Page'), pick(String(now), l.map((g, i) => [String(i), '\u00a0'.repeat((g.at.length - 1) * 3) + title(g).replace(/^./, c => c.toUpperCase())]), v => { winPage[w] = l[Number(v)].at; lookPick = null; render(); }, 'look.page', 'Page of the window'));
  }
  const isEmpty = w => winEmpty[w] ??= !pagesOf(w).length && seen(winOf(w)) < 3;

  /* ---- the tab with all windows ---- */
  let winFind = '', winOpen = new Set(['Fleets and ships']), winLast = 'FleetManagement';
  const winChanges = (d, w) => Object.keys(d.win?.[w] || {}).length;
  function goWin(w) { tab = 'edit'; lookAt = 'w:' + w; winLast = w; lookTab = 'win'; lookPick = null; if (!lookOn) lookOn = true; render(); }
  function stepWin(by) { const l = winGroups().flatMap(g => g[1]), i = l.indexOf(lookAt.slice(2)); goWin(l[(i + by + l.length) % l.length]); }
  const dropWin = (d, w, n) => { if (n) { delete d.win[w][n]; if (!Object.keys(d.win[w]).length) delete d.win[w]; } else delete d.win[w]; if (!Object.keys(d.win).length) delete d.win; };
  const winHits = (l, q) => l.filter(w => (humanName(w) + ' ' + w).toLowerCase().includes(q));
  /* The window in the preview: type to search, or open the list. The arrow keys, Enter and Escape work as in every list. */
  function winPicker(W, changed) {
    let list = null, at = -1; const name = W ? humanName(W) : '', opts = () => [...list.querySelectorAll('.wopt')];
    // Moves only the list, not the page around it.
    const show = (o, mid) => { const a = list.getBoundingClientRect(), r = o.getBoundingClientRect(); if (mid) list.scrollTop += r.top - a.top - (a.height - r.height) / 2; else if (r.top < a.top + 4) list.scrollTop += r.top - a.top - 4; else if (r.bottom > a.bottom - 4) list.scrollTop += r.bottom - a.bottom + 4; };
    const mark = n => { const l = opts(); if (!l.length) { at = -1; return box.removeAttribute('aria-activedescendant'); } l[at]?.classList.remove('at'); at = (n + l.length) % l.length; l[at].classList.add('at'); box.setAttribute('aria-activedescendant', l[at].id); show(l[at]); };
    const fill = q => {
      let i = 0; const groups = [...(changed.length ? [['Changed in this mod', changed]] : []), ...winGroups()], opt = w => h('div.wopt', { id: 'wopt' + i++, role: 'option', 'data-w': w, 'aria-selected': String(w === W), onclick: () => goWin(w) }, humanName(w));
      const found = q ? [...new Set(groups.flatMap(([g, l]) => g.toLowerCase().includes(q) ? l : winHits(l, q)))].sort((a, b) => humanName(b).toLowerCase().startsWith(q) - humanName(a).toLowerCase().startsWith(q)) : null;
      list.replaceChildren(...(found ? (found.length ? found.map(opt) : [h('div.hint', { role: 'option', 'aria-disabled': 'true', 'aria-selected': 'false', style: 'margin:8px 10px' }, 'No window with that name.')]) : groups.map(([g, l], n) => h('div', { role: 'group', 'aria-labelledby': 'wgrp' + n }, h('b', { id: 'wgrp' + n }, g), l.map(opt)))));
      at = -1; list.scrollTop = 0; if (q) mark(0); else { const n = opts().findLastIndex(o => o.dataset.w === W); if (n >= 0) { mark(n); show(opts()[n], true); } }
    };
    const open = () => { if (list) return; list = h('div', { id: 'winlist', role: 'listbox', 'aria-label': 'Windows of the game', onpointerdown: e => { if (e.target !== list) e.preventDefault(); }, onmousedown: e => e.preventDefault() }); combo.append(list); box.setAttribute('aria-expanded', 'true'); box.select(); list.style.maxHeight = Math.max(180, Math.min(420, innerHeight - box.getBoundingClientRect().bottom - 16)) + 'px'; fill(''); };
    const close = () => { if (!list) return; list.remove(); list = null; box.value = name; box.setAttribute('aria-expanded', 'false'); box.removeAttribute('aria-activedescendant'); };
    const box = h('input', { type: 'text', 'data-k': 'look.wins', 'data-now': W || '', role: 'combobox', 'aria-label': 'Window of the game', 'aria-expanded': 'false', 'aria-controls': 'winlist', 'aria-autocomplete': 'list', autocomplete: 'off', spellcheck: 'false', class: W ? 'on' : '', disabled: !sketchReady && !Object.keys(P.wins || {}).length, placeholder: sketchReady ? 'Find a window of the game…' : 'Loading the windows…', value: name,
      onclick: open, onblur: close, oninput: e => { open(); fill(e.target.value.trim().toLowerCase()); },
      onkeydown: e => { const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (step) { e.preventDefault(); if (list) mark(at < 0 && step < 0 ? -1 : at + step); else open(); } else if (e.key === 'Enter') { e.preventDefault(); if (!list) open(); else if (at >= 0) goWin(opts()[at].dataset.w); } else if (e.key === 'Escape' && list) { e.preventDefault(); e.stopPropagation(); close(); } } });
    const combo = h('div.combo', null, box); return combo;
  }
  function winTab(d) {
    const now = lookAt.startsWith('w:') ? lookAt.slice(2) : null, q = winFind.trim().toLowerCase(), changed = Object.keys(d.win || {}), groups = [...(changed.length ? [['Changed in this mod', changed]] : []), ...winGroups()], hits = q ? winHits([...new Set(groups.flatMap(g => g[1]))], q) : null;
    const row = w => { const n = winChanges(d, w); return h('button.winrow', { 'data-k': 'p.win.' + w, class: w === now ? 'on' : '', 'aria-current': w === now ? 'true' : null, onclick: () => goWin(w) }, h('span.grow', null, humanName(w)), has(P.wins || {}, w) ? h('small', null, 'your file') : null, n ? h('small.n', null, `${n} change${n === 1 ? '' : 's'}`) : null); };
    const mine = now && d.win?.[now];
    return [h('h2.sec', null, 'Windows of the game'), h('p.hint', { style: 'margin:0 0 8px' }, 'Choose a window, then click a part of it to hide, move, resize or color it. To change something everywhere, use Styles or Buttons.'),
      mine ? h('div.group', null, h('div.line', null, h('b.grow', null, 'Changed in ', humanName(now)), h('button', { 'data-k': 'p.winreset', onclick: () => { edit(() => dropWin(d, now)); lookPick = null; } }, 'Undo all')), Object.entries(mine).map(([n, m]) => h('div.line', null, h('button.link.grow', { style: 'text-align:left;overflow-wrap:anywhere;white-space:normal', onclick: () => { lookPick = n; render(); } }, n), h('span.hint', { style: 'margin:0' }, m.Remove ? 'hidden' : ''), del('Back to how the game has ' + n, () => dropWin(d, now, n))))) : null,
      h('input', { type: 'search', 'data-k': 'p.winfind', placeholder: 'Find a window, such as market', 'aria-label': 'Find a window', spellcheck: 'false', value: winFind, style: 'margin:10px 0', oninput: e => { winFind = e.target.value; render(); } }),
      !sketchReady ? h('p.hint', null, 'Loading the windows…') : hits ? (hits.length ? h('div.winlist', null, hits.map(row)) : h('p.hint', null, 'No window with that name.')) : groups.map(([g, l]) => h('details.wins', { open: winOpen.has(g) ? '' : null, ontoggle: e => { if (e.target.open === winOpen.has(g)) return; e.target.open ? winOpen.add(g) : winOpen.delete(g); render(); } }, h('summary', { 'data-k': 'p.wing.' + g }, g, h('small', null, ` ${l.length}`)), winOpen.has(g) ? h('div.winlist', null, l.map(row)) : null)),
      more('Use the real files of the game', !!Object.keys(P.wins || {}).length, h('p.hint', { style: 'margin:0 0 8px' }, `The sketches are from ORION ${sketchFor || ''} and have made-up words. Open a file from the game folder, under UI, then Prefabs, to see its own texts, or after an update of the game. You can choose many at once. The files do not go into your mod.`),
        Object.keys(P.wins || {}).map(w => h('div.line', null, h('span.grow', null, humanName(w)), del(`Close the file of ${humanName(w)}. Your changes stay.`, () => { const { [w]: _, ...rest } = P.wins; P.wins = rest; }))),
        h('button', { 'data-k': 'p.openwin', onclick: openWindow }, 'Open files of the game…'))];
  }
  sketchLoad.then(() => { if (P && sel.view === 'part' && curPart()?.kind === 'interface') render(); });
