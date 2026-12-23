// build index.html: src/shell.html with /*__CUBLIB__*/ and /*__UI__*/ inlined
const fs = require('fs'), path = require('path');
const HERE = __dirname;
let html = fs.readFileSync(path.join(HERE, 'src', 'shell.html'), 'utf8');
const lib = fs.readFileSync(path.join(HERE, 'src', 'cubelib.js'), 'utf8');
const ui = fs.readFileSync(path.join(HERE, 'src', 'ui.js'), 'utf8');
html = html.replace('/*__CUBLIB__*/', () => lib).replace('/*__UI__*/', () => ui);
if (html.indexOf('/*__') >= 0) { console.error('unreplaced placeholder left in index.html'); process.exit(1); }
fs.writeFileSync(path.join(HERE, 'index.html'), html);
console.log('index.html:', (html.length / 1024).toFixed(1) + ' KB');
