// Joins src/ into one file that opens with a double-click. Run: node build.js
const fs = require('fs'), crypto = require('crypto'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
for (const f of ['core.js', 'techs.js', 'whole.js', 'parts.js', 'suite.js', 'windows.js', 'bars.js', 'saving.js', 'combine.js', 'examples.js', 'templates.js', 'blueprints.js', 'app.js']) new (require('vm').Script)(read(f), { filename: f }); // stops here when a file has a typing mistake
const html = read('index.html')
  .replace('/*STYLE*/', () => '\n' + read('style.css'))
  .replace('/*LICENSE*/', () => '\n' + fs.readFileSync(path.join(__dirname, 'LICENSE'), 'utf8'))
  .replace('/*WINDOWS*/', () => read('windows.txt').trim())
  .replace('/*CORE*/', () => '\n' + read('core.js') + '\n' + read('techs.js') + '\n' + read('whole.js') + '\n' + read('parts.js'))
  .replace('/*EXAMPLES*/', () => '\n' + read('examples.js') + '\n' + read('templates.js') + '\n' + read('blueprints.js'))
  .replace('/*APP*/', () => '\n' + read('app.js').replace('/*SUITE*/', () => read('suite.js') + '\n' + read('windows.js') + '\n' + read('bars.js') + '\n' + read('saving.js') + '\n' + read('combine.js')));
for (const [, s] of html.matchAll(/<script>([^]*?)<\/script>/g)) new (require('vm').Script)(s, { filename: 'joined script' }); // and here when two files use the same name
// The version is a fingerprint of the page. Open pages compare theirs with version.json to notice an update.
const version = crypto.createHash('sha256').update(html).digest('hex').slice(0, 12);
fs.writeFileSync(path.join(__dirname, 'index.html'), html.replace('__VERSION__', version));
fs.writeFileSync(path.join(__dirname, 'version.json'), JSON.stringify({ version }) + '\n');
console.log('Built index.html', (html.length / 1024).toFixed(0) + ' KB');
