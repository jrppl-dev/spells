'use strict';

// ---------- Ideas: what the agent shows while you talk ----------

let ideas = [], ideaId = null, viewBefore = 'code', arrows = [];
let newestIdea = 0, newestPlace = 0, firstNews = true, told = '';
const HERE_SECONDS = 25, PANE_GAP = 70, COLUMN_GAP = 230;

const ideaNow = () => ideas.find(idea => idea.id == ideaId);
const stepsFrom = by => ideas[ideas.indexOf(ideaNow()) + by];

function leaveIdeas() { if (view == 'ideas') view = viewBefore; }

function showIdea(id) {
  if (!path.length) land(review.files[0].start);
  if (view != 'ideas') viewBefore = view;
  view = 'ideas'; screen = 'scene'; ideaId = id;
  page.orb.classList.remove('news');
  showHeader(); build(); showInfo(); focus(true);
}

function stepIdea(by) { const next = stepsFrom(by); if (next) showIdea(next.id); }

function showIdeasButton() {
  document.body.classList.toggle('on-files', screen == 'files');
  page.stage.classList.toggle('ideas', view == 'ideas');
  page['show-ideas'].hidden = !ideas.length;
  page['show-ideas'].textContent = `Ideas (${ideas.length})`;
  page['show-ideas'].setAttribute('aria-pressed', screen == 'scene' && view == 'ideas');
}
page['show-ideas'].onclick = () => {
  if (view != 'ideas' || screen != 'scene') return showIdea(ideaNow() ? ideaId : ideas[ideas.length - 1].id);
  leaveIdeas(); showHeader(); build(); showInfo(); focus(true);
};

/** New ideas open by themselves, unless you are writing a note. */
function receiveIdeas(news) {
  const changed = JSON.stringify(news.ideas) != JSON.stringify(ideas);
  const latest = news.ideas.reduce((best, idea) => idea.stamp > best.stamp ? idea : best, { stamp: 0 });
  page.orb.classList.toggle('here', news.quiet != null && news.quiet < HERE_SECONDS);
  page['orb-label'].textContent = news.quiet != null && news.quiet < HERE_SECONDS ? 'Claude is here' : 'Talk';
  linkSession(news.session);
  const isNew = latest.stamp > newestIdea && !firstNews, isFirst = firstNews;
  if (news.place && news.place.stamp > newestPlace && (!firstNews || isRecent(news.place))) waitingPlace = news.place;
  if (!news.place && (highlight || waitingPlace)) clearHighlight();
  ideas = news.ideas;
  newestIdea = Math.max(newestIdea, latest.stamp);
  newestPlace = Math.max(newestPlace, news.place ? news.place.stamp : 0);
  firstNews = false;
  if (changed) {
    if (view == 'ideas' && !ideaNow()) {
      if (ideas.length) showIdea(ideas[ideas.length - 1].id);
      else { leaveIdeas(); if (screen == 'scene') { showHeader(); build(); showInfo(); focus(true); } }
    }
    showIdeasButton();
  }
  if (isNew && isWriting()) page.orb.classList.add('news');
  else if (isNew) {
    if (editing) endEditing();
    if (waitingPlace && waitingPlace.stamp < latest.stamp) waitingPlace = null;
    showIdea(latest.id);
  }
  if (!isFirst) followPlace();
}

// ---------- Panes ----------

function wrapText(text, most) {
  const rows = [];
  for (const part of text.split('\n')) {
    let row = '';
    for (const word of part.split(' ')) {
      if (row && (row + ' ' + word).length > most) { rows.push(row); row = word; } else row = row ? row + ' ' + word : word;
    }
    rows.push(row);
  }
  return rows;
}

const proseRow = (html, index) => `<div class="row prose" style="top:${TITLE + 4 + index * ROW}px;padding-left:18px">${html}</div>`;

