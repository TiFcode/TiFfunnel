const fs = require('fs');
const esbuild = require('esbuild');

const result = esbuild.buildSync({
  entryPoints: ['src/game.js'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020'],
  write: false,
});

const js = result.outputFiles[0].text;
const shellHtml = fs.readFileSync('shell.html', 'utf8');
if (!shellHtml.includes('/*BUNDLE*/')) {
  throw new Error('shell.html missing /*BUNDLE*/ placeholder');
}
const outHtml = shellHtml.replace('/*BUNDLE*/', () => js.replace(/<\/script/gi, '<\\/script'));
fs.writeFileSync('index.html', outHtml, 'utf8');
console.log(`Built index.html (${(Buffer.byteLength(outHtml, 'utf8') / 1024).toFixed(1)} KB)`);
