(() => {
  'use strict';

  const format = 'estimate-generator-history';
  const businessFields = ['businessName', 'businessLicense', 'businessAddr1', 'businessAddr2', 'businessPhone', 'businessEmail'];

  function validateEntries(entries) {
    if (!Array.isArray(entries)) throw new Error('The backup is missing its estimate list.');
    const seen = new Set();
    for (const e of entries) {
      if (!e || typeof e.historyId !== 'string' || !/^\d{1,10}(-\d{1,10}){3}$/.test(e.historyId)
          || seen.has(e.historyId) || !Number.isSafeInteger(e.savedAt)
          || typeof e.estimateNumber !== 'string' || !/^\d{4}$/.test(e.estimateNumber)
          || !['estimateDate', 'clientName', 'clientAddr1', 'clientAddr2', 'grandTotal'].every(k => typeof e[k] === 'string')
          || !businessFields.every(k => typeof e.business?.[k] === 'string')
          || typeof e.itemizePricing !== 'boolean' || !Array.isArray(e.lineItems) || e.lineItems.length > 100
          || !e.lineItems.every(item => Number.isSafeInteger(item?.id) && item.id > 0
            && typeof item.description === 'string' && (item.amount === undefined || typeof item.amount === 'string'))) {
        throw new Error('The backup contains an invalid or repeated estimate.');
      }
      seen.add(e.historyId);
    }
    return entries;
  }

  function createBackup(entries) {
    return JSON.stringify({ format, version: 1, entries: validateEntries(entries) });
  }

  function readBackup(raw) {
    const data = JSON.parse(raw);
    if (data?.format !== format || data.version !== 1) throw new Error('Unsupported estimate backup.');
    return validateEntries(data.entries);
  }

  function restoreHistory(entries, exists, save) {
    let added = 0;
    let skipped = 0;
    try {
      for (const entry of entries) {
        if (exists(entry.historyId)) skipped++;
        else {
          save(entry);
          added++;
        }
      }
    } catch {
      return { added, skipped, failed: true };
    }
    return { added, skipped, failed: false };
  }

  const api = { createBackup, readBackup, restoreHistory };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else globalThis.historyBackup = api;
})();
