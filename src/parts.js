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
  const TIER_LISTS = { TierJobs: 'Jobs', TierEffectValues: 'Produces per month', TierCostMinerals: 'Build cost: minerals', TierCostEnergy: 'Build cost: energy', TierCostAlloy: 'Build cost: alloys', TierUpkeepMinerals: 'Upkeep per month: minerals', TierUpkeepEnergy: 'Upkeep per month: energy' };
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
  const LIMITS = { BaseWork: [60, 600, 'Shared research and engineering needed'], SiteCount: [1, 9, 'Crisis sites at the start'], HoldMonths: [1, 24, 'Months the solution must last'], SpreadInterval: [3, 12, 'Months until it spreads further'], WaveInterval: [6, 36, 'Months between waves'], Weight: [50, 150, 'Weight: chance to be chosen (100 is normal)'] };
  const MENU = { button_continue: 'Continue', button_new_game: 'New campaign', button_load: 'Load', button_multiplayer: 'Multiplayer', button_mods: 'Mods', button_settings: 'Settings', button_game_guide: 'Game guide', button_about: 'About', button_quit: 'Quit', main_menu_discord: 'Discord line' };
  const HIDEABLE = ['button_multiplayer', 'button_game_guide', 'button_about', 'main_menu_discord'];
  // Styles of the game by name, in groups that belong together, with the colors that show in the table.
  const BTN = ['Background', 'Text', 'Border'], STYLES = { window: ['Windows', ['Window', 'Pane', 'Box', 'Card'], ['Background', 'Border']], card: ['Sections', ['Pane', 'PaneOutline', 'PaneRaised', 'Well'], ['Background', 'Border']], header: ['Title bars', ['Header', 'Strip'], ['Background']], title: ['Titles', ['Title', 'Headline', 'Heading'], ['Text']], body: ['Texts', ['Body', 'Label', 'Prose', 'Value', 'LabelText'], ['Text']], label: ['Labels', ['Label'], ['Text']], quiet: ['Secondary texts', ['HeadingMuted', 'BodyMuted', 'ProseMuted'], ['Text']],
    button: ['Buttons', ['Button', 'HeaderButton'], BTN], primary: ['Primary button', ['ButtonPrimary'], BTN], danger: ['Danger button', ['ButtonDanger'], BTN], option: ['Options', ['Choice'], BTN], choice: ['Selected option', ['ChoiceSelected'], BTN], input: ['Text boxes and lists', ['Input', 'Dropdown'], BTN],
    rail: ['Main menu, bars', ['MenuRail', 'MenuHeader', 'MenuFooter'], ['Background']], menu: ['Main menu, buttons', ['MenuItem'], BTN], menusel: ['Main menu, selected button', ['MenuItemSelected'], BTN], menuquit: ['Main menu, quit', ['MenuItemDanger'], BTN] };
  const rolesOf = k => STYLES[k] ? STYLES[k][1] : [k], STYLE_COLORS = { Background: 'Background', Text: 'Text', Border: 'Border', Hover: 'Hover', Pressed: 'Pressed', Selected: 'Selected', 'Selected border': 'Selected border' };
  const FONTS = { '': 'As in the game', 'ChakraPetch-SemiBold': 'Angular', 'IBMPlexMono-SemiBold': 'Typewriter', 'Inter-Regular': 'Thin' }, FONTS2 = { '': 'As in the game', 'IBMPlexMono-Regular': 'Typewriter', 'ChakraPetch-SemiBold': 'Angular', 'Inter-SemiBold': 'Bold' }, GAME_FONTS = ['Inter-Regular', 'Inter-SemiBold', 'ChakraPetch-SemiBold', 'IBMPlexMono-Regular', 'IBMPlexMono-SemiBold'];
  /* Complete looks to start from. */
  const LOOKS = (() => {
    const look = (name, about, accent, [back, box, raised, line, text, quiet, onAccent, soft], more) => ({ name, about, accent, menuText: text, font: '', font2: '', round: 0, shape: '', ...more, styles: { window: { Background: box, Border: line }, header: { Background: raised }, title: { Text: text }, body: { Text: text }, quiet: { Text: quiet },
      button: { Background: raised, Text: text, Border: line, Hover: soft }, primary: { Background: accent, Text: onAccent, Border: accent }, option: { Background: raised, Text: text, Border: line, Hover: soft }, choice: { Background: soft, Text: text, Border: accent }, input: { Background: back, Text: text, Border: line },
      rail: { Background: back }, menu: { Background: raised, Border: line, Hover: soft }, menusel: { Background: soft, Text: text, Border: accent } } });
    return { neon: look('Neon city', 'Pink and cyan light in a night without end.', '#FF3DA5', ['#0A0616', '#120A24', '#1D1038', '#0E7C94', '#E9FBFF', '#9AB4D6', '#16001A', '#43104A'], { round: 10, shape: 'cut', font: 'ChakraPetch-SemiBold' }),
      deep: look('Deep space', 'Nearly black, with starlight on the edges.', '#9FB4FF', ['#04050B', '#080A14', '#0F1322', '#2A3352', '#E8ECFF', '#97A1C6', '#04050B', '#1C2547'], { round: 20 }),
      hive: look('Alien hive', 'Acid green over dark flesh. Something moved.', '#C6F03C', ['#140B12', '#1E111B', '#2C1828', '#6A3560', '#F6E9F2', '#C4A3BB', '#17200A', '#4A2242'], { round: 26 }),
      warm: look('Warm and round', 'Warm greys, clay accents and soft corners.', '#D97757', ['#1F1E1D', '#262624', '#30302E', '#4A4843', '#F5F4EF', '#B0AEA5', '#1F1E1D', '#4A3228'], { round: 16 }), glacier: look('Glacier', 'Deep blue glass.', '#7CC7F2', ['#0A1420', '#0F1D2D', '#16293D', '#2C4A66', '#E6F2FB', '#9DB8CE', '#0A1420', '#1D4059'], { round: 8 }),
      garden: look('Garden', 'Green, calm and a little overgrown.', '#8CCB6B', ['#0F1812', '#152219', '#1D3022', '#38563F', '#EDF5E6', '#A8BFA5', '#0F1812', '#2B4A2A'], { round: 12 }), royal: look('Royal', 'Purple and gold, with angular titles.', '#E3B95B', ['#150F22', '#1D1530', '#291E42', '#4F3D78', '#F4ECFF', '#B8A9D4', '#1D1530', '#47326B'], { round: 4, font: 'ChakraPetch-SemiBold' }),
      ember: look('Ember', 'Red alert: dark metal with cut corners.', '#FF5A3C', ['#120808', '#1B0D0C', '#291412', '#5E2B25', '#FFEDE8', '#CDA39B', '#160807', '#4B1C15'], { round: 12, shape: 'cut', font: 'ChakraPetch-SemiBold' }), terminal: look('Retro terminal', 'Green letters on black, like an old ship computer.', '#5CFF8F', ['#000000', '#020A05', '#06150B', '#1F6B3A', '#A8FFC4', '#63B981', '#001A08', '#0C3A1C'], { shape: 'square', font: 'IBMPlexMono-SemiBold', font2: 'IBMPlexMono-Regular' }),
      contrast: look('High contrast', 'Black, white and yellow. Easy to read.', '#FFD400', ['#000000', '#000000', '#141414', '#FFFFFF', '#FFFFFF', '#E0E0E0', '#000000', '#4A3F00'], { shape: 'square' }) };
  })();
  const MAP_ICONS = words('science-ship, constructor, colony-ship, corvette, destroyer, battleship, mothership, freighter, fleet, outpost, shipyard, mining-station, research-station, capital-planet, colonized-planet, habitable-planet, gas-giant, space-creature');
  const CORNERS = { 0: 'Top left', 1: 'Top', 2: 'Top right', 3: 'Left', 4: 'Middle', 5: 'Right', 6: 'Bottom left', 7: 'Bottom', 8: 'Bottom right' };

  const KINDS = {
    empire: { label: 'Empire', group: 'Empires', dir: 'Definitions/Factions', title: 'FactionName', about: 'A people to play or to meet, with a ruler, beliefs and a home world.' },
    ruler: { label: 'Ruler trait', group: 'Empires', dir: 'Definitions/Politics/RulerTraits', title: 'Name', about: 'What a ruler is good or bad at. Works for the whole empire.' },
    governor: { label: 'Governor trait', group: 'Empires', dir: 'Definitions/Traits', title: 'Name', about: 'Works while that person governs a sector. Every empire can get it.' },
    building: { label: 'Planet building', group: 'Empires', dir: 'Definitions/PlanetBuildings', title: 'Name', about: 'For every empire, or only for yours.' },
    tech: { label: 'Technology', group: 'Technologies', dir: 'Definitions/Techs', title: 'TechName', about: 'A bonus, a ship part or something new to build.' },
    crisis: { label: 'Crisis', group: 'Crises', dir: 'Definitions/CrisisScenarios', title: 'Name', about: 'A threat for the whole galaxy, with a story of its own.' },
    invader: { label: 'Invader', group: 'Crises', dir: 'Definitions/Crisis', title: 'FactionName', about: 'The enemy empire of a crisis. Nobody can play it.' },
    interface: { label: 'Interface', group: 'Interface', dir: 'UI', title: 'name', single: 1, about: 'How the game looks, from one color to a complete overhaul.' },
  };
  const list = p => p.parts || [], of = (p, kind) => list(p).filter(x => x.kind === kind);
  const title = x => x.data[KINDS[x.kind].title] || KINDS[x.kind].label;
  const idName = { empire: 'FactionId', tech: 'TechId', crisis: 'Scenario', building: 'BuildingIndex', invader: 'FactionId' }; // what a file of the game itself has in place of a Key
  const fileName = x => x.base ? x.base.split('/').pop().replace(/\.json$/i, '') : C.slug(String(x.data.Key || 'part').replace(/\./g, '_'), 'part');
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
  const picPath = (x, slot, url) => ({ portrait: () => `Resources/Leader_Portraits/${fileName(x)}.png`, standing: () => `Resources/Comms/Leaders/leader_${FACTION_IDS[x.data.FactionId]}.png`, emblem: () => `Resources/Empire_Icons/${x.data.FactionName}/emblem_outline_ui.png`, model: () => `Resources/Comms/Leaders/leader_${FACTION_IDS[x.data.FactionId]}.glb`, icon: () => `Resources/Tech_Icons/${fileName(x)}.${ext(url)}` })[slot]();
  const picsOf = (p, x) => Object.keys(SLOTS[x.kind] || {}).concat(x.kind === 'empire' ? 'model' : []).filter(s => p.pics?.[picKey(x, s)] && (!['standing', 'model'].includes(s) || FACTION_IDS[x.data.FactionId])).map(s => [s, p.pics[picKey(x, s)]]);
  const bytes = url => Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), c => c.charCodeAt(0));

  /* ---- files ---- */
  const part4 = h => [1, 3, 5].map(i => Math.round(parseInt(h.slice(i, i + 2), 16) / 255 * 1e4) / 1e4);
  /* Cut corners are how the game shapes its own menu buttons: at the top right and the bottom left. */
  const corners = (n, cut) => ({ CornerStyle: cut ? 1 : 0, RadiusTL: cut ? 0 : n, RadiusTR: n, RadiusBR: cut ? 0 : n, RadiusBL: n });
  /* The styles that get the corners of the whole game. Buttons are low (mostly 28 to 36 pixels), so their corners stop at 14. */
  const ROUND_BIG = words('Window, Pane, PaneOutline, Box, Card, Tooltip, SetupPanel, SetupCard'), ROUND_SMALL = words('Button, HeaderButton, ButtonPrimary, ButtonDanger, ButtonDangerConfirm, HeaderButtonAlert, CardAction, ButtonQuiet, CloseButton, Choice, ChoiceSelected, Tab, TabSelected, Step, Input, Dropdown, CardChoice, SetupChoice, SetupChoiceSelected, SetupTile');
  const topOnly = c => ({ ...c, RadiusBR: 0, RadiusBL: 0 });
  const elementLines = (m, cut) => { if (m.Remove) return { Remove: true }; const { Round, Glow, Line, ...o } = m; if (Round != null) Object.assign(o, corners(Round, cut)); if (Line != null) for (const k of ['Top', 'Right', 'Bottom', 'Left']) o['Border' + k] = Line; if (Glow) { const [R, G, B] = part4(Glow); Object.assign(o, { GlowSpread: 18, GlowR: R, GlowG: G, GlowB: B, GlowA: 1 }); } return o; };
  const roundable = o => o.n && (o.t === 2 || o.t === 7 || (!o.t && o.b?.every(Boolean))), eachEl = (o, fn) => { fn(o); (o.c || []).forEach(k => eachEl(k, fn)); };
  const MENU_BUTTONS = words('button_continue, button_new_game, button_load, button_multiplayer, button_mods, button_settings, button_game_guide, button_about, button_quit');
  /* The buttons with an effect: every one, only Continue, or the chosen ones. */
  // Every number of the light and the glow, inside the limits the tool offers.
  /* The square ORION logo of the main menu: next to the title as in the game, or at an edge of the part right of the buttons. */
  /* Where the logo of the main menu is on a screen of 1920 by 1080: a corner or side as in CORNERS, and the distance from it, inwards. */
  const LOGO_AT = { topright: [2, 40, 77], right: [5, 40, 5], bottomright: [8, 40, 67], bottom: [7, 184, 67] }, MENU_WIDE = 368;
  const logoOf = d => { const o = plain(d.logo) ? d.logo : {}, own = o.at === 'own' && has(CORNERS, o.corner) && good(o.x) && good(o.y), size = good(o.size) ? Math.min(320, Math.max(60, o.size)) : 200, X = o.corner % 3, Y = Math.floor(o.corner / 3), to = (v, lo, hi) => Math.round(Math.min(hi, Math.max(lo, v)));
    return { at: own || o.at === 'none' || has(LOGO_AT, o.at) ? o.at : 'title', size, ...(own ? { corner: Number(o.corner), x: X === 1 ? to(o.x, MENU_WIDE - 960 + size / 2, 960 - size / 2) : X ? to(o.x, 0, 1920 - MENU_WIDE - size) : to(o.x, MENU_WIDE, 1920 - size), y: Y === 1 ? to(o.y, size / 2 - 540, 540 - size / 2) : to(o.y, 0, 1080 - size) } : {}) }; };
  /* A place of your own on the screen: a corner or side and the distance from it. */
  const ownBox = o => plain(o) && o.at === 'own' && has(CORNERS, o.corner) && good(o.x) && good(o.y) ? { at: 'own', corner: Number(o.corner), x: Math.round(Math.max(o.corner % 3 === 1 ? -900 : 0, Math.min(1900, o.x))), y: Math.round(Math.max(Math.floor(o.corner / 3) === 1 ? -500 : 0, Math.min(1060, o.y))) } : null;
  const pin = ([a, x, y]) => ({ Floating: true, FloatAnchor: a, OffsetX: a % 3 === 2 ? -x || 0 : x, OffsetY: a > 5 ? -y || 0 : y });
  /* The small texts of the main menu, and where the game has them. A text with the ActionId of one of the game shows the same, so a moved one is a new text, with the old one gone. */
  const TEXTS = { version: { name: 'Version', part: 'main_menu_build', role: 'Label', text: 'VERSION 0.3.2', box: [2, 79, 10] }, hash: { name: 'Game hash', part: 'main_menu_game_hash', role: 'Label', text: 'GAME HASH / 1A2B3C', box: [8, 12, 6] }, early: { name: 'Early access', role: 'LabelText', text: 'EARLY ACCESS   0.3.2', box: [0, 441, 206] } };
  const textsOf = d => { const out = {}; for (const [k, o] of Object.entries(plain(d.texts) ? d.texts : {})) { if (!has(TEXTS, k)) continue; const v = o?.at === 'none' ? { at: 'none' } : ownBox(o); if (v) { if (k === 'early' && v.at === 'own' && typeof o.text === 'string' && o.text.trim()) v.text = o.text.slice(0, 80); out[k] = v; } } return out; };
  /* The box with alerts on the map. The panel of a ship is 372 wide and that of a station 420, and they open in the corner next to the menu, at 73 and 76. */
  const ALERTS_AT = { game: 'As in the game', panel: 'Bottom, next to the ship panel', corner: 'Bottom, in the corner', lists: 'Bottom, below the lists', own: 'Your own place' };
  const alertsOf = d => { const o = plain(d.alerts) ? d.alerts : {}, own = ownBox(o), out = own || { at: has(ALERTS_AT, o.at) && o.at !== 'own' ? o.at : 'game' }; out.w = good(o.w) ? Math.round(Math.min(900, Math.max(240, o.w))) : 480; if (typeof o.bg === 'string' && HEX.test(o.bg)) out.bg = o.bg; return out; };
  const alertsBox = d => { const o = alertsOf(d), y = Whole.heights(d).low + 8, right = Whole.barsOf(d).side === 'right', side = (a, x) => [right ? (a === 6 ? 8 : 6) : a, x, y]; if (o.at === 'own') return [o.corner, o.x, o.y];
    return { panel: () => side(6, 504), corner: () => side(6, 73), lists: () => side(8, 8), game: () => { const p = Whole.places(d).TransmissionHud?.notification_strip; return p ? [p.FloatAnchor, Math.abs(p.OffsetX), Math.abs(p.OffsetY)] : [0, 73, 128]; } }[o.at](); };
  /* The name of the system stands at the bottom in the middle. Where the alerts reach the middle, also on a smaller screen, it goes above them. They are 82 high. */
  const nameUp = d => { if (!d.alerts || Whole.barsOf(d).time === 'top') return null; const [a, x, y] = alertsBox(d); return a > 5 && y < 120 && (a === 7 || x + alertsOf(d).w > 550) ? -(y + 82 + 8) : null; };
  const logoBox = o => o.at === 'own' ? [o.corner, o.x, o.y] : LOGO_AT[o.at] || [0, 939, 364 - o.size];
  // In the file it counts from the box it is in, with the title. That gets as large as the room right of the buttons: 440 to 1848, and 203 to 865.
  const logoLine = o => { const [a, x, y] = logoBox(o); return { FloatAnchor: a, OffsetX: [x - 440, x - 184, 72 - x][a % 3], OffsetY: [y - 203, y + 6, 215 - y][Math.floor(a / 3)] }; };
  /* ---- a look from someone else ----
     Colors and numbers go into the drawing of the look, so anything else in their place is taken out. Gives back what was taken out. */
  const HEX = /^#([0-9a-f]{6}|[0-9a-f]{8})$/i, plain = o => !!o && typeof o === 'object' && !Array.isArray(o), good = Number.isFinite;
  const LOOK_NUMBERS = new Set('round badgeCorner panelCorner Round Line FontSize LetterSpacing WidthValue HeightValue ChildGap PadTop PadRight PadBottom PadLeft height gap lap traceWidth traceLength glowSize glowStrength at x y w h size'.split(' '));
  function cleanLook(d) {
    const out = [], drop = (o, k, what) => { out.push(`${k}: “${String(typeof o[k] === 'object' ? JSON.stringify(o[k]) : o[k]).slice(0, 60)}” is not a ${what}`); delete o[k]; };
    const check = (o, colors) => { for (const k of Object.keys(o)) { const v = o[k]; if (v == null || v === '') continue; if (colors.includes(k)) { if (!HEX.test(v) || typeof v !== 'string') drop(o, k, 'color'); } else if (LOOK_NUMBERS.has(k)) { if (!good(v)) drop(o, k, 'number'); } else if (k === 'EdgeBorder') { if (!Array.isArray(v) || v.length !== 4 || !v.every(good)) drop(o, k, 'list of four numbers'); } } };
    const objects = (o, k, each) => { if (o[k] === undefined) return; if (!plain(o[k])) return void delete o[k]; for (const n of Object.keys(o[k])) plain(o[k][n]) ? each(o[k][n]) : delete o[k][n]; };
    const lists = (o, k, each) => { if (o[k] === undefined) return; if (!Array.isArray(o[k])) return void delete o[k]; o[k] = o[k].filter(plain); o[k].forEach(each); };
    check(d, ['accent', 'menuText', 'scroll']); if (d.fx !== undefined) plain(d.fx) ? check(d.fx, ['traceColor', 'glowColor']) : delete d.fx;
    if (d.whole !== undefined) { const o = d.whole; if (plain(o)) { check(o, ['back', 'accent']); if (!good(o.solid)) delete o.solid; for (const k of ['space', 'menu']) o[k] = !!o[k]; } else delete d.whole; } if (d.logo !== undefined) d.logo = logoOf(d); if (d.texts !== undefined) { d.texts = textsOf(d); if (!Object.keys(d.texts).length) delete d.texts; } if (d.alerts !== undefined) d.alerts = alertsOf(d); if (d.bars !== undefined) d.bars = plain(d.bars) ? Whole.barsOf(d) : {};
    objects(d, 'styles', s => check(s, Object.keys(STYLE_COLORS)));
    objects(d, 'win', w => { for (const n of Object.keys(w)) plain(w[n]) ? check(w[n], ['Background', 'TextColor', 'BorderColor', 'Glow']) : delete w[n]; });
    lists(d, 'panels', n => { check(n, ['bg', 'line']); lists(n, 'items', t => check(t, ['color', 'bg', 'line'])); });
    if (d.palette !== undefined) d.palette = Array.isArray(d.palette) ? d.palette.filter(q => Array.isArray(q) && q.every(c => !c || (typeof c === 'string' && HEX.test(c)))) : [];
    return out;
  }
  /* The same for a window that was kept to draw it. */
  function cleanWindow(o, deep = 0) {
    for (const k of Object.keys(o)) { const v = o[k];
      if (k === 'c') { o.c = Array.isArray(v) && deep < 200 ? v.filter(plain) : []; o.c.forEach(x => cleanWindow(x, deep + 1)); }
      else if (['hb', 'ht', 'hl'].includes(k) ? !(typeof v === 'string' && HEX.test(v)) : ['n', 'x', 'act', 'img', 'role'].includes(k) ? typeof v !== 'string' : Array.isArray(v) ? !v.every(good) : !good(v) && typeof v !== 'boolean') delete o[k]; }
    return o;
  }
  const fxNum = fx => { const n = (k, or, min, max) => Number.isFinite(fx[k]) ? Math.min(max, Math.max(min, fx[k])) : or; return { lap: n('lap', 1 / (FX_SPEED[fx.speed] || FX_SPEED['']), 0.5, 60), width: n('traceWidth', 2, 1, 10), length: n('traceLength', 18, 2, 100), size: n('glowSize', 14, 1, 80), strength: n('glowStrength', 80, 5, 100) }; };
  // A wave: each light runs a little faster than the one above it, so they spread. BorderTraceOffset does not move the light along the border (seen in ORION 0.3.2).
  const fxSpeed = (d, n) => { const l = menuOrder(d).filter(b => fxButtons(d.fx || {}, 'trace').includes(b) && !d.hide?.includes(b)); return Math.round(1000 * (1 + (d.fx?.wave ? 0.04 * Math.max(0, l.indexOf(n)) : 0)) / fxNum(d.fx || {}).lap) / 1000; };
  const FX_READY = { run: ['Running light', { trace: 'one' }], wave: ['Wave', { trace: 'all', wave: true, lap: 4 }], soft: ['Soft glow', { glow: 'one', glowSize: 24, glowStrength: 45 }], neon: ['Neon', { trace: 'one', traceWidth: 3, glow: 'all', glowSize: 10, glowStrength: 60 }], scan: ['Slow scan', { trace: 'all', traceLength: 45, traceWidth: 1, lap: 10 }], alarm: ['Alarm', { trace: 'all', traceWidth: 4, traceLength: 30, lap: 1, traceColor: '#E6473F', glow: 'all', glowColor: '#E6473F' }] };
  const fxButtons = (fx, k) => fx[k] === 'all' ? MENU_BUTTONS : fx[k] === 'one' ? ['button_continue'] : fx[k] === 'some' ? MENU_BUTTONS.filter(n => (fx[k + 'On'] || []).includes(n)) : [];
  /* The boxes under the menu buttons: the last save, the guide and the version. */
  const MENU_BOXES = words('main_menu_continue_strip, main_menu_continue, main_menu_guide, main_menu_build_strip, main_menu_version_row, main_menu_hash_row, main_menu_engine_row');
  const ACCENT = '#D96B26', FX_SPEED = { slow: 0.15, '': 0.35, fast: 0.8 };
  /* The main menu from top to bottom. "first" is how older projects kept it. */
  const MENU_ORDER = [...MENU_BUTTONS, 'main_menu_discord'], menuOrder = d => { const l = (d.order || (d.first ? [d.first] : [])).filter((k, i, a) => MENU_ORDER.includes(k) && a.indexOf(k) === i); return [...l, ...MENU_ORDER.filter(k => !l.includes(k))]; };
  const picFile = url => ({ 'svg+xml': 'svg', ttf: 'ttf', otf: 'otf' })[/^data:\w+\/([\w+.-]+)/.exec(url)?.[1]] || 'png';
  const names = p => { const pre = C.slug(p.prefix, 'mod'); return [pre, pre.split('_').filter(Boolean).map(s => s[0].toUpperCase() + s.slice(1)).join('')]; };
  /* A window file keeps a color as four numbers, and names the fields that win over its style. "#RRGGBB" only works in layout and style files. */
  function paint(list) {
    const o = {}, over = []; for (const [hex, keys] of list) { if (!/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(hex || '')) continue; [...part4(hex), hex.length > 7 ? Math.round(parseInt(hex.slice(7), 16) / 255 * 1e4) / 1e4 : 1].forEach((v, i) => { o[keys[i]] = v; over.push(keys[i]); }); }
    return [o, over];
  }
  const RGBA = ['R', 'G', 'B', 'A'], ON = p => RGBA.map(k => p + k), withStyle = (o, list, more = []) => { const [f, over] = paint(list), all = [...over, ...more.filter(k => k in o)]; return { ...o, ...f, ...(all.length ? { StyleOverrides: all } : {}) }; };
  const EDGES = ['BorderTop', 'BorderRight', 'BorderBottom', 'BorderLeft'];
  /* One of your own panels, as a window file of the game. */
  function panelFile(p, x, i) {
    const [pre, camel] = names(p), n = x.data.panels[i], id = `${pre}_box${i + 1}`, a = n.at || 0, off = (v, k) => k === 2 ? -v : v, fit = { WidthKind: 0, HeightKind: 0 };
    const line = on => on ? Object.fromEntries(EDGES.map(k => [k, 1])) : {}, round = v => corners(v ?? (x.data.shape === 'square' ? 0 : x.data.round || 0), x.data.shape === 'cut'), size = t => t.size ? { FontSize: Math.round(t.size / 7 * 1e4) / 1e4 } : {}, wins = ['FontSize', ...EDGES];
    return { Name: `${camel}Box${i + 1}`, Root: withStyle({ Name: id, Type: 0, StyleRole: 'Pane', Floating: true, FloatAnchor: a, OffsetX: off(n.x || 0, a % 3), OffsetY: off(n.y || 0, Math.floor(a / 3)), ...(n.w ? { WidthKind: 3, WidthValue: n.w, HeightKind: 0 } : fit), Direction: n.row ? 0 : 1, ChildGap: n.gap ?? 10, PadLeft: n.pad ?? 16, PadRight: n.pad ?? 16, PadTop: n.pad ?? 16, PadBottom: n.pad ?? 16, ...line(n.line), ...round(n.round),
      Children: (n.items || []).map((t, j) => { const o = { Name: `${id}_${j + 1}`, ...fit }, act = t.action ? { ActionId: t.action } : {};
        if (t.t === 'button') return withStyle({ ...o, Type: 2, ...act, Text: t.text || '', StyleRole: t.main ? 'ButtonPrimary' : 'Button', WidthKind: n.w ? 1 : 0, HeightKind: 3, HeightValue: 48, PadLeft: 18, PadRight: 18, AlignX: 2, AlignY: 2, ...size(t), ...line(t.line), ...round(t.round) }, [[t.bg, RGBA], [t.color, ON('Bg')], [t.line, ON('Border')]], wins);
        if (t.t === 'pic') { const url = p.pics?.[picKey(x, 'box-' + t.id)]; return { ...o, Type: 4, ImagePath: `UI/Art/${pre}/${t.id}.${url ? picFile(url) : 'png'}`, WidthKind: 3, WidthValue: t.size || 128, HeightKind: 3, HeightValue: Math.round((t.size || 128) * (t.ratio || 1)) }; }
        if (t.t === 'line') return withStyle({ ...o, Type: 0, WidthKind: n.w ? 1 : 3, ...(n.w ? {} : { WidthValue: 220 }), HeightKind: 3, HeightValue: t.size || 1 }, [[t.color || '#3D4C55', RGBA]]);
        return withStyle({ ...o, Type: 1, ...act, Text: t.text || '', StyleRole: t.main ? 'Heading' : 'Body', BgA: 0, ...size(t), ...(n.w ? { WidthKind: 1 } : {}) }, [[t.color, RGBA]], wins); }) }, [[n.bg, RGBA], [n.line, ON('Border')]], wins) };
  }
  /* ---- the interface: a style file, layout files, panels and pictures ---- */
  /* Labels are also texts, and sections are also windows. The narrower one wins, whichever was set first. */
  const styleList = d => { const l = Object.entries(d.styles || {}); for (const [wide, small] of [['body', 'label'], ['window', 'card']]) { const a = l.findIndex(x => x[0] === wide), b = l.findIndex(x => x[0] === small); if (a > b && b >= 0) l.splice(a, 0, l.splice(b, 1)[0]); } return l; };
  const sketchBook = { all: {} }; // the windows of the game, filled in by windows.js
  const roundRole = r => r === 'Header' || ROUND_BIG.includes(r) || ROUND_SMALL.includes(r);
  function interfaceFiles(p, d) {
    const [pre, camel] = names(p), out = [], q = s => JSON.stringify(s), json = o => C.pretty(o), me = list(p).find(x => x.data === d) || { uid: '', data: d }, cut = d.shape === 'cut', pics = Object.entries(p.pics || {}).filter(([k]) => k.startsWith(me.uid + ':')).map(([k, v]) => [k.slice(me.uid.length + 1), v]);
    const place = (a, x, y) => ({ Floating: true, FloatAnchor: a, OffsetX: [x, 0, -x][a % 3], OffsetY: [y, 0, -y][Math.floor(a / 3)] });
    // ---- the style file
    const roles = {}, put = (n, o) => { roles[n] = { ...roles[n], ...o }; };
    const all0 = d.shape === 'square' ? 0 : d.round, own = {}; // square takes away the cut corners the game has
    for (const [k, { Round, ...v }] of styleList(d)) rolesOf(k).forEach(n => { put(n, v); if (Round != null) { own[n] = Round; put(n, n === 'Header' ? topOnly(corners(Round, cut)) : corners(Round, cut)); } });
    if (all0 || d.shape === 'square') { const all = (n, c) => { if (own[n] == null) put(n, c); }; ROUND_BIG.forEach(n => all(n, corners(all0, cut))); ROUND_SMALL.forEach(n => all(n, corners(Math.min(14, all0), cut))); all('Header', topOnly(corners(all0, cut))); }
    if (d.menuText) put('MenuItem', { Text: d.menuText });
    if (d.badge) put(camel + 'Badge', { Font: 'ChakraPetch-SemiBold', FontSize: 18, Text: d.menuText || d.accent || '#FFFFFF' });
    const val = v => Array.isArray(v) ? `[${v.join(', ')}]` : /^#/.test(v) ? q(v) : v, fonts = [d.font && `  Inter-SemiBold: ${d.font}\n`, d.font2 && `  Inter-Regular: ${d.font2}\n`].filter(Boolean), pal = (d.palette || []).filter(([a, b]) => a && b);
    const style = (d.accent ? `Accent: ${q(d.accent)}\n` : '') + (fonts.length ? 'Fonts:\n' + fonts.join('') : '') + (Object.values(roles).some(v => Object.keys(v).length) ? 'Roles:\n' + Object.entries(roles).filter(([, v]) => Object.keys(v).length).map(([n, v]) => `  ${n}:\n` + Object.entries(v).map(([f, c]) => `    ${f}: ${val(c)}\n`).join('')).join('') : '') + (pal.length ? 'Palette:\n' + pal.map(([a, b]) => `  ${q(a)}: ${q(b)}\n`).join('') : '');
    if (style) out.push([`UI/Styles/${pre}_style.claystyle`, style]);
    // The game has two kinds of scrollbars, and every list uses one of them. A file of its own, so that ORION still takes the other styles if it changes this.
    if (d.scroll) { const [r, g, b] = part4(d.scroll), end = d.shape === 'square'; out.push([`UI/Styles/${pre}_scroll.claystyle`, 'Scrollbars:\n' + [['OrionWindow', 6, 0], ['OrionSetup', 8, 1]].map(([n, w, a]) => `  ${n}:\n` + Object.entries({ StyleEnabled: true, Thickness: w, CornerStyle: end ? 1 : 0, CornerRadius: end ? 0 : w / 2, TrackR: .0431, TrackG: .051, TrackB: .0588, TrackA: a, ThumbR: r, ThumbG: g, ThumbB: b, ThumbA: 1 }).map(([f, v]) => `    Scrollbar${f}: ${v}\n`).join('')).join('')]); }
    // ---- the layout files. Later lines win: the shape of everything, then what was set for one part.
    const all = {}, set = (w, n, o) => { all[w] = all[w] || {}; all[w][n] = { ...all[w][n], ...o }; };
    if (all0 || d.shape === 'square') { for (const [w, root] of Object.entries({ ...(d.everywhere ? sketchBook.all : {}), ...p.wins })) eachEl(root, o => { if (roundable(o)) set(w, o.n, corners(own[o.role] ?? all0, cut)); }); if (!p.wins?.MainMenu) MENU_BUTTONS.forEach(n => set('MainMenu', n, corners(own[n === 'button_continue' ? 'MenuItemSelected' : n === 'button_quit' ? 'MenuItemDanger' : 'MenuItem'] ?? all0, cut))); }
    const fx = d.fx || {}, fxColor = c => part4(/^#[0-9a-f]{6}/i.test(c || '') ? c : /^#[0-9a-f]{6}/i.test(d.accent || '') ? d.accent : ACCENT);
    const fxn = fxNum(fx);
    fxButtons(fx, 'trace').forEach(n => { const [R, G, B] = fxColor(fx.traceColor); set('MainMenu', n, { BorderTraceEnabled: true, BorderTraceWidth: fxn.width, BorderTraceSpeed: fxSpeed(d, n), BorderTraceLength: fxn.length / 100, BorderTraceR: R, BorderTraceG: G, BorderTraceB: B, BorderTraceA: 1 }); });
    fxButtons(fx, 'glow').forEach(n => { const [R, G, B] = fxColor(fx.glowColor); set('MainMenu', n, { GlowSpread: fxn.size, GlowR: R, GlowG: G, GlowB: B, GlowA: fxn.strength / 100 }); });
    if (fx.height) MENU_BUTTONS.forEach(n => set('MainMenu', n, { HeightKind: 3, HeightValue: fx.height })); if (fx.gap != null) set('MainMenu', 'main_menu_navigation', { ChildGap: fx.gap });
    if (d.bare) MENU_BOXES.forEach(n => set('MainMenu', n, { Remove: true }));
    if (d.nofade) set('MainMenu', 'main_menu_navigation', { GradientMode: 0, GradientA: 0 });
    if (d.logo) { const l = d.logo.at !== 'title', size = { WidthValue: d.logo.size, HeightValue: d.logo.size }; set('MainMenu', 'Image', d.logo.at === 'none' ? { Remove: true } : l ? { ...logoLine(d.logo), ...size } : size); if (l && d.logo.at !== 'none') set('MainMenu', 'main_menu_identity', { WidthKind: 1, HeightKind: 1 }); }
    if (d.badge) set('MainMenu', 'window_main_menu', { Add: [{ Name: pre + '_badge', Type: 1, Text: d.badge, StyleRole: camel + 'Badge', ...place(d.badgeCorner, 40, 60) }] });
    for (const [w, els] of Object.entries(Whole.places(d))) for (const [n, o] of Object.entries(els)) set(w, n, o);
    if (d.alerts) { const o = alertsOf(d); set('TransmissionHud', 'notification_strip', { ...(o.at === 'game' ? {} : pin(alertsBox(d))), ...(o.w === 480 ? {} : { WidthValue: o.w }), ...(o.bg ? elementLines({ Background: o.bg }, cut) : {}) }); const up = nameUp(d); if (up) set('SpeedControls', 'hud_system_banner', { OffsetY: up }); }
    if (Whole.barsOf(d).side === 'right' && !p.pics?.[picKey(me, 'art-UI/Art/Outliner/chevron-right.png')]) { const path = `UI/Art/${pre}/arrow_left.png`; set('OutlinerToggle', 'panel_toggle_icon', { ImagePath: path }); out.push([path, bytes(Whole.ARROW)]); }
    for (const [w, els] of Object.entries(d.win || {})) for (const [n, m] of Object.entries(els)) if (m.Remove) (all[w] = all[w] || {})[n] = { Remove: true }; else set(w, n, elementLines(m, cut));
    (d.hide || []).forEach(n => { (all.MainMenu = all.MainMenu || {})[n] = { Remove: true }; });
    // The order: each one goes after the one above it, from the top down.
    const seen = l => l.filter(k => !(d.hide || []).includes(k) && !all.MainMenu?.[k]?.Remove), order = seen(menuOrder(d));
    if (order.join() !== seen(MENU_ORDER).join()) { const old = all.MainMenu || {}, m = {}; order.forEach((k, i) => { m[k] = { ...(i ? { After: order[i - 1] } : {}), ...old[k] }; if (['Before', 'MoveInto'].some(f => old[k]?.[f])) delete m[k].After; if (!Object.keys(m[k]).length) delete m[k]; }); for (const k of Object.keys(old)) if (!m[k]) m[k] = old[k]; all.MainMenu = m; }
    const { MainMenu: menu, ...wins } = all, logo = {};
    // ORION leaves out a whole file when it does not take one line of it, so the logo has a file of its own.
    if (d.logo) for (const n of ['Image', 'main_menu_identity']) if (menu?.[n]) { logo[n] = menu[n]; delete menu[n]; }
    if (Object.keys(logo).length) out.push([`UI/Layout/${pre}_logo.json`, json({ Prefabs: { MainMenu: logo } })]);
    const moved = {}; for (const [k, o] of Object.entries(textsOf(d))) { const t = TEXTS[k]; if (t.part) { moved[t.part] = { Remove: true }; delete menu?.[t.part]; } else moved.main_menu_overview = { Text: ' ' };
      if (o.at === 'own') (moved.window_main_menu = moved.window_main_menu || { Add: [] }).Add.push({ Name: `${pre}_${k}`, ...(t.part ? { ActionId: t.part } : {}), Type: 1, Text: o.text || t.text, StyleRole: t.role, ...pin([o.corner, o.x, o.y]) }); }
    if (Object.keys(moved).length) out.push([`UI/Layout/${pre}_texts.json`, json({ Prefabs: { MainMenu: moved } })]);
    if (menu && Object.keys(menu).length) out.push([`UI/Layout/${pre}_menu.json`, json({ Prefabs: { MainMenu: menu } })]);
    if (Object.keys(wins).length) out.push([`UI/Layout/${pre}_windows.json`, json({ Prefabs: wins })]);
    // ---- panels and pictures
    const docs = {};
    if (d.panel) {
      out.push([`UI/Prefabs/${camel}Panel.clayprefab`, json({ Name: camel + 'Panel', Root: { Name: pre + '_panel', Type: 0, StyleRole: 'Pane', ...place(d.panelCorner, 60, 60), WidthKind: 0, HeightKind: 0, PadLeft: 16, PadRight: 16, PadTop: 12, PadBottom: 12, ...(all0 ? corners(all0, cut) : {}), Children: [{ Name: pre + '_panel_text', Type: 1, Text: d.panel, StyleRole: 'Heading', WidthKind: 0, HeightKind: 0, BgA: 0 }] } })]);
      docs.Campaign = [camel + 'Panel'];
    }
    (d.panels || []).forEach((n, i) => { const f = panelFile(p, me, i); out.push([`UI/Prefabs/${f.Name}.clayprefab`, json(f)]); (docs[n.screen] = docs[n.screen] || []).push(f.Name); });
    if (Object.keys(docs).length) out.push([`UI/Layout/${pre}_campaign.json`, json({ Documents: docs })]);
    const used = new Set((d.panels || []).flatMap(n => (n.items || []).map(t => 'box-' + t.id)));
    // The game names a picture by its full path, such as UI/Art/Comms/scene_fade.png.
    for (const [k, url] of pics) {
      if (k.startsWith('map-')) out.push([`Resources/MapIcons/${k.slice(4)}.svg`, bytes(url)]); else if (k.startsWith('art-')) out.push([k.slice(4), bytes(url)]); else if (used.has(k)) out.push([`UI/Art/${pre}/${k.slice(4)}.${picFile(url)}`, bytes(url)]);
      else if (k === 'font') (d.fontAll ? GAME_FONTS : GAME_FONTS.slice(1, 3)).forEach(n => out.push([`UI/Fonts/${n}.${picFile(url)}`, bytes(url)]));
    }
    return out;
  }
  /* What goes in the file, with the paths of its pictures. */
  function fileData(p, x, test) {
    const d = clone(x.data); picsOf(p, x).forEach(([s, url]) => { const path = picPath(x, s, url).replace(/^Resources\//, '').replace(/\.\w+$/, ''); if (s === 'portrait') d.LeaderPortrait = path; if (s === 'icon') d.IconPath = path; });
    if (test && x.kind === 'tech' && !x.base && d.Weight > 0) { d.Weight = 100000; d.ResearchCost = 50; }
    return d;
  }
  /* Where a technology comes from: this mod, the game, a mod you showed the tool, or somewhere it cannot look. */
  function techState(p, t) {
    const own = find(p, 'tech', t), other = (p.others || []).find(o => o.key === t), game = !String(t).includes('.') && Techs.find(t);
    return own ? { kind: 'own', name: title(own) } : game ? { kind: 'game', name: game.name, tier: game.tier } : other ? { kind: 'other', name: other.name, mod: other.mod } : String(t).startsWith(p.prefix + '.') ? { kind: 'gone' } : String(t).includes('.') ? { kind: 'elsewhere' } : { kind: 'unknown', near: Techs.near(t || '') };
  }
  const pathOf = (p, x) => x.kind === 'interface' ? null : x.base ? x.base : `${KINDS[x.kind].dir}/${fileName(x)}.json`;
  /* [path below content, text or bytes]. The test version makes technologies cheap and lets a crisis come as soon as it can. */
  function files(p, test) {
    const out = [];
    for (const x of list(p)) {
      if (x.kind === 'interface') { out.push(...interfaceFiles(p, x.data)); continue; }
      out.push([pathOf(p, x), C.pretty(fileData(p, x, test))]); picsOf(p, x).forEach(([s, url]) => out.push([picPath(x, s, url), bytes(url)]));
    }
    if (test) of(p, 'crisis').filter(x => x.data.Key).forEach(({ data: { Key: scenario } }, i) => { const id = C.unique(`${C.slug(p.prefix, 'mod')}_crisis_test_${i + 1}`, p.events.map(e => e.data.id));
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
    of(p, 'empire').forEach(x => { const d = x.data; take(x, 'portrait', d.LeaderPortrait && `Resources/${d.LeaderPortrait}.png`, 'LeaderPortrait'); take(x, 'standing', FACTION_IDS[d.FactionId] && picPath(x, 'standing')); take(x, 'emblem', picPath(x, 'emblem')); take(x, 'model', FACTION_IDS[d.FactionId] && picPath(x, 'model')); });
    of(p, 'tech').forEach(x => { const i = x.data.IconPath; if (i) { const svg = `Resources/${i}.svg`; take(x, 'icon', p.extra?.[svg] ? svg : `Resources/${i}.png`, 'IconPath'); } });
  }

  /* ---- fields the forms show ---- */
  const KNOWN = {
    empire: ['Key', 'FactionId', 'FactionName', 'Description', 'Color', 'ShipSet', 'ShipPrefix', 'LeaderName', 'Ethics', 'Government', 'RulerTrait', 'Origin', 'Faith', 'PreferredPlanetType', 'StartingPops', 'StartingHappiness', 'StartingEnergy', 'StartingMinerals', 'StartingAlloys', 'StartingFood', 'StartingScience', 'StarterUnits', 'StartingTechs', 'HomeSystem', 'EmblemFactionId', 'Aggressiveness', 'Curiosity', 'Greed', 'ExclusiveTechIds', ...Object.keys(STRENGTHS), ...Object.keys(FOCUS), ...Object.keys(AI_MORE)],
    ruler: ['Key', 'Name', 'Effects', 'Ai', 'Blurb'], governor: ['Key', 'Name', 'Polarity', ...Object.keys(GOVERNOR)],
    building: ['Key', 'BuildingIndex', 'Name', 'Description', 'StartUnlocked', 'FactionId', 'EffectType', 'MaxPerPlanet', 'BuildTicks', ...Object.keys(TIER_LISTS)],
    tech: ['Key', 'TechName', 'Description', 'Category', 'Branch', 'Tier', 'Weight', 'ResearchCost', 'Prerequisites', 'ModifierTypes', 'ModifierValues', 'IsShipComponent', 'WeaponCategory', 'ComponentSize', 'WeaponRange', 'EntityModifiers', 'FxLike', 'UnlocksPlanetBuildings', 'UnlocksRareResources', 'UnlocksMegastructureTypes', 'GrantsTerraform', 'GrantsFederation', 'IsRepeatable', 'MaxRepeats', 'IsExclusive', 'IconPath', 'UnlocksUnitTypes', 'UnlocksBuildingTypes', 'UnlocksModules', ...Object.keys(TECH_MORE)],
    crisis: ['Key', 'Name', 'Behavior', 'ActorFaction', 'Story', 'WarningMonths', 'Variants', ...Object.keys(LIMITS)],
    invader: ['Key', 'FactionId', 'FactionName', 'Description', 'Color', 'ShipSet', 'Aggressiveness', 'Curiosity', 'Greed', 'UnitHealthMultiplier', 'StartingTechs'],
  };
  // Lines the game needs, that a modder should leave alone. They only show under Extra fields.
  const FIXED = { empire: ['ConstructorUnitTypeId', 'ResearchUnitTypeId', 'ColonyUnitTypeId', 'StartingBuildings', 'MineBuildingTypeId', 'LeaderPortrait'], tech: [], invader: ['PreferredPlanetType', 'ConstructorUnitTypeId', 'ResearchUnitTypeId', 'ColonyUnitTypeId', 'MineBuildingTypeId', 'FortressTypeId'], crisis: [] };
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
        const seen = new Set(), color = v => { if (v && !/^#([0-9a-f]{6}|[0-9a-f]{8})$/i.test(v) && !seen.has(v)) { seen.add(v); err(`The color ${v} must look like #27C2E8.`); } };
        for (const [k, l] of [['accent', 'Accent color'], ['menuText', 'Main menu text color']]) if (d[k] && !/^#[0-9a-f]{6}$/i.test(d[k])) err(`${l} must look like #27C2E8.`);
        Object.entries(d.styles || {}).forEach(([k, v]) => { if (!STYLES[k] && !/^[A-Za-z]\w*$/.test(k)) err(`“${k}” cannot be the name of a style.`); Object.keys(STYLE_COLORS).forEach(f => color(v[f])); }); (d.palette || []).flat().forEach(color); [d.fx?.traceColor, d.fx?.glowColor].forEach(color);
        Object.entries(d.win || {}).forEach(([w, els]) => { const have = new Set(); if (p.wins?.[w]) eachEl(p.wins[w], o => have.add(o.n)); Object.entries(els).forEach(([n, m]) => { ['Background', 'TextColor', 'BorderColor', 'Glow'].forEach(f => color(m[f])); if (p.wins?.[w] && !have.has(n)) warn(`The window ${w} has no part ${n}.`); }); });
        (d.panels || []).forEach((n, i) => { const l = `Panel ${i + 1}`; [n.bg, n.line].forEach(color); if (!(n.items || []).length) warn(`${l} is still empty.`); (n.items || []).forEach(t => { [t.color, t.bg, t.line].filter(Boolean).forEach(color); if (t.t === 'button' && !t.action) warn(`${l}: the button “${t.text || ''}” does nothing yet. Choose what it does.`); if (t.t === 'pic' && !p.pics?.[picKey(x, 'box-' + t.id)]) err(`${l}: choose a picture.`); }); });
        if (!interfaceFiles(p, d).length) out.push({ lvl: 'info', msg: 'This changes nothing yet.', part: x.uid }); continue;
      }
      if (x.base) { // The game made this file, so only what can go wrong by editing is checked.
        if (!String(d[KINDS[x.kind].title] || '').trim()) err('It needs a name.'); if (names[pathOf(p, x).toLowerCase()] > 1) err('This file of the game is in your mod twice.'); if (idName[x.kind] && !has(d, idName[x.kind])) err(`The line ${idName[x.kind]} is gone. It says what this file replaces, so put it back.`);
        techs('Prerequisites', 'Required technologies'); techs('StartingTechs', 'First technologies'); if ((d.ModifierTypes || []).length !== (d.ModifierValues || []).length) err('Every bonus needs a number.'); continue;
      }
      if (!/^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/.test(d.Key || '')) err('The key must look like yourname.part, with small letters, digits and _.');
      else if (keys[d.Key] > 1) err(`Two parts have the key ${d.Key}.`); else if (names[pathOf(p, x).toLowerCase()] > 1) err('Two parts would get the same file. Change one of the keys.');
      if (!String(d[KINDS[x.kind].title] || '').trim()) err('It needs a name.');
      Object.keys(d).filter(k => !KNOWN[x.kind].includes(k) && !(FIXED[x.kind] || []).includes(k)).forEach(k => x.kind === 'crisis' ? err(`The game refuses the unknown line "${k}" in a crisis.`) : warn(`This tool does not know the line "${k}". Check its spelling.`));
      if (x.kind === 'empire') {
        if (!int(d.FactionId) || d.FactionId < 50 || (d.FactionId >= 7000 && d.FactionId <= 16999) || d.FactionId >= 100000) err('The empire ID belongs to the game. Choose one from the list.');
        if (list(p).some(y => y !== x && y.data.FactionId === d.FactionId)) err('Two empires have the same number.');
        if (!COLORS.includes(d.Color)) err('Color: choose one from the list.'); one('PreferredPlanetType', 'Home world', { ...PLANETS, '-1': 1 }); text('Description', 'The description'); text('LeaderName', 'The name of the ruler'); if (has(d, 'EmblemFactionId')) range('EmblemFactionId', 'The number of the borrowed emblem', 0, 49);
        if (!has(SHIPSETS, d.ShipSet)) warn('The game does not know these ship models unless a mod adds them. It then shows the default ships.');
        if (!/^\S{1,5}$/.test(d.ShipPrefix || '')) err('The ship name prefix: 1 to 5, without spaces.');
        const e = d.Ethics || [], pts = e.reduce((n, a) => n + (a.Level === 'Extreme' ? 2 : 1), 0); e.forEach(a => { if (!has(ETHICS, a.Id) || !['Held', 'Extreme'].includes(a.Level)) err('Ethics: choose one from the list.'); });
        if (pts !== 3) warn(`Ethics add up to ${pts} points. Every empire in the game has three: Held is one point, Extreme is two.`);
        if (new Set(e.map(a => a.Id)).size < e.length) err('The same ethic is listed twice.'); if (e.some(a => e.some(b => b.Id === opposite(a.Id)))) err('Two ethics are opposites. Only the later one would count.');
        one('Government', 'Government', GOVERNMENTS); if (has(GOVERNMENTS, d.Government) && !governmentFits(d.Government, e)) err(`These ethics do not allow ${d.Government}. The game would pick another government without telling you.`);
        if (!has(RULERS, d.RulerTrait) && !of(p, 'ruler').some(r => r.data.Name === d.RulerTrait)) err(`Ruler trait: "${d.RulerTrait || ''}" does not exist. The game would replace it without telling you.`); one('Origin', 'Origin', ORIGINS);
        range('StartingPops', 'Population', 1, 1000); range('StartingHappiness', 'Happiness', 0, 1000); for (const k of ['Aggressiveness', 'Curiosity', 'Greed']) range(k, k, 0, 1000);
        for (const k of ['Energy', 'Minerals', 'Alloys', 'Food', 'Science']) range('Starting' + k, k + ' at the start', 0, 1e6);
        const ships = (d.StarterUnits || []).reduce((n, u) => n + (Number(u.Count) || 0), 0); (d.StarterUnits || []).forEach(u => { if (!u.TypeId || !int(u.Count) || u.Count < 1) err('First ships: choose a ship and how many.'); else if (!has(SHIPS, u.TypeId)) warn(`First ships: this tool cannot check "${u.TypeId}". A wrong name stops the mod.`); }); if (ships < 3 || ships > 7) warn('Give the empire three to seven ships at the start.');
        Object.keys(STRENGTHS).filter(k => has(d, k)).forEach(k => range(k, STRENGTHS[k] + ' (in the file)', 1, 5000));
        const f = Object.keys(FOCUS).filter(k => has(d, k)); if (f.length && f.length < 5) err('AI behavior: fill in all five, or none. The game sets missing ones to 0.'); f.forEach(k => range(k, FOCUS[k], 0, 1000)); Object.keys(AI_MORE).filter(k => has(d, k)).forEach(k => range(k, AI_MORE[k][0], 0, AI_MORE[k][1]));
        techs('StartingTechs', 'First technologies'); (d.ExclusiveTechIds || []).forEach(k => own('tech', k, 'Technologies only for this empire'));
        if (d.HomeSystem) { const pl = d.HomeSystem.Planets || []; if (!d.HomeSystem.Name) err('The home system needs a name.'); if (!has(STARS, String(d.HomeSystem.StarType))) err('Choose the star of the home system.');
          if (pl.some((a, i) => !int(a.Orbit) || a.Orbit < 0 || a.Orbit > 8 || (i && a.Orbit <= pl[i - 1].Orbit))) err('Home system: orbits go from 0 to 8, and each planet needs a higher one than the planet before it.');
          if (pl.some(a => !a.Name || !has(HOME_PLANETS, a.Type))) err('Home system: every planet needs a name and a type.'); if (d.PreferredPlanetType !== -1 && !pl.some(a => a.Type === d.PreferredPlanetType)) err(`Home system: one planet must be of the type of the home world, ${PLANETS[d.PreferredPlanetType] || '?'}.`); }
        if (p.pics?.[picKey(x, 'emblem')] && /[\\/:*?"<>|]|^\.|[. ]$/.test(d.FactionName || '')) err('The emblem goes in a folder with the name of the empire, so the name cannot have signs such as / : ? or end with a dot.');
        if (p.pics?.[picKey(x, 'standing')] && !FACTION_IDS[d.FactionId]) warn('The standing picture is left out: it only works with a number from the list.');
      }
      if (x.kind === 'ruler') {
        const E = codes(d.Effects), A = codes(d.Ai); if (!E.length) err('Give the trait at least one effect.'); E.forEach(([c, n]) => { if (!has(EFFECT_CODES, c)) err(`Effects: "${c}" does not exist.`); else if (!n) err(`Effects: ${EFFECT_CODES[c][0]} needs a number.`); });
        if (!A.length) err('Choose at least one AI behavior. Without that, the trait does not load.'); A.forEach(([c, n]) => { if (!has(AI_CODES, c)) err(`AI behavior: "${c}" does not exist.`); else if (!n) err(`AI behavior: ${AI_CODES[c]} needs a number.`); else if (Math.abs(n) > 120) warn(`AI behavior: ${AI_CODES[c]} usually stays below 120.`); }); text('Blurb', 'The short text');
        if (has(RULERS, d.Name) || of(p, 'ruler').some(y => y !== x && y.data.Name === d.Name)) err(`There is already a ruler trait called ${d.Name}.`);
      }
      if (x.kind === 'governor') { one('Polarity', 'Trait type', { Positive: 1, Negative: 1 }); const g = Object.keys(GOVERNOR).filter(k => has(d, k)); if (!g.length) warn('This trait does nothing yet.'); g.forEach(k => { if (!int(d[k]) || !d[k]) err(`${GOVERNOR[k][0]} needs a number.`); }); }
      if (x.kind === 'building') {
        if (!FREE_BUILDINGS.includes(d.BuildingIndex)) err(`The building slot must be one of ${FREE_BUILDINGS.join(', ')}.`); if (of(p, 'building').some(y => y !== x && y.data.BuildingIndex === d.BuildingIndex)) err('Two buildings have the same number.');
        text('Description', 'The description'); if (d.FactionId !== -1) own('empire', d.FactionId, 'Who can build it'); if (!d.EffectType) err('Choose what it makes.'); else if (!has(BUILDING_MAKES, d.EffectType)) warn(`This tool cannot check "${d.EffectType}". The guide only shows EnergyIncome and Food.`);
        range('MaxPerPlanet', 'Limit per planet', 1, 100); range('BuildTicks', 'Build time', 1, 1e5); Object.keys(TIER_LISTS).filter(k => has(d, k)).forEach(k => { if (!Array.isArray(d[k]) || d[k].length !== (d.TierJobs || []).length || d[k].some(n => !int(n) || n < 0)) err(`${TIER_LISTS[k]}: write a whole number, 0 or more, for every level.`); });
        if (!d.StartUnlocked && !of(p, 'tech').some(t => (t.data.UnlocksPlanetBuildings || []).includes(d.Key))) warn('Nobody can build this yet. Allow it from the first day, or let a technology open it.');
      }
      if (x.kind === 'tech') {
        one('Category', 'Field', BRANCHES); text('Description', 'The description'); if (!d.Branch) err('Choose a branch.'); range('Tier', 'Tier', 1, 5); range('Weight', 'Weight', 0, 1e6); range('ResearchCost', 'Research cost', 1, 1e8); if (d.Weight === 0) warn('The card is never dealt. Only an event could give it.'); if (d.Weight === 100000) warn('These are test numbers. Put the real ones back.');
        const t = d.ModifierTypes || [], v = d.ModifierValues || []; if (t.length !== v.length) err('Every bonus needs a number.'); t.forEach((m, i) => { if (!has(BONUSES, m)) err(`"${m}" is not a bonus in the guide.`); else if (!int(v[i]) || !v[i]) err(`${BONUSES[m][0]} needs a number.`); }); Object.keys(TECH_MORE).filter(k => has(d, k)).forEach(k => { if (!int(d[k]) || d[k] <= 0) err(`${TECH_MORE[k][0]} needs a number above 0.`); });
        techs('Prerequisites', 'Required technologies'); (d.UnlocksPlanetBuildings || []).forEach(k => own('building', k, 'Opens a building')); (d.UnlocksRareResources || []).forEach(k => { if (!has(RARE, k)) err(`"${k}" is not a rare resource.`); }); (d.UnlocksMegastructureTypes || []).forEach(k => { if (!has(MEGA, k)) err(`"${k}" is not a megastructure.`); });
        for (const [k, l] of [['UnlocksUnitTypes', 'ship'], ['UnlocksBuildingTypes', 'station'], ['UnlocksModules', 'station module']]) (d[k] || []).forEach(v => { if (!String(v).trim()) err(`Opens a ${l}: write its name or remove the line.`); else if (k !== 'UnlocksUnitTypes' || !has(SHIPS, v)) warn(`This tool cannot check the ${l} “${v}”. A wrong name stops all mods.`); });
        const m = {}; (d.EntityModifiers || []).forEach(e => { m[e.ModType] = e.ModValue; });
        if (d.IsShipComponent) { one('ComponentSize', 'Size', SIZES); if (!(m.Weapon > 0 || m.Shield > 0 || m.Armor > 0)) err('The ship part needs a strength.'); if (has(m, 'Weapon')) { one('WeaponCategory', 'Kind of weapon', WEAPONS); range('WeaponRange', 'Range', 1, 1000); if (!(m.FireRate > 0)) err('Time between shots must be above 0.'); if (!d.FxLike) warn('Without the look of another weapon, yours gets a plain look.'); else if (has(m, 'Weapon') && d.FxLike && ['unknown', 'gone'].includes(techState(p, d.FxLike).kind)) warn(`This tool does not know the weapon "${d.FxLike}". A wrong name stops all mods.`); } }
        if (d.IsRepeatable) range('MaxRepeats', 'How many times', 1, 1000);
        const mine = of(p, 'empire').some(e => (e.data.ExclusiveTechIds || []).includes(d.Key)); if (d.IsExclusive && !mine) err('Only for one empire: choose which one. Now nobody can research it.'); if (!d.IsExclusive && mine) err('An empire lists this technology as its own, but the technology is open to all.');
        if (!t.length && !d.IsShipComponent && !Object.keys(TECH_MORE).some(k => has(d, k)) && !['UnlocksPlanetBuildings', 'UnlocksRareResources', 'UnlocksMegastructureTypes', 'UnlocksUnitTypes', 'UnlocksBuildingTypes', 'UnlocksModules'].some(k => d[k]?.length) && !d.GrantsTerraform && !d.GrantsFederation) warn('This technology gives nothing yet.');
      }
      if (x.kind === 'crisis') {
        const b = BEHAVIORS[d.Behavior]; if (!b) err('Choose the type of crisis.'); else {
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
  return { LOGO_AT, logoOf, logoBox, TEXTS, textsOf, ALERTS_AT, alertsOf, alertsBox, nameUp, HEX, sketchBook, styleList, roundRole, cleanLook, cleanWindow, MENU_BUTTONS, fxButtons, fxNum, fxSpeed, FX_READY, MENU_ORDER, menuOrder, KINDS, COLORS, SHIPSETS, ETHICS, GOVERNMENTS, RULERS, FAITHS, ORIGINS, PLANETS, HOME_PLANETS, STARS, SHIPS, FACTION_IDS, TECHS, STRENGTHS, FOCUS, AI_MORE, EFFECT_CODES, AI_CODES, GOVERNOR, BRANCHES, TIERS, BONUSES, TECH_MORE, RARE, MEGA, WEAPONS, SIZES, FREE_BUILDINGS, BUILDING_MAKES, TIER_LISTS, BEHAVIORS, INVADERS, LIMITS, MENU, HIDEABLE, CORNERS, SLOTS, KNOWN,
    list, of, title, find, make, story, rekey, governmentFits, picKey, interfaceFiles, fileData, pathOf, files, kindOf, adoptPictures, codes, codeText, validate, search, techState, STYLES, STYLE_COLORS, rolesOf, FONTS, FONTS2, LOOKS, MAP_ICONS, MENU_BUTTONS, panelFile, corners, roundable, eachEl, picFile, idName };
})();
