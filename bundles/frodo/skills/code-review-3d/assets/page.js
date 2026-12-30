'use strict';

/** The parts of the page that have an id. */
const page = Object.fromEntries(Array.from(document.querySelectorAll('[id]'), element => [element.id, element]));
const escapeHtml = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const stage = page.stage, world = page.world;

const TITLE = 44, ROW = 30, GUTTER = 70, PERSPECTIVE = 1400;
const HINTS = {
  code: 'Scroll: move through the code. Cmd or Alt and scroll: zoom. Drag: rotate.',
  other: 'Scroll: zoom. Drag: rotate. Cmd or Alt and drag: move.',
};
const READABLE = { code: .7, other: .55 };
const TUNNEL_STEP = 420;
const TUNNEL_PAD = 56;      // empty band above each tunnel title, so the frame in front never hides it
const MAP_ROWS = 40, MAP_MOST = 60;
const TILT = { code: [0, 0], map: [-8, 14], tunnel: [0, 0], ideas: [-7, 11] };
const CHAR = measureCharacter();
/** How each language writes a parameter's name, an argument with a name, a parameter that takes all the rest, and an unpacked list. */
const PHP = { name: /\$(\w+)/, named: /^(\w+):\s*(?!:)(.*)$/, rest: /\.\.\.\$/, spread: /^\.\.\./ };
const PYTHON = { name: /^\**(\w+)/, named: /^(\w+)=(?!=)(.*)$/, rest: /^\*(?!\*)/, spread: /^\*/ };

let review;                 // what the skill found: files, folders, nodes
let callers;                // node -> the nodes that call it
let folder = '', screen = 'files', view = 'code', withLibrary = false;
let path = [], at = 0;      // the open chain of calls, and the selected one in it

function measureCharacter() {
  const context = document.createElement('canvas').getContext('2d');
  const family = getComputedStyle(document.documentElement).getPropertyValue('--code');
  context.font = `20px ${family}`;
  return context.measureText('0'.repeat(100)).width / 100;
}

// ---------- The call tree ----------

const node = id => review.nodes[id];
const current = () => path[at];
const isShown = id => withLibrary || !node(id).library;
/** What the code itself calls. A class also shows its methods and, when it is new, their calls: those are "inside". */
const callees = id => [...new Set(node(id).calls.flatMap(call => call.inside ? [] : call.to))];
const doors = id => [...new Set(node(id).calls.flatMap(call => call.to))];
const callTo = (from, to) => {
  const found = node(from).calls.filter(call => call.to.includes(to));
  return found.find(call => !call.inside) || found[0];
};
const isMethodOf = (id, owner) => node(owner).methods.includes(id);
const nameHolder = id => node(id).kind == 'module' ? 'file' : 'class';

function indexCallers() {
  callers = review.nodes.map(() => []);
  review.nodes.forEach((_, id) => callees(id).forEach(to => { if (to != id) callers[to].push(id); }));
}

function measure(item) {
  const longest = Math.max(0, ...item.lines.map(line => line.text.length));
  item.width = Math.max(item.name.length * 14.4 + item.file.length * 9.6 + 70, longest * CHAR + 100);
}

/** The shortest chain from where the framework takes the request to this method, or the method alone when none is known. */
function routeTo(id) {
  const next = new Map([[id, null]]), queue = [id];
  while (queue.length) {
    const step = queue.shift(), above = callers[step];
    if (!above.length && node(step).library) {
      const chain = [];
      for (let link = step; link != null; link = next.get(link)) chain.push(link);
      return chain;
    }
    for (const caller of above) if (!next.has(caller)) { next.set(caller, step); queue.push(caller); }
  }
  return [id];
}

function land(id) {
  path = withLibrary ? routeTo(id) : [id];
  at = path.length - 1;
}

function open(id) {
  const from = current(), before = path.join(), place = path.indexOf(id);
  if (id != from) {
    if (doors(from).includes(id) && (place < 0 || place == at + 1)) {
      if (path[at + 1] != id) path = [...path.slice(0, at + 1), id];
      at++;
    } else if (place >= 0) at = place;
    else if (!at && callers[from].includes(id)) path = [id, ...path];
    else land(id);
  }
  if (path.join() != before && view != 'map' || !blocks[current()] || blocks[current()].cut) build(); else markSelected();
  showInfo();
  showHeader();
  const { rx, ry } = aim;
  focus();
  if (view != 'tunnel') Object.assign(aim, { rx, ry });
}

/** The caller that Back opens: the one you came from, else the first that is known. */
function findCaller() {
  return at ? path[at - 1] : callers[current()].filter(isShown)[0];
}
const goBack = () => { if (view == 'ideas') return stepIdea(-1); const caller = findCaller(); if (caller != null) open(caller); };
const goForward = () => { if (view == 'ideas') return stepIdea(1); if (path[at + 1] != null) open(path[at + 1]); };

function closeCall() {
  if (!at) return;
  path = path.slice(0, at--);
  build(); showInfo(); showHeader(); focus();
}

function toggleLibrary() {
  withLibrary = !withLibrary;
  const selected = current();
  if (withLibrary) path = [...routeTo(path[0]), ...path.slice(1)];
  else path = path.filter(isShown);
  if (!path.length) path = [review.files[0].start];
  at = Math.max(path.indexOf(selected), 0);
  build(); showInfo(); showHeader();
  focus();
}

// ---------- Folders and files ----------

const filesIn = place => review.files.filter(file => !place || file.path.startsWith(place + '/'));
const sum = (files, field) => files.reduce((total, file) => total + file[field], 0);

const countFiles = files => files.length == 1 ? '1 file' : files.length + ' files';
function describeCounts(files) {
  const added = sum(files, 'added'), removed = sum(files, 'removed');
  return `${added ? `<span class="added">+${added}</span>` : ''} ${removed ? `<span class="removed">−${removed}</span>` : ''}`;
}

function folderIcon(lit, width) {
  const [stroke, fill] = lit ? ['#5dfa9f', 'rgba(63,224,138,.25)'] : ['#4aa3cc', 'rgba(74,163,204,.12)'];
  return `<svg width="${width}" height="${width * .75}" viewBox="0 0 150 112" aria-hidden="true"><path stroke="${stroke}" stroke-width="${width > 40 ? 3 : 9}" fill="${fill}" d="M8 100V14h44l12 14h72v72z"/></svg>`;
}

