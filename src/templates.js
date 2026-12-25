/* Skeletons for a new event: the steps are there, the texts are yours to write. */
const Templates = (() => {
  const gain = (amount, resource = 'Minerals') => ({ type: 'add_resource', resource, amount });
  const yes = (next, x = {}) => ({ id: 'choice_1', text: 'First answer', preview: '', ...x, next });
  const no = next => ({ id: 'choice_2', text: 'Second answer', preview: 'Nothing happens.', ...(next ? { next } : {}) });
  const ask = (first, second = no()) => ({ kind: 'choice', title: '', text: '', fallback: second.id, choices: [first, second] });
  const end = (title, ...effects) => ({ kind: 'end', title, text: '', ...(effects.length ? { effects } : {}) });
  return [
    { key: 'empty', name: 'Empty', about: 'Build it from scratch.', steps: () => ({ start: { kind: 'choice', title: '', text: '', choices: [] } }) },
    { key: 'message', name: 'Message', about: 'Only tells the player something.', steps: () => ({ start: end('') }) },
    { key: 'decision', name: 'One decision', about: 'Two answers, one with a reward.', steps: () => ({
      start: ask(yes('step_2', { preview: 'Gain 100 Minerals.', effects: [gain(100)] })), step_2: end('Ending') }) },
    { key: 'paths', name: 'Two paths', about: 'Each answer has its own ending.', steps: () => ({
      start: ask(yes('step_2'), { ...no('step_3'), preview: '' }), step_2: end('First ending'), step_3: end('Second ending') }) },
    { key: 'second', name: 'Two decisions', about: 'The first answer leads to another choice.', steps: () => ({
      start: ask(yes('step_2')), step_2: { ...ask(yes('step_3'), { ...no('step_4'), preview: '' }), title: 'Second decision' }, step_3: end('First ending'), step_4: end('Second ending') }) },
    { key: 'wait', name: 'Pay now, gain later', about: 'A cost, half a year of waiting, a reward.', steps: () => ({
      start: ask(yes('step_2', { preview: 'Costs 100 Energy. Takes half a year.', costs: [{ resource: 'Energy', amount: 100 }] })), step_2: { kind: 'wait', ticks: 360, next: 'step_3' }, step_3: end('Result', gain(200)) }) },
    { key: 'risk', name: 'Take a risk', about: 'Chance picks a good or a bad ending.', steps: () => ({
      start: ask(yes('step_2', { preview: 'It may go well or badly.' })), step_2: { kind: 'branch', weighted: true, fallback: 'step_3', branches: [{ id: 'good', weight: 50, next: 'step_3' }, { id: 'bad', weight: 50, next: 'step_4' }] },
      step_3: end('Good result', gain(200)), step_4: end('Bad result', { type: 'decrease_approval', amount: 100 }) }) },
    { key: 'ship', name: 'Science ship', about: 'Starts with a survey, then the ship works.', scope: 'survey', months: { step_2: [2, 3] }, steps: () => ({
      start: ask(yes('step_2', { preview: 'Your science ship stays here for a few months.' })), step_2: { kind: 'research', title: 'Work on site', text: '', next: 'step_3', abandon: 'step_4' },
      step_3: end('What the ship found', gain(200, 'Science')), step_4: end('Left behind') }) },
  ];
})();
