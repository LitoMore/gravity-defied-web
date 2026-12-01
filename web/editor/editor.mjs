import {groups, limit, maxPoints, newTrack, previewPack, readLibrary, validate} from './track.mjs';
import {Viewport} from './viewport.mjs';

const $ = (id) => document.getElementById(id);
const draftKey = 'gravity-defied.editor.v1';
let track = newTrack(),
  origin = '',
  selected = -1,
  mode = 'move',
  group = 0;
let library = [],
  gesture = null;
const undo = [],
  redo = [];
const canvas = $('terrain');
const view = new Viewport(canvas, () => ({track, selected}));
const snapshot = () => structuredClone({track, origin, selected});
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const notify = (text = '') => {
  $('notice').textContent = text;
};
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));

function persist() {
  try {
    localStorage.setItem(draftKey, JSON.stringify({track, origin}));
  } catch {
    notify('Browser draft storage is unavailable. Export your track to keep a copy.');
  }
}

function refresh() {
  $('course-title').textContent = track.name;
  $('point-count').textContent = track.points.length + ' points';
  $('name').value = track.name;
  $('author').value = track.author;
  const options = [new Option('Select a point…', -1)];
  track.points.forEach((_, i) => options.push(new Option('Point ' + (i + 1), i)));
  $('point-select').replaceChildren(...options);
  $('point-select').value = selected;
  $('px').value = track.points[selected]?.[0] ?? '';
  $('py').value = track.points[selected]?.[1] ?? '';
  $('px').disabled = $('py').disabled = selected < 0;
  $('delete').disabled = selected < 0 || track.points.length <= 4;
  $('undo').disabled = !undo.length;
  $('redo').disabled = !redo.length;
  document
    .querySelectorAll('.course')
    .forEach((b) => b.setAttribute('aria-current', b.dataset.id === origin));
  $('compact-library').value = origin;
  view.draw();
}

function remember(before) {
  undo.push(before);
  if (undo.length > 80) undo.shift();
  redo.length = 0;
  notify();
  persist();
  refresh();
}

function restore(state, fit) {
  ({track, origin, selected} = state);
  showGroup(origin ? Number(origin.split('/')[0]) : group);
  refresh();
  if (fit) view.fit();
}

function commit(before) {
  try {
    validate(track);
  } catch (error) {
    restore(before, false);
    notify(error.message);
    return;
  }
  if (!same(before.track, track) || before.origin !== origin) remember(before);
  else refresh();
}

function history(from, to) {
  if (!from.length || gesture) return;
  const previous = from.pop();
  to.push(snapshot());
  restore(previous, origin !== previous.origin || track.name !== previous.track.name);
  notify();
  persist();
}

function setMode(value) {
  mode = value;
  document
    .querySelectorAll('[data-mode]')
    .forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === mode));
  canvas.style.cursor = mode === 'pan' ? 'grab' : 'crosshair';
  $('hint').textContent = {
    move: 'Drag a point to reshape the terrain. Scroll to zoom.',
    add: 'Click the terrain view to insert a point at that position.',
    pan: 'Drag the view to pan. Use Fit to see the whole track.',
    spawn: 'Click where the bike should spawn. The start flag follows the terrain.',
    finish: 'Click a terrain point to place the finish flag. Leave terrain beyond it.',
  }[mode];
}

function replaceTrack(next, source = '') {
  const before = snapshot();
  track = structuredClone(next);
  origin = source;
  selected = -1;
  setMode('move');
  remember(before);
  view.fit();
}

function loadCourse(id) {
  const [g, i] = id.split('/').map(Number);
  showGroup(g);
  replaceTrack(library[g][i], id);
}

function showGroup(index) {
  group = index;
  $('groups').replaceChildren(
    ...groups.map((name, i) => {
      const b = document.createElement('button');
      b.textContent = name;
      b.setAttribute('aria-pressed', i === group);
      b.onclick = () => showGroup(i);
      return b;
    }),
  );
  $('courses').replaceChildren(
    ...(library[group] || []).map((course, i) => {
      const b = document.createElement('button');
      b.className = 'course';
      b.dataset.id = group + '/' + i;
      b.setAttribute('aria-current', b.dataset.id === origin);
      const number = document.createElement('span');
      number.textContent = String(i + 1).padStart(2, '0');
      b.append(number, course.name);
      b.onclick = () => loadCourse(b.dataset.id);
      return b;
    }),
  );
}