function showFiles() {
  const lastName = place => place.split('/').pop();
  page.folders.innerHTML = ['', ...review.folders].map(place => {
    const count = filesIn(place).length, depth = place ? place.split('/').length : 0;
    return `<button data-folder="${escapeHtml(place)}" aria-pressed="${place == folder}" style="padding-left:${10 + depth * 20}px">${folderIcon(count, 22)}<span class="${count ? 'added' : 'dim'}">${escapeHtml(lastName(place) || review.project)}</span><span class="added">${count || ''}</span></button>`;
  }).join('');

  const inside = review.folders.filter(place => folder ? place.startsWith(folder + '/') && !place.slice(folder.length + 1).includes('/') : !place.includes('/'));
  page.cards.innerHTML = inside.map(place => {
    const files = filesIn(place);
    const summary = files.length ? countFiles(files) + ' ' + describeCounts(files) : '<span class="dim">no changes</span>';
    return `<button data-folder="${escapeHtml(place)}">${folderIcon(files.length, 84)}<br><span class="${files.length ? 'added' : 'dim'}">${escapeHtml(lastName(place))}</span><small>${summary}</small></button>`;
  }).join('');

  const files = filesIn(folder);
  page['files-title'].textContent = files.length ? countFiles(files) + '. Open one to see its code and calls.' : 'No changed files in this folder.';
  page.rows.innerHTML = files.map(file => {
    const name = file.path.slice(folder ? folder.length + 1 : 0), cut = name.lastIndexOf('/') + 1;
    return `<button data-file="${escapeHtml(file.path)}"><span><span class="dim">${escapeHtml(name.slice(0, cut))}</span><span class="${file.status == 'Deleted' ? 'removed' : 'added'}">${escapeHtml(name.slice(cut))}</span></span><span class="status type">${file.status}</span><span class="added">${file.added ? '+' + file.added : ''}</span><span class="removed">${file.removed ? '−' + file.removed : ''}</span></button>`;
  }).join('');
  page.compared.textContent = review.compared && !review.opened.length ? `Compared: ${review.compared}` : '';
}

function showHeader(travelling) {
  const inScene = screen == 'scene';
  showIdeasButton();
  const place = inScene ? node(current()).file.split('/').slice(0, -1).join('/') : folder;
  const crumbs = [['', review.project], ...(place ? place.split('/') : []).map((name, i, all) => [all.slice(0, i + 1).join('/'), name])];
  if (inScene && view == 'ideas') crumbs.splice(1, 9, [null, 'Ideas']);
  else if (inScene) crumbs.push([null, node(current()).file.split('/').pop() || node(current()).name]);
  page.crumbs.innerHTML = crumbs.map(([target, name], i) => i == crumbs.length - 1 || target && !review.folders.includes(target)
    ? `<b>${escapeHtml(name)}</b>` : `<button data-folder="${escapeHtml(target)}">${escapeHtml(name)}</button>`).join('<span class="dim">/</span>');
  page.totals.innerHTML = inScene ? '' : describeCounts(filesIn(folder));
  page.files.hidden = inScene;
  for (const id of ['scene', 'views', 'library']) page[id].hidden = !inScene;
  page.gestures.textContent = HINTS[view] || HINTS.other;
  if (view == 'ideas') page.library.hidden = true;
  page.library.textContent = (withLibrary ? 'Hide ' : 'Show ') + review.libraries;
  page.library.setAttribute('aria-pressed', withLibrary);
  saveVisit(travelling);
}

function openFile(file) {
  leaveIdeas();
  land(file.start);
  screen = 'scene';
  showHeader(); build(); showInfo(); focus(true);
}

// ---------- Blocks of code in space ----------

let blocks = {}, lines = [];    // blocks: node id -> {x, y, z, width, height, element}

function rowHtml(item, line, index, top) {
  const calls = item.calls.filter(call => call.line == index && call.until).sort((a, b) => a.from - b.from);
  let html = '', done = 0;
  for (const call of calls) {
    if (call.from < done) continue;
    const name = escapeHtml(line.text.slice(call.from, call.until));
    const target = call.to.find(isShown);
    html += escapeHtml(line.text.slice(done, call.from));
    html += target != null ? `<a data-open="${call.to.filter(isShown).join()}">${name}</a>`
      : !call.unclear ? name : `<a class="unclear" title="Not sure what this calls">${name}</a>`;
    done = call.until;
  }
  html += escapeHtml(line.text.slice(done));
  if (line.more) html += '<span class="more"> …</span>';
  if (line.edited && !line.changed) html += '<span class="edited">changed</span>';
  const kind = line.removed ? ' gone' : line.changed ? ' new' : '';
  return `<div class="row${kind}"${line.no ? ` data-line="${index}"` : ''} style="top:${top}px"><i>${line.no || (line.removed ? '−' : '')}</i>${html}</div>`;
}

function addBlock(id, x, y, z, width, height, rows, framed, clip) {
  const item = node(id), element = document.createElement('div');
  element.className = 'block';
  element.classList.toggle('changed', item.changed);
  element.classList.toggle('bare', !framed);
  element.style.cssText = `width:${width}px;height:${height}px;transform:translate3d(${x}px,${y}px,${z}px)`;
  const pad = framed && view == 'tunnel' ? ` style="margin-top:${TUNNEL_PAD}px"` : '';
  const frame = framed ? `<div class="frame"${clip ? ` style="clip-path:path(evenodd,'${clip}')"` : ''}></div>` : '';
  element.innerHTML = `${frame}<div class="title" data-node="${id}"${pad}>${escapeHtml(item.name)}<span>${escapeHtml(item.file)}</span></div>${rows}`;
  world.append(element);
  blocks[id] = { x, y, z, width, height, element };
}

const heightOf = count => TITLE + (count ? count * ROW + 14 : 4);
const rowsHtml = (item, count = item.lines.length) => item.lines.slice(0, count).map((line, i) => rowHtml(item, line, i, TITLE + 4 + i * ROW)).join('');

