'use strict';

const ElementArt = (() => {
  const gear = new Image(), comet = new Image();
  gear.src = 'equip-orbit.webp';
  comet.src = 'equip-comet.webp';
  const tau = Math.PI * 2;
  const palette = {
    ice: ['ice', '#4298ff', '#94edff', '#f5ffff'],
    fire: ['hot', '#e8411d', '#ffad31', '#fff2ad'],
    orbit: ['green', '#259e86', '#63ffce', '#f9ffe9'],
    comet: ['violet', '#ab53f4', '#f0a0ff', '#fff0ff'],
    echo: ['ice', '#1abbda', '#94fbff', '#d6ffff'],
    pulse: ['amber', '#f7662b', '#ffcf68', '#fff6cd'],
  };
  function fleck(c, x, y, w, h, a, color) {
    c.beginPath();
    c.ellipse(x, y, w, h, a, 0, tau);
    c.fillStyle = color;
    c.fill();
  }
  function crystal(c, s) {
    c.beginPath();
    c.moveTo(s, 0);
    c.lineTo(-s * .3, s * .52);
    c.lineTo(-s, 0);
    c.lineTo(-s * .3, -s * .52);
    c.closePath();
    c.fillStyle = '#84f8ff';
    c.fill();
    c.strokeStyle = '#387ebe';
    c.lineWidth = .75;
    c.stroke();
    c.beginPath();
    c.moveTo(-s, 0);
    c.lineTo(-s * .3, -.51 * s);
    c.lineTo(s, 0);
    c.fillStyle = '#fff';
    c.fill();
  }
  function orbit(c, view, players, front, reduced) {
    for (const p of players) {
      if (!p.gears?.length || !p.hp) continue;
      const origin = view.project(p.x, p.y);
      for (const g of p.gears) {
        const q = view.project(g.x, g.y);
        const dx = q.x - origin.x, dy = q.y - origin.y;
        if (!front) {
          Ground.contact(c, q.x + 1.5, q.y, 8, 3.8, .47);
          if (!reduced) {
            c.save();
            c.lineCap = 'round';
            const r = Math.hypot(dx, dy);
            for (let j = 0; j < 5; j++) {
              c.beginPath();
              const sign = g.outer ? -1 : 1;
              c.arc(origin.x, origin.y - 9, r, g.angle - (j + 1) * .16 * sign, g.angle - j * .16 * sign, !!g.outer);
              c.lineWidth = 2.35 - j * .36;
              c.globalAlpha = .6 - j * .11;
              c.strokeStyle = g.outer ? '#ffe286' : '#a1ffe0';
              c.stroke();
            }
            c.restore();
          }
        }
        if ((dy >= 0) !== front) continue;
        c.save();
        c.translate(q.x, q.y - 9);
        StageArt.light(c, 'green', 0, 0, 12, 12, .38);
        if (!reduced) c.rotate(g.angle * 1.9);
        if (p.gearBoost) PassiveArt.icon(c, 'serra', 0, 0, g.outer ? 16 : 14);
        else if (gear.naturalWidth) c.drawImage(gear, -6.8, -6.9, 13.6, 13.8);
        else StageArt.star(c, 0, 0, 6, '#a1ffe0');
        c.restore();
      }
    }
  }
  function projectile(c, view, shot, reduced) {
    const { kind, owner } = shot;
    const auto = kind === 'comet';
    const a = view.project(shot.x, shot.y), b = view.project(shot.tx, shot.ty);
    const u = Math.min(1, shot.age / shot.duration);
    const colors = palette[kind];
    // Keep the launch point fixed even when the operator turns during flight.
    if (shot.launchX === undefined) {
      shot.launchX = auto ? 0 : owner.barrelX ?? 0;
      shot.launchY = auto ? -18 : owner.barrelY ?? -10;
    }
    a.x += shot.launchX;
    a.y += shot.launchY;
    b.y -= view.aimHeight;
    if (shot.ultimate) return FinalArt.projectile(c, shot, a, b, u, reduced);
    const dx = b.x - a.x, dy = b.y - a.y;
    const arc = !reduced && auto ? shot.secondary ? 18 : 9 : 0;
    const x = a.x + dx * u, y = a.y + dy * u - arc * 4 * u * (1 - u);
    const size = auto ? 8 : owner.weapon.level === 2 ? 7 : 5.6;
    c.save();
    c.translate(x, y);
    c.rotate(Math.atan2(dy - 4 * arc * (1 - 2 * u), dx));
    if (!reduced) {
      const length = Math.min(Math.hypot(dx, dy) * u, auto ? 26 : 20);
      for (let i = 0; i < 5; i++) {
        const spread = Math.sin(i * 2 + u * 7) * i * .64;
        c.globalAlpha = .74 - i * .13;
        fleck(c, -.2 * length * i, spread, size * (1 - .09 * i),
          size * (.69 - .105 * i), 0, i < 2 ? colors[2] : colors[1]);
      }
      c.globalAlpha = 1;
    }
    StageArt.light(c, colors[0], 0, 0, 16, 13, reduced ? .33 : .78);
    if (auto && owner.cometBoost) {
      c.rotate(.72);
      PassiveArt.icon(c, 'chuva', 0, 0, shot.secondary ? 13 : 18);
    } else if (auto && comet.naturalWidth) c.drawImage(comet, -9, -4.7, 18, 9.4);
    else if (kind === 'ice') crystal(c, size);
    else {
      fleck(c, 0, 0, size, .8 * size, 0, colors[1]);
      fleck(c, .6, -.35, size * .86, .65 * size, 0, colors[2]);
      fleck(c, 1, -.65, size * .55, .48 * size, 0, colors[3]);
    }
    c.restore();
  }
  function status(c, view, e, t, reduced) {
    const age = t - e.elementHit?.at;
    const flash = age >= 0 && age < .14;
    if (!e.burns && !e.chill && !flash) return;
    const p = view.project(e.x, e.y);
    c.save();
    c.translate(p.x, p.y);
    if (flash) {
      const color = palette[e.elementHit.kind === 'max-ice' ? 'ice' : e.elementHit.kind] || palette.fire;
      StageArt.light(c, color[0], 0, -11, 14, 17, (1 - age / .14) * (reduced ? .25 : .7));
    }
    if (e.chill > 0) {
      c.globalAlpha = Math.min(1, e.chill * 4);
      StageArt.light(c, 'ice', 0, -4, 15, 9, .69);
      for (let i = 0; i < 3; i++) {
        const x = (i - 1) * 6;
        StageArt.star(c, x, i === 1 ? -8 : -2, 3.6, '#376abd');
        StageArt.star(c, x, i === 1 ? -8 : -2, 2.65, '#d4fffe');
      }
    }
    if (e.burns) {
      c.globalAlpha = 1;
      StageArt.light(c, 'hot', 0, -9, 16, 15, .57);
      for (let i = 0; i < 4; i++) {
        const f = ((reduced ? .35 : t * 2.7) + i * .36) % 1;
        const x = Math.sin(i * 8) * 7, y = -5 - f * 14;
        c.globalAlpha = 1 - f * .72;
        fleck(c, x, y, 2.2 - f, 4 - f, .32, '#ff6124');
        fleck(c, x, y + .6, 1.5 - f, 2.7 - f, .32, '#ffe56e');
      }
    }
    c.restore();
  }
  function impact(c, view, b, reduced) {
    const colors = b.kind === 'burn' ? palette.fire : palette[b.kind];
    if (!colors) return false;
    const p = view.project(b.x, b.y);
    const u = b.age / b.duration;
    const r = b.kind === 'burn' ? 7 : b.kind === 'fire' ? 19 : 14;
    c.save();
    c.translate(p.x, p.y - 10);
    c.globalAlpha = (1 - u) ** 1.5;
    StageArt.light(c, colors[0], 0, 0, r * 1.65, r * 1.35, reduced ? .36 : .88);
    StageArt.star(c, 0, 0, r * .62, colors[3]);
    if (!reduced) {
      const dist = (1 - (1 - u) ** 3) * r;
      for (let j = 0; j < 7; j++) {
        const a = b.seed + tau * j / 7;
        const x = Math.cos(a) * dist, y = Math.sin(a) * dist * .87 - u * 6;
        fleck(c, x, y, 3.6 - u * 2, 1.48, a, colors[1]);
        fleck(c, x, y, 2.8 - u * 2, .86, a, colors[2 + j % 2]);
      }
    }
    c.restore();
    return true;
  }
  return { orbit, projectile, status, impact };
})();
