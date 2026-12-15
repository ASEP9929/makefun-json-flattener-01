import { readdirSync, readFileSync, openSync, writeSync, closeSync } from 'node:fs';

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(inDir)[0];
const rows = JSON.parse(readFileSync(inDir + '/' + name, 'utf8'));

const QUOTE = /"/g;

// Quote exactly when the field holds a comma, a quote, an LF or a CR,
// doubling any inner quotes; otherwise the field goes out as it is.
function csvField(s) {
  if (
    s.indexOf(',') < 0 &&
    s.indexOf('"') < 0 &&
    s.indexOf('\n') < 0 &&
    s.indexOf('\r') < 0
  ) {
    return s;
  }
  if (s.indexOf('"') < 0) return '"' + s + '"';
  return '"' + s.replace(QUOTE, '""') + '"';
}

// Trie of key paths: each node caches its full dotted column name and,
// once the path is first seen as a leaf, its column index. Repeated rows
// then cost one hash lookup per key instead of building the dotted name
// again. A dotted key ("a.b") and the nested path a.b are different trie
// nodes with the same full name; the column map makes them share a column.
const colIndex = Object.create(null);
const colNames = [];
const root = { c: Object.create(null), n: '', i: -1 };
// Every row's cells in one flat array of [columnIndex, text] pairs, with
// rowStarts[r]..rowStarts[r+1] slicing out row r: no per-row allocation.
const cells = [];
const rowStarts = new Array(rows.length + 1);

function walk(obj, node) {
  let kids = node.c;
  if (kids === null) kids = node.c = Object.create(null);
  for (const k in obj) {
    const v = obj[k];
    let child = kids[k];
    if (child === undefined) {
      child = kids[k] = {
        c: null,
        n: node.n === '' ? k : node.n + '.' + k,
        i: -1,
      };
    }
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      walk(v, child);
    } else {
      let idx = child.i;
      if (idx < 0) {
        idx = colIndex[child.n];
        if (idx === undefined) {
          idx = colNames.length;
          colIndex[child.n] = idx;
          colNames.push(child.n);
        }
        child.i = idx;
      }
      let text;
      if (v === null) text = '';
      else if (typeof v === 'string') text = csvField(v);
      else if (typeof v === 'number') text = '' + v;
      else if (typeof v === 'boolean') text = v ? 'true' : 'false';
      else {
        // Array: its JSON text can hold a comma or a quote, never a raw
        // line feed or carriage return (JSON.stringify escapes those).
        const s = JSON.stringify(v);
        if (s.indexOf('"') >= 0) text = '"' + s.replace(QUOTE, '""') + '"';
        else if (v.length >= 2 || s.indexOf(',') >= 0) text = '"' + s + '"';
        else text = s;
      }
      cells.push(idx, text);
    }
  }
}

for (let r = 0; r < rows.length; r++) {
  rowStarts[r] = cells.length;
  walk(rows[r], root);
}
rowStarts[rows.length] = cells.length;

const sorted = colNames.slice().sort();
const ncols = sorted.length;
const pos = new Array(ncols);
for (let p = 0; p < ncols; p++) pos[colIndex[sorted[p]]] = p;

const outName = name.endsWith('.in') ? name.slice(0, -3) + '.out' : name + '.out';
const fd = openSync(outDir + '/' + outName, 'w');
let buf = sorted.map(csvField).join(',') + '\n';

const avgCells = rows.length === 0 ? 0 : cells.length / 2 / rows.length;
if (ncols > 128 && avgCells * 4 < ncols) {
  // Wide and sparse: most cells are empty, so emit comma runs between the
  // few filled cells instead of filling and joining a full-width array.
  const commas = new Array(ncols + 1);
  commas[0] = '';
  for (let i = 1; i <= ncols; i++) commas[i] = commas[i - 1] + ',';
  for (let r = 0; r < rows.length; r++) {
    const start = rowStarts[r];
    const end = rowStarts[r + 1];
    for (let i = start; i < end; i += 2) cells[i] = pos[cells[i]];
    // Insertion sort the row's pairs by output position (few per row).
    for (let i = start + 2; i < end; i += 2) {
      const p = cells[i];
      const t = cells[i + 1];
      let j = i - 2;
      while (j >= start && cells[j] > p) {
        cells[j + 2] = cells[j];
        cells[j + 3] = cells[j + 1];
        j -= 2;
      }
      cells[j + 2] = p;
      cells[j + 3] = t;
    }
    // Commas before a filled cell at position p: p of them for the first
    // cell, p - prev for each later one (the empty fields between the two
    // plus the separator), and ncols - 1 - prev after the last.
    let prev = 0;
    for (let i = start; i < end; i += 2) {
      buf += commas[cells[i] - prev] + cells[i + 1];
      prev = cells[i];
    }
    buf += (end === start ? commas[ncols - 1] : commas[ncols - 1 - prev]) + '\n';
    if (buf.length >= 262144) {
      writeSync(fd, buf);
      buf = '';
    }
  }
} else {
  const line = new Array(ncols);
  for (let r = 0; r < rows.length; r++) {
    line.fill('');
    for (let i = rowStarts[r]; i < rowStarts[r + 1]; i += 2) {
      line[pos[cells[i]]] = cells[i + 1];
    }
    buf += line.join(',') + '\n';
    if (buf.length >= 262144) {
      writeSync(fd, buf);
      buf = '';
    }
  }
}
if (buf !== '') writeSync(fd, buf);
closeSync(fd);
