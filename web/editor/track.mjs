// File coordinates are terrain units (Y up). MRG stores marker positions at 8192x.
const markerScale = 8192;
export const limit = 8192;
export const maxPoints = 4096;
export const groups = ['Easy', 'Medium', 'Pro'];

export function newTrack() {
  return {
    version: 1,
    name: 'Untitled track',
    author: '',
    start: [0, 22],
    finish: [280, 0],
    points: [
      [-140, 0],
      [-50, 0],
      [20, 0],
      [55, 0],
      [105, 12],
      [140, 20],
      [180, 0],
      [240, 0],
      [300, 0],
      [395, 0],
    ],
  };
}

export function flagIndices(track) {
  const next = (x) => track.points.findIndex((p) => p[0] > x);
  const start = next(track.start[0]);
  return {start: start < 0 ? -1 : start + 1, finish: next(track.finish[0])};
}

export function validate(track) {
  if (!track || track.version !== 1) throw Error('Choose a version 1 .gdtrack.json file.');
  if (typeof track.name !== 'string' || !track.name.trim() || track.name.length > 80)
    throw Error('Give the track a name of 1–80 characters.');
  if (typeof track.author !== 'string' || track.author.length > 80)
    throw Error('Author must be at most 80 characters.');
  if (!Array.isArray(track.points) || track.points.length < 4 || track.points.length > maxPoints)
    throw Error('A track needs 4–4096 terrain points.');
  for (const p of [track.start, track.finish, ...track.points]) {
    if (
      !Array.isArray(p) ||
      p.length !== 2 ||
      !p.every((n) => Number.isInteger(n) && Math.abs(n) <= limit)
    )
      throw Error('Coordinates must be whole numbers between −8192 and 8192.');
  }
  if (track.points.some((p, i, pts) => i && p[0] <= pts[i - 1][0]))
    throw Error('Each terrain point must be to the right of the previous point.');
  const {start, finish} = flagIndices(track);
  if (
    track.start[0] < track.points[0][0] ||
    start < 1 ||
    finish <= start ||
    finish >= track.points.length - 1
  )
    throw Error(
      'Keep the spawn on the course, the finish beyond the start flag, and terrain after the finish.',
    );
  return {
    version: 1,
    name: track.name,
    author: track.author,
    start: track.start,
    finish: track.finish,
    points: track.points,
  };
}

export function readLibrary(buffer) {
  const view = new DataView(buffer);
  let pos = 0;
  const int = () => {
    const n = view.getInt32(pos);
    pos += 4;
    return n;
  };
  const short = () => {
    const n = view.getInt16(pos);
    pos += 2;
    return n;
  };
  const byte = () => view.getInt8(pos++);
  const entries = groups.map(() => {
    const count = int();
    if (count < 1 || count > 1000) throw Error('Invalid track directory.');
    return Array.from({length: count}, () => {
      const offset = int();
      const bytes = [];
      for (let c; (c = byte()) !== 0;) {
        if (bytes.length >= 39) throw Error('Invalid track name.');
        bytes.push(c);
      }
      return {offset, name: new TextDecoder().decode(Uint8Array.from(bytes)).replaceAll('_', ' ')};
    });
  });
  return entries.map((group) =>
    group.map(({offset, name}) => {
      pos = offset;
      if (byte() === 50) pos += 20;
      const marker = () => [int() / markerScale, int() / markerScale];
      const start = marker(),
        finish = marker(),
        count = short();
      const points = [[int(), int()]];
      for (let i = 1; i < count; i++) {
        const dx = byte();
        const [x, y] = points[i - 1];
        points.push(dx === -1 ? [int(), int()] : [x + dx, y + byte()]);
      }
      return validate({version: 1, name, author: '', start, finish, points});
    }),
  );
}

export function previewPack(track) {
  validate(track);
  // The game expects three difficulty directories. Each references the same course.
  const utf8 = new TextEncoder();
  const name = new Uint8Array(39);
  const {written} = utf8.encodeInto(track.name.replaceAll('\0', ' '), name);
  const offset = 3 * (9 + written);
  const data = new Uint8Array(offset + 27 + 9 * (track.points.length - 1));
  const view = new DataView(data.buffer);
  let pos = 0;
  const int = (n) => {
    view.setInt32(pos, n);
    pos += 4;
  };
  for (const group of groups) {
    int(1);
    int(offset);
    data.set(name.subarray(0, written), pos);
    pos += written + 1;
  }
  data[pos++] = 0;
  for (const n of [...track.start, ...track.finish]) int(n * markerScale);
  view.setInt16(pos, track.points.length);
  pos += 2;
  track.points.forEach(([x, y], i) => {
    if (i) data[pos++] = 255; // Absolute coordinate marker.
    int(x);
    int(y);
  });
  return data;
}
