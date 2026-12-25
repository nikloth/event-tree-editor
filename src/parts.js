/* The parts of a mod next to its events: empires, technologies, crises and the interface.
   Every name here comes from the official modding guides for ORION 0.3.5. A part holds the file as the game reads it. */
const Parts = (() => {
  const C = Core, { has, isObj, clone } = C, int = Number.isInteger;
  const words = s => s.split(',').map(x => x.trim());
  const COLORS = words('red, purple, green, cyan, gold, orange, hot pink, deep blue, teal, lime, silver, maroon, amber, deep purple, orange-red, spring green, neon blue, brown, coral, indigo, chartreuse, dark teal, crimson, lavender, near-black, powder blue, rose, forest, sand, ice, plum, cobalt, mint, ochre, orchid, vermilion, sea blue, olive, blush, sky blue, moss, wine, turquoise, copper, periwinkle, lemon, magenta, slate, emerald, ivory');
  const SHIPSETS = { Shipset_2: 'Aether', Shipset_3: 'Forge', Shipset_4: 'Nexus', Shipset_5: 'Crucible', Shipset_6: 'Meridian', Shipset_7: 'Vanguard', Shipset_9: 'Bulwark', Shipset_10: 'Lumen' };
  // The file and the screen use different names. Two in a row are opposites.
  const ETHICS = { Xenophile: 'Cosmopolitan', Xenophobe: 'Nativist', Militarist: 'Martial', Pacifist: 'Conciliatory', Spiritualist: 'Devout', Materialist: 'Empirical', Authoritarian: 'Hierarchic', Egalitarian: 'Communal', Industrialist: 'Industrialist', Ecologist: 'Ecologist', Expansionist: 'Expansionist', Isolationist: 'Isolationist' };
  const opposite = id => { const l = Object.keys(ETHICS), i = l.indexOf(id); return i < 0 ? null : l[i ^ 1]; };
  /* Government: needs one of these ethics, and none of those. */
  const GOVERNMENTS = { Imperialism: [['Expansionist', 'Authoritarian', 'Militarist'], ['Egalitarian', 'Isolationist']], Corporatocracy: [['Industrialist', 'Authoritarian'], ['Egalitarian', 'Ecologist']], Democracy: [[], ['Authoritarian']], 'Military Dictatorship': [['Militarist', 'Authoritarian'], ['Pacifist', 'Egalitarian']], Technocracy: [['Materialist'], ['Spiritualist']], Theocracy: [['Spiritualist'], ['Materialist']], Capitalism: [['Industrialist', 'Xenophile', 'Expansionist'], ['Xenophobe', 'Isolationist']], Bureaucracy: [[], ['Expansionist']], Anarchy: [[], ['Authoritarian', 'Militarist']] };
  const governmentFits = (g, ethics) => { const r = GOVERNMENTS[g], ids = (ethics || []).map(e => e.Id); return !r || ((!r[0].length || r[0].some(x => ids.includes(x))) && !r[1].some(x => ids.includes(x))); };
  const RULERS = { Warlord: '+2% alloys, 2 more warships', Diplomat: '+15% influence', Builder: '+2% energy, +3% minerals', Scholar: '+5% science', Zealot: '+4% stability, +1% approval', Reformer: '+2% approval', Tyrant: '+6% stability, −6% approval', Beloved: '+8% approval', Frail: 'lives 15 years less', 'Long-lived': '+2% stability, lives 20 years longer', Paranoid: '−10% influence, +3% stability', Visionary: '+3% energy, +3% science' };
  const FAITHS = words('The Parallax Choir, The Panspermia Communion, The Telemetry Priesthood, The Oracle of the Latency, The First-Draft Heresy, The First-Light Witnesses, The Null-Signal Order');
  const ORIGINS = { Native: 'They rose on their own world', LostColony: 'Settlers whose old home is forgotten', SeededBiogenesis: 'Someone planted life there' };
  const PLANETS = { temperate: 'Temperate', ocean: 'Ocean', desert: 'Desert', glacial: 'Glacial', toxic: 'Toxic', jungle: 'Jungle' }, HOME_PLANETS = { ...PLANETS, molten: 'Molten', gas_giant: 'Gas giant', barren: 'Barren' };
  const STARS = { 0: 'Red', 1: 'Blue', 2: 'White', 3: 'Yellow', 4: 'Orange' };
  const SHIPS = { science_ship: 'Science ship', constructor: 'Constructor', corvette: 'Corvette', colony_ship: 'Colony ship' };
  /* Numbers no base empire uses, each with the picture the game looks for. */
  const FACTION_IDS = { 32336: '38', 34146: '43', 41902: '42', 44890: '09', 47488: '04', 51711: '11', 56459: '10', 59767: '51', 61324: '69', 72091: '68', 78535: '73', 79294: '57', 79374: '05', 82359: '75', 86563: '49', 94218: '74', 96989: '16', 98045: '60' };
  const START_TECHS = words('diplomatic_corps, laser_i, zero_g_combat_vessels, bulk_freighters, ion_drive, ftl_drive, food_processor_i, railgun, mass_driver, ceramic_armor_plating, corvette, deflector_shields, fusion_reactor');
  const TECHS = [...START_TECHS, 'heavy_railgun'];
  const STRENGTHS = { BuildingHealthMultiplier: 'Station health', BuildingCostMultiplier: 'Station price', BuildingOutputMultiplier: 'All income and research', UnitHealthMultiplier: 'Ship health', UnitCostMultiplier: 'Ship price', UnitStatMultiplier: 'Ship health, shields, armor and weapons' };
  const FOCUS = { AiMilitaryFocus: 'Military', AiExpansionFocus: 'Expansion', AiTechFocus: 'Research', AiEconomyFocus: 'Economy', AiDiplomacyFocus: 'Diplomacy' };
  const AI_MORE = { AiTreachery: ['Breaks its word', 1000], AiRiskTolerance: ['Takes risks', 1000], AiTradeAppetite: ['Likes to trade', 1000], AiPersonalityJitter: ['Differs per campaign', 300] };
  /* Codes of a ruler trait. true: 10 is 1%. */
  const EFFECT_CODES = { E: ['Energy', true], M: ['Minerals', true], A: ['Alloys', true], S: ['Science', true], F: ['Food', true], Stab: ['Stability', true], Appr: ['Approval', true], Hap: ['Happiness', true], InfP: ['Influence', true], Grow: ['Population growth', true], ShipS: ['Ship build speed', true], Cap: ['Warship limit, in ships', false], Adm: ['Administrative capacity, in points', false] };
  const AI_CODES = { Mil: 'Military', Exp: 'Expansion', Tech: 'Research', Eco: 'Economy', Dip: 'Diplomacy', Trade: 'Trade', Tre: 'Treachery', Risk: 'Risk', Hos: 'Hostility', Opn: 'Openness', Ord: 'Order', Cau: 'Caution' };
  const GOVERNOR = { EnergyMult: ['Energy in the sector', true], MineralsMult: ['Minerals in the sector', true], AlloyMult: ['Alloys in the sector', true], ScienceMult: ['Science in the sector', true], BuildSpeed: ['Ship build speed in the sector', true], CrimeFlat: ['Crime in the sector', true], StabilityFlat: ['Stability of the empire', true], ApprovalFlat: ['Approval of the empire', true], InfluencePerMonth: ['Influence each month', false], AdministrativeCapacity: ['Administrative capacity, in points', false], LifespanMonths: ['Life, in months', false] };
  const BRANCHES = { Physics: words('Civilian Support, Defense, Doctrine, Economy, High-Energy Physics, Information Science, Materials, Population, Propulsion, Research, Shields'), Society: words('Biology, Civilian Support, Colonization, Doctrine, Ecology, Economy, Expansion, Governance, Industry, Noetics, Population, Research, Society'), Engineering: words('Civilian Support, Construction, Fleet Command, Hulls & Yards, Industry, Information Science, Materials, Propulsion, Ships, Weapons') };
  const TIERS = { 1: [2000, 70], 2: [8000, 42], 3: [18000, 29], 4: [30000, 20], 5: [64000, 13] };
  const BONUSES = { EnergyIncome: ['Energy income', true, 100], MineralsIncome: ['Minerals income', true, 100], AlloyIncome: ['Alloy income', true, 100], ScienceIncome: ['Science income', true, 100], FoodOutput: ['Food income', true, 100], InfluenceRate: ['Influence income', true, 150], ResearchSpeed: ['Research speed', true, 150], PopGrowth: ['Population growth', true, 100], BuildSpeed: ['Build speed', true, 60], Weapon: ['Weapons of every ship', true, 80], Shield: ['Shields of every ship', true, 80], Armor: ['Armor of every ship', true, 80], FleetCapacity: ['More warships, in points', false, 3], EmpireHappiness: ['Happiness, in points (10 is 3%)', false, 8], Crime: ['Crime, in points (below 0 is less)', false, -19] };
  /* These are lines of their own in the file, not bonuses in the list. */
  const TECH_MORE = { AdministrativeCapacity: ['Administrative capacity, in points', false], FleetCapacityBonus: ['Higher limit for each fleet', false], SurveySpeed: ['Faster surveys', true], OutpostDiscount: ['Cheaper outposts', true], ColonyShipDiscount: ['Cheaper colony ships', true], PlanetBuildingDiscount: ['Cheaper planet buildings', true], TerraformDiscount: ['Cheaper terraforming', true], TerraformTimeDiscount: ['Faster terraforming', true] };
  const RARE = { DarkMatter: 'Dark matter', O1: 'O1', Xenon: 'Xenon', Plutonium239: 'Plutonium-239' }, MEGA = { DysonSwarm: 'Dyson swarm', DysonSphere: 'Dyson sphere', RingWorld: 'Ring world', ScienceNexus: 'Science nexus', MatterDecompressor: 'Matter decompressor' };
  const WEAPONS = { Kinetic: 'Kinetic, strong against armor', Energy: 'Energy, strong against shields', Missile: 'Missile, strong against the hull' }, SIZES = { Small: 'Small, fits every warship', Medium: 'Medium, needs a Destroyer', Large: 'Large, needs a Battleship' };
  const FREE_BUILDINGS = [7, 16, 17, 25, 26, 27], BUILDING_MAKES = { EnergyIncome: 'Energy', Food: 'Food' };
  const TIER_LISTS = { TierJobs: 'Jobs', TierEffectValues: 'Makes each month', TierCostMinerals: 'Price in Minerals', TierCostEnergy: 'Price in Energy', TierCostAlloy: 'Price in Alloy', TierUpkeepMinerals: 'Minerals each month', TierUpkeepEnergy: 'Energy each month' };
  /* late: comes late in the game, 60 months of warning. invader: needs an enemy empire. */
  const BEHAVIORS = {
    ConvertedSignal: { name: 'Converted Signal', invader: 1, borrow: 1, about: 'Invasion. Beaten by closing all sites and destroying every armed ship.' },
    RogueFoundries: { name: 'Rogue Foundries', invader: 1, about: 'Invasion. Beaten by closing all sites and destroying every armed ship.' },
    GlassPlague: { name: 'Glass Plague', about: 'Spreads from system to system. Colonies there lose people. Beaten by research and engineering.' },
    HyperlaneResonance: { name: 'Hyperlane Resonance', sites: 1, about: 'Spreads. Jumps out of its systems take longer. Ends by itself after 12 years. Beaten by research and closing all sites.' },
    DevourerMigration: { name: 'Devourer Migration', late: 1, invader: 1, borrow: 1, about: 'Invasion. Colonies it holds for two years lose people. Beaten like every invasion.' },
    DimensionalFracture: { name: 'Dimensional Fracture', late: 1, invader: 1, about: 'Invasion through a portal. Colonies it holds for 18 months lose a quarter of their people.' },
    Dimming: { name: 'Dimming', late: 1, sites: 1, about: 'Spreads. Empires in its reach lose energy and food income. Beaten by research and closing all sites.' },
    CustodianUltimatum: { name: 'Custodian Ultimatum', late: 1, invader: 1, about: 'Invasion of the empires that do not give in. Beaten like an invasion, or when everyone gives in.' },
  };
  const INVADERS = { the_converted: 'The Converted (from the game)', the_devourers: 'The Devourers (from the game)' };
  const LIMITS = { BaseWork: [60, 600, 'Research and engineering needed'], SiteCount: [1, 9, 'Places where it starts'], HoldMonths: [1, 24, 'Months the solution must last'], SpreadInterval: [3, 12, 'Months until it spreads further'], WaveInterval: [6, 36, 'Months between waves'], Weight: [50, 150, 'How often it is drawn (100 is normal)'] };
  const MENU = { button_continue: 'Continue', button_new_game: 'New campaign', button_load: 'Load', button_multiplayer: 'Multiplayer', button_mods: 'Mods', button_settings: 'Settings', button_game_guide: 'Game guide', button_about: 'About', main_menu_discord: 'Discord line' };
  const HIDEABLE = ['button_multiplayer', 'button_game_guide', 'button_about', 'main_menu_discord'];
  const CORNERS = { 0: 'Top left', 1: 'Top', 2: 'Top right', 3: 'Left', 4: 'Middle', 5: 'Right', 6: 'Bottom left', 7: 'Bottom', 8: 'Bottom right' };

  const KINDS = {
    empire: { label: 'Empire', group: 'Empires', dir: 'Definitions/Factions', title: 'FactionName', about: 'A people to play or to meet, with a ruler, beliefs and a home world.' },
    ruler: { label: 'Ruler trait', group: 'Empires', dir: 'Definitions/Politics/RulerTraits', title: 'Name', about: 'What a ruler is good or bad at. Works for the whole empire.' },
    governor: { label: 'Governor trait', group: 'Empires', dir: 'Definitions/Traits', title: 'Name', about: 'Works while that person governs a sector. Every empire can get it.' },
    building: { label: 'Planet building', group: 'Empires', dir: 'Definitions/PlanetBuildings', title: 'Name', about: 'For every empire, or only for yours.' },
    tech: { label: 'Technology', group: 'Technologies', dir: 'Definitions/Techs', title: 'TechName', about: 'A bonus, a ship part or something new to build.' },
    crisis: { label: 'Crisis', group: 'Crises', dir: 'Definitions/CrisisScenarios', title: 'Name', about: 'A threat for the whole galaxy, with a story of its own.' },
    invader: { label: 'Invader', group: 'Crises', dir: 'Definitions/Crisis', title: 'FactionName', about: 'The enemy empire of a crisis. Nobody can play it.' },
    interface: { label: 'Interface', group: 'Interface', dir: 'UI', title: 'name', single: 1, about: 'The color of the game, the main menu and a note on the map.' },
  };
  const list = p => p.parts || [], of = (p, kind) => list(p).filter(x => x.kind === kind);
  const title = x => x.data[KINDS[x.kind].title] || KINDS[x.kind].label;
  const fileName = x => C.slug(String(x.data.Key || 'part').replace(/\./g, '_'), 'part');
  const find = (p, kind, key) => of(p, kind).find(x => x.data.Key === key);
  const random = l => l[Math.floor(Math.random() * l.length)];

  function make(p, kind, name) {
    const base = p.prefix + '.' + C.slug(name, kind), Key = C.unique(base, list(p).map(x => x.data.Key).filter(Boolean)), used = list(p).map(x => x.data.FactionId);
    const data = {
      empire: () => { const ids = Object.keys(FACTION_IDS).map(Number).filter(i => !used.includes(i)); return { Key, FactionId: random(ids.length ? ids : Object.keys(FACTION_IDS).map(Number)), FactionName: name, Description: '', Color: 'teal', ShipSet: 'Shipset_6', ShipPrefix: name.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'NEW', LeaderName: '',
        Ethics: ['Xenophile', 'Pacifist', 'Egalitarian'].map(Id => ({ Id, Level: 'Held' })), Government: 'Democracy', RulerTrait: 'Diplomat', Origin: 'Native', PreferredPlanetType: 'temperate', StartingPops: 16, StartingHappiness: 800, StartingEnergy: 2500, StartingMinerals: 2500, StartingAlloys: 2500, StartingFood: 2500, StartingScience: 0,
        StarterUnits: [['science_ship', 2], ['constructor', 1], ['corvette', 2]].map(([TypeId, Count]) => ({ TypeId, Count })), ConstructorUnitTypeId: 'constructor', ResearchUnitTypeId: 'science_ship', ColonyUnitTypeId: 'colony_ship', StartingBuildings: ['outpost'], MineBuildingTypeId: 'mine', StartingTechs: [...START_TECHS], Aggressiveness: 300, Curiosity: 300, Greed: 300 }; },
      ruler: () => ({ Key, Name: name, Effects: 'Appr+20', Ai: 'Dip+40', Blurb: '' }),
      governor: () => ({ Key, Name: name, Polarity: 'Positive', EnergyMult: 100 }),
      building: () => { const taken = of(p, 'building').map(x => x.data.BuildingIndex); return { Key, BuildingIndex: FREE_BUILDINGS.slice().reverse().find(i => !taken.includes(i)) ?? 27, Name: name.toUpperCase(), Description: '', StartUnlocked: true, FactionId: -1, EffectType: 'EnergyIncome', MaxPerPlanet: 1, TierJobs: [1, 2, 3], BuildTicks: 40, TierCostMinerals: [200, 300, 400], TierCostEnergy: [100, 200, 300], TierCostAlloy: [0, 0, 0], TierEffectValues: [8, 16, 24], TierUpkeepMinerals: [4, 8, 12] }; },
      tech: () => ({ Key, TechName: name, Description: '', Category: 'Physics', Branch: 'Economy', Tier: 1, Weight: 70, ResearchCost: 2000, ModifierTypes: ['EnergyIncome'], ModifierValues: [100] }),
      crisis: () => ({ Key, Name: name, Behavior: 'GlassPlague', WarningMonths: 36, BaseWork: 150, SiteCount: 4, WaveInterval: 24, HoldMonths: 6, SpreadInterval: 4, Weight: 100, Variants: [''] }),
      invader: () => { let id; do id = 9006 + Math.floor(Math.random() * 994); while (used.includes(id)); return { Key, FactionId: id, FactionName: name, Description: '', Color: 'wine', ShipSet: 'Shipset_4', Aggressiveness: 1000, Curiosity: 100, Greed: 100, PreferredPlanetType: -1, ConstructorUnitTypeId: 'constructor', ResearchUnitTypeId: 'science_ship', ColonyUnitTypeId: 'colony_ship', MineBuildingTypeId: 'mine', FortressTypeId: 'bulwark', UnitHealthMultiplier: 1000, StartingTechs: ['zero_g_combat_vessels'] }; },
      interface: () => ({ name, accent: '', menuText: '', first: '', hide: [], badge: '', badgeCorner: 2, panel: '', panelCorner: 6 }),
    }[kind]();
    return { uid: C.uid(), kind, data };
  }
  /* The story window of a crisis: an ordinary event that the crisis starts. */
  function story(p, x) {
    const b = BEHAVIORS[x.data.Behavior] || {}, scenario = x.data.Key, title = x.data.Name;
    const c = (response, text, preview, ai_weight) => ({ id: 'response_' + response, text, preview, ai_weight, effects: [{ type: 'crisis_response', scenario, response }], next: 'cooldown' });
    const choices = [c(0, 'Fund shared research', '500 energy: +10 shared research.', 6),
      ...(b.sites ? [] : [c(1, 'Deliver engineering supplies', '300 alloys: +10 shared engineering.', 6)]),
      c(2, 'Send emergency relief', `300 food: ${b.sites ? '' : '+5 engineering, and '}your colonies are safe for twelve months.`, 6),
      ...(x.data.Behavior === 'CustodianUltimatum' ? [c(3, 'Give in', '200 alloys: the invader leaves you alone.', 3)] : []),
      c(4, 'Look at it up close', 'Once, before the warning: gain 500 energy, but the crisis gets worse.', 1),
      { id: 'wait', text: 'Wait', preview: 'No cost. The crisis goes on.', ai_weight: 1, next: 'cooldown' }];
    const id = C.unique(('galaxy_crisis_' + C.slug(String(scenario).replace(/\./g, '_'), 'crisis')).slice(0, 90), p.events.map(e => e.data.id));
    return { schema_version: 1, id, start: 'response', entry: { scope: 'manual', repeat: 'once_per_empire' }, steps: {
      response: { kind: 'choice', title, text: '{crisis_status}\n\n' + (b.invader ? 'Destroy the fortresses first: each one sends new ships every six months.' : b.sites ? 'Research a solution together, and close every site.' : 'Research and engineering must both be complete.'), fallback: 'wait', choices },
      cooldown: { kind: 'wait', ticks: 60, title, text: '{crisis_status}\n\nYou can help again next month.', next: 'response' } } };
  }
  /* Gives a part another key, also where other parts and events use it. */
  function rekey(p, x, key) {
    const old = x.data.Key; if (!old || old === key) return;
    const swap = o => { if (Array.isArray(o)) o.forEach((v, i) => { v === old ? o[i] = key : swap(v); }); else if (isObj(o)) for (const k of Object.keys(o)) o[k] === old && ['FactionId', 'ActorFaction', 'scenario', 'Key'].includes(k) ? o[k] = key : swap(o[k]); };
    list(p).forEach(y => { if (y === x || y.data.Key !== old) swap(y.data); }); p.events.forEach(e => swap(e.data));
  }

  /* ---- pictures ---- */
  const SLOTS = {
    empire: { portrait: ['Portrait of the ruler', 640, 960, 'From the waist up, on a transparent background, with the head in the top third.'], standing: ['Standing picture', 400, 1000, 'The same ruler from head to foot, on a transparent background.'], emblem: ['Emblem', 256, 256, 'White on a transparent background. The game puts the color of the empire behind it.'] },
    tech: { icon: ['Picture on the card', 256, 256, 'White lines on a transparent background. SVG or PNG.'] },
  };
  const picKey = (x, slot) => x.uid + ':' + slot, ext = url => /^data:image\/svg/.test(url) ? 'svg' : 'png';
  const picPath = (x, slot, url) => ({ portrait: () => `Resources/Leader_Portraits/${fileName(x)}.png`, standing: () => `Resources/Comms/Leaders/leader_${FACTION_IDS[x.data.FactionId]}.png`, emblem: () => `Resources/Empire_Icons/${x.data.FactionName}/emblem_outline_ui.png`, icon: () => `Resources/Tech_Icons/${fileName(x)}.${ext(url)}` })[slot]();
  const picsOf = (p, x) => Object.keys(SLOTS[x.kind] || {}).filter(s => p.pics?.[picKey(x, s)] && (s !== 'standing' || FACTION_IDS[x.data.FactionId])).map(s => [s, p.pics[picKey(x, s)]]);
  const bytes = url => Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), c => c.charCodeAt(0));

  /* ---- files ---- */
  function interfaceFiles(p, d) {
    const pre = C.slug(p.prefix, 'mod'), camel = pre.split('_').filter(Boolean).map(s => s[0].toUpperCase() + s.slice(1)).join(''), out = [], q = s => JSON.stringify(s), json = o => C.pretty(o);
    const place = (a, x, y) => ({ Floating: true, FloatAnchor: a, OffsetX: [x, 0, -x][a % 3], OffsetY: [y, 0, -y][Math.floor(a / 3)] });
    const roles = (d.menuText ? `  MenuItem:\n    Text: ${q(d.menuText)}\n` : '') + (d.badge ? `  ${camel}Badge:\n    Font: ChakraPetch-SemiBold\n    FontSize: 18\n    Text: ${q(d.menuText || d.accent || '#FFFFFF')}\n` : '');
    const style = (d.accent ? `Accent: ${q(d.accent)}\n` : '') + (roles ? 'Roles:\n' + roles : '');
    if (style) out.push([`UI/Styles/${pre}_style.claystyle`, style]);
    const menu = {}; if (d.first && !(d.hide || []).includes(d.first) && d.first !== 'button_continue') menu[d.first] = { Before: 'button_continue' };
    (d.hide || []).forEach(n => { menu[n] = { Remove: true }; });
    if (d.badge) menu.window_main_menu = { Add: [{ Name: pre + '_badge', Type: 1, Text: d.badge, StyleRole: camel + 'Badge', ...place(d.badgeCorner, 40, 60) }] };
    if (Object.keys(menu).length) out.push([`UI/Layout/${pre}_menu.json`, json({ Prefabs: { MainMenu: menu } })]);
    if (d.panel) {
      out.push([`UI/Prefabs/${camel}Panel.clayprefab`, json({ Name: camel + 'Panel', Root: { Name: pre + '_panel', Type: 0, StyleRole: 'Pane', ...place(d.panelCorner, 60, 60), WidthKind: 0, HeightKind: 0, PadLeft: 16, PadRight: 16, PadTop: 12, PadBottom: 12, Children: [{ Name: pre + '_panel_text', Type: 1, Text: d.panel, StyleRole: 'Heading', WidthKind: 0, HeightKind: 0, BgA: 0 }] } })]);
      out.push([`UI/Layout/${pre}_campaign.json`, json({ Documents: { Campaign: [camel + 'Panel'] } })]);
    }
    return out;
  }
  /* What goes in the file, with the paths of its pictures. */
  function fileData(p, x, test) {
    const d = clone(x.data); picsOf(p, x).forEach(([s, url]) => { const path = picPath(x, s, url).replace(/^Resources\//, '').replace(/\.\w+$/, ''); if (s === 'portrait') d.LeaderPortrait = path; if (s === 'icon') d.IconPath = path; });
    if (test && x.kind === 'tech' && d.Weight > 0) { d.Weight = 100000; d.ResearchCost = 50; }
    return d;
  }
  /* Where a technology comes from: this mod, the game, a mod you showed the tool, or somewhere it cannot look. */
  function techState(p, t) {
    const own = find(p, 'tech', t), other = (p.others || []).find(o => o.key === t), game = !String(t).includes('.') && Techs.find(t);
    return own ? { kind: 'own', name: title(own) } : game ? { kind: 'game', name: game.name, tier: game.tier } : other ? { kind: 'other', name: other.name, mod: other.mod } : String(t).startsWith(p.prefix + '.') ? { kind: 'gone' } : String(t).includes('.') ? { kind: 'elsewhere' } : { kind: 'unknown', near: Techs.near(t || '') };
  }
  const pathOf = (p, x) => x.kind === 'interface' ? null : `${KINDS[x.kind].dir}/${fileName(x)}.json`;
  /* [path below content, text or bytes]. The test version makes technologies cheap and lets a crisis come as soon as it can. */
  function files(p, test) {
    const out = [];
    for (const x of list(p)) {
      if (x.kind === 'interface') { out.push(...interfaceFiles(p, x.data)); continue; }
      out.push([pathOf(p, x), C.pretty(fileData(p, x, test))]); picsOf(p, x).forEach(([s, url]) => out.push([picPath(x, s, url), bytes(url)]));
    }
    if (test) of(p, 'crisis').forEach(({ data: { Key: scenario } }, i) => { const id = C.unique(`${C.slug(p.prefix, 'mod')}_crisis_test_${i + 1}`, p.events.map(e => e.data.id));
      out.push([`Definitions/Events/${id}.json`, C.pretty({ schema_version: 1, id, start: 'go', entry: { scope: 'faction', trigger: { type: 'crisis_eligible', scenario } }, steps: { go: { kind: 'end', title: 'Crisis test', effects: [{ type: 'crisis_request', scenario }] } } })]); });
    const mine = new Set(out.map(f => f[0])); Object.entries(p.extra || {}).forEach(([n, b]) => { if (!mine.has(n)) out.push([n, bytes(',' + b)]); });
    return out;
  }
  /* Which part a file is, by its folder or by what is in it. A file of the game itself has no Key and stays as it is. */
  function kindOf(path, o) {
    if (!isObj(o)) return null;
    const dir = Object.keys(KINDS).find(k => k !== 'interface' && path.includes(KINDS[k].dir + '/')); if (dir) return dir;
    if (path.includes('Definitions/')) return null;
    return has(o, 'TechName') ? 'tech' : has(o, 'BuildingIndex') ? 'building' : has(o, 'Behavior') ? 'crisis' : has(o, 'FortressTypeId') ? 'invader' : has(o, 'FactionName') ? 'empire' : has(o, 'Polarity') ? 'governor' : has(o, 'Effects') && has(o, 'Ai') ? 'ruler' : null;
  }
  /* Takes the pictures of an imported mod to the part that shows them. */
  function adoptPictures(p) {
    const take = (x, slot, path, field) => { const b = path && p.extra?.[path]; if (!b) return; p.pics = { ...p.pics, [picKey(x, slot)]: `data:image/${/\.svg$/.test(path) ? 'svg+xml' : 'png'};base64,${b}` }; const { [path]: _, ...rest } = p.extra; p.extra = rest; if (field) delete x.data[field]; };
    of(p, 'empire').forEach(x => { const d = x.data; take(x, 'portrait', d.LeaderPortrait && `Resources/${d.LeaderPortrait}.png`, 'LeaderPortrait'); take(x, 'standing', FACTION_IDS[d.FactionId] && picPath(x, 'standing')); take(x, 'emblem', picPath(x, 'emblem')); });
    of(p, 'tech').forEach(x => { const i = x.data.IconPath; if (i) { const svg = `Resources/${i}.svg`; take(x, 'icon', p.extra?.[svg] ? svg : `Resources/${i}.png`, 'IconPath'); } });
  }

  /* ---- fields the forms show ---- */
  const KNOWN = {
    empire: ['Key', 'FactionId', 'FactionName', 'Description', 'Color', 'ShipSet', 'ShipPrefix', 'LeaderName', 'Ethics', 'Government', 'RulerTrait', 'Origin', 'Faith', 'PreferredPlanetType', 'StartingPops', 'StartingHappiness', 'StartingEnergy', 'StartingMinerals', 'StartingAlloys', 'StartingFood', 'StartingScience', 'StarterUnits', 'StartingTechs', 'HomeSystem', 'Aggressiveness', 'Curiosity', 'Greed', 'ExclusiveTechIds', ...Object.keys(STRENGTHS), ...Object.keys(FOCUS), ...Object.keys(AI_MORE)],
    ruler: ['Key', 'Name', 'Effects', 'Ai', 'Blurb'], governor: ['Key', 'Name', 'Polarity', ...Object.keys(GOVERNOR)],
    building: ['Key', 'BuildingIndex', 'Name', 'Description', 'StartUnlocked', 'FactionId', 'EffectType', 'MaxPerPlanet', 'BuildTicks', ...Object.keys(TIER_LISTS)],
    tech: ['Key', 'TechName', 'Description', 'Category', 'Branch', 'Tier', 'Weight', 'ResearchCost', 'Prerequisites', 'ModifierTypes', 'ModifierValues', 'IsShipComponent', 'WeaponCategory', 'ComponentSize', 'WeaponRange', 'EntityModifiers', 'FxLike', 'UnlocksPlanetBuildings', 'UnlocksRareResources', 'UnlocksMegastructureTypes', 'GrantsTerraform', 'GrantsFederation', 'IsRepeatable', 'MaxRepeats', 'IsExclusive', ...Object.keys(TECH_MORE)],
    crisis: ['Key', 'Name', 'Behavior', 'ActorFaction', 'Story', 'WarningMonths', 'Variants', ...Object.keys(LIMITS)],
    invader: ['Key', 'FactionId', 'FactionName', 'Description', 'Color', 'ShipSet', 'Aggressiveness', 'Curiosity', 'Greed', 'UnitHealthMultiplier', 'StartingTechs'],
  };
  // Lines the game needs, that a modder should leave alone. They only show under Extra fields.
  const FIXED = { empire: ['ConstructorUnitTypeId', 'ResearchUnitTypeId', 'ColonyUnitTypeId', 'StartingBuildings', 'MineBuildingTypeId', 'LeaderPortrait', 'EmblemFactionId'], tech: ['IconPath', 'UnlocksUnitTypes', 'UnlocksBuildingTypes', 'UnlocksModules'], invader: ['PreferredPlanetType', 'ConstructorUnitTypeId', 'ResearchUnitTypeId', 'ColonyUnitTypeId', 'MineBuildingTypeId', 'FortressTypeId'], crisis: [] };
  const codes = s => String(s || '').trim().split(/\s+/).filter(Boolean).map(x => { const m = /^([A-Za-z]+)([+-]\d+)$/.exec(x); return m ? [m[1], Number(m[2])] : [x, null]; });
  const codeText = l => l.map(([c, n]) => c + (n < 0 ? '' : '+') + (n || 0)).join(' ');

  /* ---- checks ---- */
  function validate(p) {
    const out = [], keys = {}, names = {};
    list(p).forEach(x => { if (x.data.Key) keys[x.data.Key] = (keys[x.data.Key] || 0) + 1; const f = pathOf(p, x)?.toLowerCase(); if (f) names[f] = (names[f] || 0) + 1; });
    for (const x of list(p)) {
      const d = x.data, err = msg => out.push({ lvl: 'error', msg, part: x.uid }), warn = msg => out.push({ lvl: 'warn', msg, part: x.uid });
      const one = (k, l, map) => { if (!has(map, String(d[k]))) err(`${l}: choose one from the list.`); };
      const range = (k, l, a, b) => { if (!(int(d[k]) && d[k] >= a && d[k] <= b)) err(`${l} must be a whole number from ${a} to ${b}.`); };
      const text = (k, l) => { if (!String(d[k] ?? '').trim()) warn(`${l} is still empty.`); };
      const own = (kind, k, l) => { if (!find(p, kind, k)) err(`${l}: "${k}" is not in this mod.`); };
      const techs = (k, l) => (d[k] || []).forEach(t => {
        const s = techState(p, t);
        if (!t) err(`${l}: an empty line. Choose a technology or remove it.`); else if (t === d.Key) err(`${l}: a technology cannot need itself.`);
        else if (s.kind === 'gone') err(`${l}: "${t}" is not in this mod.`); else if (s.kind === 'elsewhere') warn(`${l}: "${t}" is from another mod. This tool cannot check its spelling, and players need that mod too.`);
        else if (s.kind === 'unknown') warn(`${l}: the game has no technology "${t}" that this tool knows. A wrong name stops all mods.${s.near ? ` Did you mean ${s.near.name}?` : ''}`);
      });
      if (x.kind === 'interface') {
        for (const [k, l] of [['accent', 'Color of the game'], ['menuText', 'Color of the menu text']]) if (d[k] && !/^#[0-9a-f]{6}$/i.test(d[k])) err(`${l} must look like #27C2E8.`);
        if (!interfaceFiles(p, d).length) out.push({ lvl: 'info', msg: 'This changes nothing yet.', part: x.uid }); continue;
      }
      if (!/^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/.test(d.Key || '')) err('The key must look like yourname.part, with small letters, digits and _.');
      else if (keys[d.Key] > 1) err(`Two parts have the key ${d.Key}.`); else if (names[pathOf(p, x).toLowerCase()] > 1) err('Two parts would get the same file. Change one of the keys.');
      if (!String(d[KINDS[x.kind].title] || '').trim()) err('It needs a name.');
      Object.keys(d).filter(k => !KNOWN[x.kind].includes(k) && !(FIXED[x.kind] || []).includes(k)).forEach(k => x.kind === 'crisis' ? err(`The game refuses the unknown line "${k}" in a crisis.`) : warn(`This tool does not know the line "${k}". Check its spelling.`));
      if (x.kind === 'empire') {
        if (!int(d.FactionId) || d.FactionId < 50 || (d.FactionId >= 7000 && d.FactionId <= 16999) || d.FactionId >= 100000) err('The number of the empire belongs to the game. Choose one from the list.');
        if (list(p).some(y => y !== x && y.data.FactionId === d.FactionId)) err('Two empires have the same number.');
        if (!COLORS.includes(d.Color)) err('Color: choose one from the list.'); one('PreferredPlanetType', 'Home world', { ...PLANETS, '-1': 1 }); text('Description', 'The description'); text('LeaderName', 'The name of the ruler');
        if (!has(SHIPSETS, d.ShipSet)) warn('The game does not know these ship models unless a mod adds them. It then shows the default ships.');
        if (!/^\S{1,5}$/.test(d.ShipPrefix || '')) err('The letters in front of ship names: 1 to 5, without spaces.');
        const e = d.Ethics || [], pts = e.reduce((n, a) => n + (a.Level === 'Extreme' ? 2 : 1), 0); e.forEach(a => { if (!has(ETHICS, a.Id) || !['Held', 'Extreme'].includes(a.Level)) err('Ethics: choose one from the list.'); });
        if (pts !== 3) warn(`Ethics add up to ${pts} points. Every empire in the game has three: Held is one point, Extreme is two.`);
        if (new Set(e.map(a => a.Id)).size < e.length) err('The same ethic is listed twice.'); if (e.some(a => e.some(b => b.Id === opposite(a.Id)))) err('Two ethics are opposites. Only the later one would count.');
        one('Government', 'Government', GOVERNMENTS); if (has(GOVERNMENTS, d.Government) && !governmentFits(d.Government, e)) err(`These ethics do not allow ${d.Government}. The game would pick another government without telling you.`);
        if (!has(RULERS, d.RulerTrait) && !of(p, 'ruler').some(r => r.data.Name === d.RulerTrait)) err(`Trait of the ruler: "${d.RulerTrait || ''}" does not exist. The game would replace it without telling you.`); one('Origin', 'Origin', ORIGINS);
        range('StartingPops', 'People', 1, 1000); range('StartingHappiness', 'Happiness', 0, 1000); for (const k of ['Aggressiveness', 'Curiosity', 'Greed']) range(k, k, 0, 1000);
        for (const k of ['Energy', 'Minerals', 'Alloys', 'Food', 'Science']) range('Starting' + k, k + ' at the start', 0, 1e6);
        const ships = (d.StarterUnits || []).reduce((n, u) => n + (Number(u.Count) || 0), 0); (d.StarterUnits || []).forEach(u => { if (!u.TypeId || !int(u.Count) || u.Count < 1) err('First ships: choose a ship and how many.'); else if (!has(SHIPS, u.TypeId)) warn(`First ships: this tool cannot check "${u.TypeId}". A wrong name stops the mod.`); }); if (ships < 3 || ships > 7) warn('Give the empire three to seven ships at the start.');
        Object.keys(STRENGTHS).filter(k => has(d, k)).forEach(k => range(k, STRENGTHS[k] + ' (in the file)', 1, 5000));
        const f = Object.keys(FOCUS).filter(k => has(d, k)); if (f.length && f.length < 5) err('How the computer plays: fill in all five, or none. The game sets missing ones to 0.'); f.forEach(k => range(k, FOCUS[k], 0, 1000)); Object.keys(AI_MORE).filter(k => has(d, k)).forEach(k => range(k, AI_MORE[k][0], 0, AI_MORE[k][1]));
        techs('StartingTechs', 'First technologies'); (d.ExclusiveTechIds || []).forEach(k => own('tech', k, 'Technologies only for this empire'));
        if (d.HomeSystem) { const pl = d.HomeSystem.Planets || []; if (!d.HomeSystem.Name) err('The home system needs a name.'); if (!has(STARS, String(d.HomeSystem.StarType))) err('Choose the star of the home system.');
          if (pl.some((a, i) => !int(a.Orbit) || a.Orbit < 0 || a.Orbit > 8 || (i && a.Orbit <= pl[i - 1].Orbit))) err('Home system: orbits go from 0 to 8, and each planet needs a higher one than the planet before it.');
          if (pl.some(a => !a.Name || !has(HOME_PLANETS, a.Type))) err('Home system: every planet needs a name and a type.'); if (d.PreferredPlanetType !== -1 && !pl.some(a => a.Type === d.PreferredPlanetType)) err(`Home system: one planet must be of the type of the home world, ${PLANETS[d.PreferredPlanetType] || '?'}.`); }
        if (p.pics?.[picKey(x, 'emblem')] && /[\\/:*?"<>|]|^\.|[. ]$/.test(d.FactionName || '')) err('The emblem goes in a folder with the name of the empire, so the name cannot have signs such as / : ? or end with a dot.');
        if (p.pics?.[picKey(x, 'standing')] && !FACTION_IDS[d.FactionId]) warn('The standing picture is left out: it only works with a number from the list.');
      }
      if (x.kind === 'ruler') {
        const E = codes(d.Effects), A = codes(d.Ai); if (!E.length) err('Give the trait at least one effect.'); E.forEach(([c, n]) => { if (!has(EFFECT_CODES, c)) err(`Effects: "${c}" does not exist.`); else if (!n) err(`Effects: ${EFFECT_CODES[c][0]} needs a number.`); });
        if (!A.length) err('Say how it changes the computer’s mind. Without that, the trait does not load.'); A.forEach(([c, n]) => { if (!has(AI_CODES, c)) err(`Computer’s mind: "${c}" does not exist.`); else if (!n) err(`Computer’s mind: ${AI_CODES[c]} needs a number.`); else if (Math.abs(n) > 120) warn(`Computer’s mind: ${AI_CODES[c]} usually stays below 120.`); }); text('Blurb', 'The short text');
        if (has(RULERS, d.Name) || of(p, 'ruler').some(y => y !== x && y.data.Name === d.Name)) err(`There is already a ruler trait called ${d.Name}.`);
      }
      if (x.kind === 'governor') { one('Polarity', 'Good or bad', { Positive: 1, Negative: 1 }); const g = Object.keys(GOVERNOR).filter(k => has(d, k)); if (!g.length) warn('This trait does nothing yet.'); g.forEach(k => { if (!int(d[k]) || !d[k]) err(`${GOVERNOR[k][0]} needs a number.`); }); }
      if (x.kind === 'building') {
        if (!FREE_BUILDINGS.includes(d.BuildingIndex)) err(`The number of the building must be one of ${FREE_BUILDINGS.join(', ')}.`); if (of(p, 'building').some(y => y !== x && y.data.BuildingIndex === d.BuildingIndex)) err('Two buildings have the same number.');
        text('Description', 'The description'); if (d.FactionId !== -1) own('empire', d.FactionId, 'Who can build it'); if (!d.EffectType) err('Choose what it makes.'); else if (!has(BUILDING_MAKES, d.EffectType)) warn(`This tool cannot check "${d.EffectType}". The guide only shows EnergyIncome and Food.`);
        range('MaxPerPlanet', 'How many on one planet', 1, 100); range('BuildTicks', 'Build time', 1, 1e5); Object.keys(TIER_LISTS).filter(k => has(d, k)).forEach(k => { if (!Array.isArray(d[k]) || d[k].length !== (d.TierJobs || []).length || d[k].some(n => !int(n) || n < 0)) err(`${TIER_LISTS[k]}: write a whole number, 0 or more, for every level.`); });
        if (!d.StartUnlocked && !of(p, 'tech').some(t => (t.data.UnlocksPlanetBuildings || []).includes(d.Key))) warn('Nobody can build this yet. Allow it from the first day, or let a technology open it.');
      }
      if (x.kind === 'tech') {
        one('Category', 'Field', BRANCHES); text('Description', 'The description'); if (!d.Branch) err('Choose a branch.'); range('Tier', 'Tier', 1, 5); range('Weight', 'How often the card comes', 0, 1e6); range('ResearchCost', 'Price', 1, 1e8); if (d.Weight === 0) warn('The card is never dealt. Only an event could give it.'); if (d.Weight === 100000) warn('These are test numbers. Put the real ones back.');
        const t = d.ModifierTypes || [], v = d.ModifierValues || []; if (t.length !== v.length) err('Every bonus needs a number.'); t.forEach((m, i) => { if (!has(BONUSES, m)) err(`"${m}" is not a bonus in the guide.`); else if (!int(v[i]) || !v[i]) err(`${BONUSES[m][0]} needs a number.`); }); Object.keys(TECH_MORE).filter(k => has(d, k)).forEach(k => { if (!int(d[k]) || d[k] <= 0) err(`${TECH_MORE[k][0]} needs a number above 0.`); });
        techs('Prerequisites', 'What must come first'); (d.UnlocksPlanetBuildings || []).forEach(k => own('building', k, 'Opens a building')); (d.UnlocksRareResources || []).forEach(k => { if (!has(RARE, k)) err(`"${k}" is not a rare resource.`); }); (d.UnlocksMegastructureTypes || []).forEach(k => { if (!has(MEGA, k)) err(`"${k}" is not a megastructure.`); });
        const m = {}; (d.EntityModifiers || []).forEach(e => { m[e.ModType] = e.ModValue; });
        if (d.IsShipComponent) { one('ComponentSize', 'Size', SIZES); if (!(m.Weapon > 0 || m.Shield > 0 || m.Armor > 0)) err('The ship part needs a strength.'); if (has(m, 'Weapon')) { one('WeaponCategory', 'Kind of weapon', WEAPONS); range('WeaponRange', 'Range', 1, 1000); if (!(m.FireRate > 0)) err('Time between shots must be above 0.'); if (!d.FxLike) warn('Without the look of another weapon, yours gets a plain look.'); else if (has(m, 'Weapon') && d.FxLike && ['unknown', 'gone'].includes(techState(p, d.FxLike).kind)) warn(`This tool does not know the weapon "${d.FxLike}". A wrong name stops all mods.`); } }
        if (d.IsRepeatable) range('MaxRepeats', 'How many times', 1, 1000);
        const mine = of(p, 'empire').some(e => (e.data.ExclusiveTechIds || []).includes(d.Key)); if (d.IsExclusive && !mine) err('Only for one empire: choose which one. Now nobody can research it.'); if (!d.IsExclusive && mine) err('An empire lists this technology as its own, but the technology is open to all.');
        if (!t.length && !d.IsShipComponent && !Object.keys(TECH_MORE).some(k => has(d, k)) && !['UnlocksPlanetBuildings', 'UnlocksRareResources', 'UnlocksMegastructureTypes', 'UnlocksUnitTypes', 'UnlocksBuildingTypes', 'UnlocksModules'].some(k => d[k]?.length) && !d.GrantsTerraform && !d.GrantsFederation) warn('This technology gives nothing yet.');
      }
      if (x.kind === 'crisis') {
        const b = BEHAVIORS[d.Behavior]; if (!b) err('Choose what it does.'); else {
          if (d.WarningMonths !== (b.late ? 60 : 36)) err(`The warning must be ${b.late ? 60 : 36} months for this kind of crisis.`);
          if (b.invader && !d.ActorFaction) err('An invasion needs an invader.'); if (!b.invader && d.ActorFaction) warn('This kind of crisis has no invader.');
          if (!d.Story && !b.borrow) err('This crisis needs a story of its own. Use the button “Write its story”.'); if (!d.Story && b.borrow) warn('The story window still shows the crisis of the game. Write its own story to change that.'); }
        if (d.ActorFaction && !has(INVADERS, d.ActorFaction)) own('invader', d.ActorFaction, 'Invader');
        if (d.Story) { const e = p.events.find(e => e.data.id === d.Story); if (!e) err(`Its story ${d.Story} is not in this mod.`); else { if (e.data.entry?.scope !== 'manual') err('Its story must be an event that a galactic crisis starts. Change that in the start rules of the event.'); if (!JSON.stringify(e.data).includes(`"scenario":${JSON.stringify(d.Key)}`)) warn('No answer in its story helps against this crisis.'); } }
        for (const [k, [a, z, l]] of Object.entries(LIMITS)) range(k, l, a, z); const v = d.Variants || []; if (!v.length || v.length > 32 || v.some(s => !String(s).trim())) err('Write 1 to 32 first sentences, without empty lines.');
      }
      if (x.kind === 'invader') { if (!int(d.FactionId) || d.FactionId < 9006 || d.FactionId > 9999) err('The number of an invader goes from 9006 to 9999.'); if (list(p).some(y => y !== x && y.data.FactionId === d.FactionId)) err('Two empires have the same number.'); if (!COLORS.includes(d.Color)) err('Color: choose one from the list.'); one('ShipSet', 'Ship models', SHIPSETS); for (const k of ['Aggressiveness', 'Curiosity', 'Greed']) range(k, k, 0, 1000); range('UnitHealthMultiplier', 'Ship health (in the file)', 1, 10000); techs('StartingTechs', 'First technologies'); }
    }
    // The crises that events name.
    p.events.forEach(e => { const seen = new Set(); JSON.stringify(e.data, (k, v) => { if (k === 'scenario' && typeof v === 'string' && v && !seen.has(v) && !find(p, 'crisis', v)) { seen.add(v); out.push({ lvl: 'warn', msg: `The crisis "${v}" is not in this mod.`, uid: e.uid, entry: true }); } return v; }); });
    return out;
  }
  const search = (p, q) => list(p).filter(x => (title(x) + ' ' + KINDS[x.kind].label + ' ' + JSON.stringify(x.data)).toLowerCase().includes(q.toLowerCase()));
  return { KINDS, COLORS, SHIPSETS, ETHICS, GOVERNMENTS, RULERS, FAITHS, ORIGINS, PLANETS, HOME_PLANETS, STARS, SHIPS, FACTION_IDS, TECHS, STRENGTHS, FOCUS, AI_MORE, EFFECT_CODES, AI_CODES, GOVERNOR, BRANCHES, TIERS, BONUSES, TECH_MORE, RARE, MEGA, WEAPONS, SIZES, FREE_BUILDINGS, BUILDING_MAKES, TIER_LISTS, BEHAVIORS, INVADERS, LIMITS, MENU, HIDEABLE, CORNERS, SLOTS, KNOWN,
    list, of, title, find, make, story, rekey, governmentFits, picKey, interfaceFiles, fileData, pathOf, files, kindOf, adoptPictures, codes, codeText, validate, search, techState };
})();
