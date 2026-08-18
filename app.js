(() => {
  'use strict';

  const SETTINGS_KEY = 'estimate-generator:business:v1';
  const ESTIMATE_KEY = 'estimate-generator:estimate:v2';
  const LEGACY_ESTIMATE_KEY = 'estGen_data';
  const MAX_ITEMS = 100;

  const businessFieldIds = [
    'businessName', 'businessLicense', 'businessAddr1',
    'businessAddr2', 'businessPhone', 'businessEmail'
  ];
  const estimateFieldIds = ['clientName', 'clientAddr1', 'clientAddr2', 'grandTotalInput'];

  let lineItems = [];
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

  function loadBusinessSettings() {
    const settings = readStorage(SETTINGS_KEY);
    if (!settings || typeof settings !== 'object') return;
    businessFieldIds.forEach((id) => {
      byId(id).value = cleanText(settings[id], byId(id).maxLength || 254);
    });
  }

  function saveBusinessSettings() {
    const settings = Object.fromEntries(businessFieldIds.map((id) => [id, byId(id).value]));
    return writeStorage(SETTINGS_KEY, settings);
  }

  function normalizeItems(value) {
    if (!Array.isArray(value)) return [];
    return value.slice(0, MAX_ITEMS).map((item, index) => ({
      id: Number.isSafeInteger(item?.id) && item.id > 0 ? item.id : index + 1,
      description: cleanText(item?.description)
    }));
  }

  function loadEstimate() {
    const currentEstimate = readStorage(ESTIMATE_KEY);
    const legacyEstimate = currentEstimate ? null : readStorage(LEGACY_ESTIMATE_KEY);
    const stored = currentEstimate || legacyEstimate;
    if (!stored || typeof stored !== 'object') return false;

    byId('clientName').value = cleanText(stored.clientName, 120);
    byId('clientAddr1').value = cleanText(stored.clientAddr1, 160);
    byId('clientAddr2').value = cleanText(stored.clientAddr2, 160);
    byId('grandTotalInput').value = /^\d{0,9}(\.\d{0,2})?$/.test(String(stored.grandTotal ?? ''))
      ? String(stored.grandTotal ?? '') : '';
    lineItems = normalizeItems(stored.lineItems);
    nextId = Math.max(1, ...lineItems.map((item) => item.id + 1));
    estimateNumber = /^\d{4}$/.test(String(stored.estimateNumber ?? stored.estNum ?? ''))
      ? String(stored.estimateNumber ?? stored.estNum) : estimateNumber;
    estimateDate = cleanText(stored.estimateDate ?? stored.today, 40) || estimateDate;

    if (legacyEstimate && saveEstimate()) removeStorage(LEGACY_ESTIMATE_KEY);
    return true;
  }

  function saveEstimate() {
    const estimate = {
      clientName: byId('clientName').value,
      clientAddr1: byId('clientAddr1').value,
      clientAddr2: byId('clientAddr2').value,
      grandTotal: byId('grandTotalInput').value,
      lineItems,
      estimateNumber,
      estimateDate
    };
    return writeStorage(ESTIMATE_KEY, estimate);
  }

  function showSaveStatus(saved) {
    const status = byId('saveStatus');
    status.classList.toggle('saving', !saved);
    status.querySelector('.save-text').textContent = saved ? 'Saved locally' : 'Local save unavailable';
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    const status = byId('saveStatus');
    status.classList.add('saving');
    status.querySelector('.save-text').textContent = 'Saving…';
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

      const numberCell = document.createElement('td');
      numberCell.className = 'item-number';
      numberCell.textContent = String(index + 1);

      const descriptionCell = document.createElement('td');
      const description = document.createElement('textarea');
      description.value = item.description;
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

      row.append(dragCell, numberCell, descriptionCell, actionCell);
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

  function parsedTotal() {
    const value = Number.parseFloat(byId('grandTotalInput').value);
    return Number.isFinite(value) && value >= 0 ? Math.min(value, 999999999.99) : 0;
  }

  function formatCurrency(value) {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(value);
  }

  function updatePreview() {
    const preview = byId('previewPage');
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
    titleMeta.append(document.createTextNode(`Date: ${estimateDate}`), document.createElement('br'), document.createTextNode(`#${estimateNumber}`));
    titleBlock.append(titleMeta);
    header.append(business, titleBlock);

    const billTo = element('div', 'p-bill-to');
    billTo.append(element('div', 'p-bill-label', 'Billed To:'));
    billTo.append(element('div', `p-bill-name${textValue('clientName') ? '' : ' p-placeholder'}`, textValue('clientName') || 'Client Name'));
    appendBusinessMeta(billTo, textValue('clientAddr1'), 'p-bill-detail');
    appendBusinessMeta(billTo, textValue('clientAddr2'), 'p-bill-detail');

    const table = element('table', 'p-table');
    const head = document.createElement('thead');
    const headRow = document.createElement('tr');
    const numberHead = element('th', '', '#');
    numberHead.className = 'number-column';
    headRow.append(numberHead, element('th', '', 'Description'));
    head.append(headRow);
    const body = document.createElement('tbody');
    const activeItems = lineItems.filter((item) => item.description.trim());
    if (activeItems.length === 0) {
      const row = document.createElement('tr');
      const cell = element('td', 'p-empty', 'No line items yet…');
      cell.colSpan = 2;
      row.append(cell);
      body.append(row);
    } else {
      activeItems.forEach((item, index) => {
        const row = document.createElement('tr');
        row.append(element('td', 'item-number', String(index + 1)), element('td', '', item.description.trim()));
        body.append(row);
      });
    }
    table.append(head, body);

    const totalRow = element('div', 'p-total-row');
    totalRow.append(
      element('span', 'p-total-label', 'Total Estimated Cost of Material and Labor:'),
      element('span', 'p-total-amount', formatCurrency(parsedTotal()))
    );
    preview.replaceChildren(header, billTo, table, totalRow);
  }

  function validateForDownload() {
    const businessName = byId('businessName');
    const clientName = byId('clientName');
    const email = byId('businessEmail');

    if (!businessName.value.trim()) {
      alert('Please provide a business name.');
      businessName.focus();
      return false;
    }
    if (!clientName.value.trim()) {
      alert('Please provide a client name.');
      clientName.focus();
      return false;
    }
    if (email.value && !email.validity.valid) {
      alert('Please provide a valid business email address.');
      email.focus();
      return false;
    }
    if (typeof globalThis.createEstimatePdf !== 'function') {
      alert('The PDF generator could not load. Refresh the page and try again.');
      return false;
    }
    return true;
  }

  function generatePdf() {
    if (!validateForDownload()) return;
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
      items: lineItems.map((item) => item.description.trim()).filter(Boolean),
      total: formatCurrency(parsedTotal()),
      date: estimateDate,
      number: estimateNumber
    });
    const safeClient = textValue('clientName').normalize('NFKD')
      .replace(/[^a-z0-9]+/gi, '_').replace(/^_+|_+$/g, '').slice(0, 60).toLowerCase() || 'client';
    const downloadUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = `estimate_${safeClient}_${estimateNumber}.pdf`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
  }

  function newEstimate() {
    if (!confirm('Clear this estimate and start a new one? Your business details will be kept.')) return;
    removeStorage(ESTIMATE_KEY);
    removeStorage(LEGACY_ESTIMATE_KEY);
    estimateFieldIds.forEach((id) => { byId(id).value = ''; });
    lineItems = [];
    nextId = 1;
    estimateDate = formatDate(new Date());
    estimateNumber = createEstimateNumber();
    addItem();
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
    loadBusinessSettings();
    const loaded = loadEstimate();
    if (!loaded || lineItems.length === 0) lineItems = [{ id: nextId++, description: '' }];

    [...businessFieldIds, ...estimateFieldIds].forEach((id) => byId(id).addEventListener('input', onFieldChange));
    byId('addItemButton').addEventListener('click', () => addItem());
    byId('clearEstimateButton').addEventListener('click', newEstimate);
    byId('clearBusinessButton').addEventListener('click', clearBusiness);
    byId('downloadButton').addEventListener('click', generatePdf);

    renderItems();
    showSaveStatus(true);
  }

  initialize();
})();
