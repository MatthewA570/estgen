const test = require('node:test');
const assert = require('node:assert/strict');
const { readBackup, restoreHistory } = require('../history-backup.js');

const entry = {
  historyId: '1-2-3-4', savedAt: 123, estimateNumber: '1234', estimateDate: '12/11/2026',
  clientName: 'Client', clientAddr1: '', clientAddr2: '', grandTotal: '25', itemizePricing: false,
  business: { businessName: 'Shop', businessLicense: '', businessAddr1: '', businessAddr2: '', businessPhone: '', businessEmail: '' },
  lineItems: [{ id: 1, description: 'Repair', amount: '25' }]
};
const backup = entries => JSON.stringify({ format: 'estimate-generator-history', version: 1, entries });
const second = { ...entry, historyId: '2-3-4-5' };

test('restores new estimates and keeps local revisions on repeated imports', () => {
  const store = new Map([[entry.historyId, 'local revision']]);
  const restore = () => restoreHistory(readBackup(backup([entry, second])), id => store.has(id), e => store.set(e.historyId, e));
  assert.deepEqual(restore(), { added: 1, skipped: 1, failed: false });
  assert.deepEqual(restore(), { added: 0, skipped: 2, failed: false });
  assert.equal(store.get(entry.historyId), 'local revision');
  assert.deepEqual(store.get(second.historyId), second);
});

test('rejects invalid records, duplicate IDs and unsupported files before import', () => {
  for (const raw of [backup([entry, { ...second, lineItems: [null] }]), backup([entry, entry]), '{}', 'null', '{']) {
    assert.throws(() => readBackup(raw));
  }
});

test('reports partial progress on storage failure so restore can be retried', () => {
  const result = restoreHistory([entry, second], () => false, e => {
    if (e === second) throw new Error('Quota exceeded');
  });
  assert.deepEqual(result, { added: 1, skipped: 0, failed: true });
});
