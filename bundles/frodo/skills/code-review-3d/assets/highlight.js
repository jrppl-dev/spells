'use strict';

// ---------- The lines Claude is explaining ----------

const JUST_ASKED = 15;                  // seconds: a page that is still opening also follows the agent
let highlight = null;                   // file, first and last line
let waitingPlace = null, arrival = {};  // where the agent wants to go, and what came of it

const isWriting = () => editing && readEditor().isChanged;
const isRecent = place => Date.now() / 1000 - place.stamp < JUST_ASKED;

/** Goes where the agent points. While you write a note it waits, and goes when you are done. */
function followPlace() {
  if (!waitingPlace) return;
  const { file, line, last, stamp } = waitingPlace;
  if (isWriting()) { arrival = { arrived: stamp, arrival: 'waiting' }; return; }
  waitingPlace = null;
  const id = findCode(file, line, last);
  arrival = { arrived: stamp, arrival: id < 0 ? 'missing' : 'shown' };
  if (id < 0) return;
  if (editing) endEditing();
  highlight = { file, first: line, last };
  if (screen == 'scene' && view != 'ideas' && current() == id) { markHighlight(); focus(); } else showCode(id);
  lookAtRows(findHighlightedRows(id));
}

function findHighlightedRows(id) {
  const item = node(id);
  if (!highlight || item.file != highlight.file) return [];
  const isInside = line => line.no >= highlight.first && line.no <= highlight.last;
  const from = item.lines.findIndex(isInside), to = item.lines.findLastIndex(isInside);
  return from < 0 ? [] : [...blocks[id].element.querySelectorAll('.row')].slice(from, to + 1);
}

function markHighlight() {
  world.querySelectorAll('.highlighted').forEach(row => row.classList.remove('highlighted'));
  for (const id in blocks) {
    const rows = findHighlightedRows(id);
    blocks[id].element.classList.toggle('explained', rows.length > 0);
    rows.forEach(row => row.classList.add('highlighted'));
  }
  page['clear-highlight'].hidden = !highlight;
}

/** Moves only when these lines of the selected code are not on the screen. Lines that do not fit are shown from the first one. */
function lookAtRows(rows) {
  const half = findTopMargin() / aim.s;
  if (!rows.length) return;
  const topOf = row => blocks[current()].y + parseFloat(row.style.top);
  const top = topOf(rows[0]) - ROW, bottom = topOf(rows[rows.length - 1]) + ROW * 2;
  if (top >= aim.y - half && bottom <= aim.y + half) return;
  aim.y = bottom - top <= half * 2 ? (top + bottom) / 2 : top + half;
  requestMove();
}

function clearHighlight() {
  highlight = waitingPlace = null;
  if (view != 'ideas') markHighlight();
  page['clear-highlight'].hidden = true;
}
page['clear-highlight'].onclick = clearHighlight;
