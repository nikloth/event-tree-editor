/* Finished example mods to open, play and take apart. Free to copy into any mod, no credit needed. */
const Examples = (() => {
  const human = { type: 'negate', children: [{ type: 'is_ai_controlled' }] };
  const gain = (resource, amount) => ({ type: 'add_resource', resource, amount });
  const cost = (resource, amount) => [{ resource, amount }];
  // Start rules for a survey of one type of planet, until its lamp has been found.
  const survey = (planet_type, flag) => ({ scope: 'survey', unmarked: true, repeat: 'once_per_site', chance: 250, trigger: { type: 'all', children: [{ type: 'planet_type_is', planet_type }, { type: 'negate', children: [{ type: 'has_flag', flag }] }] } });
  const lit = flag => ({ type: 'set_flag', flag }), months = (variable, min, max) => ({ type: 'roll_variable', variable, min, max });
  const lamps = { id: 'example_lamps', title: 'The Lamplighters', chapters: 2 }, site = { site: { required: true } };
  return [
    {
      key: 'decision', group: 'Basics', name: 'One decision', about: 'The simplest event: one question, two answers and an ending.',
      shows: 'An answer with a reward, a free default answer, and a rule that only human players get it.',
      events: [{
        schema_version: 1, id: 'example_drifting_cargo', start: 'found',
        entry: { scope: 'faction', chance: 100, trigger: human },
        steps: {
          found: { kind: 'choice', title: 'Drifting Cargo', text: 'Patrol ships of {faction_name} have found sealed containers tumbling through empty space. No beacon, no owner, no wreck nearby.', fallback: 'leave', choices: [
            { id: 'open', text: 'Bring them in', preview: 'Gain 150 Minerals.', effects: [gain('Minerals', 150)], next: 'opened' },
            { id: 'leave', text: 'Leave them alone', preview: 'Nothing happens.' }] },
          opened: { kind: 'end', title: 'Honest Ore', text: 'The containers hold refined ore, neatly packed. Nobody ever comes to ask for it.' },
        },
      }],
    },
    {
      key: 'branching', group: 'Basics', name: 'Branching story', about: 'One event with several paths, a wait and three endings.',
      shows: 'Costs, a second decision after half a year, two answers that share an ending, and an event that waits until the second year.',
      events: [{
        schema_version: 1, id: 'example_silent_station', start: 'signal',
        entry: { scope: 'faction', chance: 50, trigger: { type: 'all', children: [human, { type: 'tick_at_least', tick: 720 }] } },
        steps: {
          signal: { kind: 'action', title: 'The Silent Station', text: 'A research station that vanished from the charts decades ago has started to transmit again. The message is one word, repeated: "Ready."', next: 'approach' },
          approach: { kind: 'choice', title: 'The Silent Station', text: 'The station answers no calls. The council of {faction_name} must decide what to do with it.', fallback: 'ignore', choices: [
            { id: 'repair', text: 'Send engineers to restore it', preview: 'Costs 100 Energy. The work will take half a year.', costs: cost('Energy', 100), next: 'repairs' },
            { id: 'salvage', text: 'Cut it up for parts', preview: 'Gain 100 Alloy. Approval falls by 5%.', effects: [gain('Alloy', 100), { type: 'decrease_approval', amount: 50 }], next: 'scrapped' },
            { id: 'ignore', text: 'Mark it as a hazard', preview: 'Nothing happens.', next: 'silence' }] },
          repairs: { kind: 'wait', ticks: 360, next: 'awake' },
          awake: { kind: 'choice', title: 'The Station Wakes', text: 'The engineers have power back. The old crew left everything behind: finished research, and a farewell to the people at home.', fallback: 'research', choices: [
            { id: 'research', text: 'Study the research', preview: 'Gain 200 Science.', effects: [gain('Science', 200)], next: 'restored' },
            { id: 'farewell', text: 'Broadcast the farewell', preview: 'Approval rises by 10%.', effects: [{ type: 'increase_approval', amount: 100 }], next: 'restored' }] },
          restored: { kind: 'end', title: 'Lights in the Dark', text: 'The station is back on the charts, and its lights can be seen from the shipping lanes.' },
          scrapped: { kind: 'end', title: 'Good Metal', text: 'The hull becomes plating for new ships. Families of the lost crew hear of it from the news.' },
          silence: { kind: 'end', title: 'Still Ready', text: 'The station keeps sending its one word. After a few weeks, nobody listens.' },
        },
      }],
    },
    {
      key: 'rivals', group: 'Basics', name: 'Computer empires choose', about: 'One event that every empire can get, with answers that computer empires pick more or less often.',
      shows: 'A start during a war, how often computer empires pick each answer, and a time limit of three months for the player.',
      events: [{
        schema_version: 1, id: 'example_arms_dealer', start: 'offer',
        entry: { scope: 'faction', chance: 100, trigger: { type: 'at_war' } },
        steps: {
          offer: { kind: 'choice', title: 'The Arms Dealer', text: 'A trader with no flag asks for a meeting. Wars are good for business, and {faction_name} is in one.', timeout_ticks: 180, fallback: 'refuse', choices: [
            { id: 'buy', text: 'Buy the armour plates', preview: 'Costs 200 Energy. Gain 150 Alloy.', ai_weight: 5, costs: cost('Energy', 200), effects: [gain('Alloy', 150)], next: 'bought' },
            { id: 'seize', text: 'Seize the cargo', preview: 'Gain 150 Alloy. Approval falls by 10%.', ai_weight: 2, effects: [gain('Alloy', 150), { type: 'decrease_approval', amount: 100 }], next: 'seized' },
            { id: 'refuse', text: 'Send the trader away', preview: 'Nothing happens.', ai_weight: 3 }] },
          bought: { kind: 'end', title: 'Fair Trade', text: 'The plates are good. The trader leaves the same evening, towards the other side of the front.' },
          seized: { kind: 'end', title: 'No Refunds', text: 'The cargo is yours. Pictures of the arrest are on every screen by morning.' },
        },
      }],
    },
    {
      key: 'contact', group: 'Ways to start', name: 'Meeting another empire', about: 'One event that starts the first time an empire meets another.',
      shows: 'A start by first contact, a cost for the better reward, and a short message.',
      events: [{
        schema_version: 1, id: 'example_first_words', start: 'greeting',
        entry: { scope: 'first_contact', trigger: human },
        steps: {
          greeting: { kind: 'choice', title: 'First Words', text: 'For the first time, somebody out there has answered. All of {faction_name} waits to hear what is said next.', fallback: 'listen', choices: [
            { id: 'celebrate', text: 'Declare a day of celebration', preview: 'Costs 100 Food. Approval rises by 15%.', costs: cost('Food', 100), effects: [{ type: 'increase_approval', amount: 150 }], next: 'party' },
            { id: 'listen', text: 'Record everything', preview: 'Gain 100 Science.', effects: [gain('Science', 100), { type: 'notify', text: 'Every word of the first contact is now on record.' }] }] },
          party: { kind: 'end', title: 'Not Alone', text: 'The lights stay on all night, from the capital to the smallest outpost.' },
        },
      }],
    },
    {
      key: 'colony', group: 'Ways to start', name: 'Founding a colony', about: 'One event that starts when an empire founds a colony.',
      shows: 'A start by a new colony, the name of the planet in the text, and a wait before the ending.',
      events: [{
        schema_version: 1, id: 'example_first_harvest', start: 'landing',
        entry: { scope: 'colony_founded', trigger: human },
        steps: {
          landing: { kind: 'choice', title: 'First Harvest', text: 'The settlers on {planet_name} have one field ready before winter. They ask what they should plant.', fallback: 'grain', choices: [
            { id: 'grain', text: 'Plant food', preview: 'Gain 150 Food after half a year.', next: 'grain_grows' },
            { id: 'flowers', text: 'Plant flowers from home', preview: 'Stability rises by 5% after half a year.', next: 'flowers_grow' }] },
          grain_grows: { kind: 'wait', ticks: 360, next: 'full' },
          flowers_grow: { kind: 'wait', ticks: 360, next: 'bloom' },
          full: { kind: 'end', title: 'Full Stores', text: 'The first harvest on {planet_name} is in, and there is enough to share.', effects: [gain('Food', 150)] },
          bloom: { kind: 'end', title: 'In Bloom', text: 'There is colour on {planet_name} now. More settlers unpack for good.', effects: [{ type: 'increase_stability', amount: 50 }] },
        },
      }],
    },
    {
      key: 'again', group: 'Ways to start', name: 'An event that returns', about: 'One event about a planet that can happen again after two years.',
      shows: 'A check for each planet, a repeat with a pause of two years, and a rule that the empire owns three planets.',
      events: [{
        schema_version: 1, id: 'example_storm_season', start: 'storm',
        entry: { scope: 'planet', chance: 20, repeat: 'repeatable', cooldown_ticks: 1440, trigger: { type: 'all', children: [human, { type: 'planet_count_at_least', count: 3 }] } },
        steps: {
          storm: { kind: 'choice', title: 'Storm Season', text: 'The sky over {planet_name} has turned dark. The harbour can be closed in time, but only just.', fallback: 'wait', choices: [
            { id: 'close', text: 'Close the harbour', preview: 'Costs 75 Minerals. Approval rises by 5%.', costs: cost('Minerals', 75), effects: [{ type: 'increase_approval', amount: 50 }] },
            { id: 'wait', text: 'Hope it passes', preview: 'Stability falls by 5%.', effects: [{ type: 'decrease_stability', amount: 50 }] }] },
        },
      }],
    },
    {
      key: 'expedition', group: 'Science ships', name: 'Risky survey', about: 'One event: a science ship finds something, stays to work on it, and chance decides if it ends well or badly.',
      shows: 'A start by survey, work for a science ship, a result that depends on chance, and endings that give something. These parts come from the game itself, not from the public guide.',
      events: [{
        schema_version: 1, id: 'example_buried_archive', start: 'signal',
        entry: { scope: 'survey', unmarked: true, repeat: 'once_per_site', chance: 250, trigger: { type: 'planet_type_is', planet_type: 'Barren' } },
        variables: { digging: 0, opening: 0 }, targets: { site: { required: true } },
        steps: {
          signal: { kind: 'choice', title: 'Signal Under the Dust', text: 'Your science ship has picked up a signal from deep below {planet_name}. It repeats every eleven hours, and it is not natural.', fallback: 'ignore', choices: [
            { id: 'stay', text: 'Stay and dig', preview: 'Your science ship stays and works here for a few months.', next: 'digging' },
            { id: 'ignore', text: 'Log it and move on', preview: 'Nothing happens.', next: 'left' }],
          effects: [{ type: 'roll_variable', variable: 'digging', min: 2, max: 3 }, { type: 'roll_variable', variable: 'opening', min: 3, max: 4 }] },
          digging: { kind: 'research', title: 'Digging Down', text: 'The drones cut a shaft through the rock. The signal gets louder.', months_from: 'digging', next: 'archive', abandon: 'left' },
          archive: { kind: 'choice', title: 'The Buried Archive', text: 'At the bottom lies an archive with its power still on. One door is sealed from the inside.', fallback: 'copy', choices: [
            { id: 'copy', text: 'Copy what we can read', preview: 'Gain 400 Science.', effects: [gain('Science', 400)], next: 'copied' },
            { id: 'open', text: 'Open the sealed door', preview: 'More months of work. It may pay well or go badly.', next: 'opening' }] },
          opening: { kind: 'research', title: 'The Sealed Door', text: 'The door was built to be opened slowly. Your crew takes its time.', months_from: 'opening', next: 'behind', abandon: 'left' },
          behind: { kind: 'branch', weighted: true, fallback: 'lesson', branches: [{ id: 'good', weight: 65, next: 'lesson' }, { id: 'bad', weight: 35, next: 'collapse' }] },
          lesson: { kind: 'end', title: 'Eleven Hours', text: 'The signal was a lesson, repeated for anyone who would listen. Now somebody has.', effects: [gain('Science', 900), { type: 'increase_approval', amount: 100 }] },
          collapse: { kind: 'end', title: 'The Shaft Falls In', text: 'The door was holding up the roof. Everyone got out, but the archive did not.', effects: [gain('Science', 100), { type: 'decrease_approval', amount: 150 }] },
          copied: { kind: 'end', title: 'A Good Day of Work', text: 'The copies fill a library. The door stays shut, and the signal goes on.' },
          left: { kind: 'end', title: 'A Line in the Log', text: 'The ship flies on. The signal becomes one line in a very long report.' },
        },
      }],
    },
    {
      key: 'chain', group: 'Chains', name: 'Two-part story', about: 'Two events, where an answer in the first unlocks the second.',
      shows: 'A flag that remembers the answer, and a chain that joins both events as chapters. Look at it under All events.',
      events: [{
        schema_version: 1, id: 'example_envoy_part1', start: 'stranded',
        entry: { scope: 'faction', chance: 100, trigger: human },
        chain: { id: 'example_envoy', title: 'The Stranded Envoy', chapters: 2 },
        steps: {
          stranded: { kind: 'choice', title: 'The Stranded Envoy', text: 'A small ship with a dead engine asks {faction_name} for help. The only passenger says they are an envoy, and will not say whose.', fallback: 'refuse', choices: [
            { id: 'help', text: 'Repair the ship', preview: 'Costs 100 Energy. This may be remembered.', costs: cost('Energy', 100), effects: [{ type: 'set_flag', flag: 'example_envoy_helped' }], next: 'leaves' },
            { id: 'refuse', text: 'Turn them away', preview: 'Nothing is spent.' }] },
          leaves: { kind: 'end', title: 'Safe Travels', text: 'The envoy bows, asks for your name twice, and leaves.' },
        },
      }, {
        schema_version: 1, id: 'example_envoy_part2', start: 'returns',
        entry: { scope: 'faction', chance: 100, trigger: { type: 'has_flag', flag: 'example_envoy_helped' } },
        chain: { id: 'example_envoy', title: 'The Stranded Envoy', chapters: 2 },
        steps: {
          returns: { kind: 'action', chapter: 2, title: 'The Envoy Returns', text: 'The same small ship is back, this time with an escort. The envoy has not forgotten {faction_name}.', next: 'gift' },
          gift: { kind: 'choice', title: 'The Envoy Returns', text: '"You helped before you knew who I was," says the envoy. "Choose your thanks."', fallback: 'alloy', choices: [
            { id: 'alloy', text: 'Accept the cargo', preview: 'Gain 200 Alloy.', effects: [gain('Alloy', 200)] },
            { id: 'words', text: 'Ask for a good word', preview: 'Gain 50 Influence. Approval rises by 5%.', effects: [gain('Influence', 50), { type: 'increase_approval', amount: 50 }] }] },
        },
      }],
    },
    {
      key: 'sequels', group: 'Chains', name: 'Two different sequels', about: 'Three events, where each answer in the first leads to its own chapter 2.',
      shows: 'Two flags that lead to two different events, both chapter 2, and an answer that ends the whole story. Look at it under Whole chain.',
      events: [{
        schema_version: 1, id: 'example_sleepers_part1', start: 'found',
        entry: { scope: 'faction', chance: 100, trigger: human },
        chain: { id: 'example_sleepers', title: 'The Sleeping Ship', chapters: 2 },
        steps: {
          found: { kind: 'choice', title: 'The Sleeping Ship', text: 'An old colony ship drifts into the space of {faction_name}. Its engines are cold, but four hundred sleepers are still alive on board.', fallback: 'leave', choices: [
            { id: 'wake', text: 'Wake the sleepers', preview: 'Costs 100 Food. They will need time to settle.', costs: cost('Food', 100), effects: [{ type: 'set_flag', flag: 'example_sleepers_woken' }] },
            { id: 'strip', text: 'Take the spare parts', preview: 'Gain 150 Alloy. Someone may notice.', effects: [gain('Alloy', 150), { type: 'set_flag', flag: 'example_sleepers_robbed' }] },
            { id: 'leave', text: 'Let it drift on', preview: 'Nothing happens.' }] },
        },
      }, {
        schema_version: 1, id: 'example_sleepers_part2_woken', start: 'settled',
        entry: { scope: 'faction', chance: 100, trigger: { type: 'has_flag', flag: 'example_sleepers_woken' } },
        chain: { id: 'example_sleepers', title: 'The Sleeping Ship', chapters: 2 },
        steps: {
          settled: { kind: 'choice', chapter: 2, title: 'New Neighbours', text: 'The sleepers have found homes among the people of {faction_name}. Now they ask how they can repay you.', fallback: 'teach', choices: [
            { id: 'teach', text: 'Teach us what you know', preview: 'Gain 200 Science.', effects: [gain('Science', 200)] },
            { id: 'nothing', text: 'You owe us nothing', preview: 'Approval rises by 10%.', effects: [{ type: 'increase_approval', amount: 100 }] }] },
        },
      }, {
        schema_version: 1, id: 'example_sleepers_part2_robbed', start: 'found_out',
        entry: { scope: 'faction', chance: 100, trigger: { type: 'has_flag', flag: 'example_sleepers_robbed' } },
        chain: { id: 'example_sleepers', title: 'The Sleeping Ship', chapters: 2 },
        steps: {
          found_out: { kind: 'choice', chapter: 2, title: 'Rude Awakening', text: 'The colony ship woke its crew by itself. They have counted their spare parts, and they know who took them.', fallback: 'deny', choices: [
            { id: 'pay', text: 'Pay for the parts', preview: 'Costs 150 Minerals. Approval rises by 5%.', costs: cost('Minerals', 150), effects: [{ type: 'increase_approval', amount: 50 }] },
            { id: 'deny', text: 'Deny everything', preview: 'Approval falls by 10%.', effects: [{ type: 'decrease_approval', amount: 100 }] }] },
        },
      }],
    },
    {
      key: 'lamps', group: 'Science ships', name: 'Collect two of three', about: 'Four events: science ships search for three old lamps, and finding any two of them starts the finale.',
      shows: 'Endings that start the next chapter, a finale that needs two of three finds, a step that depends on the origin of the empire, and bonuses every month. These parts come from the game itself, not from the public guide.',
      events: [{
        schema_version: 1, id: 'example_lamps_ice', start: 'found', entry: survey('Arctic', 'example_lamps_ice_lit'), chain: lamps, variables: { melting: 0 }, targets: site,
        steps: {
          found: { kind: 'choice', chapter: 1, title: 'A Light in the Ice', text: 'Deep in the ice of {planet_name} stands a tower with a dark lamp at the top. It was built to be seen from very far away.', fallback: 'leave', choices: [
            { id: 'melt', text: 'Melt a way in', preview: 'Your science ship stays for a few months.', next: 'melting' },
            { id: 'leave', text: 'Leave it dark', preview: 'Nothing happens. There may be others like it.', next: 'left' }],
          effects: [months('melting', 2, 4)] },
          melting: { kind: 'research', title: 'Slow Water', text: 'The crew melts the ice one metre at a time. The tower is older than the ice around it.', months_from: 'melting', next: 'lit', abandon: 'left' },
          lit: { kind: 'end', title: 'The First Switch', text: 'There is only one switch. The lamp comes on at once, and points at an empty part of the sky.', effects: [gain('Science', 200), lit('example_lamps_ice_lit')] },
          left: { kind: 'end', title: 'Still Dark', text: 'The ship flies on, and the tower goes back to waiting.' },
        },
      }, {
        schema_version: 1, id: 'example_lamps_sea', start: 'found', entry: survey('Ocean', 'example_lamps_sea_lit'), chain: lamps, variables: { diving: 0 }, targets: site,
        steps: {
          found: { kind: 'choice', chapter: 1, title: 'The Drowned Lamp', text: 'The sea of {planet_name} has risen since someone built a lamp on its shore. Now it lies under two kilometres of water.', fallback: 'leave', choices: [
            { id: 'dive', text: 'Send divers down', preview: 'Your science ship stays for a few months. The old glass may break.', next: 'diving' },
            { id: 'leave', text: 'Leave it to the fish', preview: 'Nothing happens. There may be others like it.', next: 'left' }],
          effects: [months('diving', 3, 4)] },
          diving: { kind: 'research', title: 'Two Kilometres Down', text: 'Every dive takes a day. The divers clean the glass by hand.', months_from: 'diving', next: 'pressure', abandon: 'left' },
          pressure: { kind: 'branch', weighted: true, fallback: 'lit', branches: [{ id: 'holds', weight: 70, next: 'lit' }, { id: 'breaks', weight: 30, next: 'broken' }] },
          lit: { kind: 'end', title: 'Light Under Water', text: 'The glass holds. The whole bay glows green, and the light points at the same empty part of the sky.', effects: [gain('Science', 250), lit('example_lamps_sea_lit')] },
          broken: { kind: 'end', title: 'Cracked Glass', text: 'The glass breaks as the lamp warms up. The divers bring home the pieces, and a good story.', effects: [gain('Science', 50)] },
          left: { kind: 'end', title: 'Out of Reach', text: 'The ship flies on, and the sea keeps its lamp.' },
        },
      }, {
        schema_version: 1, id: 'example_lamps_rock', start: 'found', entry: survey('Barren', 'example_lamps_rock_lit'), chain: lamps, variables: { repairs: 0 }, targets: site,
        steps: {
          found: { kind: 'choice', chapter: 1, title: 'The Broken Lamp', text: 'A lamp lies on its side in the dust of {planet_name}. Whoever built it left tools next to it, as if they meant to come back.', fallback: 'leave', choices: [
            { id: 'repair', text: 'Repair it', preview: 'Costs 100 Alloy. Your science ship stays for a few months.', costs: cost('Alloy', 100), next: 'repairs' },
            { id: 'leave', text: 'Leave the tools where they are', preview: 'Nothing happens. There may be others like it.', next: 'left' }],
          effects: [months('repairs', 2, 3)] },
          repairs: { kind: 'research', title: 'Borrowed Tools', text: 'The old tools still fit. The crew learns the work as it goes.', months_from: 'repairs', next: 'lit', abandon: 'left' },
          lit: { kind: 'end', title: 'Standing Again', text: 'The lamp stands up and lights. It turns by itself until it points at an empty part of the sky.', effects: [gain('Science', 200), lit('example_lamps_rock_lit')] },
          left: { kind: 'end', title: 'Left in the Dust', text: 'The ship flies on. The tools are still there for the next visitor.' },
        },
      }, {
        schema_version: 1, id: 'example_lamps_finale', start: 'answer',
        entry: { scope: 'faction', trigger: { type: 'flags_at_least', flags: ['example_lamps_ice_lit', 'example_lamps_sea_lit', 'example_lamps_rock_lit'], count: 2 } }, chain: lamps,
        steps: {
          answer: { kind: 'choice', chapter: 2, title: 'Something Answers', text: 'The lamps you lit all point at the same empty part of the sky. Last night, something there blinked back at {faction_name}.', fallback: 'watch', choices: [
            { id: 'reply', text: 'Blink back', preview: 'Someone may know who you are.', next: 'who' },
            { id: 'watch', text: 'Watch and take notes', preview: 'Gain 2 Science every month.', effects: [{ type: 'add_modifier', modifier: 'ScienceIncomeMonthly', value: 2 }], next: 'notes' }] },
          who: { kind: 'branch', fallback: 'strangers', branches: [{ id: 'family', condition: { type: 'has_origin', origin: 'LostColony' }, next: 'family' }] },
          family: { kind: 'end', title: 'They Know This Signal', text: 'The answer is a greeting in an old form of your own language. The lamps were lit for you, so that you could find the way home.', effects: [{ type: 'add_modifier', modifier: 'HappinessMonthly', value: 2 }, { type: 'increase_approval', amount: 200 }] },
          strangers: { kind: 'end', title: 'The Lamplighters', text: 'The answer is a list of places, each with a lamp. At the bottom there is an empty line, and it seems to be meant for you.', effects: [{ type: 'add_modifier', modifier: 'InfluenceIncomeMonthly', value: 1 }, gain('Science', 300)] },
          notes: { kind: 'end', title: 'Night Shift', text: 'The light blinks every night at the same time. A whole school of astronomers grows up around it.' },
        },
      }],
    },
    {
      key: 'weapon', kind: 'Technologies', name: 'A weapon of your own', about: 'One technology that puts a new gun in the ship designer.',
      shows: 'A ship part, a technology that must come first, and the usual price for its tier. The whole mod is one technology.', events: [],
      build(p) {
        const x = Parts.make(p, 'tech', 'Politely Worded Cannon'); Object.assign(x.data, { Description: 'Every shell carries a short letter of apology. The apology arrives slightly after the shell.', Category: 'Engineering', Branch: 'Weapons', Tier: 3, ResearchCost: Parts.TIERS[3][0], Weight: Parts.TIERS[3][1], Prerequisites: ['heavy_railgun'],
          IsShipComponent: true, WeaponCategory: 'Kinetic', ComponentSize: 'Medium', WeaponRange: 50, EntityModifiers: [{ ModType: 'Weapon', ModValue: 2800 }, { ModType: 'FireRate', ModValue: 11 }], FxLike: 'railgun' });
        delete x.data.ModifierTypes; delete x.data.ModifierValues; p.parts = [x];
      },
    },
    {
      key: 'traits', kind: 'Empires', name: 'Two odd personalities', about: 'A ruler who naps through crises, and a governor who counts everything twice.',
      shows: 'A trait with a good and a bad side, for rulers and for governors.', events: [],
      build(p) {
        const a = Parts.make(p, 'ruler', 'Champion Napper'); Object.assign(a.data, { Effects: 'Appr+60 InfP-40', Ai: 'Hos-60 Dip+30', Blurb: 'Nothing is urgent after lunch.' });
        const b = Parts.make(p, 'governor', 'Counts Twice'); Object.assign(b.data, { EnergyMult: 150, BuildSpeed: -100 }); p.parts = [a, b];
      },
    },
{
      key: 'overhaul', kind: 'Interface', name: 'A complete overhaul', about: 'Warm colors, round corners, soft buttons and scrollbars to match in the whole game, with a small panel on the map.',
      shows: 'A ready-made look, colors for every style, round corners and a panel of your own.', events: [],
      build: p => { const x = Parts.make(p, 'interface', 'Interface'), { name, about, ...look } = structuredClone(Parts.LOOKS.warm); Object.assign(x.data, look, { scroll: '#A35B42', panels: [{ screen: 'Campaign', at: 6, x: 60, y: 60, w: 320, items: [{ id: 'title', t: 'text', text: 'Before you end the year', main: true, color: '#D97757' }, { id: 'line', t: 'line', color: '#4A4843' }, { id: 'one', t: 'text', text: 'Is every science ship busy?' }, { id: 'two', t: 'text', text: 'Does every colony have a governor?' }] }] }); p.parts = [x]; },
    },
    {
      key: 'calm', kind: 'Interface', name: 'Every window in one calm style', about: 'Violet on night blue. The sections of a window become cards, and the main menu is only text with a light around Continue.',
      shows: 'Restyling every window from a few choices, alerts beside the ship panel, and hiding a part the game shows twice.', events: [],
      build: p => { const x = Parts.make(p, 'interface', 'Interface'), d = x.data; Object.assign(d, { accent: '#B9A5FF', round: 16 }); Whole.set(d, { back: '#0D0B18' }); d.fx = { trace: 'one', lap: 3 }; d.alerts = { at: 'panel', w: 480 }; d.win.SpeedControls = { ...d.win.SpeedControls, hud_system_banner: { Remove: true } }; p.parts = [x]; },
    },
    {
      key: 'bars', kind: 'Interface', name: 'The menu on the right', about: 'Deep blue glass, with the menu on the right, your lists on the left, and the time at the top under the resources.',
      shows: 'Moving the bars of the map. The windows that open next to them move along.', events: [],
      build: p => { const x = Parts.make(p, 'interface', 'Interface'), { name, about, ...look } = structuredClone(Parts.LOOKS.glacier); Object.assign(x.data, look, { bars: { side: 'right', res: 'top', time: 'top' }, scroll: '#4F86AB' }); p.parts = [x]; },
    },
    {
      key: 'look', kind: 'Interface', name: 'A new look for the game', about: 'A green interface with a greeting in the main menu.',
      shows: 'Color, menu and texts. It never changes how the game plays.', events: [],
      build(p) { const x = Parts.make(p, 'interface', 'Interface'); Object.assign(x.data, { accent: '#5FD38A', first: 'button_new_game', badge: 'WELCOME BACK, COMMANDER', panel: 'DID YOU FEED THE CREW?' }); p.parts = [x]; },
    },
    {
      key: 'empire', kind: 'Empires', name: 'An empire of your own', about: 'An empire of gardeners with a ruler trait, a building, a technology and an event that only they get.',
      shows: 'How the parts of a mod point to each other. Every part is optional: a mod can be only an empire.', events: [],
      build(p) {
        const add = (kind, name, data) => { const x = Parts.make(p, kind, name); Object.assign(x.data, data); p.parts = [...Parts.list(p), x]; return x.data; };
        const e = add('empire', 'Moss Assembly', { Description: 'They never learned to throw anything away. Their first ship grew from the roots of their oldest tree, and it still needs watering.', Color: 'moss', ShipPrefix: 'MAS', LeaderName: 'Head Gardener Ilo Fern', RulerTrait: 'Patient Gardener', PreferredPlanetType: 'jungle',
          Ethics: [{ Id: 'Ecologist', Level: 'Extreme' }, { Id: 'Pacifist', Level: 'Held' }], Aggressiveness: 50, Curiosity: 500, Greed: 200 });
        add('ruler', 'Patient Gardener', { Effects: 'F+80 Stab+20', Ai: 'Eco+50 Hos-40', Blurb: 'Waits a century for a good harvest.' });
        const b = add('building', 'Root Cellar', { Description: 'Keeps the harvest fresh. Makes 8 / 16 / 24 food a month when fully staffed.', EffectType: 'Food', FactionId: e.Key }); delete b.StartUnlocked;
        add('tech', 'Living Cellars', { Description: 'Walls that grow back. Opens the Root Cellar.', Category: 'Society', Branch: 'Ecology', ModifierTypes: ['FoodOutput'], ModifierValues: [50], UnlocksPlanetBuildings: [b.Key] });
        p.events.push({ uid: Core.uid(), data: { schema_version: 1, id: p.prefix + '_first_bloom', start: 'bloom', entry: { scope: 'faction', faction_id: e.FactionId, trigger: { type: 'tick_at_least', tick: 720 } }, steps: {
          bloom: { kind: 'choice', title: 'The Ship Is in Bloom', text: 'Your first ship has flowers for the first time in forty years. The crew asks if they may stay in port until the petals fall.', fallback: 'fly', choices: [
            { id: 'stay', text: 'Let them stay', preview: 'Costs 50 Energy. Approval rises by 10%.', costs: cost('Energy', 50), effects: [{ type: 'increase_approval', amount: 100 }] },
            { id: 'fly', text: 'Flowers can fly too', preview: 'Gain 50 Food.', effects: [gain('Food', 50)] }] } } } });
      },
    },
    {
      key: 'crisis', kind: 'Crises', name: 'A crisis for the galaxy', about: 'A silence spreads from star to star. Every empire has to help to end it.',
      shows: 'A crisis without an enemy, and the story window where players help. The test version starts it early.', events: [],
      build(p) {
        const x = Parts.make(p, 'crisis', 'The Long Quiet'); Object.assign(x.data, { Variants: ['One by one, the radio stations on the rim stop answering.', 'A whole system has gone silent, and nobody there seems to mind.'], SiteCount: 3, HoldMonths: 9 }); p.parts = [x];
        const data = Parts.story(p, x); data.steps.response.text = '{crisis_status}\n\nPeople in the quiet systems stop talking, then stop working, then forget to eat. Research and engineering must both be complete to wake them.'; x.data.Story = data.id; p.events.push({ uid: Core.uid(), data });
      },
    },
  ];
})();
