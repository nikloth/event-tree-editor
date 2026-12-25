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
      key: 'expedition', name: 'Science expedition', about: 'Send a full team, send a small crew or stay home. How you prepare decides what comes back.',
      shows: 'Two waits that lead to different results, a big reward for an early cost, and a risk that is told before the player picks it.',
      events: [{
        schema_version: 1, id: 'example_buried_archive', start: 'signal',
        entry: { scope: 'faction', chance: 50, trigger: { type: 'all', children: [human, { type: 'tick_at_least', tick: 360 }] } },
        steps: {
          signal: { kind: 'choice', title: 'Signal Under the Ice', text: 'A research vessel of {faction_name} has picked up a signal from beneath the ice of a dead moon. It repeats every eleven hours, and it is not natural.', fallback: 'ignore', choices: [
            { id: 'full_team', text: 'Send a full team with survey drones', preview: 'Costs 200 Energy. They return in half a year, well prepared.', costs: cost('Energy', 200), next: 'full_away' },
            { id: 'small_crew', text: 'Send the small crew we have', preview: 'Free, but risky. They return in three months.', next: 'small_away' },
            { id: 'ignore', text: 'Log it and move on', preview: 'Nothing happens.', next: 'logged' }] },
          full_away: { kind: 'wait', ticks: 360, title: 'Expedition Under Way', text: 'The drones are mapping the ice.', next: 'archive' },
          archive: { kind: 'choice', title: 'The Buried Archive', text: 'The drones found a safe way down. Below the ice lies an archive, older than any known empire, with its power still on.', fallback: 'study', choices: [
            { id: 'study', text: 'Study it where it stands', preview: 'Gain 1000 Science.', effects: [gain('Science', 1000)], next: 'studied' },
            { id: 'strip', text: 'Bring the hull home', preview: 'Gain 400 Alloy. Approval falls by 5.', effects: [gain('Alloy', 400), { type: 'decrease_approval', amount: 5 }], next: 'stripped' }] },
          small_away: { kind: 'wait', ticks: 180, title: 'Expedition Under Way', text: 'The crew reports thin ice.', next: 'trapped' },
          trapped: { kind: 'choice', title: 'Trapped Below', text: 'Without drones, the crew did not see the crack in time. The ice has closed above them, and they have air for a few weeks.', fallback: 'abandon', choices: [
            { id: 'rescue', text: 'Launch a rescue', preview: 'Costs 300 Energy. Gain 300 Science from their notes.', costs: cost('Energy', 300), effects: [gain('Science', 300)], next: 'rescued' },
            { id: 'abandon', text: 'It is too dangerous', preview: 'Approval falls by 15.', effects: [{ type: 'decrease_approval', amount: 15 }], next: 'lost' }] },
          studied: { kind: 'end', title: 'Eleven Hours', text: 'The signal was a lesson, repeated for anyone who would listen. Now somebody has.' },
          stripped: { kind: 'end', title: 'Silence on the Moon', text: 'The hull is stronger than anything our yards can make. The signal has stopped.' },
          rescued: { kind: 'end', title: 'Everyone Home', text: 'The crew is safe, and their notes describe a door in the ice. Nobody has volunteered to go back yet.' },
          lost: { kind: 'end', title: 'Eleven Names', text: 'The names of the crew are read aloud in the capital. The signal still repeats, every eleven hours.' },
          logged: { kind: 'end', title: 'A Line in the Log', text: 'The vessel flies on. The signal becomes one line in a very long report.' },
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
    {
      key: 'sequels', name: 'Two different sequels', about: 'Three events, where each answer in the first leads to its own chapter 2.',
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
            { id: 'nothing', text: 'You owe us nothing', preview: 'Approval rises by 10.', effects: [{ type: 'increase_approval', amount: 10 }] }] },
        },
      }, {
        schema_version: 1, id: 'example_sleepers_part2_robbed', start: 'found_out',
        entry: { scope: 'faction', chance: 100, trigger: { type: 'has_flag', flag: 'example_sleepers_robbed' } },
        chain: { id: 'example_sleepers', title: 'The Sleeping Ship', chapters: 2 },
        steps: {
          found_out: { kind: 'choice', chapter: 2, title: 'Rude Awakening', text: 'The colony ship woke its crew by itself. They have counted their spare parts, and they know who took them.', fallback: 'deny', choices: [
            { id: 'pay', text: 'Pay for the parts', preview: 'Costs 150 Minerals. Approval rises by 5.', costs: cost('Minerals', 150), effects: [{ type: 'increase_approval', amount: 5 }] },
            { id: 'deny', text: 'Deny everything', preview: 'Approval falls by 10.', effects: [{ type: 'decrease_approval', amount: 10 }] }] },
        },
      }],
    },
  ];
})();
