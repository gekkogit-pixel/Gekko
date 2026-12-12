'use strict';
const Hazards = (() => {
  const clamp = (v, a, b) => Math.max(a, Math.min(v, b));
  const tau = Math.PI * 2;
  function pattern(kind, game, target, delay = 0) {
    const turn = game.trapTurn;
    const lead = Encounters.ahead(target, 0.65);
    const x = clamp(lead.x, 2.5, 15.5),
      y = clamp(lead.y, 2.2, 10.8);
    const angle = ((turn % 2) * Math.PI) / 2;
    const warn = 1.62 - game.sector * 0.045 - Math.min(14,game.wave) * 0.018;
    function add(shape, props) {
      game.traps.push({
        kind,
        shape,
        x,
        y,
        angle: 0,
        age: -delay,
        warning: warn,
        duration: 1,
        hit: 0,
        ...props,
      });
    }
    switch (kind) {
      case 1:
        for (const side of [-1, 1])
          add('box', {
            x: x + Math.cos(angle) * side * 1.3,
            y: y + Math.sin(angle) * side * 1.3,
            angle: angle + Math.PI / 2,
            w: 7.4,
            h: 1.35,
            duration: 1.1,
          });
        break;
      case 2: {
        const dir = x > 9 ? 1 : -1;
        add('box', { x: x - dir * 2.5, w: 2.1, h: 12, vx: dir * 2.9, duration: 2.5 });
        break;
      }
      case 3:
        for (const [ox, oy] of [
          [0, 0],
          [2.1, 1.45],
          [-1.9, 1.4],
        ])
          add('disc', { x: x + ox, y: y + oy, r: 1.55, duration: 3.2, exposure: [0, 0] });
        break;
      case 4:
        for (const side of [-1, 1]) {
          const ux = Math.cos(angle) * side,
            uy = Math.sin(angle) * side;
          add('box', {
            x: x + ux * 3.1,
            y: y + uy * 3.1,
            angle,
            w: 2.1,
            h: 5.4,
            vx: -ux * 1.75,
            vy: -uy * 1.75,
            travel: 0.7,
            duration: 1.4,
          });
        }
        break;
      case 5:
        add('box', { angle: angle + Math.PI / 6, w: 10, h: 3, duration: 3.6, slide: [] });
        break;
      case 6:
        for (let i = -2; i <= 2; i++) {
          const a = angle + Math.PI / 7;
          add('box', {
            x: x + i * 1.75 * Math.cos(a),
            y: y + i * 1.75 * Math.sin(a),
            angle: a,
            w: 1.83,
            h: 2.25,
            age: -delay - (i + 2) * 0.32,
            duration: 1.55,
          });
        }
        break;
      case 7:
        for (let i = 0; i < 5; i++) {
          const a = turn * 0.65 + (i * Math.PI) / 2;
          add('disc', {
            x: x + (i === 4 ? 0 : 2.1 * Math.cos(a)),
            y: y + (i === 4 ? 0 : 2.1 * Math.sin(a)),
            r: i === 4 ? 1.9 : 1.15,
            age: -delay - i * 0.23,
            duration: 0.72,
          });
        }
        break;
      case 8: {
        const px = clamp(x + (x < 9 ? 2.4 : -2.4), 3, 15),
          py = clamp(y + 1.8, 2, 11);
        add('beam', {
          x: px,
          y: py,
          angle: Math.atan2(y - py, x - px) - 0.42,
          w: 6.1,
          h: 0.82,
          spin: 1.22,
          duration: 2.65,
        });
        break;
      }
      case 9:
        add('ring', {
          x: clamp(x - 0.8, 3, 15),
          r: 4.25,
          thick: 0.78,
          shrink: 1.22,
          duration: 2.75,
        });
        if (game.wave >= 4) pattern([1, 6, 7, 8][turn % 4], game, target, 1.35);
        break;
    }
  }
  function pose(f, elapsed) {
    const active = Math.max(0, elapsed - f.warning),
      travel = Math.min(active, f.travel ?? active);
    return {
      x: f.x + (f.vx || 0) * travel,
      y: f.y + (f.vy || 0) * travel,
      a: f.angle + (f.spin || 0) * active,
      r: (f.r || 0) - (f.shrink || 0) * active,
    };
  }
  function inside(p, f, s) {
    const dx = p.x - s.x,
      dy = p.y - s.y;
    if (f.shape === 'disc') return Math.hypot(dx, dy) <= s.r;
    if (f.shape === 'ring') return Math.abs(Math.hypot(dx, dy) - s.r) <= f.thick / 2;
    const along = dx * Math.cos(s.a) + dy * Math.sin(s.a);
    const across = dy * Math.cos(s.a) - dx * Math.sin(s.a);
    return (
      Math.abs(across) <= f.h / 2 &&
      (f.shape === 'beam' ? along >= 0 && along <= f.w : Math.abs(along) <= f.w / 2)
    );
  }
  function step(game, dt, hurt, signal) {
    for (const p of game.players) p.terrainSpeed = 1;
    if (!game.sector || game.bossArrival) return;
    const autonomous = !game.boss && !game.mini;
    if (autonomous) game.trapIn -= dt;
    if (autonomous && game.trapIn <= 0 && (game.enemies.length || game.pending)) {
      const living = game.players.filter((p) => p.hp > 0);
      if (!living.length) return;
      pattern(game.sector, game, living[game.trapTurn % living.length]);
      signal?.(game.sector);
      game.trapTurn++;
      game.trapIn = (7.1 - game.sector * 0.19 - Math.min(16,game.wave) * 0.12) * (game.rules?.trapInterval ?? 1);
    }
    for (const f of game.traps) {
      f.age += dt;
      if (f.age < f.warning || f.age >= f.warning + f.duration) continue;
      const s = pose(f, f.age);
      for (const p of game.players) {
        if (!p.hp || f.previewOnly) continue;
        const id = p.index;
        if (!inside(p, f, s)) {
          if (f.exposure) f.exposure[id] = 0;
          if (f.slide) f.slide[id] = null;
          continue;
        }
        if (f.kind === 2 && !f.strike) {
          p.x = clamp(p.x + Math.sign(f.vx) * dt * 3.8, 0.35, 17.65);
          if (p.x > 0.36 && p.x < 17.64) continue;
        }
        if (f.exposure) {
          p.terrainSpeed = 0.64;
          f.exposure[id] += dt;
          if (f.exposure[id] < 0.72) continue;
        }
        if (f.slide) {
          const slide = (f.slide[id] ??= { x: p.moveX ?? p.headingX, y: p.moveY ?? p.headingY });
          const n = Math.hypot(slide.x, slide.y) || 1;
          p.terrainSpeed = 0.46;
          p.x = clamp(p.x + (slide.x / n) * 2.35 * dt, 0.35, 17.65);
          p.y = clamp(p.y + (slide.y / n) * 2.35 * dt, 0.35, 12.65);
          continue;
        }
        if (!(f.hit & (1 << id))) {
          f.hit |= 1 << id;
          hurt(p, f.damage ?? ((f.kind === 4 || f.kind >= 6) && game.wave >= 6 ? 2 : 1));
        }
      }
    }
    game.traps = game.traps.filter((f) => f.age < f.warning + f.duration);
  }
  const fills = [
    '',
    '#fc995f',
    '#64dbed',
    '#c0d972',
    '#ffb05e',
    '#a0e9ff',
    '#ff7653',
    '#d697ef',
    '#99ddff',
    '#ff86b4',
  ];
  function path(c, f, s) {
    c.beginPath();
    if (f.shape === 'ring') {
      c.arc(0, 0, s.r + f.thick / 2, 0, tau);
      c.moveTo(s.r - f.thick / 2, 0);
      c.arc(0, 0, s.r - f.thick / 2, 0, tau, true);
    } else if (f.shape === 'disc') c.arc(0, 0, s.r, 0, tau);
    else c.roundRect(f.shape === 'beam' ? 0 : -f.w / 2, -f.h / 2, f.w, f.h, 0.18);
  }
  function drawMaterial(c, f, s, reduced) {
    c.save();
    path(c, f, s);
    c.clip('evenodd');
    const phase = reduced ? 0 : f.age - f.warning;
    c.lineWidth = 0.075;
    c.strokeStyle = '#fff6d8d0';
    c.fillStyle = '#fff7c7ba';
    if (f.kind === 1 || f.kind === 2) {
      const tide = f.kind === 2;
      if (tide) c.rotate(Math.PI / 2);
      const span = tide ? f.h : f.w;
      for (let i = -span / 2 + 0.3; i < span / 2; i += 0.83) {
        const lift = Math.sin(phase * 5 + i) * 0.12;
        c.beginPath();
        c.moveTo(i - 0.25, 0.32);
        c.bezierCurveTo(i + 0.37, 0.14 + lift, i - 0.24, -0.13, i + 0.14, -0.34 + lift);
        c.stroke();
      }
    } else if (f.kind === 3 || f.kind === 7) {
      for (let i = 0; i < 5; i++) {
        const a = (i * tau) / 5,
          x = Math.cos(a) * s.r * 0.52,
          y = Math.sin(a) * s.r * 0.52;
        c.beginPath();
        if (f.kind === 3) {
          c.arc(x, y + Math.sin(phase * 3 + a) * 0.08, i % 2 === 0 ? 0.12 : 0.08, 0, tau);
          c.fill();
        } else {
          c.moveTo(x - 0.16, y + 0.16);
          c.lineTo(x - 0.08, y - 0.18);
          c.lineTo(x + 0.1, y - 0.35);
          c.lineTo(x + 0.16, y + 0.04);
          c.closePath();
          c.fillStyle = '#ac66c8';
          c.fill();
          c.stroke();
        }
      }
    } else if (f.kind === 4) {
      const sign = f.vx * Math.cos(s.a) + f.vy * Math.sin(s.a) < 0 ? -1 : 1;
      c.fillStyle = '#735844';
      c.beginPath();
      c.moveTo((-sign * f.w) / 2, -f.h / 2);
      c.lineTo(sign * 0.18, -f.h / 2);
      for (let y = -f.h / 2; y < f.h / 2; y += 0.55) {
        c.lineTo(sign * 0.7, y + 0.23);
        c.lineTo(sign * 0.18, y + 0.55);
      }
      c.lineTo((-sign * f.w) / 2, f.h / 2);
      c.closePath();
      c.fill();
      c.stroke();
    } else if (f.kind === 5 || f.kind === 6) {
      for (let i = -f.w / 2; i < f.w / 2; i += f.kind === 5 ? 1.16 : 0.65) {
        c.beginPath();
        c.moveTo(i - 0.5, f.h * 0.5);
        c.lineTo(i - 0.09, 0.12);
        c.lineTo(i + 0.17, 0.19);
        c.lineTo(i + 0.6, -f.h * 0.5);
        c.stroke();
      }
    }
    c.restore();
  }
  function draw(c, view, fields, reduced) {
    if (!fields?.length) return;
    c.save();
    const o = view.project(0, 0),
      u = view.project(1, 0),
      v = view.project(0, 1);
    c.transform(u.x - o.x, u.y - o.y, v.x - o.x, v.y - o.y, o.x, o.y);
    c.beginPath();
    c.rect(0, 0, 18, 13);
    c.clip();
    for (const f of fields) {
      if (f.age < 0) continue;
      const active = f.age >= f.warning,
        s = pose(f, f.age);
      c.save();
      c.translate(s.x, s.y);
      c.rotate(s.a);
      if (!active && (f.vx || f.vy || f.spin || f.shrink)) {
        c.save();
        const end = pose(f, f.warning + f.duration);
        c.strokeStyle = fills[f.kind] + 'b0';
        c.lineWidth = 0.07;
        c.setLineDash([0.16, 0.18]);
        if (f.spin) {
          c.beginPath();
          c.arc(0, 0, f.w, 0, f.spin * f.duration);
          c.stroke();
        } else {
          const dx = end.x - s.x,
            dy = end.y - s.y;
          c.translate(
            dx * Math.cos(s.a) + dy * Math.sin(s.a),
            dy * Math.cos(s.a) - dx * Math.sin(s.a),
          );
          path(c, f, end);
          c.stroke();
        }
        c.restore();
      }
      path(c, f, s);
      c.fillStyle = fills[f.kind] + (active ? 'aa' : '38');
      c.fill('evenodd');
      c.lineWidth = 0.18;
      c.strokeStyle = '#293438b8';
      c.stroke();
      c.lineWidth = active ? 0.11 : 0.09;
      c.strokeStyle = active ? '#fff3d9' : fills[f.kind];
      c.setLineDash(active ? [] : [0.29, 0.16]);
      c.stroke();
      c.setLineDash([]);
      c.lineCap = 'round';
      if (active && f.kind < 8 && !f.strike) drawMaterial(c, f, s, reduced);
      if (active && f.strike && !reduced && f.shape === 'disc') {
        const u = Math.min(1, (f.age - f.warning) / f.duration);
        c.save();
        c.globalAlpha *= 1 - u;
        c.beginPath();
        c.arc(0, 0, s.r * (0.22 + u * 0.73), 0, tau);
        c.strokeStyle = '#fff3d8';
        c.lineWidth = 0.13 * (1 - u) + 0.035;
        c.stroke();
        c.restore();
      }
      if (f.shape === 'beam') {
        c.beginPath();
        c.arc(0, 0, 0.35, 0, tau);
        c.fillStyle = '#e3eddb';
        c.fill();
        c.beginPath();
        c.arc(0, 0, 1.05, 0.12, 1.3);
        c.lineTo(0.52, 0.82);
        c.stroke();
      } else if (!active && f.shape === 'box' && (f.vx || f.vy)) {
        const sign = (f.vx || 0) * Math.cos(s.a) + (f.vy || 0) * Math.sin(s.a) < 0 ? -1 : 1;
        for (let i = -1; i <= 1; i++) {
          const x = i * f.w * 0.27;
          c.beginPath();
          c.moveTo(x - sign * 0.16, -0.25);
          c.lineTo(x + sign * 0.1, 0);
          c.lineTo(x - sign * 0.16, 0.25);
          c.stroke();
        }
      } else if (!active && f.shape === 'disc') {
        for (let i = 0; i < 3; i++) {
          const a = (i * tau) / 3 - 0.8;
          c.beginPath();
          c.arc(Math.cos(a) * s.r * 0.48, Math.sin(a) * s.r * 0.48, active ? 0.13 : 0.09, 0, tau);
          c.stroke();
        }
      }
      if (!active) {
        const progress = Math.min(1, f.age / f.warning);
        // The timer remains legible with reduced motion; only decorative glow is omitted.
        c.beginPath();
        c.arc(0, 0, 0.32, 0, tau);
        c.fillStyle = '#25353a';
        c.fill();
        c.beginPath();
        c.arc(0, 0, 0.26, -Math.PI / 2, -Math.PI / 2 + tau * progress);
        c.lineWidth = 0.1;
        c.strokeStyle = '#fff1c6';
        c.stroke();
      } else if (!reduced && f.shape === 'beam') {
        c.beginPath();
        c.moveTo(0.38, 0);
        c.lineTo(f.w - 0.12, 0);
        c.strokeStyle = '#f8fcff';
        c.lineWidth = 0.13;
        c.stroke();
      }
      c.restore();
    }
    c.restore();
  }
  return { step, draw, pattern };
})();