function updatePoint(i, [x, y]) {
  const left = track.points[i - 1]?.[0] ?? -limit - 1;
  const right = track.points[i + 1]?.[0] ?? limit + 1;
  track.points[i] = [clamp(x, left + 1, right - 1), clamp(y, -limit, limit)];
}

function removePoint() {
  if ($('delete').disabled) return;
  const before = snapshot();
  track.points.splice(selected, 1);
  selected = Math.min(selected, track.points.length - 1);
  commit(before);
}

function local(event) {
  const r = canvas.getBoundingClientRect();
  return [event.clientX - r.left, event.clientY - r.top];
}

function nearest(x, y, radius) {
  let best = -1,
    dist = radius;
  track.points.forEach((point, i) => {
    const [sx, sy] = view.screen(point);
    const d = Math.hypot(x - sx, y - sy);
    if (d <= dist) {
      best = i;
      dist = d;
    }
  });
  return best;
}

canvas.onpointerdown = (event) => {
  if (gesture || event.button > 1) return;
  canvas.focus();
  notify();
  const [x, y] = local(event),
    at = view.world(x, y).map(Math.round);
  const before = snapshot();
  let action = mode;
  if (event.button === 1 || event.shiftKey) action = 'pan';
  if (action === 'add') {
    if (track.points.length >= maxPoints) return notify('This track already has 4096 points.');
    if (track.points.some((p) => p[0] === at[0]))
      return notify('Choose an X coordinate between two existing points.');
    let i = track.points.findIndex((p) => p[0] > at[0]);
    if (i < 0) i = track.points.length;
    track.points.splice(i, 0, at);
    selected = i;
    commit(before);
    return;
  }
  if (action === 'spawn' || action === 'finish') {
    if (action === 'spawn') track.start = at;
    else {
      const i = nearest(x, y, 24);
      if (i < 1 || i >= track.points.length - 1)
        return notify('Choose an interior terrain point for the finish.');
      track.finish = [track.points[i][0] - 1, track.points[i][1]];
    }
    commit(before);
    return;
  }
  if (action === 'move') {
    selected = nearest(x, y, event.pointerType === 'touch' ? 18 : 11);
    refresh();
    if (selected < 0) return;
  }
  gesture = {
    id: event.pointerId,
    action,
    before,
    x,
    y,
    offset: action === 'move' ? track.points[selected].map((v, i) => v - at[i]) : null,
  };
  canvas.setPointerCapture(event.pointerId);
};

canvas.onpointermove = (event) => {
  const [x, y] = local(event),
    at = view.world(x, y).map(Math.round);
  $('cursor').textContent = 'X ' + at[0] + '   Y ' + at[1];
  if (gesture?.id !== event.pointerId) return;
  if (gesture.action === 'pan') view.pan(x - gesture.x, y - gesture.y);
  else {
    updatePoint(
      selected,
      at.map((v, i) => v + gesture.offset[i]),
    );
    $('px').value = track.points[selected][0];
    $('py').value = track.points[selected][1];
    view.draw();
  }
  gesture.x = x;
  gesture.y = y;
};
canvas.onpointerup = (event) => {
  if (gesture?.id !== event.pointerId) return;
  const drag = gesture;
  gesture = null;
  if (drag.action === 'move') commit(drag.before);
};
canvas.onlostpointercapture = canvas.onpointercancel = (event) => {
  if (gesture?.id !== event.pointerId) return;
  if (gesture.action === 'move') restore(gesture.before, false);
  gesture = null;
};
canvas.onpointerleave = () => {
  $('cursor').textContent = '';
};
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    view.magnify(e.deltaY < 0 ? 1.16 : 1 / 1.16, ...local(e));
  },
  {passive: false},
);

