'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

require('../pdf-generator.js');

const sampleEstimate = {
  business: {
    name: 'Example Builders LLC',
    details: ['License TEST-123', '100 Example Avenue', 'Example City, NY 10001'],
    hasLicense: true
  },
  client: ['Test Client', '42 Client Street'],
  items: ['Planning, labor, materials, cleanup, and final inspection.'],
  total: '$1,250.00',
  date: '8/18/2026',
  number: '1234'
};

test('production HTML uses only local scripts', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const sources = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(sources, ['pdf-generator.js', 'history-backup.js', 'app.js']);
  assert.match(html, /script-src 'self'/);
  assert.doesNotMatch(html, /\son(?:click|input|change|submit)=/i);
});

test('creates a structurally complete PDF', async () => {
  const blob = globalThis.createEstimatePdf(sampleEstimate);
  const pdf = Buffer.from(await blob.arrayBuffer()).toString('latin1');

  assert.ok(pdf.startsWith('%PDF-1.4'));
  assert.ok(pdf.endsWith('%%EOF'));
  assert.match(pdf, /\/Type \/Catalog/);
  assert.match(pdf, /\/Type \/Page\b/);
  assert.match(pdf, /\(EXAMPLE BUILDERS LLC\)/);
  assert.match(pdf, /\(\$1,250\.00\)/);
});

test('paginates large estimates and escapes PDF control characters', async () => {
  const estimate = {
    ...sampleEstimate,
    items: Array.from({ length: 100 }, (_, index) =>
      `Item ${index + 1}: prep (phase A) \\ labor and materials for a detailed project scope.`
    )
  };
  const blob = globalThis.createEstimatePdf(estimate);
  const pdf = Buffer.from(await blob.arrayBuffer()).toString('latin1');
  const pageCount = (pdf.match(/\/Type \/Page\b/g) || []).length;

  assert.ok(pageCount >= 3);
  assert.equal((pdf.match(/\/MediaBox \[0 0 595\.28 841\.89\]/g) || []).length, pageCount);
  assert.ok(pdf.includes('prep \\(phase A\\) \\\\ labor'));
  assert.doesNotMatch(pdf, /\/JavaScript|\/JS\b/);
});

test('shows itemized amounts and repeats the amount heading on continuation pages', async () => {
  const items = Array.from({ length: 70 }, (_, index) => `Task ${index + 1}`);
  const itemAmounts = items.map((_, index) => index === 0 ? '$0.00' : '$1.05');
  const blob = globalThis.createEstimatePdf({ ...sampleEstimate, items, itemAmounts, total: '$72.45' });
  const pdf = Buffer.from(await blob.arrayBuffer()).toString('latin1');

  assert.ok((pdf.match(/\(Amount\)/g) || []).length > 1);
  assert.match(pdf, /\(\$0\.00\)/);
  assert.match(pdf, /\(\$1\.05\)/);
  assert.match(pdf, /\(\$72\.45\)/);
});

test('keeps a long itemized description and its price on printable pages', async () => {
  const items = [Array.from({ length: 100 }, (_, index) => `Scope line ${index + 1}`).join('\n')];
  const blob = globalThis.createEstimatePdf({ ...sampleEstimate, items, itemAmounts: ['$1,250.00'] });
  const pdf = Buffer.from(await blob.arrayBuffer()).toString('latin1');

  assert.match(pdf, /\(Scope line 100\)/);
  assert.doesNotMatch(pdf, / -\d+\.\d+ Tm /);
  assert.equal((pdf.match(/\(\$1,250\.00\)/g) || []).length, 2);
});
