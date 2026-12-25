/**
 * CSV (M03): eksport dhe import — pa varësi nga libra të jashtëm.
 * Eksporti gjeneron skedar .csv (UTF-8 me BOM që Excel-i shqip ta lexojë);
 * importi kthen rreshta objektësh sipas kokës së kolonave.
 */

/** CSV escape: nga rreshti i thjeshtë te tekst me presje/germa/renditje. */
function csvCell(value) {
  if (value === null || value === undefined) return '';
  const s = String(value);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/** Ndërton përmbajtjen CSV nga rreshta (array objektesh + rendi i kolonave). */
export function toCsv(rows, columns) {
  const cols = columns || (rows[0] ? Object.keys(rows[0]) : []);
  const lines = [cols.map(csvCell).join(',')];
  for (const row of rows) {
    lines.push(cols.map((c) => csvCell(row[c])).join(','));
  }
  // BOM: Excel-i Windows e njeh UTF-8 nga BOM
  return '\uFEFF' + lines.join('\r\n');
}

/** Shkarkon tekst si skedar (emri duhet të përfundojë me .csv). */
export function downloadText(filename, text, mime = 'text/csv;charset=utf-8') {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/**
 * Eksport: rows (objekte) → skedar CSV.
 * columns: [{key, label}] — nëse mungon, përdoren çelësat e objektit.
 */
export function exportCsv(filename, rows, columns) {
  let list = rows;
  let cols = columns;
  if (cols) {
    // Rreshti me etiketa të lexueshme (koka e kolonave)
    const labeled = rows.map((r) => {
      const out = {};
      for (const c of cols) out[c.key] = r[c.key];
      return out;
    });
    const header = cols.map((c) => c.label);
    const body = labeled
      .map((r) => cols.map((c) => csvCell(r[c.key])).join(','))
      .join('\r\n');
    downloadText(filename, '\uFEFF' + header.map(csvCell).join(',') + '\r\n' + body);
    return;
  }
  if (!list.length) list = [{}];
  downloadText(filename, toCsv(list));
}

/** Ndërton përmbajtjen e një template CSV (për butonin "Shkarko model"). */
export function csvTemplate(columns) {
  return '\uFEFF' + columns.map(csvCell).join(',') + '\r\n';
}

/** Një rresht CSV → objekt (thjeshtë, me trajtim të citimeve). */
function parseLine(line) {
  const out = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQ) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQ = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQ = true;
    } else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

/**
 * Parse CSV tekst → { headers, rows } (objekte me çelësat e kokës).
 * Heq BOM, pranon edhe \r\n. Koka duhet të jetë rreshti i parë.
 */
export function parseCsv(text) {
  let t = String(text || '').replace(/^\uFEFF/, '');
  const lines = t.split(/\r?\n/).filter((l) => l.trim() !== '');
  if (lines.length < 2) {
    return { headers: [], rows: [] };
  }
  const headers = parseLine(lines[0]).map((h) => h.trim());
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const cells = parseLine(lines[i]);
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = (cells[idx] ?? '').trim();
    });
    rows.push(obj);
  }
  return { headers, rows };
}

/**
 * Krahasim tolerant i kokave: "Emri" → "name", "Çmimi i blerjes" → "purchasePrice".
 * Kthen objekt {csvHeader: fieldKey} për fjalët e njohura; të panjohurat mbeten
 * siç janë (klienti i mapimit i trajton ose i injoron).
 */
export function mapHeaders(headers, dictionary) {
  const norm = (s) =>
    String(s)
      .toLowerCase()
      .replace(/[_\-.]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const rev = {};
  for (const [field, aliases] of Object.entries(dictionary)) {
    for (const a of aliases) rev[norm(a)] = field;
  }
  const out = {};
  for (const h of headers) {
    const f = rev[norm(h)];
    if (f) out[h] = f;
  }
  return out;
}