function addPane(key, x, y, z, pane) {
  const element = document.createElement('div'), height = heightOf(pane.rows.length);
  const width = Math.max(pane.width || 0, (pane.name.length * 14.4) + (pane.about || '').length * 9.6 + 80);
  const place = pane.file ? ` data-place="${escapeHtml(pane.file)}:${pane.line}"` : '';
  element.className = 'block arriving';
  element.style.cssText = `width:${width}px;height:${height}px;transform:translate3d(${x}px,${y}px,${z}px)`;
  element.innerHTML = `<div class="frame ${pane.kind}"></div><div class="title"${place}>${escapeHtml(pane.name)}<span>${escapeHtml(pane.about || '')}</span></div>${pane.rows.join('')}`;
  world.append(element);
  blocks[key] = { x, y, z, width, height, element };
  return blocks[key];
}

const widthOf = rows => Math.max(0, ...rows.map(row => (row || '').length)) * CHAR + 100;

/** The current code on the left, the idea on the right, line beside line. */
function addComparison(change, index, y) {
  const side = (field, className) => change.rows.map((row, i) => {
    const text = row[field], kind = row.same || text == null ? '' : className;
    return `<div class="row ${kind}" style="top:${TITLE + 4 + i * ROW}px"><i>${field == 'now' && row.no || (kind == 'new' ? '+' : '')}</i>${escapeHtml(text ?? '')}</div>`;
  });
  const isNew = change.rows.every(row => row.now == null), done = ideaNow().done;
  let x = 0;
  if (!isNew) {
    const now = addPane(`now${index}`, 0, y, -60, { name: done ? 'Before' : 'Now', about: `${change.name}  ${change.file}`, kind: 'now', file: change.file, line: change.from, rows: side('now', 'gone'), width: widthOf(change.rows.map(row => row.now)) });
    x = now.width + PANE_GAP;
  }
  const label = done ? 'Applied' : isNew ? 'New file' : 'Idea';
  const pane = addPane(`idea${index}`, x, y, 0, { name: label, about: isNew ? change.file : change.name, kind: 'idea', rows: side('new', 'new'), width: widthOf(change.rows.map(row => row.new)) });
  return y + pane.height + PANE_GAP;
}

/** Each box stands one column after the ones that point to it. */
function chooseBoxColumns({ boxes, arrows: links }) {
  const column = new Map(boxes.map(box => [box.id, 0]));
  for (let round = 0; round < boxes.length; round++) {
    let moved = false;
    for (const link of links) {
      const wanted = column.get(link.from) + 1;
      if (link.from != link.to && column.get(link.to) < wanted && wanted < boxes.length) { column.set(link.to, wanted); moved = true; }
    }
    if (!moved) return column;
  }
  // the arrows go in a circle: keep the order in which the boxes were given
  const order = new Map(boxes.map((box, i) => [box.id, i])), simple = new Map(boxes.map(box => [box.id, 0]));
  for (const box of boxes) for (const link of links) if (link.from == box.id && order.get(link.to) > order.get(box.id)) simple.set(link.to, Math.max(simple.get(link.to), simple.get(box.id) + 1));
  return simple;
}

function addDiagram(diagram, left, top) {
  const column = chooseBoxColumns(diagram), columns = [];
  for (const box of diagram.boxes) (columns[column.get(box.id)] ||= []).push(box);
  const sizeOf = box => heightOf(box.text ? wrapText(box.text, 34).length : 0);
  const tall = Math.max(...columns.filter(Boolean).map(boxes => boxes.reduce((total, box) => total + sizeOf(box) + PANE_GAP, -PANE_GAP)));
  let x = left;
  columns.filter(Boolean).forEach((boxes, depth) => {
    let y = top + (tall - boxes.reduce((total, box) => total + sizeOf(box) + PANE_GAP, -PANE_GAP)) / 2, widest = 0;
    for (const box of boxes) {
      const words = box.text ? wrapText(box.text, 34) : [];
      const pane = addPane('box ' + box.id, x, y, -depth * 50, { name: box.name, kind: 'is-' + box.state, file: box.file, line: box.line, rows: words.map((row, i) => proseRow(escapeHtml(row), i)), width: Math.max(0, ...words.map(row => row.length)) * CHAR + 50 });
      y += pane.height + PANE_GAP;
      widest = Math.max(widest, pane.width);
    }
    x += widest + COLUMN_GAP;
  });
  arrows = diagram.arrows;
  return top + tall + PANE_GAP;
}

