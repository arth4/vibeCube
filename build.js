// build index.html: src/shell.html with /*__CUBLIB__*/ and /*__UI__*/ inlined
const fs = require('fs'), path = require('path');
const HERE = __dirname;
let html = fs.readFileSync(path.join(HERE, 'src', 'shell.html'), 'utf8');
const lib = fs.readFileSync(path.join(HERE, 'src', 'cubelib.js'), 'utf8');
const ui = fs.readFileSync(path.join(HERE, 'src', 'ui.js'), 'utf8');
// build stamp: shown on the start screen and in every failure message - the ?v=N
// query param is only a cache-buster and says nothing about which build ran.
// Bump this on every push.
const VCB_VER = '1.11';
// __CUBLIB_SRC: the solver source as a string, so ui.js can spin it up in a Web Worker.
// __VCB_V must be set BEFORE ui.js runs (ui.js reads it at top level).
html = html.replace('/*__CUBLIB__*/', () => lib)
  .replace('/*__UI__*/', () => 'window.__VCB_V=' + JSON.stringify(VCB_VER) + ';\n' + ui + '\nwindow.__CUBLIB_SRC=' + JSON.stringify(lib) + ';');
if (html.indexOf('/*__') >= 0) { console.error('unreplaced placeholder left in index.html'); process.exit(1); }
fs.writeFileSync(path.join(HERE, 'index.html'), html);
console.log('index.html:', (html.length / 1024).toFixed(1) + ' KB');