document.querySelectorAll('[data-mode]').forEach((b) => {
  b.onclick = () => setMode(b.dataset.mode);
});
$('new').onclick = () => replaceTrack(newTrack());
$('compact-library').onchange = (e) => {
  if (e.target.value) loadCourse(e.target.value);
};
$('point-select').onchange = (e) => {
  selected = Number(e.target.value);
  refresh();
};
for (const id of ['px', 'py']) {
  $(id).onchange = () => {
    const value = $(id).valueAsNumber;
    if (!Number.isInteger(value)) {
      refresh();
      notify('Use a whole number.');
      return;
    }
    const before = snapshot(),
      point = [...track.points[selected]];
    point[id === 'px' ? 0 : 1] = value;
    updatePoint(selected, point);
    commit(before);
  };
}
for (const id of ['name', 'author']) {
  $(id).onchange = () => {
    const before = snapshot();
    track[id] = $(id).value.trim();
    commit(before);
  };
}
$('delete').onclick = removePoint;
$('undo').onclick = () => history(undo, redo);
$('redo').onclick = () => history(redo, undo);
$('zoom-in').onclick = () => view.magnify(1.4);
$('zoom-out').onclick = () => view.magnify(1 / 1.4);
$('fit').onclick = () => view.fit();
window.addEventListener('keydown', (e) => {
  if ($('preview').open || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    e.shiftKey ? history(redo, undo) : history(undo, redo);
  } else if (e.key === 'Delete' && e.target === canvas) removePoint();
});

$('import').onclick = () => $('file').click();
$('file').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    if (file.size > 1024 * 1024) throw Error('Choose a track file smaller than 1 MB.');
    replaceTrack(validate(JSON.parse(await file.text())));
  } catch (error) {
    notify('Import failed. ' + error.message);
  }
};
$('export').onclick = () => {
  const data = validate(track);
  const text =
    JSON.stringify(data, null, 2).replace(/\[\n\s+(-?\d+),\n\s+(-?\d+)\n\s*\]/g, '[$1, $2]') + '\n';
  const url = URL.createObjectURL(new Blob([text], {type: 'application/json'}));
  const a = document.createElement('a');
  a.href = url;
  a.download =
    (track.name.replace(/[^\p{L}\p{N}._-]+/gu, '-').replace(/^-+|-+$/g, '') || 'track') +
    '.gdtrack.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
$('ride').onclick = () => {
  const frame = document.createElement('iframe');
  frame.title = 'Test ride ' + track.name;
  frame.editorTrack = previewPack(track);
  frame.src = '../?test-ride';
  $('preview-name').textContent = track.name + ' · Test ride';
  $('preview').showModal();
  $('player').replaceChildren(frame);
};
$('return').onclick = () => $('preview').close();
$('preview').onclose = () => {
  $('player').replaceChildren();
  $('ride').focus();
};

async function init() {
  document.querySelector('main').inert = true;
  try {
    const res = await fetch('../levels.mrg');
    if (!res.ok) throw Error('Track library unavailable.');
    library = readLibrary(await res.arrayBuffer());
    const compact = $('compact-library');
    compact.append(new Option('Choose a built-in track', ''));
    library.forEach((levels, g) => {
      const opt = document.createElement('optgroup');
      opt.label = groups[g];
      levels.forEach((level, i) => opt.append(new Option(level.name, g + '/' + i)));
      compact.append(opt);
    });
    track = structuredClone(library[0][0]);
    origin = '0/0';
  } catch {
    notify('The built-in library could not load. New tracks and file import are available.');
  }
  try {
    const draft = JSON.parse(localStorage.getItem(draftKey));
    if (draft) {
      track = validate(draft.track);
      origin = typeof draft.origin === 'string' && /^\d+\/\d+$/.test(draft.origin) ? draft.origin : '';
      const [g, i] = origin.split('/').map(Number);
      if (!library[g]?.[i]) origin = '';
    }
  } catch {
    /* A missing or outdated draft falls back to the default track. */
  }
  showGroup(origin ? Number(origin.split('/')[0]) : 0);
  refresh();
  view.fit();
  document.querySelector('main').inert = false;
}
init();