function buildCode() {
  let x = 0, y = 0, z = 0;
  path.forEach((id, i) => {
    const item = node(id), height = heightOf(item.lines.length);
    if (i) {
      x -= 220; y -= height + 90; z -= 320;
      lines.push([path[i - 1], id, callTo(path[i - 1], id)?.line ?? -1]);
    }
    addBlock(id, x, y, z, item.width, height, rowsHtml(item), false);
  });
}

/** Leaves room in each frame, under the line that makes the call, for the frame it opens. */
function measureTunnel(index) {
  const id = path[index], item = node(id), next = path[index + 1];
  const inner = next != null ? measureTunnel(index + 1) : null;
  const callLine = inner ? callTo(id, next)?.line ?? item.lines.length - 1 : -2;
  const tops = [];
  let y = TITLE + 4 + TUNNEL_PAD, width = item.width, hole = null;
  const leaveRoom = () => {
    hole = { x: 70, y: y + 6 };
    y += inner.height + 18;
    width = Math.max(width, inner.width + hole.x * 2);
  };
  if (inner && callLine < 0) leaveRoom();
  item.lines.forEach((_, i) => {
    tops.push(y);
    y += ROW;
    if (i == callLine) leaveRoom();
  });
  return { id, inner, hole, tops, width, height: y + 10 };
}

function addTunnel(frame, x, y, z) {
  const { inner, hole, width, height } = frame, item = node(frame.id);
  let clip = `M0 0H${width}V${height}H0Z`;
  if (inner) {
    const left = x + hole.x, top = y + hole.y, changed = node(inner.id).changed;
    clip += `M${hole.x} ${hole.y}H${hole.x + inner.width}V${hole.y + inner.height}H${hole.x}Z`;
    addTunnel(inner, left, top, z - TUNNEL_STEP);
    for (const wallTop of [top, top + inner.height]) addWall(`translate3d(${left}px,${wallTop}px,${z}px) rotateX(-90deg)`, inner.width, TUNNEL_STEP, changed);
    for (const wallLeft of [left, left + inner.width]) addWall(`translate3d(${wallLeft}px,${top}px,${z}px) rotateY(90deg)`, TUNNEL_STEP, inner.height, changed);
  }
  addBlock(frame.id, x, y, z, width, height, item.lines.map((line, i) => rowHtml(item, line, i, frame.tops[i])).join(''), true, clip);
}

function addWall(transform, width, height, changed) {
  const wall = document.createElement('div');
  wall.className = `wall${changed ? ' changed' : ''}`;
  wall.style.cssText = `width:${width}px;height:${height}px;transform:${transform}`;
  world.append(wall);
}

/** The open chain first, then what is next to it, then the changed code and its neighbours, up to a number that stays readable. */
function chooseMapNodes() {
  const chosen = new Set(path);
  const around = id => [...callers[id], ...callees(id)].filter(isShown);
  const starts = review.files.flatMap(file => file.changed.length ? file.changed : [file.start]);
  const wanted = [...around(current()), ...starts, ...starts.flatMap(around)];
  for (const id of wanted) if (chosen.size < MAP_MOST) chosen.add(id);
  return [...chosen];
}

function chooseColumns(ids) {
  const column = new Map(), visiting = new Set();
  const place = id => {
    if (column.has(id)) return column.get(id);
    if (visiting.has(id)) return -1;
    visiting.add(id);
    const deepest = Math.max(-1, ...callers[id].filter(caller => ids.includes(caller)).map(place));
    visiting.delete(id);
    column.set(id, deepest + 1);
    return deepest + 1;
  };
  ids.forEach(place);
  // a caller stands right beside its nearest callee, not at the far left
  for (const id of [...ids].sort((a, b) => column.get(b) - column.get(a))) {
    const next = callees(id).filter(to => column.get(to) > column.get(id)).map(to => column.get(to));
    if (next.length) column.set(id, Math.min(...next) - 1);
  }
  return column;
}

function buildMap() {
  const ids = chooseMapNodes(), column = chooseColumns(ids);
  const columns = [];
  ids.forEach(id => (columns[column.get(id)] ||= []).push(id));
  const isCut = id => !path.includes(id) && node(id).lines.length > MAP_ROWS + 1;
  const middle = new Map();
  let x = 0;
  for (const members of columns.filter(Boolean)) {
    const nearCallers = id => {
      const known = callers[id].filter(caller => middle.has(caller)).map(caller => middle.get(caller));
      return known.length ? known.reduce((a, b) => a + b) / known.length : 0;
    };
    members.sort((a, b) => nearCallers(a) - nearCallers(b));
    const heights = members.map(id => heightOf(isCut(id) ? MAP_ROWS + 1 : node(id).lines.length));
    let y = -(heights.reduce((a, b) => a + b, 0) + 50 * (members.length - 1)) / 2;
    members.forEach((id, i) => {
      const item = node(id), cut = isCut(id);
      const more = cut ? `<div class="row" style="top:${TITLE + 4 + MAP_ROWS * ROW}px"><i></i>… ${item.lines.length - MAP_ROWS} more lines</div>` : '';
      addBlock(id, x, y, 0, item.width, heights[i], rowsHtml(item, cut ? MAP_ROWS : undefined) + more, true);
      blocks[id].cut = cut;
      middle.set(id, y + heights[i] / 2);
      y += heights[i] + 50;
    });
    x += Math.max(...members.map(id => node(id).width)) + 340;
  }
  const connect = (from, to) => lines.push([from, to, blocks[from].cut ? Math.min(callTo(from, to).line, MAP_ROWS) : callTo(from, to).line]);
  for (const id of ids) for (const to of callees(id)) if (blocks[to] && to != id) connect(id, to);
  path.slice(1).forEach((to, i) => {
    if (blocks[to] && !callees(path[i]).includes(to) && callTo(path[i], to)) connect(path[i], to);
  });
}

function build() {
  const before = blocks;
  world.textContent = '';
  blocks = {}; lines = [];
  document.querySelectorAll('#views button').forEach(button => button.setAttribute('aria-pressed', button.dataset.view == view));
  if (view == 'ideas') return buildIdea();
  if (view == 'tunnel') addTunnel(measureTunnel(0), 0, 0, 0);
  else if (view == 'code') buildCode();
  else buildMap();
  if (view != 'map') for (const id in blocks) if (!before[id]) blocks[id].element.classList.add('arriving');
  markSelected();
  markNotes();
  markHighlight();
}

