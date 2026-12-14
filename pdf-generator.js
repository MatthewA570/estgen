(() => {
  'use strict';

  const POINTS_PER_MM = 72 / 25.4;
  const PAGE_WIDTH = 210 * POINTS_PER_MM;
  const PAGE_HEIGHT = 297 * POINTS_PER_MM;
  const MARGIN = 43;
  const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

  const cp1252 = new Map([
    [0x20ac, 0x80], [0x201a, 0x82], [0x0192, 0x83], [0x201e, 0x84],
    [0x2026, 0x85], [0x2020, 0x86], [0x2021, 0x87], [0x02c6, 0x88],
    [0x2030, 0x89], [0x0160, 0x8a], [0x2039, 0x8b], [0x0152, 0x8c],
    [0x017d, 0x8e], [0x2018, 0x91], [0x2019, 0x92], [0x201c, 0x93],
    [0x201d, 0x94], [0x2022, 0x95], [0x2013, 0x96], [0x2014, 0x97],
    [0x02dc, 0x98], [0x2122, 0x99], [0x0161, 0x9a], [0x203a, 0x9b],
    [0x0153, 0x9c], [0x017e, 0x9e], [0x0178, 0x9f]
  ]);

  function pdfString(value) {
    let result = '';
    for (const character of String(value).normalize('NFC')) {
      const codePoint = character.codePointAt(0);
      const byte = codePoint <= 0xff ? codePoint : cp1252.get(codePoint);
      if (byte === undefined || byte === 0) {
        result += '?';
      } else if (byte === 0x28 || byte === 0x29 || byte === 0x5c) {
        result += `\\${String.fromCharCode(byte)}`;
      } else if (byte < 0x20 || byte > 0x7e) {
        result += `\\${byte.toString(8).padStart(3, '0')}`;
      } else {
        result += String.fromCharCode(byte);
      }
    }
    return result;
  }

  function wrapText(value, maxWidth, fontSize, characterWidth = fontSize * 0.5) {
    const maxCharacters = Math.max(1, Math.floor(maxWidth / characterWidth));
    const paragraphs = String(value).replace(/\r/g, '').split('\n');
    const lines = [];

    paragraphs.forEach((paragraph) => {
      if (!paragraph) {
        lines.push('');
        return;
      }
      const words = paragraph.split(/\s+/);
      let line = '';
      words.forEach((word) => {
        while (word.length > maxCharacters) {
          if (line) {
            lines.push(line);
            line = '';
          }
          lines.push(word.slice(0, maxCharacters));
          word = word.slice(maxCharacters);
        }
        const candidate = line ? `${line} ${word}` : word;
        if (candidate.length > maxCharacters && line) {
          lines.push(line);
          line = word;
        } else {
          line = candidate;
        }
      });
      if (line) lines.push(line);
    });
    return lines.length ? lines : [''];
  }

  function textCommand(text, x, yFromTop, size = 10, bold = false, color = '0 0 0', align = 'left') {
    const safeText = pdfString(text);
    const estimatedWidth = safeText.replace(/\\[0-7]{3}/g, 'x').length * size * 0.5;
    const adjustedX = align === 'right' ? x - estimatedWidth : x;
    const y = PAGE_HEIGHT - yFromTop;
    return `BT /${bold ? 'F2' : 'F1'} ${size} Tf ${color} rg 1 0 0 1 ${adjustedX.toFixed(2)} ${y.toFixed(2)} Tm (${safeText}) Tj ET`;
  }

  function lineCommand(x1, y1Top, x2, y2Top, gray = 0.8) {
    return `${gray} G ${x1.toFixed(2)} ${(PAGE_HEIGHT - y1Top).toFixed(2)} m ${x2.toFixed(2)} ${(PAGE_HEIGHT - y2Top).toFixed(2)} l S`;
  }

  function fillRectCommand(x, yTop, width, height, gray = 0.96) {
    return `${gray} g ${x.toFixed(2)} ${(PAGE_HEIGHT - yTop - height).toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)} re f`;
  }

  function buildPdf(pageStreams) {
    const pageCount = pageStreams.length;
    const fontRegularId = 3 + pageCount * 2;
    const fontBoldId = fontRegularId + 1;
    const objects = new Array(fontBoldId + 1);
    const pageReferences = [];

    objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    pageStreams.forEach((stream, index) => {
      const pageId = 3 + index * 2;
      const streamId = pageId + 1;
      pageReferences.push(`${pageId} 0 R`);
      objects[pageId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH.toFixed(2)} ${PAGE_HEIGHT.toFixed(2)}] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${streamId} 0 R >>`;
      objects[streamId] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
    });
    objects[2] = `<< /Type /Pages /Kids [${pageReferences.join(' ')}] /Count ${pageCount} >>`;
    objects[fontRegularId] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    objects[fontBoldId] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';

    let pdf = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
    const offsets = [0];
    for (let id = 1; id < objects.length; id += 1) {
      offsets[id] = pdf.length;
      pdf += `${id} 0 obj\n${objects[id]}\nendobj\n`;
    }
    const xrefOffset = pdf.length;
    pdf += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
    for (let id = 1; id < objects.length; id += 1) {
      pdf += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
    }
    pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
    return new Blob([Uint8Array.from(pdf, (character) => character.charCodeAt(0))], { type: 'application/pdf' });
  }

  function createEstimatePdf(data) {
    const pages = [[]];
    let pageIndex = 0;
    let y = 57;
    const currentPage = () => pages[pageIndex];
    const addText = (text, x, yFromTop, size, bold, color, align) => {
      currentPage().push(textCommand(text, x, yFromTop, size, bold, color, align));
    };

    wrapText(data.business.name.toUpperCase(), 300, 16).slice(0, 4).forEach((line) => {
      addText(line, MARGIN, y, 16, true);
      y += 18;
    });
    data.business.details.forEach((detail, index) => {
      wrapText(detail, 300, 10).forEach((line) => {
        addText(line, MARGIN, y, 10, index === 0 && data.business.hasLicense);
        y += 13;
      });
    });
    addText('ESTIMATE', PAGE_WIDTH - MARGIN, 57, 22, true, '0 0 0', 'right');
    addText(`Date: ${data.date}`, PAGE_WIDTH - MARGIN, 79, 10, false, '0.31 0.31 0.31', 'right');
    addText(`Estimate #: ${data.number}`, PAGE_WIDTH - MARGIN, 94, 10, false, '0.31 0.31 0.31', 'right');

    y = Math.max(y + 20, 165);
    addText('Prepared for:', MARGIN, y, 11, true);
    y += 17;
    data.client.filter(Boolean).forEach((detail) => {
      wrapText(detail, CONTENT_WIDTH, 10).forEach((line) => {
        addText(line, MARGIN, y, 10);
        y += 13;
      });
    });
    y += 20;

    const itemized = Boolean(data.itemAmounts);
    const amountX = PAGE_WIDTH - MARGIN - 6;
    const pageBottom = PAGE_HEIGHT - 70;
    const continuationHeaderY = 50;
    const tableHeaderHeight = 25;
    const addTableHeader = () => {
      currentPage().push(fillRectCommand(MARGIN, y - 13, CONTENT_WIDTH, 24));
      addText('#', MARGIN + 6, y, 10, true);
      addText('Description', MARGIN + 34, y, 10, true);
      if (itemized) addText('Amount', amountX, y, 10, true, '0 0 0', 'right');
      y += tableHeaderHeight;
    };
    const addPage = () => {
      pages.push([]);
      pageIndex += 1;
      y = continuationHeaderY;
      addText(`Estimate #${data.number}`, PAGE_WIDTH - MARGIN, 30, 9, false, '0.31 0.31 0.31', 'right');
      addTableHeader();
    };

    addTableHeader();
    if (data.items.length === 0) {
      addText('No items provided.', MARGIN + 34, y, 9, false, '0.31 0.31 0.31');
      y += 20;
    } else {
      data.items.forEach((item, index) => {
        // Allow a full font-size width per character to keep wide text out of the amount column.
        const lines = itemized ? wrapText(item, CONTENT_WIDTH - 150, 9, 9)
          : wrapText(item, CONTENT_WIDTH - 55, 9);
        const rowHeight = lines.length * 13 + 6;
        if (y + rowHeight > pageBottom && rowHeight <= pageBottom - continuationHeaderY - tableHeaderHeight) {
          addPage();
        }
        if (y + 13 > pageBottom) addPage();
        addText(`${index + 1}.`, MARGIN + 6, y, 9, false, '0.31 0.31 0.31');
        if (itemized) addText(data.itemAmounts[index], amountX, y, 9, false, '0 0 0', 'right');
        lines.forEach((line) => {
          if (y + 13 > pageBottom) addPage();
          addText(line, MARGIN + 34, y, 9);
          y += 13;
        });
        y += 6;
      });
    }

    if (y > pageBottom) addPage();
    y += 8;
    currentPage().push(lineCommand(MARGIN, y, PAGE_WIDTH - MARGIN, y));
    y += 23;
    addText('Estimate total:', PAGE_WIDTH - MARGIN - 95, y, 11, true, '0 0 0', 'right');
    addText(data.total, PAGE_WIDTH - MARGIN, y, 11, true, '0.09 0.40 0.20', 'right');

    return buildPdf(pages.map((commands) => commands.join('\n')));
  }

  globalThis.createEstimatePdf = createEstimatePdf;
})();
