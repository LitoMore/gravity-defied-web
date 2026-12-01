import {flagIndices} from './track.mjs';

export class Viewport {
  constructor(canvas, getScene) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.getScene = getScene;
    this.zoom = 1;
    this.cx = this.cy = 0;
    this.fitted = true;
    new ResizeObserver(() => (this.fitted ? this.fit() : this.draw())).observe(canvas);
  }

  fit() {
    const {track} = this.getScene();
    if (!track) return;
    const points = [...track.points, track.start];
    const xs = points.map((p) => p[0]),
      ys = points.map((p) => p[1]);
    const left = Math.min(...xs),
      right = Math.max(...xs),
      bottom = Math.min(...ys),
      top = Math.max(...ys);
    this.cx = (left + right) / 2;
    this.cy = (bottom + top) / 2;
    this.zoom = Math.min(
      (this.canvas.clientWidth - 76) / Math.max(1, right - left),
      (this.canvas.clientHeight - 106) / Math.max(1, top - bottom),
      5,
    );
    this.fitted = true;
    this.draw();
  }

  screen([x, y]) {
    return [
      (x - this.cx) * this.zoom + this.canvas.clientWidth / 2,
      (this.cy - y) * this.zoom + this.canvas.clientHeight / 2,
    ];
  }

  world(x, y) {
    return [
      this.cx + (x - this.canvas.clientWidth / 2) / this.zoom,
      this.cy - (y - this.canvas.clientHeight / 2) / this.zoom,
    ];
  }

  magnify(factor, x = this.canvas.clientWidth / 2, y = this.canvas.clientHeight / 2) {
    const anchor = this.world(x, y);
    this.zoom = Math.max(0.012, Math.min(24, this.zoom * factor));
    const next = this.world(x, y);
    this.cx += anchor[0] - next[0];
    this.cy += anchor[1] - next[1];
    this.fitted = false;
    this.draw();
  }

  pan(dx, dy) {
    this.cx -= dx / this.zoom;
    this.cy += dy / this.zoom;
    this.fitted = false;
    this.draw();
  }

  draw() {
    const {track, selected} = this.getScene();
    if (!track) return;
    const canvas = this.canvas,
      c = this.ctx;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    c.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    c.fillStyle = '#202b26';
    c.fillRect(0, 0, w, h);
    const [left, top] = this.world(0, 0),
      [right, bottom] = this.world(w, h);
    const decade = 10 ** Math.floor(Math.log10(80 / this.zoom));
    const step = [1, 2, 5, 10].find((n) => n * decade * this.zoom >= 62) * decade;
    c.font = '10px ui-monospace, monospace';
    c.lineWidth = 1;
    for (let i = Math.ceil(left / step); i <= Math.floor(right / step); i++) {
      const x = this.screen([i * step, 0])[0];
      c.fillStyle = '#344138';
      c.fillRect(Math.round(x), 0, 1, h);
      c.fillStyle = '#93a294';
      c.fillText(String(Math.round(i * step)), x + 4, 15);
    }
    for (let i = Math.ceil(bottom / step); i <= Math.floor(top / step); i++) {
      const y = this.screen([0, i * step])[1];
      c.fillStyle = i === 0 ? '#49594e' : '#344138';
      c.fillRect(0, Math.round(y), w, 1);
      if (y > 25) {
        c.fillStyle = '#93a294';
        c.fillText(String(Math.round(i * step)), 5, y - 4);
      }
    }

    const points = track.points.map((p) => this.screen(p));
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.save();
    c.lineTo(points.at(-1)[0], h);
    c.lineTo(points[0][0], h);
    c.closePath();
    c.clip();
    const fill = c.createLinearGradient(0, 0, 0, h);
    fill.addColorStop(0, '#9cd36a6b');
    fill.addColorStop(1, '#7a975318');
    c.fillStyle = fill;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#a6c28914';
    c.beginPath();
    for (let x = -h; x < w; x += 12) {
      c.moveTo(x, h);
      c.lineTo(x + h, 0);
    }
    c.stroke();
    c.restore();

    c.strokeStyle = '#c8f568';
    c.lineWidth = 2;
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
    for (const [x, y] of points) {
      c.fillStyle = '#27372a';
      c.strokeStyle = '#c8f568';
      c.lineWidth = 1.2;
      c.beginPath();
      c.arc(x, y, 2.7, 0, 2 * Math.PI);
      c.fill();
      c.stroke();
    }
    if (points[selected]) {
      const [x, y] = points[selected];
      c.beginPath();
      c.arc(x, y, 6, 0, 2 * Math.PI);
      c.fillStyle = '#d3ff76';
      c.fill();
      c.lineWidth = 2;
      c.strokeStyle = '#283323';
      c.stroke();
    }
    const flags = flagIndices(track);
    for (const [label, index] of [
      ['START', flags.start],
      ['FINISH', flags.finish],
    ]) {
      if (!points[index]) continue;
      const [x, y] = points[index];
      c.fillStyle = '#eef3df';
      c.fillRect(x, y - 29, 1.5, 29);
      c.fillRect(x, y - 29, 12, 8);
      c.fillStyle = '#354337';
      for (let i = 0; i < 3; i++) c.fillRect(x + i * 4, y - 29 + (i % 2) * 4, 4, 4);
      c.fillStyle = '#edf4df';
      c.fillText(label, x + 5, y - 34);
    }
    const [sx, sy] = this.screen(track.start);
    c.fillStyle = '#ffb572';
    c.beginPath();
    c.arc(sx, sy, 4.5, 0, 2 * Math.PI);
    c.fill();
    c.textAlign = 'right';
    c.fillText('SPAWN', sx - 7, sy + 3);
    c.textAlign = 'left';
  }
}