function markSelected() {
  const selected = current(), near = new Set([...callers[selected], ...doors(selected), ...path]);
  for (const id in blocks) {
    const { element } = blocks[id], step = path.indexOf(+id);
    element.classList.toggle('selected', id == selected);
    if (view != 'tunnel') element.style.opacity = id == selected ? 1 : near.has(+id) ? .85 : .45;
    element.querySelectorAll('[data-open]').forEach(link => link.classList.toggle('open', step >= 0 && link.dataset.open.split(',').includes(String(path[step + 1]))));
  }
}

// ---------- Camera: looks at (x, y, z); s is the zoom there; rx and ry are degrees ----------

let camera = { x: 0, y: 0, z: 0, s: .6, rx: 0, ry: 0 }, aim = { ...camera }, frameRequest = 0;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const radians = degrees => degrees * Math.PI / 180;

function rotate(x, y, z, view) {
  const a = radians(view.ry), b = radians(view.rx);
  const x1 = x * Math.cos(a) + z * Math.sin(a), z1 = -x * Math.sin(a) + z * Math.cos(a);
  return [x1, y * Math.cos(b) - z1 * Math.sin(b), y * Math.sin(b) + z1 * Math.cos(b)];
}

function unrotate(x, y, view) {
  const a = radians(view.ry), b = radians(view.rx);
  const y1 = y * Math.cos(b), z1 = -y * Math.sin(b);
  return [x * Math.cos(a) - z1 * Math.sin(a), y1, x * Math.sin(a) + z1 * Math.cos(a)];
}

function project(x, y, z, view = camera) {
  const [px, py, pz] = rotate(x - view.x, y - view.y, z - view.z, view), distance = PERSPECTIVE / view.s - pz;
  return distance < 60 ? null : [px * PERSPECTIVE / distance, py * PERSPECTIVE / distance];
}

function draw() {
  const { x, y, z, s, rx, ry } = camera;
  world.style.transform = `translateZ(${PERSPECTIVE - PERSPECTIVE / s}px) rotateX(${rx}deg) rotateY(${ry}deg) translate3d(${-x}px,${-y}px,${-z}px)`;
  page.lines.innerHTML = view == 'ideas' ? drawArrows() : lines.map(drawLine).join('');
  if (view != 'tunnel') return;
  // a frame fades as the eye passes through it
  for (const id in blocks) {
    const distance = PERSPECTIVE / s - rotate(0, 0, blocks[id].z - z, camera)[2];
    const opacity = Math.max(0, Math.min(1, (distance - 120) / 350));
    blocks[id].element.style.opacity = opacity;
    blocks[id].element.style.visibility = opacity ? '' : 'hidden';
  }
}

function drawLine([from, to, index]) {
  const start = blocks[from], end = blocks[to], forwards = end.x > start.x + 400;
  const line = node(from).lines[index];
  const y = start.y + (index < 0 ? 22 : TITLE + 4 + index * ROW + 15);
  const right = view == 'map' ? start.width : line ? line.text.length * CHAR + 86 : start.width;
  const a = project(start.x + (forwards ? right : 4), y, start.z), b = project(end.x + (view == 'map' ? 0 : 2), end.y + 22, end.z);
  if (!a || !b) return '';
  const halfWidth = stage.clientWidth / 2, halfHeight = stage.clientHeight / 2;
  const x1 = a[0] + halfWidth, y1 = a[1] + halfHeight, x2 = b[0] + halfWidth - 8, y2 = b[1] + halfHeight;
  const near = from == current() || to == current(), color = node(to).changed ? '#5dfa9f' : '#4cc7ff';
  let shape;
  if (forwards) {
    const bend = Math.max(30, Math.abs(x2 - x1) / 2);
    shape = `M${x1},${y1}C${x1 + bend},${y1} ${x2 - bend},${y2} ${x2},${y2}`;
  } else {
    const side = Math.min(x1, x2) - 26, sign = Math.sign(y1 - y2) || 1, radius = Math.min(18, Math.abs(y1 - y2) / 2);
    shape = `M${x1},${y1}H${side + radius}Q${side},${y1} ${side},${y1 - sign * radius}V${y2 + sign * radius}Q${side},${y2} ${side + radius},${y2}H${x2}`;
  }
  return `<path d="${shape}" fill="none" stroke="${color}" stroke-width="${near ? 3 : 1.5}" opacity="${near ? .95 : .4}"/><circle cx="${x2}" cy="${y2}" r="${near ? 5 : 3}" fill="${color}"/>`;
}

function move() {
  frameRequest = 0;
  let moving = false;
  for (const key in camera) {
    const left = aim[key] - camera[key], close = key == 's' ? .0008 : key[0] == 'r' ? .03 : .3;
    if (Math.abs(left) > close) { camera[key] += calm.matches ? left : left * .16; moving = true; } else camera[key] = aim[key];
  }
  draw();
  if (moving) requestMove();
}
const requestMove = () => { frameRequest ||= requestAnimationFrame(move); };
const moveNow = () => { Object.assign(camera, aim); requestMove(); };

/** From the middle of the view to where the first line stands. In Code view that is below the buttons for the caller and the callee. */
const findTopMargin = () => view == 'code' ? stage.clientHeight / 2 - 64 : stage.clientHeight * .46;

/** Where the eye stands to read one block. A long block is shown from its top, a long class from its own first line. */
function frameBlock(id) {
  const block = blocks[id], width = stage.clientWidth, height = stage.clientHeight;
  let s = Math.min(width * .7 / block.width, height * .7 / block.height, 1.25);
  const readable = Math.min(READABLE[view] || READABLE.other, width * .95 / node(id).width);
  let y = block.y + block.height / 2;
  if (s < readable) { s = readable; y = block.y + (view != 'tunnel' && !block.cut ? Math.max(0, node(id).top - 1) * ROW : 0) + findTopMargin() / s; }
  return { x: block.x + Math.min(block.width / 2, width * .48 / s), y, z: block.z, s };
}

