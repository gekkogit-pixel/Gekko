'use strict';
const GuardianArt = (() => {
  const tau = Math.PI * 2;
  const sprites = new Map();
  function sprite(major, rear) {
    const key = (major ? 'guardioes' : 'sentinelas') + (rear ? '-costas' : '');
    if (!sprites.has(key)) {
      const image = new Image();
      image.src = key + '.webp';
      sprites.set(key, image);
    }
    return sprites.get(key);
  }
  function warm(sector) {
    if (sector)
      for (const major of [false, true]) for (const rear of [false, true]) sprite(major, rear);
  }
  function ring(c, x, y, rx, ry, color, width) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, tau);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  function tell(c, e, size, charge, impact) {
    if (charge < 0.12 && impact < 0.1) return;
    c.save();
    c.globalAlpha *= Math.min(0.82, charge + impact);
    const tint = Campaign.sectors[e.sector].light;
    for (let i = 0; i < 3; i++) {
      const phase = (e.age * (e.sector === 1 ? 0.98 : 1.35) + i / 3) % 1;
      let x = (i - 1) * size * 0.19 + Math.sin(phase * 4 + i) * 2,
        y = -size * (0.6 + phase * 0.36);
      c.fillStyle = tint;
      c.strokeStyle = tint;
      c.lineWidth = 1;
      c.beginPath();
      if (e.sector === 8 || e.sector === 9) {
        const angle = phase * tau;
        x = Math.cos(angle) * size * 0.42;
        y = -size * 0.5 + Math.sin(angle) * size * 0.14;
        c.arc(x, y, 1.8, 0, e.sector === 9 ? Math.PI * 1.4 : tau);
        c.stroke();
      } else if (e.sector === 1 || e.sector === 3) {
        c.globalAlpha = (1 - phase) * (0.28 + 0.4 * charge);
        c.arc(x, y, 1.5 + phase * (e.sector === 1 ? 3.1 : 1.6), 0, tau);
        c.fill();
      } else if (e.sector === 2) {
        c.ellipse(x, y, 1.2, 2.5, 0.18, 0, tau);
        c.fill();
      } else {
        const span = e.sector === 4 ? 1.6 : 2.6;
        c.moveTo(x, y - span);
        c.lineTo(x + span * 0.55, y);
        c.lineTo(x, y + span);
        c.lineTo(x - span * 0.55, y);
        c.closePath();
        c.fill();
      }
    }
    c.restore();
  }
  function body(c, view, e, dir, facing, reduced, shadowOnly) {
    const rear = dir === 'rearDiagonal' || dir === 'back',
      image = sprite(e.major, rear);
    if (!image.naturalWidth) return false;
    const p = view.project(e.x, e.y),
      size = (e.major ? 58 : 43) * (view.relief < 0.5 ? 0.88 : 1);
    const i = e.sector - 1,
      cell = image.naturalWidth / 3,
      sx = (i % 3) * cell,
      sy = Math.floor(i / 3) * cell;
    const a = e.hp > 0 ? e.attack : null,
      u = a ? Math.max(0, Math.min(1, 1 - a.left / a.duration)) : 0;
    const charge = a?.phase === 'windup' ? u : 0,
      impact = a?.phase === 'impact' ? Math.exp(-u * 8) : 0;
    const airborne = e.sector === 8 || (e.sector === 9 && !e.major);
    const stride = reduced ? 0 : Math.sin(e.gait) * (e.walkBlend || 0);
    const leap =
      !reduced && a?.phase === 'windup' && a.type === 'leap'
        ? Math.sin(Math.PI * Math.max(0, (u - 0.36) / 0.64))
        : 0;
    const dig =
      !reduced && a?.phase === 'windup' && a.type === 'burrow' ? Math.sin(Math.PI * u) : 0;
    const hover = !reduced && airborne ? 3 + Math.sin(e.age * 3) * 1.3 : 0;
    const arrival = reduced ? 1 : Math.min(1, e.age / 0.36);
    if (shadowOnly) {
      const lift = hover + 13 * leap + Math.abs(stride) * 1.25;
      const opacity = (.58 + .42 * arrival) * (1 - dig * .65);
      Ground.project(c, p.x, p.y, size, image, sx, sy, cell, cell, facing, lift, opacity);
      Ground.contact(c, p.x, p.y - .5, size * .39, size * .125, opacity * .64 / (1 + lift * .26));
      return true;
    }
    const bracing = a?.type === 'rush' || a?.type === 'jaws';
    const squash = reduced ? 0 : charge * (bracing ? 0.11 : 0.075) + impact * 0.095 + dig * 0.47;
    c.save();
    c.translate(p.x, p.y);
    if (e.hp > 0 && (e.major || a?.phase === 'recover')) {
      const open = a?.phase === 'recover';
      ring(c, 0, 0.4, size * 0.32, size * 0.092, open ? '#c8ff9f' : '#6a839c', open ? 1.8 : 1.1);
      if (open)
        for (let j = -1; j <= 1; j += 2) {
          c.fillStyle = '#e3ffc1';
          c.fillRect(j * size * 0.37 - 1, -2, 2, 4);
        }
    }
    if (!reduced && e.hp > 0 && e.age < 0.36)
      ring(
        c,
        0,
        0,
        size * (0.12 + 0.28 * arrival),
        size * (0.04 + 0.09 * arrival),
        '#fff0ac',
        1.4 * (1 - arrival) + 0.4,
      );
    c.translate(0, -hover - 13 * leap - Math.abs(stride) * 1.25);
    if (!reduced) tell(c, e, size, charge, impact);
    c.scale(facing * (1 + squash * 0.52), 1 - squash);
    c.rotate(
      reduced
        ? 0
        : stride * 0.037 -
            charge * (bracing ? 0.11 : 0.044) +
            impact * 0.07 +
            Math.max(0, e.hit) * 0.35,
    );
    c.globalAlpha *= 0.58 + 0.42 * arrival;
    const split = airborne ? 0.55 : 0.76,
      upper = cell * split;
    const shift = reduced
      ? 0
      : (stride + (airborne ? Math.sin(e.age * 5.2) * 0.48 : 0)) * size * 0.033;
    // Anchor the body at the feet and offset the left and right foot (or wing) on opposite beats.
    for (let j = 0; j < 2; j++) {
      const slide = (j ? 1 : -1) * shift;
      c.drawImage(
        image,
        sx + (j * cell) / 2,
        sy + upper,
        cell / 2,
        cell - upper,
        ((j - 1) * size) / 2,
        -size * (1 - split) - 0.35,
        size / 2,
        size * (1 - split) + slide + 0.35,
      );
    }
    c.drawImage(image, sx, sy, cell, upper, -size / 2, -size, size, size * split + 0.3);
    if (e.shieldHit > 0 || e.hit > 0.09) {
      c.strokeStyle = e.shieldHit > 0 ? '#c8eeff' : '#fff3c1';
      c.lineWidth = 1.8;
      c.beginPath();
      c.arc(0, -size * 0.46, size * 0.44, -1.2, 1.2);
      c.stroke();
    }
    if (e.wet > 0) {
      c.fillStyle = '#d3f6e8';
      for (let j = 0; j < 3; j++) {
        c.beginPath();
        c.ellipse((j - 1) * 5, -size * 0.22 + (j % 2) * 2, 2.7, 1.5, -0.3, 0, tau);
        c.fill();
      }
    }
    if (a?.phase === 'recover') {
      const glow = reduced ? 1 : 1 + Math.sin(e.age * 5) * 0.1;
      c.fillStyle = '#423f32';
      c.beginPath();
      c.arc(0, -size * 0.45, 4.2 * glow, 0, tau);
      c.fill();
      c.fillStyle = '#e3ffa1';
      c.save();
      c.translate(0, -size * 0.45);
      c.rotate(Math.PI / 4);
      c.fillRect(-2.3, -2.3, 4.6, 4.6);
      c.restore();
    }
    c.restore();
    return true;
  }
  function objective(c, view, e, t, reduced) {
    if (!e?.major || e.hp <= 0 || e.attack?.phase === 'recover') return;
    const m = e.mechanism;
    const atBody = m === 'furnace';
    const sites = atBody ? [e] : e.pads;
    const o = view.project(0, 0),
      u = view.project(1, 0),
      v = view.project(0, 1);
    c.save();
    c.transform(u.x - o.x, u.y - o.y, v.x - o.x, v.y - o.y, o.x, o.y);
    for (const s of sites) {
      const done = s.done,
        active = atBody
          ? e.attack?.phase === 'impact'
          : !done && (!['lenses', 'gems'].includes(m) || s === e.pads.find((p) => !p.done));
      c.save();
      c.translate(s.x, s.y);
      const color = done ? '#a3df92' : active ? '#acfff0' : '#b3afaa';
      c.fillStyle = done ? '#325a43ca' : '#183835df';
      c.beginPath();
      c.arc(0, 0, 1.02, 0, tau);
      c.fill();
      ring(c, 0, 0, 1.08, 1.08, '#203039', 0.19);
      c.setLineDash(done ? [] : [0.38, 0.13]);
      ring(c, 0, 0, 1.08, 1.08, color, 0.1);
      c.setLineDash([]);
      if (s.charge > 0 && !done) {
        c.beginPath();
        c.arc(0, 0, 0.88, -Math.PI / 2, -Math.PI / 2 + tau * s.charge);
        c.strokeStyle = '#f8e695';
        c.lineWidth = 0.17;
        c.stroke();
      }
      c.strokeStyle = color;
      c.lineWidth = 0.13;
      c.lineCap = c.lineJoin = 'round';
      c.beginPath();
      if (done) {
        c.moveTo(-0.38, 0);
        c.lineTo(-0.08, 0.32);
        c.lineTo(0.44, -0.33);
      } else if (['roots', 'valve', 'shadow', 'furnace'].includes(m)) {
        c.moveTo(0, -0.57);
        c.bezierCurveTo(0.18, -0.22, 0.51, 0.06, 0.36, 0.32);
        c.bezierCurveTo(0.13, 0.63, -0.53, 0.44, -0.38, 0.06);
        c.closePath();
      } else if (['gems', 'moon', 'anchor', 'ice'].includes(m)) {
        c.moveTo(-0.46, -0.46);
        c.lineTo(0.46, 0.46);
        c.moveTo(0.46, -0.46);
        c.lineTo(-0.46, 0.46);
      } else {
        c.arc(0, 0, 0.44, 0, tau);
        c.moveTo(0.12, 0);
        c.arc(0, 0, 0.12, 0, tau);
      }
      c.stroke();
      if (active && !reduced) {
        const q = (t * 0.58) % 1;
        ring(c, 0, 0, 1.1 + 0.16 * q, 1.1 + 0.16 * q, '#bdf7db55', 0.045);
      }
      c.restore();
    }
    c.restore();
  }
  function cast(c, view, e, reduced) {
    const a = e?.attack;
    if (!a || a.type !== 'slam' || !a.target) return;
    const point = view.project(a.target.x, a.target.y);
    const u = Math.max(0, Math.min(1, 1 - a.left / a.duration));
    const falling = a.phase === 'windup';
    const drop = reduced ? 0 : falling ? 26 * (1 - u * u * u) : 0;
    c.save();
    c.translate(point.x, point.y);
    if (!falling) {
      c.globalAlpha = 1 - u;
      ring(c, 0, 0, 4 + 16 * u, 2 + 7 * u, Campaign.sectors[e.sector].light, 1.7);
    }
    c.translate(0, -3 - drop);
    c.lineCap = c.lineJoin = 'round';
    c.strokeStyle = '#30313a';
    c.lineWidth = 3.4;
    const mark = new Path2D();
    if (e.sector === 2) {
      mark.arc(0, -8, 2.2, 0, tau);
      mark.moveTo(0, -6);
      mark.lineTo(0, 4);
      mark.moveTo(-6, 0);
      mark.quadraticCurveTo(0, 8, 6, 0);
      mark.moveTo(-6, -1);
      mark.lineTo(-5.6, 2);
      mark.moveTo(6, -1);
      mark.lineTo(5.6, 2);
    } else if (e.sector === 7) {
      mark.moveTo(0, -10);
      mark.lineTo(4, -4);
      mark.lineTo(1, 4);
      mark.lineTo(-4, -2);
      mark.closePath();
    } else if (e.sector === 9) {
      mark.arc(0, -3, 5.4, 0.3, 5.2);
      mark.quadraticCurveTo(-2, 1, 5, 0);
    } else mark.roundRect(-5.5, -9, 11, 11, 2.4);
    c.stroke(mark);
    c.strokeStyle = Campaign.sectors[e.sector].light;
    c.lineWidth = 1.6;
    c.stroke(mark);
    c.restore();
  }
  function defeat(c, view, b, reduced) {
    const p = view.project(b.x, b.y),
      u = Math.min(1, b.age / b.duration),
      color = Campaign.sectors[b.sector].light;
    c.save();
    c.globalAlpha = 1 - u;
    ring(c, p.x, p.y, 5 + u * 23, 2 + u * 8, color, 2 - u);
    if (!reduced)
      for (let i = 0; i < 8; i++) {
        const a = (i * tau) / 8,
          dx = Math.cos(a) * (5 + 17 * u),
          dy = Math.sin(a) * 7 * u - 13 * Math.sin(Math.PI * u);
        c.fillStyle = i % 2 ? color : '#fff2cc';
        c.fillRect(p.x + dx, p.y - 5 + dy, 2.2, 2.2);
      }
    c.restore();
  }
  return { warm, body, objective, cast, defeat };
})();
