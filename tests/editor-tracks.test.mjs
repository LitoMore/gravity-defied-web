import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {flagIndices, newTrack, previewPack, readLibrary, validate} from '../web/editor/track.mjs';

const bytes = readFileSync(new URL('../assets/levels.mrg', import.meta.url));
const library = readLibrary(Uint8Array.from(bytes).buffer);

test('all original tracks survive file sharing and conversion to a playable pack', () => {
  assert.deepEqual(
    library.map((g) => g.length),
    [10, 10, 10],
  );
  for (const original of library.flat()) {
    const shared = validate(JSON.parse(JSON.stringify(original)));
    for (const group of readLibrary(previewPack(shared).buffer)) assert.deepEqual(group, [original]);
  }
  const intro = library[0][0];
  assert.equal(intro.name, 'Intro');
  assert.equal(intro.points.length, 45);
  assert.deepEqual(intro.start, [-49, 24]);
  assert.deepEqual(intro.finish, [433, 0]);
  const {start, finish} = flagIndices(intro);
  assert.equal(intro.points[start][0], -6);
  assert.equal(intro.points[finish][0], 440);
});

test('the preview directory fits the engine’s 40-byte name buffer', () => {
  const track = newTrack();
  track.name = '山'.repeat(20);
  const level = readLibrary(previewPack(track).buffer)[0][0];
  assert.equal(level.name, '山'.repeat(13));
  assert.deepEqual(level.points, track.points);
});

test('incompatible files and unusable terrain are rejected before preview', () => {
  for (const edit of [
    (t) => {
      t.version = 2;
    },
    (t) => {
      t.points = [];
    },
    (t) => {
      t.points[1][0] = t.points[0][0];
    },
    (t) => {
      t.points[1][1] = 0.5;
    },
    (t) => {
      t.start[0] = 400;
    },
    (t) => {
      t.finish[0] = 390;
    },
    (t) => {
      t.finish = t.start;
    },
  ]) {
    const track = newTrack();
    edit(track);
    assert.throws(() => previewPack(track));
  }
});