function focus(jump) {
  if (view == 'ideas') return focusIdea(jump);
  const target = frameBlock(current()), caller = at && view == 'code' && blocks[path[at - 1]];
  if (caller) {
    const block = blocks[current()], x0 = Math.min(block.x, caller.x), x1 = Math.max(block.x + block.width, caller.x + caller.width * .8);
    const y0 = block.y, y1 = caller.y + caller.height;
    const s = Math.min(stage.clientWidth * .86 / (x1 - x0), stage.clientHeight * .72 / (y1 - y0), 1.05);
    if (s > .6) Object.assign(target, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (block.z + caller.z) / 2, s });
  }
  Object.assign(aim, target);
  [aim.rx, aim.ry] = TILT[view];
  if (jump) { Object.assign(camera, aim); camera.s *= .6; }
  requestMove();
}

function seeAll() {
  // the buttons on the right must not cover an idea
  const room = view == 'ideas' && stage.clientWidth > 900 ? 210 : 0;
  const target = { ...aim, s: .3 }, width = stage.clientWidth - room, height = stage.clientHeight, all = Object.values(blocks);
  [target.rx, target.ry] = view == 'tunnel' ? [-16, 38] : TILT[view];
  const findMiddle = (key, size) => (Math.min(...all.map(b => b[key])) + Math.max(...all.map(b => b[key] + (size ? b[size] : 0)))) / 2;
  Object.assign(target, { x: findMiddle('x', 'width'), y: findMiddle('y', 'height'), z: findMiddle('z') });
  for (let round = 0; round < 50; round++) {
    const points = all.flatMap(b => [[0, 0], [1, 0], [0, 1], [1, 1]].map(([u, v]) => project(b.x + u * b.width, b.y + v * b.height, b.z, target)));
    const seen = points.filter(Boolean);
    if (seen.length < points.length) { target.s *= .8; continue; }
    const xs = seen.map(p => p[0]), ys = seen.map(p => p[1]);
    const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
    const [dx, dy, dz] = unrotate((left + right) / 2 / target.s, (top + bottom) / 2 / target.s, target);
    target.x += dx * .7; target.y += dy * .7; target.z += dz * .7;
    target.s = Math.max(.02, target.s * Math.min(width * .92 / (right - left), height * .9 / (bottom - top)) ** .6);
  }
  Object.assign(aim, target);
  requestMove();
}

/** The view at one depth of the tunnel, blended between the two frames around it, so travelling has no stops. */
function viewAtDepth(z) {
  const stops = path.map(frameBlock);
  if (z >= stops[0].z) return stops[0];
  for (let i = 1; i < stops.length; i++) {
    if (z < stops[i].z) continue;
    const a = stops[i - 1], b = stops[i], share = (a.z - z) / (a.z - b.z), blend = key => a[key] + (b[key] - a[key]) * share;
    return { x: blend('x'), y: blend('y'), z, s: blend('s') };
  }
  return stops[stops.length - 1];
}

/** Moves the eye along the tunnel. False at its ends, where scrolling zooms as usual. */
function travel(factor) {
  const first = blocks[path[0]].z, last = blocks[path[path.length - 1]].z;
  const here = viewAtDepth(aim.z), ratio = aim.s / here.s;
  const inwards = factor > 1;
  const atEnd = aim.z <= last + .5, atStart = aim.z >= first - .5;
  if (inwards ? atEnd || ratio < .98 && atStart : atStart || ratio > 1.02 && atEnd) return false;
  const z = Math.max(last, Math.min(first, aim.z - Math.log(factor) * 1000)), there = viewAtDepth(z);
  aim.x += there.x - here.x; aim.y += there.y - here.y; aim.s *= there.s / here.s; aim.z = z;
  const measureDistance = i => Math.abs(blocks[path[i]].z - z);
  const nearest = path.reduce((best, _, i) => measureDistance(i) < measureDistance(best) ? i : best, 0);
  if (nearest != at) { at = nearest; markSelected(); showInfo(); showHeader(true); }
  requestMove();
  return true;
}

function zoom(factor, x, y) {
  if (view == 'tunnel' && travel(factor)) return;
  const s = Math.min(6, Math.max(.02, aim.s * factor)), shift = 1 / aim.s - 1 / s;
  moveAim((x - stage.clientWidth / 2) * shift, (y - stage.clientHeight / 2) * shift);
  aim.s = s;
  requestMove();
}

function moveAim(x, y) {
  const [dx, dy, dz] = unrotate(x, y, aim);
  aim.x += dx; aim.y += dy; aim.z += dz;
}
const pan = (dx, dy) => { moveAim(-dx / aim.s, -dy / aim.s); moveNow(); };

/** Moves through the code as an editor does, and stops where the code ends. */
function scrollCode(dx, dy, smooth) {
  const all = Object.values(blocks);
  moveAim(dx / aim.s, dy / aim.s);
  aim.x = Math.max(Math.min(...all.map(block => block.x)), Math.min(Math.max(...all.map(block => block.x + block.width)), aim.x));
  aim.y = Math.max(Math.min(...all.map(block => block.y)), Math.min(Math.max(...all.map(block => block.y + block.height)), aim.y));
  smooth ? requestMove() : moveNow();
}

/** Goes to the first or the last lines of the selected code. */
function goToEdge(edge) {
  const block = blocks[current()], half = findTopMargin() / aim.s;
  aim.y = edge == 'top' ? block.y + half : Math.max(block.y + half, block.y + block.height - half);
  requestMove();
}

function turn(dx, dy) {
  aim.ry = Math.max(-85, Math.min(85, aim.ry + dx * .25));
  aim.rx = Math.max(-75, Math.min(75, aim.rx - dy * .25));
  moveNow();
}

// ---------- Touch, trackpad, mouse, keyboard ----------

const pointers = new Map();
const holdsMoveKey = event => event.metaKey || event.altKey;
const movesView = event => holdsMoveKey(event) || event.shiftKey || (event.buttons & 6) > 0;
let dragged = 0, pressed = null, lastScale = 1;
const pointOf = event => { const box = stage.getBoundingClientRect(); return [event.clientX - box.left, event.clientY - box.top]; };

stage.addEventListener('pointerdown', event => {
  if (event.target.closest('#tools, #steps') || event.button > 2) return;
  pointers.set(event.pointerId, pointOf(event));
  if (pointers.size == 1) { dragged = 0; pressed = event.target; }
});

