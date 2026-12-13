(() => {
  'use strict';

  const SETTINGS_KEY = 'estimate-generator:business:v1';
  const ESTIMATE_KEY = 'estimate-generator:estimate:v2';
  const LEGACY_ESTIMATE_KEY = 'estGen_data';
  const HISTORY_PREFIX = 'estimate-generator:history:v1:';
  const MAX_ITEMS = 100;
  const MAX_TOTAL_CENTS = 99_999_999_999;
  const currency = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' });

  const businessFieldIds = [
    'businessName', 'businessLicense', 'businessAddr1',
    'businessAddr2', 'businessPhone', 'businessEmail'
  ];
  const estimateFieldIds = ['clientName', 'clientAddr1', 'clientAddr2', 'grandTotalInput'];

  let lineItems = [];
  let historyId = null;
  let historicalProfile = false;
  let nextId = 1;
  let estimateDate = formatDate(new Date());
  let estimateNumber = createEstimateNumber();
  let dragSourceIndex = null;
  let saveTimer;

  const byId = (id) => document.getElementById(id);
  const textValue = (id) => byId(id).value.trim();

  function formatDate(date) {
    return new Intl.DateTimeFormat(undefined, {
      year: 'numeric', month: 'numeric', day: 'numeric'
    }).format(date);
  }

  function createEstimateNumber() {
    const values = new Uint32Array(1);
    if (globalThis.crypto?.getRandomValues) {
      globalThis.crypto.getRandomValues(values);
      return String(1000 + (values[0] % 9000));
    }
    return String(Math.floor(1000 + Math.random() * 9000));
  }

  function readStorage(key) {
    try {
      const value = localStorage.getItem(key);
      return value ? JSON.parse(value) : null;
    } catch {
      return null;
    }
  }

  function writeStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  function removeStorage(key) {
    try {
      localStorage.removeItem(key);
      return true;
    } catch {
      return false;
    }
  }

  function cleanText(value, maxLength = 5000) {
    return typeof value === 'string' ? value.slice(0, maxLength) : '';
  }

  function loadBusinessSettings(settings = readStorage(SETTINGS_KEY)) {
    businessFieldIds.forEach((id) => {
      byId(id).value = cleanText(settings?.[id], byId(id).maxLength || 254);
    });
  }

  function businessSnapshot() {
    return Object.fromEntries(businessFieldIds.map((id) => [id, byId(id).value]));
  }

  function saveBusinessSettings() {
    return historicalProfile || writeStorage(SETTINGS_KEY, businessSnapshot());
  }

  function normalizeItems(value) {
    if (!Array.isArray(value)) return [];
    return value.slice(0, MAX_ITEMS).map((item, index) => ({
      id: Number.isSafeInteger(item?.id) && item.id > 0 ? item.id : index + 1,
      description: cleanText(item?.description),
      amount: cleanText(item?.amount, 64)
    }));
  }

  function loadEstimate() {
    const currentEstimate = readStorage(ESTIMATE_KEY);
    const legacyEstimate = currentEstimate ? null : readStorage(LEGACY_ESTIMATE_KEY);
    const stored = currentEstimate || legacyEstimate;
    if (!stored || typeof stored !== 'object') return false;

    historyId = typeof stored.historyId === 'string' ? stored.historyId : null;
    historicalProfile = Boolean(stored.business);
    if (historicalProfile) loadBusinessSettings(stored.business);
    byId('clientName').value = cleanText(stored.clientName, 120);
    byId('clientAddr1').value = cleanText(stored.clientAddr1, 160);
    byId('clientAddr2').value = cleanText(stored.clientAddr2, 160);
    byId('grandTotalInput').value = String(stored.grandTotal ?? '').slice(0, 64);
    byId(stored.itemizePricing === true ? 'itemizePricing' : 'flatPricing').checked = true;
    lineItems = normalizeItems(stored.lineItems);
    nextId = Math.max(1, ...lineItems.map((item) => item.id + 1));
    estimateNumber = /^\d{4}$/.test(String(stored.estimateNumber ?? stored.estNum ?? ''))
      ? String(stored.estimateNumber ?? stored.estNum) : estimateNumber;
    estimateDate = cleanText(stored.estimateDate ?? stored.today, 40) || estimateDate;

    if (legacyEstimate && saveEstimate()) removeStorage(LEGACY_ESTIMATE_KEY);
    return true;
  }

  function estimateSnapshot() {
    return {
      historyId,
      business: historicalProfile ? businessSnapshot() : undefined,
      clientName: byId('clientName').value,
      clientAddr1: byId('clientAddr1').value,
      clientAddr2: byId('clientAddr2').value,
      grandTotal: byId('grandTotalInput').value,
      itemizePricing: byId('itemizePricing').checked,
      lineItems,
      estimateNumber,
      estimateDate
    };
  }

  function saveEstimate() {
    return writeStorage(ESTIMATE_KEY, estimateSnapshot());
  }

  function saveToHistory() {
    if (!textValue('clientName')) {
      revealError(byId('clientName'), 'Enter a client name to save this estimate.');
      return;
    }
    historyId ??= Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
    const entry = { ...estimateSnapshot(), business: businessSnapshot(), savedAt: Date.now() };
    if (!writeStorage(HISTORY_PREFIX + historyId, entry)) {
      byId('historyStatus').textContent = 'Could not save this estimate. Browser storage may be full or unavailable.';
      return;
    }
    showSaveStatus(saveBusinessSettings() && saveEstimate());
    renderHistory();
    byId('historyStatus').textContent = 'Saved to history.';
  }

  function openHistory(key, duplicate) {
    const entry = readStorage(key);
    if (!entry) {
      renderHistory();
      byId('historyStatus').textContent = 'This saved estimate is unavailable.';
      return;
    }
    if (!confirm('Replace the working draft? Save any changes you want to keep to history first.')) return;
    if (duplicate) {
      entry.historyId = null;
      delete entry.business;
      const previous = Number(entry.estimateNumber);
      entry.estimateNumber = createEstimateNumber();
      if (Number(entry.estimateNumber) === previous) entry.estimateNumber = String(1000 + (previous - 999) % 9000);
      entry.estimateDate = formatDate(new Date());
    }
    if (!saveBusinessSettings() || !writeStorage(ESTIMATE_KEY, entry)) {
      byId('historyStatus').textContent = 'Could not open this estimate. Your working draft is still here.';
      return;
    }
    clearTimeout(saveTimer);
    location.reload();
  }

  function exportBackup() {
    const status = byId('backupStatus');
    try {
      const entries = Object.keys(localStorage).filter(key => key.startsWith(HISTORY_PREFIX))
        .map(key => JSON.parse(localStorage.getItem(key)));
      if (!entries.length) {
        status.textContent = 'Save an estimate to history before downloading a backup.';
        return;
      }
      const data = historyBackup.createBackup(entries);
      const date = new Date().toISOString().slice(0, 10);
      downloadFile(new Blob([data], { type: 'application/json' }), `estimate-history-${date}.json`);
      status.textContent = `Backup includes ${entries.length} saved estimate(s).`;
    } catch {
      status.textContent = 'Could not export the saved estimates. Check that browser storage is available and history can be read.';
    }
  }

  async function importBackup(event) {
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = '';
    const status = byId('backupStatus');
    if (file.size > 32 * 1024 * 1024) {
      status.textContent = 'Choose an estimate backup smaller than 32 MB.';
      return;
    }
    let entries;
    try {
      entries = historyBackup.readBackup(await file.text());
    } catch {
      status.textContent = 'Invalid or unsupported estimate backup. No estimates were imported.';
      return;
    }
    const { added, skipped, failed } = historyBackup.restoreHistory(entries,
      id => localStorage.getItem(HISTORY_PREFIX + id) !== null,
      entry => localStorage.setItem(HISTORY_PREFIX + entry.historyId, JSON.stringify(entry)));
    renderHistory();
    status.textContent = `Restored: ${added}. Already in this browser: ${skipped}.`;
    if (failed) status.textContent += ' Storage is full or unavailable. You can retry this file.';
  }

  function renderHistory() {
    const list = byId('historyList');
    list.replaceChildren();
    let keys;
    try {
      keys = Object.keys(localStorage).filter(key => key.startsWith(HISTORY_PREFIX));
    } catch {
      list.append(element('li', '', 'Browser storage is unavailable.'));
      return;
    }
    const entries = keys.map(key => ({ key, entry: readStorage(key) }))
      .filter(({ entry }) => entry && typeof entry.clientName === 'string')
      .sort((a, b) => b.entry.savedAt - a.entry.savedAt);
    if (!entries.length) list.append(element('li', '', 'No saved estimates yet.'));
    for (const { key, entry } of entries) {
      const row = element('li', 'history-entry');
      row.append(element('span', '', entry.clientName + ' · #' + entry.estimateNumber + ' · ' + entry.estimateDate));
      const actions = element('div', 'history-entry-actions');
      for (const label of ['Open', 'Duplicate']) {
        const button = element('button', 'btn btn-ghost btn-small', label);
        button.type = 'button';
        button.setAttribute('aria-label', label + ' estimate ' + entry.estimateNumber + ' for ' + entry.clientName);
        button.addEventListener('click', () => openHistory(key, label === 'Duplicate'));
        actions.append(button);
      }
      row.append(actions);
      list.append(row);
    }
  }

  function showSaveStatus(saved) {
    byId('saveStatus').textContent = saved ? '' : 'Local save unavailable';
  }

  function scheduleSave() {
    byId('historyStatus').textContent = '';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      showSaveStatus(saveBusinessSettings() && saveEstimate());
    }, 250);
  }

  function onFieldChange() {
    updatePreview();
    scheduleSave();
  }

  function addItem(description = '') {
    if (lineItems.length >= MAX_ITEMS) {
      alert(`An estimate can contain up to ${MAX_ITEMS} line items.`);
      return;
    }
    lineItems.push({ id: nextId++, description });
    renderItems();
    scheduleSave();
  }

  function updateItem(id, value) {
    const item = lineItems.find((candidate) => candidate.id === id);
    if (!item) return;
    item.description = value.slice(0, 5000);
    onFieldChange();
  }

  function removeItem(id) {
    lineItems = lineItems.filter((item) => item.id !== id);
    renderItems();
    scheduleSave();
  }

  function clearDragStyles() {
    document.querySelectorAll('#itemsBody tr').forEach((row) => {
      row.classList.remove('drag-over', 'dragging');
    });
  }

  function onDragStart(event) {
    const row = event.currentTarget;
    dragSourceIndex = Number(row.dataset.index);
    row.classList.add('dragging');
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', row.dataset.index);
  }

  function onDragOver(event) {
    event.preventDefault();
    clearDragStyles();
    event.currentTarget.classList.add('drag-over');
    event.dataTransfer.dropEffect = 'move';
  }

  function onDrop(event) {
    event.preventDefault();
    const destination = Number(event.currentTarget.dataset.index);
    if (Number.isInteger(dragSourceIndex) && dragSourceIndex !== destination) {
      const [moved] = lineItems.splice(dragSourceIndex, 1);
      lineItems.splice(destination, 0, moved);
      renderItems();
      scheduleSave();
    }
    dragSourceIndex = null;
    clearDragStyles();
  }

  function renderItems() {
    const body = byId('itemsBody');
    const itemized = byId('itemizePricing').checked;
    byId('itemAmountHeading').hidden = !itemized;
    byId('manualPricing').hidden = itemized;
    byId('itemizedTotal').hidden = !itemized;
    body.replaceChildren();

    lineItems.forEach((item, index) => {
      const row = document.createElement('tr');
      row.draggable = true;
      row.dataset.index = String(index);
      row.addEventListener('dragstart', onDragStart);
      row.addEventListener('dragover', onDragOver);
      row.addEventListener('drop', onDrop);
      row.addEventListener('dragend', () => {
        dragSourceIndex = null;
        clearDragStyles();
      });

      const dragCell = document.createElement('td');
      const handle = document.createElement('span');
      handle.className = 'drag-handle';
      handle.title = 'Drag to reorder';
      handle.setAttribute('aria-hidden', 'true');
      handle.textContent = '⠿';
      dragCell.append(handle);
      for (const [label, delta] of [['Move up', -1], ['Move down', 1]]) {
        const move = element('button', 'move-item', delta < 0 ? '↑' : '↓');
        move.type = 'button';
        move.title = label;
        move.setAttribute('aria-label', label + ', line item ' + (index + 1));
        const destination = index + delta;
        move.disabled = destination < 0 || destination >= lineItems.length;
        move.addEventListener('click', () => {
          lineItems.splice(index, 1);
          lineItems.splice(destination, 0, item);
          renderItems();
          body.rows[destination].querySelector('.move-item:not(:disabled)').focus();
          scheduleSave();
        });
        dragCell.append(move);
      }

      const numberCell = document.createElement('td');
      numberCell.className = 'item-number';
      numberCell.textContent = String(index + 1);

      const descriptionCell = document.createElement('td');
      const description = document.createElement('textarea');
      description.value = item.description;
      description.placeholder = 'Describe the work included';
      description.maxLength = 5000;
      description.spellcheck = true;
      description.setAttribute('aria-label', `Line item ${index + 1} description`);
      description.addEventListener('input', () => updateItem(item.id, description.value));
      descriptionCell.append(description);

      const actionCell = document.createElement('td');
      actionCell.className = 'item-action';
      const removeButton = document.createElement('button');
      removeButton.type = 'button';
      removeButton.className = 'btn-danger';
      removeButton.setAttribute('aria-label', `Remove line item ${index + 1}`);
      removeButton.textContent = '✕';
      removeButton.addEventListener('click', () => removeItem(item.id));
      actionCell.append(removeButton);

      row.append(dragCell, numberCell, descriptionCell);
      if (itemized) {
        const amountCell = document.createElement('td');
        const amount = element('input', 'item-amount');
        amount.inputMode = 'decimal';
        amount.value = item.amount ?? '';
        amount.placeholder = '0.00';
        amount.setAttribute('aria-label', `Amount in dollars for line item ${index + 1}`);
        amount.addEventListener('input', () => {
          item.amount = amount.value;
          onFieldChange();
        });
        amountCell.append(amount);
        row.append(amountCell);
      }
      row.append(actionCell);
      body.append(row);
    });
    updatePreview();
  }

  function element(tagName, className, text) {
    const node = document.createElement(tagName);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function appendBusinessMeta(container, value, className = '') {
    if (!value) return;
    container.append(element('div', className, value));
  }

  function parseCents(value) {
    const amount = value.trim();
    if (!/^(?:\d{1,9}(?:[.,]\d{0,2})?|[.,]\d{1,2})$/.test(amount)) return null;
    const [dollars, cents = ''] = amount.split(/[.,]/);
    return Number(dollars) * 100 + Number(cents.padEnd(2, '0'));
  }

  function getPricing() {
    const itemized = byId('itemizePricing').checked;
    const rows = lineItems.map((item, index) => ({
      description: item.description.trim(),
      rawAmount: item.amount?.trim() ?? '',
      index
    }));
    const items = rows.filter((item) => item.description);
    if (!itemized) {
      const value = textValue('grandTotalInput');
      const cents = parseCents(value);
      let error = '';
      if (!value) error = 'Enter a total. Use 0 for no-charge work.';
      else if (cents === null) error = 'Enter a total from $0.00 to $999,999,999.99 with up to two decimal places.';
      return { items, cents, error };
    }

    const itemCents = items.map((item) => parseCents(item.rawAmount));
    const orphan = rows.find((item) => item.rawAmount && !item.description);
    const invalid = itemCents.indexOf(null);
    let error = '';
    if (orphan) error = `Add a description for line item ${orphan.index + 1} or clear its amount.`;
    else if (!items.length) error = 'Add at least one line item to calculate an itemized total.';
    else if (invalid !== -1) {
      error = `Enter a valid amount for line item ${items[invalid].index + 1}. Use 0 for a no-charge item.`;
    }
    const total = itemCents.reduce((sum, cents) => sum + (cents ?? 0), 0);
    if (!error && total > MAX_TOTAL_CENTS) error = 'The itemized total cannot exceed $999,999,999.99.';
    const errorField = orphan ? byId('itemsBody').rows[orphan.index].querySelector('textarea')
      : invalid !== -1 ? byId('itemsBody').rows[items[invalid].index].querySelector('.item-amount') : null;
    return { items, itemCents, cents: error ? null : total, error, errorField };
  }

  function formatCurrency(cents) {
    return cents === null ? '—' : currency.format(cents / 100);
  }

  function showManualTotalError(error) {
    const message = byId('manualTotalError');
    if (message.textContent !== error) message.textContent = error;
    if (error) byId('grandTotalInput').setAttribute('aria-invalid', 'true');
    else byId('grandTotalInput').removeAttribute('aria-invalid');
  }

  function updatePreview() {
    const { items, itemCents, cents, error } = getPricing();
    if (byId('manualTotalError').textContent) showManualTotalError(itemCents ? '' : error);
    byId('pricingError').textContent = '';
    byId('calculatedTotal').textContent = formatCurrency(cents);
    const preview = byId('previewPage');
    byId('estimateHeading').textContent = textValue('clientName') ? 'Estimate for ' + textValue('clientName') : 'New Estimate';
    byId('profileHeading').textContent = textValue('businessName') || 'Business Details';
    const header = element('div', 'p-header');
    const business = element('div');
    const businessName = textValue('businessName');
    business.append(element('div', `p-company-name${businessName ? '' : ' p-placeholder'}`, businessName || 'Your Business Name'));
    const meta = element('div', 'p-meta');
    appendBusinessMeta(meta, textValue('businessLicense'), 'p-license');
    appendBusinessMeta(meta, textValue('businessAddr1'));
    appendBusinessMeta(meta, textValue('businessAddr2'));
    appendBusinessMeta(meta, textValue('businessPhone'));
    appendBusinessMeta(meta, textValue('businessEmail'));
    business.append(meta);

    const titleBlock = element('div');
    titleBlock.append(element('div', 'p-title', 'ESTIMATE'));
    const titleMeta = element('div', 'p-title-meta');
    titleMeta.append(element('div', 'p-estimate-number', `#${estimateNumber}`), element('div', '', estimateDate));
    titleBlock.append(titleMeta);
    header.append(business, titleBlock);

    const billTo = element('div', 'p-bill-to');
    billTo.append(element('div', 'p-bill-label', 'Prepared for'));
    billTo.append(element('div', `p-bill-name${textValue('clientName') ? '' : ' p-placeholder'}`, textValue('clientName') || 'Client Name'));
    appendBusinessMeta(billTo, textValue('clientAddr1'), 'p-bill-detail');
    appendBusinessMeta(billTo, textValue('clientAddr2'), 'p-bill-detail');

    const table = element('table', 'p-table');
    const head = document.createElement('thead');
    const headRow = document.createElement('tr');
    const numberHead = element('th', '', '#');
    numberHead.className = 'number-column';
    headRow.append(numberHead, element('th', '', 'Description'));
    if (itemCents) headRow.append(element('th', 'p-amount', 'Amount'));
    head.append(headRow);
    const body = document.createElement('tbody');
    if (items.length === 0) {
      const row = document.createElement('tr');
      const cell = element('td', 'p-empty', 'No line items yet…');
      cell.colSpan = itemCents ? 3 : 2;
      row.append(cell);
      body.append(row);
    } else {
      items.forEach((item, index) => {
        const row = document.createElement('tr');
        row.append(element('td', 'item-number', String(index + 1)), element('td', '', item.description));
        if (itemCents) row.append(element('td', 'p-amount', formatCurrency(itemCents[index])));
        body.append(row);
      });
    }
    table.append(head, body);

    const totalRow = element('div', 'p-total-row');
    totalRow.append(
      element('span', 'p-total-label', 'Estimate Total'),
      element('span', 'p-total-amount', formatCurrency(cents))
    );
    preview.replaceChildren(header, billTo, table, totalRow);
  }

  let editorScroll = 0;
  function setView(preview) {
    if (document.body.classList.contains('reviewing') === preview) return;
    if (preview) editorScroll = window.scrollY;
    document.body.classList.toggle('reviewing', preview);
    byId('editView').setAttribute('aria-pressed', String(!preview));
    byId('previewView').setAttribute('aria-pressed', String(preview));
    if (matchMedia('(max-width: 900px)').matches) window.scrollTo(0, preview ? 0 : editorScroll);
  }

  function initializeSectionRail() {
    const rail = byId('sectionRail');
    const editor = rail.closest('.editor-panel');
    const links = [...rail.querySelectorAll('a')];
    const sections = links.map((link) => byId(link.hash.slice(1)));
    const mobileView = matchMedia('(max-width: 900px)');
    let current = 0;
    let frame = 0;

    function selectSection(index) {
      if (index === current) return;
      links[current].removeAttribute('aria-current');
      links[index].setAttribute('aria-current', 'location');
      current = index;
    }

    function updateSection() {
      frame = 0;
      if (!editor.getClientRects().length) return;
      const scroller = mobileView.matches ? document.scrollingElement : editor;
      const atEnd = scroller.scrollTop > 0 &&
        scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;
      const edge = rail.getBoundingClientRect().bottom + 32;
      const index = sections.findLastIndex((section) => section.getBoundingClientRect().top <= edge);
      // A short last section can be fully visible before its heading reaches the rail.
      selectSection(atEnd ? sections.length - 1 : Math.max(index, 0));
    }

    function queueUpdate() {
      if (!frame) frame = requestAnimationFrame(updateSection);
    }

    links.forEach((link, index) => {
      const section = sections[index];
      link.addEventListener('click', (event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        if (section === byId('businessProfile')) section.open = true;
        section.focus({ preventScroll: true });
        section.scrollIntoView({ block: 'nearest' });
        selectSection(index);
      });
    });
    editor.addEventListener('scroll', queueUpdate, { passive: true });
    window.addEventListener('scroll', queueUpdate, { passive: true });
    window.addEventListener('resize', queueUpdate);
    editor.addEventListener('focusin', (event) => {
      const index = sections.findIndex((section) => section.contains(event.target));
      if (index !== -1) selectSection(index);
    });
    queueUpdate();
  }

  function identityError(field) {
    if (field.required && !field.value.trim()) return 'Enter the ' + (field.id === 'businessName' ? 'business' : 'client') + ' name.';
    return field.validity.typeMismatch ? 'Enter a valid email address.' : '';
  }

  function fieldError(field, message) {
    let note = field.nextElementSibling;
    if (!note?.classList.contains('field-error')) {
      if (!message) return;
      note = element('p', 'pricing-error field-error');
      note.setAttribute('role', 'alert');
      note.id = (field.id || 'row-' + field.closest('tr').dataset.index + '-' + field.tagName) + '-error';
      field.after(note);
      field.setAttribute('aria-describedby', note.id);
    }
    note.textContent = message;
    field.setAttribute('aria-invalid', String(Boolean(message)));
  }

  function revealError(field, message) {
    setView(false);
    if (byId('businessProfile').contains(field)) byId('businessProfile').open = true;
    if (byId('contactDetails').contains(field)) byId('contactDetails').open = true;
    fieldError(field, message);
    field.focus();
  }

  function validateForDownload() {
    for (const id of ['businessName', 'clientName', 'businessEmail']) {
      const field = byId(id);
      const error = identityError(field);
      if (error) {
        revealError(field, error);
        return false;
      }
    }
    if (typeof globalThis.createEstimatePdf !== 'function') {
      alert('The PDF generator could not load. Refresh the page and try again.');
      return false;
    }
    return true;
  }

  function generatePdf() {
    if (!validateForDownload()) return;
    const { items, itemCents, cents, error, errorField } = getPricing();
    if (error) setView(false);
    if (errorField) {
      revealError(errorField, error);
      return;
    }
    if (itemCents) byId('pricingError').textContent = error;
    else {
      showManualTotalError(error);
      if (error) byId('grandTotalInput').focus();
    }
    if (error) return;
    const businessDetails = [
      textValue('businessLicense'), textValue('businessAddr1'), textValue('businessAddr2'),
      textValue('businessPhone'), textValue('businessEmail')
    ].filter(Boolean);
    const blob = globalThis.createEstimatePdf({
      business: {
        name: textValue('businessName'),
        details: businessDetails,
        hasLicense: Boolean(textValue('businessLicense'))
      },
      client: [textValue('clientName'), textValue('clientAddr1'), textValue('clientAddr2')],
      items: items.map((item) => item.description),
      itemAmounts: itemCents?.map(formatCurrency),
      total: formatCurrency(cents),
      date: estimateDate,
      number: estimateNumber
    });
    const safeClient = textValue('clientName').normalize('NFKD')
      .replace(/[^a-z0-9]+/gi, '_').replace(/^_+|_+$/g, '').slice(0, 60).toLowerCase() || 'client';
    downloadFile(blob, `estimate_${safeClient}_${estimateNumber}.pdf`);
  }

  function downloadFile(blob, filename) {
    const downloadUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
  }

  function newEstimate() {
    if (!confirm('Clear this estimate and start a new one? Your business details will be kept.')) return;
    historyId = null;
    if (historicalProfile) loadBusinessSettings();
    historicalProfile = false;
    byId('profileHelp').textContent = '';
    byId('clearBusinessButton').hidden = false;
    byId('historyStatus').textContent = '';
    removeStorage(ESTIMATE_KEY);
    removeStorage(LEGACY_ESTIMATE_KEY);
    estimateFieldIds.forEach((id) => { byId(id).value = ''; });
    showManualTotalError('');
    byId('flatPricing').checked = true;
    lineItems = [];
    nextId = 1;
    estimateDate = formatDate(new Date());
    estimateNumber = createEstimateNumber();
    addItem();
    fieldError(byId('clientName'), '');
    byId('businessProfile').open = !textValue('businessName');
    byId('clientName').focus();
  }

  function clearBusiness() {
    if (!confirm('Clear the saved business details from this browser?')) return;
    removeStorage(SETTINGS_KEY);
    businessFieldIds.forEach((id) => { byId(id).value = ''; });
    updatePreview();
    showSaveStatus(saveEstimate());
    byId('businessName').focus();
  }

  function initialize() {
    byId('editView').addEventListener('click', () => setView(false));
    byId('previewView').addEventListener('click', () => setView(true));
    for (const id of ['businessName', 'businessEmail', 'clientName']) {
      const field = byId(id);
      field.addEventListener('blur', () => fieldError(field, identityError(field)));
      field.addEventListener('input', () => {
        if (field.getAttribute('aria-invalid') === 'true') fieldError(field, identityError(field));
      });
    }
    byId('itemsBody').addEventListener('input', (event) => {
      if (event.target.getAttribute('aria-invalid') === 'true') fieldError(event.target, '');
    });
    loadBusinessSettings();
    const loaded = loadEstimate();
    if (historicalProfile) {
      byId('profileHelp').textContent = 'Business details for this saved estimate.';
      byId('clearBusinessButton').hidden = true;
    }
    byId('businessProfile').open = !textValue('businessName');
    byId('exportBackup').addEventListener('click', exportBackup);
    byId('importBackup').addEventListener('click', () => byId('backupFile').click());
    byId('backupFile').addEventListener('change', importBackup);
    byId('saveHistory').addEventListener('click', saveToHistory);
    byId('history').addEventListener('toggle', () => {
      if (byId('history').open) renderHistory();
    });
    window.addEventListener('storage', (event) => {
      if (byId('history').open && (!event.key || event.key.startsWith(HISTORY_PREFIX))) renderHistory();
    });
    if (!loaded || lineItems.length === 0) lineItems = [{ id: nextId++, description: '' }];

    [...businessFieldIds, ...estimateFieldIds].forEach((id) => byId(id).addEventListener('input', onFieldChange));
    byId('grandTotalInput').addEventListener('blur', () => {
      if (!byId('itemizePricing').checked) showManualTotalError(getPricing().error);
    });
    byId('pricingMode').addEventListener('change', () => {
      renderItems();
      scheduleSave();
    });
    byId('addItemButton').addEventListener('click', () => addItem());
    byId('clearEstimateButton').addEventListener('click', newEstimate);
    byId('clearBusinessButton').addEventListener('click', clearBusiness);
    byId('downloadButton').addEventListener('click', generatePdf);
    byId('previewDownloadButton').addEventListener('click', generatePdf);

    renderItems();
    initializeSectionRail();
    if (loaded) showSaveStatus(true);
  }

  initialize();
})();
