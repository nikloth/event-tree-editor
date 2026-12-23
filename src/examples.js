/* Finished example mods to open, play and take apart. Free to copy into any mod, no credit needed. */
const Examples = (() => {
  const human = { type: 'negate', children: [{ type: 'is_ai_controlled' }] };
  const gain = (resource, amount) => ({ type: 'add_resource', resource, amount });
  const cost = (resource, amount) => [{ resource, amount }];
  return [
    {
      key: 'decision', name: 'One decision', about: 'The simplest event: one question, two answers and an ending.',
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
      key: 'branching', name: 'Branching story', about: 'One event with several paths, a wait and three endings.',
      shows: 'Costs, a second decision after half a year, two answers that share an ending, and an event that waits until the second year.',
      events: [{
        schema_version: 1, id: 'example_silent_station', start: 'signal',
        entry: { scope: 'faction', chance: 50, trigger: { type: 'all', children: [human, { type: 'tick_at_least', tick: 720 }] } },
        steps: {
          signal: { kind: 'action', title: 'The Silent Station', text: 'A research station that vanished from the charts decades ago has started to transmit again. The message is one word, repeated: "Ready."', next: 'approach' },
          approach: { kind: 'choice', title: 'The Silent Station', text: 'The station answers no calls. The council of {faction_name} must decide what to do with it.', fallback: 'ignore', choices: [
            { id: 'repair', text: 'Send engineers to restore it', preview: 'Costs 100 Energy. The work will take half a year.', costs: cost('Energy', 100), next: 'repairs' },
            { id: 'salvage', text: 'Cut it up for parts', preview: 'Gain 100 Alloy. Approval falls by 5.', effects: [gain('Alloy', 100), { type: 'decrease_approval', amount: 5 }], next: 'scrapped' },
            { id: 'ignore', text: 'Mark it as a hazard', preview: 'Nothing happens.', next: 'silence' }] },
          repairs: { kind: 'wait', ticks: 360, next: 'awake' },
          awake: { kind: 'choice', title: 'The Station Wakes', text: 'The engineers have power back. The old crew left everything behind: finished research, and a farewell to the people at home.', fallback: 'research', choices: [
            { id: 'research', text: 'Study the research', preview: 'Gain 200 Science.', effects: [gain('Science', 200)], next: 'restored' },
            { id: 'farewell', text: 'Broadcast the farewell', preview: 'Approval rises by 10.', effects: [{ type: 'increase_approval', amount: 10 }], next: 'restored' }] },
          restored: { kind: 'end', title: 'Lights in the Dark', text: 'The station is back on the charts, and its lights can be seen from the shipping lanes.' },
          scrapped: { kind: 'end', title: 'Good Metal', text: 'The hull becomes plating for new ships. Families of the lost crew hear of it from the news.' },
          silence: { kind: 'end', title: 'Still Ready', text: 'The station keeps sending its one word. After a few weeks, nobody listens.' },
        },
      }],
    },
    {
      key: 'chain', name: 'Two-part story', about: 'Two events, where an answer in the first unlocks the second.',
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
            { id: 'words', text: 'Ask for a good word', preview: 'Gain 50 Influence. Approval rises by 5.', effects: [gain('Influence', 50), { type: 'increase_approval', amount: 5 }] }] },
        },
      }],
    },
  ];
})();