addEventListener('pointermove', event => {
  const before = pointers.get(event.pointerId);
  if (!before) return;
  const now = pointOf(event), dx = now[0] - before[0], dy = now[1] - before[1];
  if (pointers.size == 1) {
    dragged += Math.abs(dx) + Math.abs(dy);
    if (dragged > 5) {
      stage.classList.add('dragging');
      movesView(event) ? pan(dx, dy) : turn(dx, dy);
    }
  } else if (pointers.size == 2) {
    dragged = 99;
    const other = [...pointers].find(([id]) => id != event.pointerId)[1];
    const apart = Math.hypot(before[0] - other[0], before[1] - other[1]);
    pan(dx / 2, dy / 2);
    if (apart) zoom(Math.hypot(now[0] - other[0], now[1] - other[1]) / apart, (now[0] + other[0]) / 2, (now[1] + other[1]) / 2);
  }
  pointers.set(event.pointerId, now);
});

function release(event) {
  if (!pointers.delete(event.pointerId)) return;
  stage.classList.remove('dragging');
  if (event.type == 'pointerup' && !pointers.size && dragged <= 5 && event.button == 0) click(pressed);
}
addEventListener('pointerup', release);
addEventListener('pointercancel', release);

/** A call opens; a line of the selected code takes a note; anything else on a block selects it. */
function click(target) {
  const block = target.closest('.block');
  if (!block) return;
  if (view == 'ideas') return openPlace(target);
  const id = +block.querySelector('.title').dataset.node, link = target.closest('[data-open]'), row = target.closest('[data-line]');
  if (link) {
    const targets = link.dataset.open.split(',').map(Number);
    if (current() != id) { if (path.includes(id)) at = path.indexOf(id); else land(id); }
    open(targets.includes(path[at + 1]) ? path[at + 1] : targets[0]);
  } else if (id != current() || target.closest('.title')) open(id);
  else if (row) editNote(id, +row.dataset.line);
}

stage.addEventListener('contextmenu', event => event.preventDefault());
stage.addEventListener('wheel', event => {
  event.preventDefault();
  const unit = event.deltaMode == 1 ? 16 : 1, dx = event.deltaX * unit, dy = event.deltaY * unit;
  if (view == 'code' && !holdsMoveKey(event) && !event.ctrlKey) return scrollCode(dx, dy, Math.abs(dy) >= 50);
  if (view != 'code' && holdsMoveKey(event)) return pan(-dx, -dy);
  const amount = Math.max(-120, Math.min(120, dy || dx));
  zoom(Math.exp(-amount * (event.ctrlKey ? .01 : .0022)), ...pointOf(event));
}, { passive: false });
stage.addEventListener('gesturestart', event => { event.preventDefault(); lastScale = 1; });
stage.addEventListener('gesturechange', event => {
  event.preventDefault();
  if (pointers.size < 2) { zoom(event.scale / lastScale, ...pointOf(event)); lastScale = event.scale; }
});

const zoomMiddle = factor => zoom(factor, stage.clientWidth / 2, stage.clientHeight / 2);
/** The keys that move through the code, as in an editor. False for any other key. */
function pressReadingKey(key) {
  const row = ROW * aim.s, screenful = stage.clientHeight * .85;
  switch (key) {
    case 'ArrowUp': scrollCode(0, -row * 2, true); break;
    case 'ArrowDown': scrollCode(0, row * 2, true); break;
    case 'ArrowLeft': scrollCode(-row * 3, 0, true); break;
    case 'ArrowRight': scrollCode(row * 3, 0, true); break;
    case 'PageUp': scrollCode(0, -screenful, true); break;
    case 'PageDown': scrollCode(0, screenful, true); break;
    case 'Home': goToEdge('top'); break;
    case 'End': goToEdge('bottom'); break;
    default: return false;
  }
  return true;
}

/** Does what a key stands for. False when it stands for nothing. */
function pressKey(key) {
  if (view == 'code' && pressReadingKey(key)) return true;
  switch (key) {
    case 'ArrowLeft': turn(-20, 0); break;
    case 'ArrowRight': turn(20, 0); break;
    case 'ArrowUp': turn(0, -20); break;
    case 'ArrowDown': turn(0, 20); break;
    case '+': case '=': zoomMiddle(1.2); break;
    case '-': zoomMiddle(1 / 1.2); break;
    case '0': seeAll(); break;
    case 'Enter': focus(); break;
    case 'Backspace': case '[': goBack(); break;
    case ']': goForward(); break;
    case 'n': addNote(); break;
    case 'Escape': clearHighlight(); break;
    default: return false;
  }
  return true;
}
const showMoveMode = event => stage.classList.toggle('moving', event.type != 'blur' && holdsMoveKey(event));
for (const type of ['keydown', 'keyup', 'blur', 'pointermove']) addEventListener(type, showMoveMode);
/** Also after a click on a button, which keeps the keyboard. Not while writing a note or reading the panels. */
const isAtTheCode = target => target == document.body || !!target.closest('header, #stage');
addEventListener('keydown', event => {
  const pressesButton = event.key == 'Enter' && event.target.closest('button');
  if (screen == 'scene' && isAtTheCode(event.target) && !pressesButton && !holdsMoveKey(event) && !event.ctrlKey && pressKey(event.key)) event.preventDefault();
});

page['zoom-in'].onclick = () => zoomMiddle(1.3);
page['zoom-out'].onclick = () => zoomMiddle(1 / 1.3);
page['see-all'].onclick = seeAll;
page.refocus.onclick = () => focus();
page.back.onclick = goBack;
page.forward.onclick = goForward;
page.library.onclick = toggleLibrary;
page.views.onclick = event => {
  const button = event.target.closest('button');
  if (button) { view = button.dataset.view; showHeader(); build(); showInfo(); focus(true); }
};
document.addEventListener('click', event => {
  const button = event.target.closest('[data-folder], [data-file]');
  if (!button) return;
  if (button.dataset.file) return openFile(review.files.find(file => file.path == button.dataset.file));
  folder = button.dataset.folder;
  screen = 'files';
  showFiles(); showHeader();
  page.folder.scrollTop = 0;
});
new ResizeObserver(() => { if (screen == 'scene') requestMove(); }).observe(stage);

// ---------- About the selected method ----------

