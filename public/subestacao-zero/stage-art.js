'use strict';

// The environment lives on three planes: the machinery below the platform,
// the lit deck and the short-lived reflections on the characters.
const StageArt = (() => {
  const circle = Math.PI * 2;
  const colors = {
    amber: '#ffb438', ice: '#84faff', violet: '#bc77ff', hot: '#ff540f',
    pink: '#ff247b', green: '#e0fb79', white: '#dcffff', gold: '#ffcb49',
  };
  const lamps = {};
  for (const [name, color] of Object.entries(colors)) {
    const stamp = document.createElement('canvas');
    stamp.width = stamp.height = 128;
    const pen = stamp.getContext('2d');
    const light = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
    light.addColorStop(0, color);
    light.addColorStop(.32, color + '9a');
    light.addColorStop(1, color + '00');
    pen.fillStyle = light;
    pen.fillRect(0, 0, 128, 128);
    lamps[name] = stamp;
  }
  function light(c, name, x, y, w, h, opacity) {
    if (opacity <= 0) return;
    const a = c.globalAlpha;
    c.globalAlpha = a * Math.min(1, opacity);
    c.drawImage(lamps[name], x - w, y - h, 2 * w, 2 * h);
    c.globalAlpha = a;
  }
  function star(c, x, y, radius, color) {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(x, y - radius);
    c.quadraticCurveTo(x + .13 * radius, y, x + radius * .72, y);
    c.quadraticCurveTo(x, y, x, y + radius);
    c.quadraticCurveTo(x, y, x - radius * .72, y);
    c.quadraticCurveTo(x, y, x, y - radius);
    c.fill();
  }
  function cog(c, x, y, radius, angle) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(radius, radius);
    c.strokeStyle = '#332216';
    c.fillStyle = '#bf8542';
    c.lineWidth = .045;
    for (let i = 0; i < 12; i++) {
      c.rotate(circle / 12);
      c.beginPath();
      c.roundRect(-.135, -.99, .27, .32, .04);
      c.fill();
      c.stroke();
    }
    for (const [r, color] of [[.83,'#72432b'],[.76,'#f0b967'],[.68,'#452e21'],[.55,'#22262a']]) {
      c.beginPath();
      c.arc(0, 0, r, 0, circle);
      c.fillStyle = color;
      c.fill();
    }
    c.fillStyle = '#a76d39';
    for (let i = 0; i < 3; i++) {
      c.rotate(circle / 6);
      c.fillRect(-.065, -.6, .13, 1.2);
    }
    c.fillStyle = '#ffcc77';
    c.beginPath();
    c.arc(0, 0, .24, 0, circle);
    c.fill();
    c.fillStyle = '#66422b';
    c.fillRect(-.105, -.104, .21, .21);
    c.restore();
  }
  // Coordinates in the 512 x 341 cells of the background atlas. Match its
  // portrait rotation so each animated detail stays attached to its source.
  function environment(c, width, height, index, time) {
    const w = Math.max(width, height), h = Math.max(Math.min(width, height), w * .54);
    c.save();
    c.translate(width / 2, height / 2);
    if (height > width) c.rotate(Math.PI / 2);
    c.scale(w / 512, h / 341);
    c.translate(-256, -170.5);
    const pulse = .52 + .24 * Math.sin(time * 2.4);
    if (index === 0 || index === 1) {
      for (const [x, y] of index ? [[119, 36], [422, 133]] : [[41, 243], [469, 70]]) {
        for (let i = 0; i < 6; i++) {
          const u = (time * .39 + i / 6) % 1;
          const size = 5 + u * 18;
          light(c, 'white', x + (x < 200 ? 1 : -1) * u * 30 + 3 * Math.sin(8 * u),
            y - u * 43, size, size * 1.1, .24 * Math.sin(u * Math.PI));
        }
      }
      if (index) {
        light(c, 'hot', 52, 193, 68, 89, pulse);
        light(c, 'amber', 472, 107, 28, 22, pulse * .65);
      } else {
        light(c, 'amber', 68, 215, 28, 23, pulse);
        light(c, 'amber', 439, 104, 26, 28, pulse);
      }
    } else if (index === 2) {
      c.lineWidth = 1.1;
      for (let i = 0; i < 26; i++) {
        const u = (i * .618 + time * .31) % 1;
        const x = (i % 2 ? 370 : 48) + i * 47 % 82;
        const y = (i * 73 % 324) + u * 14;
        c.strokeStyle = '#b6fffc';
        c.globalAlpha = .52 * Math.sin(u * Math.PI);
        c.beginPath();
        c.moveTo(x, y);
        c.bezierCurveTo(x + 10, y - 4, x + 18, y + 5, x + 25, y - 1);
        c.stroke();
      }
    } else if (index === 4) {
      cog(c, 39, 170, 26, time * .38);
      cog(c, 76, 184, 15, -time * .64);
      light(c, 'amber', 454, 104, 49, 17, pulse);
    } else if (index === 6) {
      for (let i = 0; i < 22; i++) {
        const u = (time * .61 + i * .382) % 1;
        const x = i % 2 ? 54 + Math.sin(u * 6) * 13 : 461 + Math.sin(u * 5) * 8;
        const y = i % 2 ? 95 + u * 184 : 85 + u * 174;
        light(c, 'hot', x, y, 21, 42, Math.sin(Math.PI * u) * .32);
        light(c, 'gold', x, y, 4, 10, Math.sin(Math.PI * u) * .7);
      }
    } else {
      const tone = ['green', 'white', 'violet', 'ice', 'pink'][[3,5,7,8,9].indexOf(index)];
      for (let i = 0; i < 16; i++) {
        const x = (i % 2 ? 394 : 6) + i * 47 % 104;
        const y = (i * 71) % 336;
        const glow = Math.max(0, Math.sin(time * 1.85 + i * 4.1));
        if (index === 3 || index === 5) {
          const u = (time * .18 + .618 * i) % 1;
          light(c, tone, x + Math.sin(6 * u) * 9, y + u * (index === 3 ? -40 : 43), 5, 5, glow);
        } else {
          light(c, tone, x, y, 29, 31, glow * .45);
          if (index !== 9) star(c, x, y, glow ** 5 * 4.5, '#f7efff');
        }
      }
      if (index === 7) {
        light(c, 'violet', 61, 230, 85, 109, pulse);
        light(c, 'violet', 470, 69, 74, 87, 1 - pulse);
      }
    }
    c.restore();
  }

  // A bounded list of scorch and scuff marks, independent of simulation RNG.
  function mark(game, enemy, seed) {
    const marks = game.floorMarks;
    if (marks.length === 32) marks.shift();
    marks.push({ x: enemy.x, y: enemy.y, seed, electric: !!enemy.discharge && enemy.finalImpact === enemy.discharge });
  }
  function deck(c, view, state, t, reduced) {
    const origin = view.project(0, 0), end = view.project(18, 13);
    c.save();
    c.beginPath();
    c.roundRect(origin.x, origin.y, end.x - origin.x, end.y - origin.y, 12);
    c.clip();
    for (const m of state.floorMarks || []) {
      const p = view.project(m.x, m.y);
      c.save();
      c.translate(p.x, p.y);
      c.rotate(m.seed);
      c.fillStyle = m.electric ? '#243e5d36' : '#412a2133';
      c.beginPath();
      c.ellipse(0, 0, m.electric ? 7 : 5, 2.3, 0, 0, circle);
      c.fill();
      c.strokeStyle = '#102e393d';
      c.lineWidth = .8;
      c.beginPath();
      for (let i = 0; i < 3; i++) {
        if (m.electric) c.rotate(2.1);
        c.moveTo(-3, i * 2);
        c.lineTo(4 + i, i * 2 - 1);
        c.lineTo(8 + i, i * 2);
      }
      c.stroke();
      c.restore();
    }
    const arrival = !!state.bossArrival;
    const alert = arrival || state.boss?.hp > 0 || state.mini?.hp > 0;
    const pulse = reduced ? .56 : .58 + Math.sin(t * (alert ? 5 : 2)) * .28;
    for (const [x, y] of [[0, 6], [18, 6.5], [8.7, 0], [8.7, 13]]) {
      const p = view.project(x, y);
      light(c, alert ? 'hot' : 'ice', p.x, p.y, 72, 62, pulse * (arrival ? .72 : alert ? .41 : .16));
    }
    for (const a of state.arcs) {
      const electric = a.kind !== 'pistol' && a.kind !== 'pierce';
      const age = a.duration - a.life;
      const opacity = 1 - age / (electric ? a.duration : .105);
      if (age < 0 || opacity <= 0) continue;
      const p = view.project(a.sourceActor?.x ?? a.x, a.sourceActor?.y ?? a.y);
      const q = view.project(a.targetActor?.x ?? a.tx, a.targetActor?.y ?? a.ty);
      const tone = !electric ? 'amber' : a.kind === 'shock' ? 'ice' : 'violet';
      const power = opacity * (reduced ? .24 : .65);
      light(c, tone, p.x, p.y, 35, 19, power);
      if (electric) {
        const angle = Math.atan2(q.y - p.y, q.x - p.x);
        c.save();
        c.translate((p.x + q.x) / 2, (p.y + q.y) / 2);
        c.rotate(angle);
        light(c, tone, 0, 0, Math.hypot(q.x - p.x, q.y - p.y) / 2 + 20, 12, power);
        c.restore();
        light(c, tone, q.x, q.y, 27, 20, power);
      }
    }
    c.restore();
  }

  function finish(c, view, b) {
    const u = b.age / b.duration;
    if (u < 0 || u >= 1) return;
    const p = view.project(b.x, b.y);
    c.save();
    c.translate(p.x, p.y - 6);
    c.globalAlpha = (1 - u) ** 1.3;
    const r = 7 + (1 - (1 - u) ** 3) * 32;
    light(c, 'gold', 0, 0, r, r, .65);
    c.strokeStyle = '#fff4aa';
    c.lineWidth = 2 * (1 - u);
    c.beginPath();
    c.ellipse(0, 0, r, r * .58, 0, 0, circle);
    c.stroke();
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4 + b.seed;
      star(c, Math.cos(a) * r, Math.sin(a) * r * .75 - 10 * Math.sin(u * Math.PI),
        2 + (i % 3), i % 2 ? '#fff4ba' : '#ffcb50');
    }
    c.restore();
  }
  return { environment, deck, mark, finish, light, star };
})();
