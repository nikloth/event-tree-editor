// Joins src/ into one file that opens with a double-click. Run: node build.js
const fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
const html = read('index.html')
  .replace('/*STYLE*/', () => '\n' + read('style.css'))
  .replace('/*LICENSE*/', () => '\n' + fs.readFileSync(path.join(__dirname, 'LICENSE'), 'utf8'))
  .replace('/*CORE*/', () => '\n' + read('core.js'))
  .replace('/*EXAMPLES*/', () => '\n' + read('examples.js'))
  .replace('/*APP*/', () => '\n' + read('app.js'));
fs.writeFileSync(path.join(__dirname, 'Event-Tree-Editor.html'), html);
console.log('Built Event-Tree-Editor.html', (html.length / 1024).toFixed(0) + ' KB');
