'use strict';

const FinalArt = (() => {
  const atlas = new Image();
  atlas.src = 'nucleos.webp';
  const tau = Math.PI * 2;
  const colors = {
    pistol: { index: 0, light: 'gold', rim: '#ff9d21', shine: '#fff4a1' },
    chain: { index: 1, light: 'violet', rim: '#aa56ff', shine: '#f8d7ff' },
    fire: { index: 2, light: 'hot', rim: '#ff5021', shine: '#ffdf59' },
    ice: { index: 3, light: 'ice', rim: '#368afa', shine: '#c5ffff' },
  };
  function core(c, color, x, y, size, rotation = 0) {
    c.save();
    c.translate(x, y);
    if (rotation) c.rotate(rotation);
    if (atlas.naturalWidth)
      c.drawImage(atlas, color.index * 144, 0, 144, 144, -size/2, -size/2, size, size);
    else StageArt.star(c, 0, 0, size * .45, color.shine);
    c.restore();
  }
  function rail(c, color, width, alpha) {
    const a = c.globalAlpha;
    c.globalAlpha = a * alpha;
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
    c.globalAlpha = a;
  }
  function reveal(c, view, p, time, reduced, partner) {
    const u = (time - p.transformedAt) / .92;
    if (!(u >= 0 && u < 1)) return;
    const color = colors[p.weapon.kind], o = view.project(p.x, p.y);
    c.save();
    c.translate(o.x, o.y);
    c.globalAlpha = Math.min(1, (1 - u) * 3);
    const lift = reduced ? 1 : 1 - (1 - u) ** 4;
    StageArt.light(c, color.light, 0, -15, 35, 44, reduced ? .24 : .48 * (1 - u));
    if (!reduced) {
      c.beginPath();
      c.ellipse(0, 0, 9 + 27 * lift, 4 + 9 * lift, 0, 0, tau);
      rail(c, color.shine, 2 - u, 1 - u);
      for (let i = 0; i < 10; i++) {
        const a = i * tau / 10 + u * .5;
        StageArt.star(c, Math.cos(a) * (16 + 15 * lift), Math.sin(a) * 14 - 42 * lift,
          3.5 * (1 - u), i % 2 ? color.shine : '#fff6c5');
      }
    }
    // Leave the space above the helmet for health and the stacked co-op labels.
    const side = partner && p.x !== partner.x ? Math.sign(p.x - partner.x) : p.index ? 1 : -1;
    const x = side * (20 + 13 * lift), y = -12 - 14 * lift;
    StageArt.light(c, color.light, x, y, 24, 23, .65);
    core(c, color, x, y, 23);
    c.restore();
  }
  // Evaluate every tail sample on the same ballistic path as the core.
  function projectile(c, shot, a, b, u, reduced) {
    const color = colors[shot.kind], fire = shot.kind === 'fire';
    const dx = b.x - a.x, dy = b.y - a.y;
    const arc = reduced ? 0 : fire ? Math.min(42, 15 + Math.hypot(dx, dy) * .24) : 0;
    const x = a.x + dx * u, y = a.y + dy * u - 4 * arc * u * (1 - u);
    const size = fire ? 22 : 20;
    c.save();
    if (!reduced) {
      c.lineCap = 'round';
      for (let i = 7; i > 0; i--) {
        const t = u - i * .064;
        if (t <= 0) continue;
        const py = a.y + dy * t - 4 * arc * t * (1 - t);
        const px = a.x + dx * t, drift = i * Math.sin(shot.x + i * 4 + u * 6);
        c.beginPath();
        c.moveTo(px + drift, py - i * .8);
        c.lineTo(x, y);
        rail(c, i % 2 ? color.rim : color.shine, size * (.78 - i * .09), .65 - i * .06);
        if (i % 2) StageArt.star(c, px + drift * 1.6, py - i, 2, color.shine);
      }
      if (fire) Ground.contact(c, x, a.y + dy * u + 12, 15, 6, .23);
    }
    StageArt.light(c, color.light, x, y, size * 1.6, size * 1.6, reduced ? .34 : .82);
    core(c, color, x, y, size, reduced ? 0 : u * (fire ? 3.2 : 2.1));
    c.restore();
  }
  function beam(c, arc, length, age, reduced) {
    const star = arc.kind === 'pistol' || arc.kind === 'pierce';
    const color = star ? colors.pistol : colors.chain;
    const hop = arc.kind === 'jump';
    const t = reduced ? 1 : Math.min(1, .12 + age / (hop ? .088 : .04));
    const head = length * t;
    c.lineCap = c.lineJoin = 'round';
    if (star) {
      const base = reduced ? 0 : length * Math.max(0, (age - .028) / .083);
      c.beginPath();
      c.moveTo(base, 0);
      c.lineTo(head, 0);
      rail(c, '#ff7526', 8, .32);
      rail(c, '#ffbd35', 4, .96);
      rail(c, '#fff9da', 1.8, 1);
      if (!reduced) for (let i = 0; i < 3; i++)
        StageArt.star(c, base + (head - base) * (.23 + .26 * i), i % 2 ? -3 : 3, 2.7, '#fff4a1');
    } else {
      const count = Math.max(5, Math.ceil(head / 6));
      const phase = reduced ? arc.seed : arc.seed + age * 19;
      for (let k = -1; k <= 1; k += 2) {
        c.beginPath();
        c.moveTo(0, 0);
        for (let i = 1; i <= count; i++) {
          const v = i / count;
          const gap = Math.sin(Math.PI * v) * Math.min(hop ? 4 : 7.5, head * .19);
          c.lineTo(head * v, gap * (k * .75 + Math.sin(i * 5.1 * k + phase) * .74));
        }
        rail(c, color.rim, hop ? 5.5 : 8, .34);
        rail(c, k === 1 ? '#dd9cff' : '#94eeff', 3, .94);
        rail(c, '#ffffff', 1.25, 1);
      }
    }
    StageArt.light(c, color.light, head, 0, 19, 19, reduced ? .3 : .76);
    core(c, color, head, 0, star ? 15 : hop ? 9 : 13);
  }
  function impact(c, view, b, reduced) {
    const color = colors[b.kind.slice(4)];
    const p = view.project(b.x, b.y), u = b.age / b.duration;
    const fire = color === colors.fire, ice = color === colors.ice;
    const radius = fire ? 48 : ice ? 51 : 15;
    const out = 1 - (1 - u) ** 3;
    const r = radius * (.16 + .84 * out);
    c.save();
    c.translate(p.x, p.y - (fire || ice ? 3 : 10));
    c.globalAlpha *= (1 - u ** 2) * (reduced ? .6 : 1);
    StageArt.light(c, color.light, 0, -3, r, r * .8, .75 * (1 - u));
    if (!reduced) {
      if (fire || ice) {
        c.beginPath();
        c.ellipse(0, 0, r, r * .84, 0, 0, tau);
        rail(c, color.rim, 4.5 - u * 3, .5 * (1 - u));
        rail(c, color.shine, 1.6, .85 * (1 - u));
      }
      for (let i = 0; i < (fire || ice ? 10 : 6); i++) {
        const a = b.seed + i * (fire || ice ? tau / 10 : tau / 6);
        const d = r * (.71 + .13 * (i % 3));
        const x = d * Math.cos(a), y = d * Math.sin(a) * .84;
        if (ice) {
          const tip = (9 + (i % 3) * 3) * Math.sin(Math.PI * u);
          c.save();
          c.translate(x, y);
          c.rotate(Math.cos(a) * .52);
          c.beginPath();
          c.moveTo(-3.2, 0); c.lineTo(0, -tip); c.lineTo(3.2, 0); c.lineTo(0, 2);
          c.closePath();
          c.fillStyle = '#3193ea'; c.fill();
          c.beginPath();
          c.moveTo(-3, 0); c.lineTo(0, -tip); c.lineTo(.5, 0);
          c.fillStyle = '#e4ffff'; c.fill();
          c.restore();
        } else {
          const rise = fire ? Math.sin(Math.PI * u) * (7 + i % 4 * 3) : 0;
          StageArt.star(c, x, y - rise, (fire ? 5.2 : 3.6) * (1 - u), i % 2 ? color.shine : color.rim);
        }
      }
    }
    core(c, color, 0, -4, (fire || ice ? 21 : 12) * (1 - u * .58));
    c.restore();
  }
  return { reveal, projectile, beam, impact };
})();