function showInfo() {
  if (view == 'ideas') return showIdeaInfo();
  const id = current(), item = node(id), caller = at ? path[at - 1] : null;
  const call = caller != null ? callTo(caller, id) : null;
  const chips = ids => ids.map(other => `<button data-to="${other}">${escapeHtml(node(other).name)}</button>`).join('');
  const describeGroup = (label, ids, none, more = '') => ids.length || none ? `<p><span>${label}</span>${chips(ids) || none}${more}</p>` : '';
  const shownCallers = callers[id].filter(isShown), own = item.calls.filter(c => !c.inside), mapping = own.filter(c => c.mapped).flatMap(c => c.to);
  const reached = [...new Set(own.filter(c => !c.mapped && !c.implements).flatMap(c => c.to))].filter(isShown);
  const noCaller = callers[id].length ? 'only ' + review.libraries : 'no caller found';
  const possible = item.possible ? `<span class="unsure" title="These files use the same name, but they were not read or what they call is not clear.">maybe in ${item.possible} more file${item.possible > 1 ? 's' : ''}</span>` : '';
  const unclear = item.calls.filter(call => call.unclear).length;

  page.info.innerHTML = `<strong>${escapeHtml(item.name)}</strong> ${item.changed ? '<span class="added">changed</span>' : '<span class="dim">not changed</span>'}
    <span class="dim">${escapeHtml(item.file)}</span>${at ? '<button id="close-call">Close this call</button>' : ''}${item.lines.some(line => line.no) ? '<button id="add-note">Add note</button>' : ''}
    <div id="signature">${describeSignature(item, call)}</div>
    ${item.startedBy.length ? `<p><span>Started by</span><span class="type">${escapeHtml(item.startedBy.join(', '))}</span></p>` : ''}
    ${describeGroup(item.kind == 'module' ? 'Contains' : 'Methods', item.methods)}
    ${describeGroup(item.kind == 'class' ? 'Used by' : 'Called by', shownCallers, item.kind == 'module' ? '' : noCaller, possible)}
    ${describeGroup('Mapped to', [...new Set(mapping)].filter(isShown))}
    ${describeGroup('Implemented by', item.implementations)}
    ${describeGroup('Calls', reached)}
    ${item.holder != null ? describeGroup(node(item.holder).kind == 'module' ? 'File' : 'Class', [item.holder]) : ''}
    ${unclear ? `<p><span>Not sure</span>${unclear} call${unclear > 1 ? 's' : ''}, underlined with dots</p>` : ''}
    ${item.lines.length ? '' : '<p>There is no code to show here: it is built in, generated or too far away. These are its names and types.</p>'}`;

  const back = findCaller(), next = path[at + 1];
  page.steps.hidden = back == null && next == null;
  page.back.hidden = back == null;
  page.forward.hidden = next == null;
  page.back.innerHTML = back != null ? `<small>← Back to ${isMethodOf(id, back) ? nameHolder(back) : 'caller'}</small>${escapeHtml(node(back).name)}` : '';
  page.forward.innerHTML = next != null ? `<small>Forward to ${isMethodOf(next, id) ? node(next).kind : 'callee'} →</small>${escapeHtml(node(next).name)}` : '';
}

/** The parameters, and beside each one what the caller passes. */
function describeSignature(item, call) {
  if (['class', 'module', 'file'].includes(item.kind)) return '';
  const passed = call && call.until && !call.inside && !call.named ? call.args : null;
  const writes = item.language == 'python' ? PYTHON : PHP;
  const named = new Map((passed || []).map(text => text.match(writes.named)).filter(Boolean).map(match => [match[1], match[2]]));
  const inOrder = (passed || []).filter(text => !writes.named.test(text) && !writes.spread.test(text));
  const spread = passed?.some(text => writes.spread.test(text));
  const params = item.params.map((param, i) => {
    const name = param.match(writes.name)?.[1], text = inOrder[i];
    const given = named.has(name) ? named.get(name) : text ? writes.rest.test(param) ? inOrder.slice(i).join(', ') : text : spread ? '...' : 'default';
    return `<span class="type">${escapeHtml(param)}</span>${passed ? ` <span class="given">← ${escapeHtml(given)}</span>` : ''}`;
  });
  return (params.join(', ') || 'no arguments') + (item.returns ? ` <span class="dim">returns</span> <span class="type">${escapeHtml(item.returns)}</span>` : '');
}

page.info.onclick = event => {
  if (event.target.id == 'close-call') closeCall();
  else if (event.target.id == 'add-note') addNote();
  else { const chip = event.target.closest('[data-to]'); if (chip) open(+chip.dataset.to); }
};

// ---------- Notes: saved beside this page, never in the project ----------

const POLL = 1000;
let notes = {}, editing = null, built = null;
const saving = new Map();       // note id -> its last write, so that writes for one note keep their order

const fileOf = note => review.nodes.flatMap((item, id) => item.file == note.file && item.lines.length ? [id] : []);

/** Where a note belongs now: the same text, nearest to where it was written. Null when that line is gone. */
function findPlace(note) {
  let best = null;
  for (const id of fileOf(note)) node(id).lines.forEach((line, index) => {
    if (!line.no || line.text != note.original) return;
    const distance = Math.abs(line.no - note.line);
    if (!best || distance < best.distance) best = { id, index, distance };
  });
  return best;
}

const noteAt = (id, index) => Object.entries(notes).find(([, note]) => { const place = findPlace(note); return place?.id == id && place.index == index; });
const shorten = (text, most) => { const flat = text.trim().replace(/\s+/g, ' '); return flat.length > most ? flat.slice(0, most - 1) + '…' : flat; };

function markNotes() {
  world.querySelectorAll('.noted').forEach(row => { row.classList.remove('noted', 'done'); row.querySelector('em')?.remove(); });
  for (const note of Object.values(notes)) {
    const place = findPlace(note), row = place && blocks[place.id]?.element.querySelector(`[data-line="${place.index}"]`);
    if (!row) continue;
    row.classList.add('noted');
    row.classList.toggle('done', note.status == 'done');
    if (view == 'map') continue;
    const tag = document.createElement('em');
    tag.textContent = shorten(note.code || note.note, 44);
    row.append(tag);
  }
}

