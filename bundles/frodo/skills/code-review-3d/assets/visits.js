'use strict';

// ---------- Back and forward through every place you visited ----------

const BACK_BUTTON = 3, FORWARD_BUTTON = 4;
const eyes = [];            // visit -> where the eye stood, to come back to the same lines
let visit = -1, visited = '';

const writeVisit = () => JSON.stringify(screen == 'files' ? { screen, folder } : { screen, view, path, at, withLibrary, ideaId: view == 'ideas' ? ideaId : null });

/** Keeps the place in the browser's own history, so its back button, its gestures and its shortcuts work too. */
function saveVisit(instead) {
  const place = writeVisit();
  if (place == visited) return;
  const isFirst = visit < 0;
  if (!isFirst && !instead) eyes[visit] = { ...aim };
  if (isFirst || !instead) eyes.length = ++visit;
  visited = place;
  history[isFirst || instead ? 'replaceState' : 'pushState']({ visit, place, built }, '');
}

function returnToVisit(state) {
  if (!state || state.built != built) return;
  eyes[visit] = { ...aim };
  visit = state.visit;
  const place = JSON.parse(state.place);
  if (place.view == 'ideas' && !ideas.some(idea => idea.id == place.ideaId)) place.view = viewBefore;
  if (place.screen == 'files') ({ screen, folder } = place);
  else ({ screen, view, path, at, withLibrary } = place);
  if (view == 'ideas' && screen == 'scene') ideaId = place.ideaId;
  visited = writeVisit();
  showHeader();
  if (screen == 'files') return showFiles();
  build(); showInfo(); focus(true);
  if (eyes[visit]) { Object.assign(aim, eyes[visit]); moveNow(); }
}

function pressSideButton(event) {
  if (event.button != BACK_BUTTON && event.button != FORWARD_BUTTON) return;
  event.preventDefault();
  if (event.type != 'mouseup') return;
  if (event.button == FORWARD_BUTTON) history.forward();
  else if (visit > 0) history.back();
}

addEventListener('popstate', event => returnToVisit(event.state));
for (const type of ['mousedown', 'mouseup', 'auxclick']) addEventListener(type, pressSideButton);
