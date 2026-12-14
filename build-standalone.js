'use strict';

const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { extname, join } = require('node:path');

const readText = (file) => readFileSync(join(__dirname, file), 'utf8').replace(/\r\n?/g, '\n');
const hash = (text) => "'sha256-" + createHash('sha256').update(text).digest('base64') + "'";
const mimeTypes = { '.ttf': 'font/ttf', '.jpg': 'image/jpeg', '.png': 'image/png' };

let html = readText('index.html');
const stylesheet = '<link rel="stylesheet" href="styles.css">';
const scriptTags = [...html.matchAll(/<script defer src="([^"\n]+)"><\/script>/g)];
assert.ok(html.includes(stylesheet) && html.includes('</body>') && scriptTags.length > 0);
for (const directive of ["script-src 'self'", "style-src 'self'", "font-src 'self'"]) {
  assert.ok(html.includes(directive), `Missing policy directive ${directive}`);
}

const css = '\n' + readText('styles.css').replace(/url\("([^"\n]+)"\)/g, (_, file) => {
  const type = mimeTypes[extname(file)];
  assert.ok(type, `Unknown asset type for ${file}`);
  const data = readFileSync(join(__dirname, file)).toString('base64');
  return `url("data:${type};base64,${data}")`;
});
assert.doesNotMatch(css, /<\/style\b/i);

const scripts = scriptTags.map(([tag, file]) => {
  html = html.replace(tag, '');
  const source = '\n' + readText(file);
  assert.doesNotMatch(source, /<\/script\b/i);
  return source;
});

const fontLicenses = ['fonts/geologica-OFL.txt', 'fonts/redaction-10-OFL.txt'].map(readText).join('\n');
html = html
  .replace("script-src 'self'", `script-src ${scripts.map(hash).join(' ')}`)
  .replace("style-src 'self'", `style-src ${hash(css)}`)
  .replace("font-src 'self'", 'font-src data:')
  .replace(stylesheet, () => `<!-- Embedded font licenses\n${fontLicenses}-->\n  <style>${css}</style>`)
  .replace('</body>', () => `${scripts.map(source => `<script>${source}</script>`).join('\n')}\n</body>`);

const output = join(__dirname, 'dist');
mkdirSync(output, { recursive: true });
writeFileSync(join(output, 'estimate-generator.html'), html);
console.log('Built dist/estimate-generator.html');
