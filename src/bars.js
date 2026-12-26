  /* ================= the whole game from a few choices, and the places of the bars ================= */
  function wholeForm(d) {
    const o = d.whole, put = (v, key) => edit(() => Whole.set(d, v), key ? { key: 'p.whole.' + key, light: true } : {}), tick = (k, l, about) => h('label.opt', null, h('input', { type: 'checkbox', 'data-k': 'p.whole.' + k, checked: !!o[k], onchange: e => put({ [k]: e.target.checked }) }), h('span', null, l, h('small', null, about)));
    const turn = on => { edit(() => Whole.set(d, on ? {} : null)); if (on) toast('Every part of the game now follows your colors.'); };
    return [h('h2.sec', null, 'Clean up the whole game'), h('label.opt', null, h('input', { type: 'checkbox', 'data-k': 'p.whole', checked: !!o, onchange: e => turn(e.target.checked) }), h('span', null, 'Restyle every window from a few choices', h('small', null, 'Calm surfaces without frames, clear main buttons, quiet labels and bright values. Takes the place of a look. What you change by hand afterwards stays.'))),
      !o ? null : h('div.group', null,
        h('div.lbl', null, 'Background color'), h('div.line', { style: 'margin-bottom:4px' }, h('input.swatch', { type: 'color', 'aria-label': 'Background color', 'data-k': 'p.whole.back', value: o.back, oninput: e => put({ back: e.target.value.toUpperCase() }, 'back'), onchange: () => render() }), h('span.mono', null, o.back)),
        h('p.hint', { style: 'margin:0 0 10px' }, Whole.darkEnough(o.back) !== o.back.toUpperCase() ? `Too light for the light texts of the game, so ${Whole.darkEnough(o.back)} is used.` : 'All surfaces are made from this and the accent color below.'),
        h('div.lbl', null, 'How solid windows are: ', h('span', null, o.solid + '%')), h('input', { type: 'range', min: 50, max: 100, 'data-k': 'p.whole.solid', 'aria-label': 'How solid windows are', value: o.solid, oninput: e => { put({ solid: Number(e.target.value) }, 'solid'); e.target.previousSibling.lastChild.textContent = e.target.value + '%'; }, onchange: () => render() }), o.solid < 85 ? h('p.hint', { style: 'margin:0 0 8px' }, 'Below 85% the map shows through, and texts get harder to read.') : null,
        tick('space', 'Space between the sections of a window', 'Sections become cards next to each other.'), tick('menu', 'Main menu with only text', 'Without boxes and without the dark fade.'))];
  }
  const BAR_NAMES = { ResourceBar: 'Resources', NavigationBar: 'Menu bar', ShortcutStrip: 'Menu bar', Outliner: 'Lists', SpeedControls: 'Time' };
  let barsOpen = true;
  /* The bars of the game on the map, from the sketches, where the mod puts them. */
  function realBars(d, x) {
    if (!sketchReady || !has(sketches, 'ResourceBar')) return null; const on = lookTab === 'bars';
    const windows = on && barsOpen ? ['MapLayers', 'FleetInspector', 'SystemOverview'] : [];
    return [...windows, 'NavigationBar', 'ShortcutStrip', 'Outliner', 'ResourceBar', 'SpeedControls'].map(W => {
      const e = drawer(d, x, { mine: d.win?.[W] || {}, W })(winOf(W), null, 0, []); if (!e) return null; e.classList.add('gamebar'); e.setAttribute('aria-hidden', 'true'); if (windows.includes(W)) { e.classList.add('example'); return e; }
      return on ? Object.assign(e, dragBar(d, W, e)) : e;
    }).filter(Boolean);
  }
  const setBar = (d, k, v) => edit(() => { const b = { ...Whole.barsOf(d), [k]: v }; if (b.side === 'left' && b.res === 'top' && b.time === 'bottom') delete d.bars; else d.bars = b; });
  /* Drag a bar to the other side of the screen. */
  function dragBar(d, W, e) {
    let from = null; const up = W === 'ResourceBar' || W === 'SpeedControls', home = e.style.transform; e.classList.add('canmove'); e.title = `${BAR_NAMES[W]}: drag to the other side`;
    return { onpointerdown: v => { if (v.button) return; v.preventDefault(); e.setPointerCapture(v.pointerId); from = [v.clientX, v.clientY]; }, onpointermove: v => { if (from) e.style.transform = up ? `translate(0,${v.clientY - from[1]}px)` : `translate(${v.clientX - from[0]}px,0)`; }, onpointercancel: () => { from = null; e.style.transform = home; },
      onpointerup: v => { if (!from) return; from = null; e.style.transform = home; const r = $('#lookscreen').getBoundingClientRect(), b = Whole.barsOf(d), second = up ? v.clientY > r.top + r.height / 2 : v.clientX > r.left + r.width / 2, k = W === 'ResourceBar' ? 'res' : W === 'SpeedControls' ? 'time' : 'side', to = up ? (second ? 'bottom' : 'top') : (W === 'Outliner' ? !second : second) ? 'right' : 'left'; if (b[k] !== to) setBar(d, k, to); } };
  }
  function barsTab(d) {
    const b = Whole.barsOf(d), one = (k, l, about, opts) => [h('div.lbl', { id: 'bar-' + k }, l), h('div.seg', { role: 'group', 'aria-labelledby': 'bar-' + k }, opts.map(([v, t]) => h('button', { 'data-k': `p.bar.${k}.${v}`, 'aria-pressed': String(b[k] === v), class: b[k] === v ? 'on' : '', onclick: () => setBar(d, k, v) }, t))), h('p.hint', { style: 'margin:4px 0 14px' }, about)];
    return [h('h2.sec', null, 'Where the bars are'), h('p.hint', { style: 'margin:0 0 10px' }, 'Choose here, or drag a bar in the preview. The windows that open next to a bar move along, so nothing ends up under it.'),
      one('side', 'Menu bar', 'The lists of planets and fleets go to the other side.', [['left', 'Left'], ['right', 'Right']]), one('res', 'Resources', 'Your income and the capacity below it.', [['top', 'Top'], ['bottom', 'Bottom']]), one('time', 'Time', 'The speed, the date and the log. On the same side as the resources it goes next to them.', [['top', 'Top'], ['bottom', 'Bottom']]),
      h('label.row.nw', null, h('input', { type: 'checkbox', 'data-k': 'p.bar.open', checked: barsOpen, onchange: e => { barsOpen = e.target.checked; render(); } }), h('span', null, 'Show a few open windows in the preview')),
      d.bars ? h('div.row', { style: 'margin-top:12px' }, h('button', { 'data-k': 'p.bar.reset', onclick: () => edit(() => { delete d.bars; }) }, 'As in the game')) : null,
      h('p.hint', { style: 'margin:14px 0 0' }, 'New, and not yet tried in ORION. Start a campaign with your mod and open a few windows before you share it.')];
  }
