// guard: the two inlined scripts in index.html must parse (no DOM needed)
const fs = require('fs');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
let failed = 0;
scripts.forEach((s, i) => {
  try { new Function(s); console.log('script', i, 'syntax OK (' + s.length + ' chars)'); }
  catch (e) { console.log('script', i, 'SYNTAX ERROR:', e.message); failed = 1; }
});
process.exit(failed);
