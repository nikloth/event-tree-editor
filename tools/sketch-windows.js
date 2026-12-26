// Makes src/windows.txt: a sketch of every window of ORION, so that the tool can draw them.
// A sketch has sizes, places, styles, colors and the names of parts. The texts, pictures and actions of the game are left out.
// Run after an update of the game: node tools/sketch-windows.js <folder UI/Prefabs of the game> <version of the game>
const fs = require('fs'), path = require('path');
const [, , dir, version] = process.argv; if (!dir || !version) { console.log('node tools/sketch-windows.js <UI/Prefabs> <version>'); process.exit(1); }
const N = (o, k) => Math.round((Number(o[k]) || 0) * 100) / 100, some = a => a.some(Boolean) ? a : undefined;
const color = (o, ...k) => N(o, k[3]) > 0 ? [...k.slice(0, 3).map(x => Math.round(255 * Math.min(1, Math.max(0, Number(o[x]) || 0)))), N(o, k[3])] : undefined;
function sketch(o) {
  const t = N(o, 'Type'), own = color(o, 'R', 'G', 'B', 'A'), bg = color(o, 'BgR', 'BgG', 'BgB', 'BgA'), says = [1, 2, 7].includes(t) && typeof o.Text === 'string' && o.Text.trim();
  const x = {
    n: o.Name || undefined, t: t || undefined, role: o.StyleRole || undefined, v: o.Visible ? 1 : undefined, dir: N(o, 'Direction') || undefined,
    w: some([N(o, 'WidthKind'), N(o, 'WidthValue')]), h: some([N(o, 'HeightKind'), N(o, 'HeightValue')]), p: some(['PadTop', 'PadRight', 'PadBottom', 'PadLeft'].map(k => Math.max(0, N(o, k)))), g: Math.max(0, N(o, 'ChildGap')) || undefined,
    ax: N(o, 'AlignX') || undefined, ay: N(o, 'AlignY') || undefined, f: o.Floating ? [Math.max(0, N(o, 'FloatAnchor')), N(o, 'OffsetX'), N(o, 'OffsetY')] : undefined,
    fs: says ? N(o, 'FontSize') || undefined : undefined, reg: says && /Regular/.test(o.FontPath || '') ? 1 : undefined, cs: N(o, 'CornerStyle') || undefined,
    // Only what kind of text it is: 1 words, 2 words in capitals, 3 a number, 4 a sign such as an arrow, 5 an empty value, 6 a plus, 7 a minus.
    x: !says ? undefined : /^-{2,}$/.test(says) ? 5 : says === '+' ? 6 : says === '-' ? 7 : !/[a-z]{2}/i.test(says) ? (/\d/.test(says) ? 3 : 4) : says === says.toUpperCase() ? 2 : 1,
    bc: color(o, 'BorderR', 'BorderG', 'BorderB', 'BorderA'), b: some(['BorderTop', 'BorderRight', 'BorderBottom', 'BorderLeft'].map(k => N(o, k))), rd: some(['TL', 'TR', 'BR', 'BL'].map(k => N(o, 'Radius' + k))),
  };
  if (!x.b) delete x.bc;
  if (t === 1) { x.fg = own; x.bg = bg; } else { if (t !== 4) x.bg = own; if (says) x.fg = bg; }
  const c = (o.Children || []).filter(k => k && typeof k === 'object').map(sketch); if (c.length) x.c = c;
  return x;
}
const out = {};
for (const f of fs.readdirSync(dir).sort()) if (/\.clayprefab$/.test(f)) { const o = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8').replace(/^\ufeff/, '')); if (o.Root) out[f.slice(0, -11)] = sketch(o.Root); }
// Packed, because the page carries it along.
const text = JSON.stringify({ version, windows: out });
fs.writeFileSync(path.join(__dirname, '../src/windows.txt'), require('zlib').deflateRawSync(text, { level: 9 }).toString('base64') + '\n');
console.log(Object.keys(out).length, 'windows');