function listNotes() {
  const sorted = Object.values(notes).sort((a, b) => a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line);
  page['show-notes'].textContent = sorted.length ? `Notes (${sorted.length})` : 'Notes';
  page['notes-help'].hidden = !sorted.some(note => note.status == 'open');
  page['notes-list'].textContent = sorted.length || editing ? '' : 'No notes yet. Click a line of code to add one.';
  for (const note of sorted) {
    const button = document.createElement('button'), place = findPlace(note);
    const add = (tag, className, text) => { if (!text) return; const part = document.createElement(tag); part.className = className; part.textContent = text; button.append(part); };
    button.type = 'button';
    add('small', '', note.method + `, line ${note.line}${note.status == 'done' ? ' (done)' : place ? '' : ' (this line is gone)'}`);
    add('span', '', note.note);
    add('code', '', note.code);
    add('span', 'answer', note.answer && `Claude: ${note.answer}`);
    button.onclick = () => { if (place) openNote(place); };
    page['notes-list'].append(button);
  }
}

function openNote({ id, index }) {
  leaveIdeas();
  if (screen != 'scene') { land(id); screen = 'scene'; showHeader(); build(); showInfo(); focus(true); } else if (current() != id) open(id);
  editNote(id, index);
}

const showStatus = text => { page['notes-status'].textContent = text; };
function refreshNotes() { markNotes(); listNotes(); }

function send(noteId) {
  const write = async () => {
    const note = notes[noteId];
    const answer = await fetch(`notes/${noteId}`, note ? { method: 'PUT', body: JSON.stringify(note) } : { method: 'DELETE' });
    if (!answer.ok) throw new Error();
  };
  const job = (saving.get(noteId) || Promise.resolve()).then(write)
    .then(() => showStatus('Saved. Your code did not change.'), () => showStatus('Not saved. The page lost its connection. Ask Claude to open it again.'))
    .finally(() => { if (saving.get(noteId) == job) saving.delete(noteId); });
  saving.set(noteId, job);
}

function readEditor() {
  const { id, index } = editing, item = node(id), line = item.lines[index], known = noteAt(id, index);
  const note = page['editor-note'].value.trim(), typed = page['editor-code'].value.trimEnd(), code = typed == line.text.trimEnd() ? '' : typed;
  return { item, line, known, note, code, isChanged: note != (known?.[1].note || '') || code != (known?.[1].code || '') };
}

/** Saves what is typed, if it changed. */
function keepNote() {
  if (!editing) return;
  const { item, line, known, note, code, isChanged } = readEditor();
  if (!isChanged) return;
  const noteId = known?.[0] || Array.from(crypto.getRandomValues(new Uint8Array(6)), byte => byte.toString(16).padStart(2, '0')).join('');
  if (note || code) notes[noteId] = { file: item.file, line: line.no, method: item.name, original: line.text, note, code, status: 'open', answer: '' };
  else delete notes[noteId];
  send(noteId);
  refreshNotes();
}

function editNote(id, index) {
  keepNote();
  editing = { id, index };
  const item = node(id), line = item.lines[index], known = noteAt(id, index)?.[1];
  showNotes();
  page.editor.hidden = false;
  page['editor-title'].textContent = item.name;
  page['editor-line'].innerHTML = item.lines.map((other, i) => other.no ? `<option value="${i}"${i == index ? ' selected' : ''}>${other.no}  ${escapeHtml(other.text.trim())}</option>` : '').join('');
  page['editor-note'].value = known?.note || '';
  page['editor-code'].value = known?.code || line.text;
  page['delete-note'].hidden = !known;
  showStatus('');
  listNotes();
  page.notes.scrollTop = 0;
  page['editor-note'].focus();
}

function addNote() {
  if (view == 'ideas') return;
  const all = node(current()).lines, first = all.findIndex(line => line.no && line.changed && line.text.trim());
  const index = first >= 0 ? first : all.findIndex(line => line.no);
  if (index >= 0) editNote(current(), index);
}

function endEditing() { editing = null; page.editor.hidden = true; listNotes(); }
function showNotes() { page.notes.hidden = false; page.notes.style.top = document.querySelector('header').offsetHeight + 'px'; document.body.classList.add('with-notes'); }
function closeNotes() { keepNote(); endEditing(); page.notes.hidden = true; document.body.classList.remove('with-notes'); }

page.editor.onsubmit = event => { event.preventDefault(); keepNote(); endEditing(); };
page.editor.onkeydown = event => { if (event.key == 'Enter' && (event.metaKey || event.ctrlKey)) { event.preventDefault(); keepNote(); endEditing(); } };
page['editor-line'].onchange = event => editNote(editing.id, +event.target.value);
page['delete-note'].onclick = () => {
  const [noteId] = noteAt(editing.id, editing.index);
  delete notes[noteId];
  endEditing(); send(noteId); refreshNotes();
};
page['close-notes'].onclick = closeNotes;
page['show-notes'].onclick = () => { if (page.notes.hidden) { showNotes(); listNotes(); } else closeNotes(); };
page.reload.onclick = () => { keepNote(); rememberPlace(); Promise.all(saving.values()).then(() => location.reload()); };

/** Picks up Claude's answers, and tells when the code was read again. */
async function readNotes() {
  try {
    const before = [...saving.keys()], answer = await (await fetch('notes')).json();
    const waiting = new Set([...before, ...saving.keys()]);
    const kept = Object.fromEntries(Object.entries(notes).filter(([id]) => waiting.has(id)));
    const read = Object.fromEntries(Object.entries(answer.notes).filter(([id]) => !waiting.has(id)));
    const next = { ...read, ...kept };
    built ??= answer.built;
    page.reload.hidden = answer.built == built;
    if (JSON.stringify(next) != JSON.stringify(notes)) { notes = next; refreshNotes(); }
    receiveIdeas(answer);
    tellPlace();
  } catch { /* the page stays readable without its server; saving a note says so */ }
}

// ---------- Start ----------

async function loadPage() {
  review = await (await fetch('data')).json();
  document.title = review.project + ': code review 3D';
  review.nodes.forEach(measure);
  indexCallers();
  await readNotes();
  setInterval(readNotes, POLL);
  // one file was asked for: go straight to it
  if (review.opened.length == 1) openFile(review.files[0]);
  else { showFiles(); showHeader(); }
  returnToPlace();
  listNotes();
}
addEventListener('DOMContentLoaded', () => loadPage().catch(error => { console.error(error); page.crumbs.textContent = 'The page could not load. Ask Claude to open it again.'; }));
