'use strict';

const PassiveArt = (() => {
  const tau = Math.PI * 2;
  const icons = {};
  for (const id of [...Passives.keys, 'serra', 'chuva']) {
    const img = new Image();
    img.src = 'equip-' + id + '.webp';
    icons[id] = img;
  }
  function icon(c, id, x, y, size) {
    const img = icons[id];
    if (img?.naturalWidth) c.drawImage(img, x - size / 2, y - size / 2, size, size);
  }
  function arc(c, x, y, radius, start, extent, color, width) {
    c.beginPath();
    c.arc(x, y, radius, start, start + extent);
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  }
  function floor(c, view, players, t, reduced) {
    for (const p of players) {
      if (!p.hp || !p.traits?.aura) continue;
      const o = view.project(p.x, p.y);
      const n = p.traits.aura;
      const r = Passives.auraRadius[n] * (view.project(1, 0).x - view.project(0, 0).x);
      const a = reduced ? 0 : t * .63 + p.index;
      c.save();
      c.translate(o.x, o.y);
      c.lineCap = 'round';
      arc(c, 0, 0, r, 0, tau, '#8d51cb91', 1.1);
      c.fillStyle = '#8134eb10';
      c.fill();
      for (let j = 0; j < 5; j++) {
        const start = a + j * tau / 5;
        arc(c, 0, 0, r - 1, start, .56, '#ead4ffbd', 1.65);
        if (n === 3) arc(c, 0, 0, r - 5, -start, .32, '#b395ffd4', 1.45);
        StageArt.star(c, Math.cos(start) * r, Math.sin(start) * r, 2.5, '#f3e4ff');
      }
      c.restore();
    }
  }
  // Paint one live copy of the operator into a reusable small buffer. The
  // second projection reuses that frame, including its equipment and recoil.
  const plate = document.createElement('canvas');
  plate.width = 152;
  plate.height = 136;
  const ink = plate.getContext('2d');
  const doubles = new WeakMap();
  function clones(c, view, players, t, reduced, character) {
    for (const p of players) {
      if (!p.hp || !p.traits?.clone) continue;
      const o = view.project(p.x, p.y);
      let copy = doubles.get(p);
      if (!copy) {
        copy = Object.create(p);
        doubles.set(p, copy);
      }
      ink.clearRect(0, 0, plate.width, plate.height);
      ink.save();
      ink.translate(76, 103);
      ink.scale(2, 2);
      ink.translate(-o.x, -o.y);
      character(ink, copy, true, t);
      ink.restore();
      ink.save();
      ink.globalCompositeOperation = 'source-atop';
      ink.fillStyle = '#0adcf477';
      ink.fillRect(0, 0, plate.width, plate.height);
      ink.fillStyle = '#b7ffff72';
      for (let y = reduced ? 0 : (t * 12) % 6; y < plate.height; y += 6) ink.fillRect(0, y, 152, 1.5);
      ink.restore();
      for (let i = 0; i < (p.traits.clone === 3 ? 2 : 1); i++) {
        const q = view.project(p.x + (i ? 1 : -1) * Passives.cloneX, p.y + Passives.cloneY);
        c.save();
        c.translate(q.x, q.y);
        StageArt.light(c, 'ice', 0, -8, 10, 18, .34);
        c.fillStyle = '#68ffffc4';
        c.beginPath();
        c.ellipse(0, 0, 7, 2, 0, 0, tau);
        c.fill();
        c.globalAlpha = p.recoil > 0 ? .96 : .78;
        c.scale(.345, .345);
        c.drawImage(plate, -76, -103);
        c.restore();
      }
    }
  }
  function front(c, view, game, t, reduced) {
    for (const p of game.players) {
      if (!p.hp || !p.slots?.length) continue;
      const o = view.project(p.x, p.y);
      c.save();
      c.translate(o.x, o.y);
      c.lineCap = 'round';
      const n = p.traits.escudo;
      if (n && !p.barrier) {
        arc(c, 0, -17, 22, 0, tau, '#74dbffaf', 1);
        c.fillStyle = '#45d7ff13';
        c.fill();
        for (let i = 0; i < 3; i++) {
          const start = i * tau / 3 + (reduced ? 0 : t * .45);
          arc(c, 0, -17, 22, start, .68, n === 3 ? '#ffe083' : '#e0ffff', 1.9);
        }
        icon(c, 'escudo', 15, -2, 11.5);
      } else if (n) {
        arc(c, 0, -1, 12, 0, Math.PI, '#103549b0', 2.7);
        arc(c, 0, -1, 12, 0, Math.PI * (1 - p.barrier / Passives.shieldTime[n]), '#65e7ff', 1.5);
      }
      for (let slot = 0; slot < p.slots.length; slot++) {
        const id = p.slots[slot];
        const u = (t - p.unlocked?.[id]) / 1.35;
        if (!(u >= 0 && u < 1)) continue;
        const max = p.traits[id] === 3;
        const x = (slot ? 1 : -1) * 12;
        const y = reduced ? 16 : 16 + 12 * (1 - u) ** 4;
        c.save();
        c.globalAlpha = Math.min(1, (1 - u) * 4);
        StageArt.light(c, max ? 'gold' : 'ice', x, y, 15, 16, .75);
        arc(c, x, y, 9, 0, tau, max ? '#ffd06d' : '#86fff0', 1);
        c.fillStyle = '#12293ae6';
        c.fill();
        icon(c, id, x, y, 15);
        if (max) StageArt.star(c, x + 7, y - 7, 4, '#ffde71');
        c.restore();
      }
      c.restore();
    }
    for (const s of game.echoes) {
      const a = view.project(s.x, s.y), b = view.project(s.tx, s.ty);
      const u = s.age / s.duration;
      const x = a.x + (b.x - a.x) * u, y = a.y + (b.y - a.y) * u - view.aimHeight;
      c.save();
      if (!reduced) {
        const tail = Math.min(u, .23);
        c.beginPath();
        c.moveTo(x - (b.x - a.x) * tail, y - (b.y - a.y) * tail);
        c.lineTo(x, y);
        c.strokeStyle = '#18c6daae';
        c.lineWidth = 3.2;
        c.stroke();
        c.strokeStyle = '#c0ffff';
        c.lineWidth = 1.1;
        c.stroke();
      }
      StageArt.star(c, x, y, 4.4, '#e0ffff');
      c.restore();
    }
  }
  function impact(c, view, b, reduced) {
    const id = b.kind.slice(5), p = view.project(b.x, b.y);
    const u = b.age / b.duration;
    const r = reduced ? 1 : 1 - (1 - u) ** 3;
    const tint = Passives.catalog[id].color;
    c.save();
    c.translate(p.x, p.y);
    c.globalAlpha = 1 - u ** 2;
    if (id === 'reacao' || id === 'escudo') {
      const radius = id === 'reacao' ? (1.25 + b.target.traits.reacao * .25) * 22
        : b.target.traits.escudo === 3 ? 44 : 22;
      if (id === 'escudo' && b.target.traits.escudo !== 3) c.translate(0, -16);
      const radiusNow = radius * (.18 + .82 * r);
      arc(c, 0, 0, radiusNow, 0, tau, tint, 2.5 - u * 2);
      if (!reduced) for (let i = 0; i < 8; i++) {
        const a = b.seed + tau * i / 8;
        StageArt.star(c, radiusNow * Math.cos(a), radiusNow * Math.sin(a), 4 * (1 - u), tint);
      }
      icon(c, id, 0, -6, 19 - 8 * u);
    } else {
      const y = -18 - r * 12;
      StageArt.light(c, id === 'sorte' ? 'green' : 'pink', 0, y, 15, 15, .65);
      icon(c, id, 0, y, 17);
      if (!reduced) StageArt.star(c, 8, y - 6, 4, '#ffefad');
    }
    c.restore();
  }
  return { floor, clones, front, impact, icon };
})();
