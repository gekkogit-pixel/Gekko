'use strict';

const Transformer = (() => {
  const atlas = new Image();
  atlas.src = 'dinamo-transformador.webp';
  const cell = 216;
  const columns = { front: 0, frontDiagonal: 1, side: 2, rearDiagonal: 3, back: 3 };
  function oval(c, x, y, rx, ry, fill) {
    c.fillStyle = fill;
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    c.fill();
  }
  function draw(c, view, e, direction, facing, reduced, shadowOnly) {
    if (atlas.naturalWidth < cell * 4) return false;
    const pos = view.project(e.x, e.y);
    const a = e.hp > 0 ? e.attack : null;
    const open = a?.phase === 'recover';
    const reveal = open ? (reduced ? 1 : Math.min(1, (a.duration - a.left) * 5.8)) : 0;
    const brace = a?.phase === 'windup' && a.zone.shape === 'lane';
    const load = brace ? (reduced ? 1 : Math.min(1, (1 - a.left / a.duration) * 1.7)) : 0;
    const column = columns[direction];
    const x = column * cell;
    const stride = reduced ? 0 : Math.sin(e.gait) * (e.walkBlend || 0);
    const scale = (view.relief < 1 ? 58 : 65) / 204;
    const mirror = direction === 'front' || direction === 'back' ? 1 : -facing;
    if (shadowOnly) {
      Ground.project(c, pos.x, pos.y, cell * scale, atlas, x, reveal > .5 ? cell : 0,
        cell, cell, mirror, 0, 1.17);
      Ground.contact(c, pos.x, pos.y, 30, 8, .57);
      for (let i = -1; i <= 1; i += 2)
        Ground.contact(c, pos.x + i * mirror * 10, pos.y - 1, 11, 4, .64 - Math.max(0, i * stride) * .39);
      return true;
    }
    c.save();
    c.translate(pos.x, pos.y);
    c.scale(scale * mirror, scale);
    const feet = 169,
      split = column === 2 ? 145 : 110;
    for (const sign of [-1, 1]) {
      const start = sign < 0 ? 0 : split;
      const width = sign < 0 ? split : cell - split;
      c.drawImage(
        atlas,
        x + start,
        feet,
        width,
        cell - feet,
        start - 108 + sign * (load * 3 + stride * 2),
        feet - 205 - Math.max(0, sign * stride) * 6,
        width,
        cell - feet,
      );
    }
    c.translate(-load * (column === 2 ? 8 : 3), -Math.abs(stride) * 2.6);
    c.scale(1 + load * 0.055, 1 - load * 0.1);
    const upper = (row) =>
      c.drawImage(atlas, x, row * cell, cell, feet + 2, -108, -205, cell, feet + 2);
    if (reveal < 1) upper(0);
    if (reveal > 0) {
      c.save();
      if (reveal < 1) {
        c.beginPath();
        c.rect(-108 * reveal, -205, cell * reveal, feet + 2);
        c.clip();
      }
      upper(1);
      c.restore();
    }
    if (!open && e.shieldHit > 0) {
      c.strokeStyle = '#c4f4e7b0';
      c.lineWidth = 3;
      c.beginPath();
      c.ellipse(0, -96, 98, 88, 0, 0, Math.PI * 2);
      c.stroke();
    }
    c.restore();
    return true;
  }
  function current(c, view, boss, reduced) {
    const a = boss.attack;
    const backfeed = a?.phase === 'recover';
    if (!a || (!backfeed && a.zone?.shape !== 'bolt')) return;
    const elapsed = a.duration - a.left;
    if (backfeed && elapsed > 0.65) return;
    const feet = view.project(boss.x, boss.y);
    const floor = backfeed ? boss.plate : a.zone;
    const end = view.project(floor.x, floor.y);
    const side = end.x < feet.x ? -1 : 1;
    const x = feet.x + side * 19,
      y = feet.y - (view.relief < 1 ? 45 : 48);
    const dx = end.x - x,
      dy = end.y - y;
    const casting = a.phase === 'tracking' || a.phase === 'windup';
    c.save();
    c.lineJoin = c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x, y);
    if (casting) {
      c.setLineDash(a.phase === 'tracking' ? [1.6, 4.2] : [5, 3]);
      c.lineDashOffset = reduced ? 0 : -elapsed * 12;
      c.lineTo(end.x, end.y);
      c.strokeStyle = a.aligned ? '#bcffdfa8' : '#fce4a8c4';
      c.lineWidth = 1;
      c.stroke();
    } else {
      const length = Math.max(1, Math.hypot(dx, dy));
      for (let i = 1; i <= 7; i++) {
        const off = i === 7 ? 0 : (i % 2 ? 1 : -1) * (2 + (i % 3));
        c.lineTo(x + (dx * i) / 7 - (dy * off) / length, y + (dy * i) / 7 + (dx * off) / length);
      }
      c.strokeStyle = backfeed ? '#478a94' : '#b77e4d';
      c.lineWidth = 4;
      c.stroke();
      c.strokeStyle = backfeed ? '#c9fff0' : '#fff0bb';
      c.lineWidth = 1.55;
      c.stroke();
      if (backfeed && !reduced) {
        const u = Math.min(1, elapsed / 0.5);
        oval(c, end.x - dx * u, end.y - dy * u, 2.5, 2.5, '#f4ffda');
      }
    }
    c.restore();
  }
  return { draw, current };
})();