function buildIdea() {
  const idea = ideaNow();
  arrows = [];
  let x = 0, y = 0;
  if (idea.steps?.length) {
    const rows = idea.steps.flatMap((step, i) => wrapText(step, 46).map((row, part) => (part ? '   ' : `<b>${i + 1}.</b> `) + escapeHtml(row)));
    const pane = addPane('plan', 0, 0, 0, { name: 'Plan', kind: 'now', rows: rows.map(proseRow), width: 46 * CHAR + 90 });
    x = pane.width + COLUMN_GAP / 2; y = pane.height + PANE_GAP;
  }
  if (idea.diagram?.boxes.length) y = Math.max(y, addDiagram(idea.diagram, x, 0));
  (idea.changes || []).forEach((change, i) => { y = addComparison(change, i, y); });
}

function drawArrow({ from, to, text }) {
  const start = blocks['box ' + from], end = blocks['box ' + to], half = [stage.clientWidth / 2, stage.clientHeight / 2];
  const forwards = end.x > start.x + start.width, below = end.y > start.y;
  const a = forwards ? project(start.x + start.width, start.y + start.height / 2, start.z) : project(start.x + start.width / 2, start.y + (below ? start.height : 0), start.z);
  const b = forwards ? project(end.x, end.y + end.height / 2, end.z) : project(end.x + end.width / 2, end.y + (below ? 0 : end.height), end.z);
  if (!a || !b) return '';
  const [x1, y1, x2, y2] = [a[0] + half[0], a[1] + half[1], b[0] + half[0], b[1] + half[1]];
  const bend = forwards ? [(x2 - x1) / 2, 0] : [0, (y2 - y1) / 2], tip = 9;
  const head = forwards ? `${x2 - tip},${y2 - tip * .6} ${x2 - tip},${y2 + tip * .6}` : `${x2 - tip * .6},${y2 - Math.sign(y2 - y1) * tip} ${x2 + tip * .6},${y2 - Math.sign(y2 - y1) * tip}`;
  // nearer to its start, where lines that cross are still apart
  const at = .25, along = (p, q, bent) => p * (1 - at) ** 3 + 3 * (p + bent) * at * (1 - at) ** 2 + 3 * (q - bent) * at ** 2 * (1 - at) + q * at ** 3;
  const size = Math.max(9, Math.min(20, 20 * camera.s));
  return `<path d="M${x1},${y1}C${x1 + bend[0]},${y1 + bend[1]} ${x2 - bend[0]},${y2 - bend[1]} ${x2},${y2}" fill="none" stroke="#4cc7ff" stroke-width="2.5" opacity=".9"/><polygon points="${x2},${y2} ${head}" fill="#4cc7ff"/>`
    + `<text x="${along(x1, x2, bend[0])}" y="${along(y1, y2, bend[1]) + (y2 > y1 ? 1.1 * size : -8)}" font-size="${size}" text-anchor="middle">${escapeHtml(text)}</text>`;
}
const drawArrows = () => arrows.map(drawArrow).join('');

/** Everything at once when it stays readable, else the start of the idea. */
function focusIdea(jump) {
  seeAll();
  const first = Object.values(blocks)[0];
  if (first && aim.s < .38) {
    const s = Math.min(.5, stage.clientWidth * .92 / first.width);
    Object.assign(aim, { s, x: stage.clientWidth * .46 / s, y: stage.clientHeight * .44 / s, z: 0 });
  }
  if (jump) { Object.assign(camera, aim); camera.s *= .6; }
  requestMove();
}

