'use strict';

// ---------- Shift twice: search the code of this page ----------

const TWICE = 400;                      // milliseconds between the two presses
const MOST_NAMES = 20, MOST_LINES = 60;
let shiftPressed = 0, searched = [], results = [], chosen = 0;

/** Anything between the two presses, such as a letter or a drag, starts the count again. */
function countShift(event) {
  if (event.repeat) return;
  const isShift = event.key == 'Shift' && !event.ctrlKey && !event.metaKey && !event.altKey;
  if (isShift && event.timeStamp - shiftPressed < TWICE) { shiftPressed = 0; openSearch(); } else shiftPressed = isShift ? event.timeStamp : 0;
}
addEventListener('keydown', countShift, true);
for (const type of ['pointerdown', 'wheel', 'blur']) addEventListener(type, () => { shiftPressed = 0; }, true);

function openSearch() {
  if (!review) return;
  if (!page.search.open) { searched = listSearchable(); page.search.showModal(); }
  page['search-text'].select();
  findResults();
}

/** Every name and every line that the page holds, each line once. */
function listSearchable() {
  const names = [], files = new Map(), texts = new Map();
  review.nodes.forEach((item, id) => {
    if (!isShown(id)) return;
    if (item.kind == 'class' || item.kind == 'method' || item.kind == 'function') names.push({ id, name: item.name, kind: item.kind, file: item.file, changed: item.changed });
    if (item.file && !files.has(item.file)) files.set(item.file, id);
    for (const line of item.lines) if (line.no && line.text.trim()) texts.set(`${item.file}:${line.no}`, { file: item.file, line: line.no, text: line.text.trim() });
  });
  for (const file of review.files) files.set(file.path, file.start);
  // a file opens as a whole: as its module, or else as its class
  for (const whole of ['class', 'module']) review.nodes.forEach((item, id) => { if (item.kind == whole && files.has(item.file)) files.set(item.file, id); });
  const reviewed = new Set(review.files.map(file => file.path));
  const listed = [...files].map(([file, id]) => ({ id, name: file.split('/').pop(), kind: 'file', file, changed: reviewed.has(file) }));
  return { names: [...names, ...listed], lines: [...texts.values()].sort((a, b) => reviewed.has(b.file) - reviewed.has(a.file)), files: files.size };
}

/** 0 for the best match, and nothing for no match. "PC" and "PosCon" find PostController, as in PhpStorm. */
function rankName(name, wanted, humps) {
  const low = name.toLowerCase(), lowLast = low.split(/::|\./).pop();
  if (low == wanted || lowLast == wanted) return 0;
  if (lowLast.startsWith(wanted)) return 1;
  if (low.startsWith(wanted)) return 2;
  if (low.includes(wanted)) return 3;
  return humps?.test(name) ? 4 : null;
}

function readHumps(text) {
  const parts = text.match(/[A-Z][a-z0-9]*|[a-z0-9]+/g);
  return /^\w+$/.test(text) && /[A-Z]/.test(text) && parts.length > 1 ? new RegExp(parts.map(part => `${part}[a-z0-9_]*`).join('')) : null;
}

function findResults() {
  const typed = page['search-text'].value.trim(), wanted = typed.toLowerCase(), humps = readHumps(typed);
  const names = !wanted ? [] : searched.names.map(item => ({ ...item, rank: rankName(item.name, wanted, humps) ?? (item.kind == 'file' && item.file.toLowerCase().includes(wanted) ? 5 : null) }))
    .filter(item => item.rank != null).sort((a, b) => a.rank - b.rank || b.changed - a.changed || a.name.length - b.name.length);
  const lines = wanted.length < 2 ? [] : searched.lines.filter(item => item.text.toLowerCase().includes(wanted));
  results = [...names.slice(0, MOST_NAMES), ...lines.slice(0, MOST_LINES)];
  chosen = 0;
  page['search-results'].replaceChildren(...results.map((item, i) => createRow(item, i, wanted)));
  page['search-results'].scrollTop = 0;
  const hidden = names.length + lines.length - results.length, place = `the ${countFiles({ length: searched.files })} on this page, not the whole project`;
  page['search-status'].textContent = !wanted ? `Searches ${place}.` : !results.length ? `Nothing found in ${place}.` : hidden ? `${hidden} more. Type more to narrow it down.` : `Searched ${place}.`;
  chooseResult(0);
}

function addText(parent, tag, className, text) {
  const part = document.createElement(tag);
  part.className = className;
  part.textContent = text;
  parent.append(part);
  return part;
}

function addMatch(parent, text, wanted) {
  const at = text.toLowerCase().indexOf(wanted);
  if (at < 0) return parent.append(text);
  parent.append(text.slice(0, at));
  addText(parent, 'mark', '', text.slice(at, at + wanted.length));
  parent.append(text.slice(at + wanted.length));
}

function createRow(item, index, wanted) {
  const row = document.createElement('li'), isLine = item.line != null;
  row.id = `result-${index}`;
  row.role = 'option';
  row.dataset.result = index;
  addMatch(addText(row, 'span', isLine ? '' : item.changed ? 'added' : 'type', ''), isLine ? item.text : item.name, wanted);
  addText(row, 'small', '', isLine ? `${item.file}:${item.line}` : item.kind + '  ' + item.file);
  return row;
}

function chooseResult(index) {
  if (!results.length) return page['search-text'].removeAttribute('aria-activedescendant');
  chosen = (index + results.length) % results.length;
  const rows = page['search-results'].children;
  for (const row of rows) row.setAttribute('aria-selected', row == rows[chosen]);
  rows[chosen].scrollIntoView({ block: 'nearest' });
  page['search-text'].setAttribute('aria-activedescendant', rows[chosen].id);
}

function openResult(index) {
  const item = results[index];
  if (!item) return;
  page.search.close();
  showCode(item.line ? findCode(item.file, item.line) : item.id);
  if (item.line) showFoundLine(item.line);
  document.activeElement.blur();
}

function showFoundLine(number) {
  const row = blocks[current()].element.querySelectorAll('.row')[node(current()).lines.findIndex(line => line.no == number)];
  row.classList.add('found');
  lookAtRows([row]);
}

page['search-text'].oninput = findResults;
page['search-text'].onkeydown = event => {
  const move = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 }[event.key];
  if (move) chooseResult(Math.abs(move) == 1 ? chosen + move : Math.max(0, Math.min(results.length - 1, chosen + move)));
  else if (event.key == 'Enter' && !event.isComposing) openResult(chosen);
  else return;
  event.preventDefault();
};
page['search-results'].onclick = event => { const row = event.target.closest('[data-result]'); if (row) openResult(+row.dataset.result); };
page.search.onclick = event => { if (event.target == page.search) page.search.close(); };
page['show-search'].onclick = openSearch;