function showIdeaInfo() {
  const idea = ideaNow(), before = stepsFrom(-1), after = stepsFrom(1);
  page.info.innerHTML = `<strong>${escapeHtml(idea.title)}</strong> ${idea.done ? '<span class="added">applied</span>' : '<span class="given">an idea, your code did not change</span>'}
    <div class="idea-text">${escapeHtml(idea.text || '').replace(/\n/g, '<br>')}</div>`;
  page.steps.hidden = !before && !after;
  page.back.hidden = !before;
  page.forward.hidden = !after;
  page.back.innerHTML = before ? `<small>← Previous idea</small>${escapeHtml(before.title)}` : '';
  page.forward.innerHTML = after ? `<small>Next idea →</small>${escapeHtml(after.title)}` : '';
}

// ---------- From an idea to the code, and back ----------

/** The block that holds most of these lines, and the smallest of those. -1 when the page does not have them. */
function findCode(file, first, last = first) {
  let best = -1, most = 0;
  review.nodes.forEach((item, id) => {
    const held = item.file == file ? item.lines.filter(line => line.no >= first && line.no <= last).length : 0;
    if (held > most || held && held == most && item.lines.length < node(best).lines.length) { best = id; most = held; }
  });
  return best;
}

function showCode(id) {
  leaveIdeas(); land(id); screen = 'scene';
  showHeader(); build(); showInfo(); focus(true);
}

function openPlace(target) {
  const title = target.closest('[data-place]');
  if (!title) return;
  const [, file, line] = title.dataset.place.match(/^(.*):(\d+)$/);
  const id = findCode(file, +line);
  if (id >= 0) showCode(id);
}

/** Tells the agent what is on the screen, so "this method" means something in the talk. */
function describePlace() {
  if (screen != 'scene') return { screen: 'files' };
  if (view == 'ideas') return { screen, view, idea: ideaId };
  const item = node(current()), numbers = item.lines.map(line => line.no).filter(Boolean);
  return { screen, view, method: item.name, file: item.file, first: numbers[0] || 0, last: numbers[numbers.length - 1] || 0 };
}

async function tellPlace() {
  const place = JSON.stringify({ ...describePlace(), ...arrival });
  if (place == told || document.hidden) return;
  if ((await fetch('looking', { method: 'PUT', body: place })).ok) told = place;
}

function rememberPlace() { sessionStorage.setItem('place', JSON.stringify(describePlace())); }
function returnToPlace() {
  const place = JSON.parse(sessionStorage.getItem('place') || 'null');
  sessionStorage.removeItem('place');
  if (!place) return;
  if (place.idea && ideas.some(idea => idea.id == place.idea)) return showIdea(place.idea);
  if (place.view && place.view != 'ideas') view = place.view;
  const id = review.nodes.findIndex(item => item.file == place.file && item.name == place.method);
  if (id < 0) return;
  land(id); screen = 'scene';
  showHeader(); build(); showInfo(); focus(true);
}

// ---------- The hologram ----------

function linkSession(id) {
  page['session-link'].hidden = !id;
  page['session-hint'].hidden = !!id;
  page['session-link'].firstElementChild.href = `claude://code/continue?session=${id}`;
}

function toggleTalk() {
  const opening = page.talk.hidden;
  page.talk.hidden = !opening;
  page.orb.setAttribute('aria-expanded', opening);
  if (!opening) return;
  const words = `Let's talk about the code on my 3D review page. Use the code-review-3d skill, part "Talk about the code". The page is in ${review.out}`;
  page['talk-link'].hidden = !review.root;
  page['talk-link'].firstElementChild.href = `claude://code/new?folder=${encodeURIComponent(review.root)}&q=${encodeURIComponent(words)}`;
}
page.orb.onclick = toggleTalk;
page['close-talk'].onclick = toggleTalk;
