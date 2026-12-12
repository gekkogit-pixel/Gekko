'use strict';

const Elements = (() => {
  const { orbit, comet } = Balance.supports;
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const isBoss = (e) => e.major || e.sector || e.kind === 'dynamo' || e.kind === 'roller';
  function reset(game) {
    game.projectiles = [];
    for (const p of game.players) {
      const count = Balance.supportLevel(p, 'orbit', game.wave);
      p.gears = Array.from({ length: count }, (_, i) => ({
        x: p.x, y: p.y, angle: i * 2 * Math.PI / count + p.index * Math.PI,
      }));
      p.comet = Balance.supportLevel(p, 'comet', game.wave);
      p.cometTime = .35 + p.index * .24;
      p.contacts = new WeakMap();
      position(p, 0);
    }
  }
  function position(p, dt) {
    for (const gear of p.gears) {
      gear.angle += dt * orbit.speed;
      gear.x = p.x + Math.cos(gear.angle) * orbit.radius;
      gear.y = p.y + Math.sin(gear.angle) * orbit.radius;
    }
  }
  function launch(game, p, kind, point, target) {
    const auto = kind === 'comet';
    game.projectiles.push({
      kind, owner: p, target, x: p.x, y: p.y, tx: point.x, ty: point.y,
      age: 0, duration: auto ? .12 + distance(p, point) * .036 : .056 + distance(p, point) * .017,
    });
  }
  function support(game, p, dt, now, hit) {
    if (!p.hp) return;
    position(p, dt);
    for (const gear of p.gears) {
      for (const e of game.enemies) {
        if (e.hp <= 0 || distance(gear, e) > (isBoss(e) ? .95 : e.heavy ? .78 : .65)) continue;
        if (p.contacts.get(e) > now) continue;
        p.contacts.set(e, now + .48);
        hit(e, gear, orbit.damage[p.gears.length], false, p, 0, 'orbit');
      }
    }
    if (!p.comet || (p.cometTime -= dt) > 0) return;
    let target = null, closest = comet.range;
    for (const e of game.enemies) {
      if (e.hp <= 0 || ((e.kind === 'dynamo' || e.major) && e.attack?.phase !== 'recover')) continue;
      const d = distance(p, e);
      if (d <= closest) {
        target = e;
        closest = d;
      }
    }
    if (!target) return;
    p.cometTime = comet.interval[p.comet];
    launch(game, p, 'comet', target, target);
  }
  function apply(e, p, kind, now) {
    if (e.hp <= 0) return;
    if (kind === 'fire') {
      // Refresh without postponing the next burn tick. Each operator owns one stack.
      const burns = e.burns ??= [];
      const burn = burns[p.index] ??= { owner: p, next: now + Balance.burnInterval };
      burn.ticks = 2;
    } else if (!isBoss(e)) {
      e.chill = 1.2;
    }
  }
  function impact(game, shot, now, hit) {
    const { kind, owner: p, target } = shot;
    if (!target || target.hp <= 0 || !game.enemies.includes(target)) return;
    if (kind === 'comet') {
      hit(target, shot, comet.damage[p.comet], false, p, 0, 'comet');
      return;
    }
    if (!hit(target, shot, Balance.directDamage(p, false), false, p, 0, kind)) return;
    apply(target, p, kind, now);
    if (p.weapon.level !== 2) return;
    const radius = kind === 'fire' ? 1.78 : 2.1;
    const nearby = game.enemies.filter(e => e !== target && e.hp > 0 && distance(e, target) <= radius);
    nearby.sort((a, b) => distance(a, target) - distance(b, target));
    const splash = Balance.splashDamage(p);
    for (let i = 0; i < Math.min(3, nearby.length); i++) {
      const e = nearby[i];
      if (hit(e, target, splash, false, p, 0, kind)) apply(e, p, kind, now);
    }
  }
  function step(game, dt, now, hit) {
    for (const e of game.enemies) {
      if (e.chill > 0) e.chill = Math.max(0, e.chill - dt);
      if (!e.burns) continue;
      for (const burn of e.burns) {
        if (!burn || burn.ticks <= 0 || e.hp <= 0 || now < burn.next) continue;
        burn.ticks--;
        burn.next += Balance.burnInterval;
        hit(e, burn.owner, 1, false, burn.owner, 0, 'burn');
      }
      if (!e.burns.some(b => b?.ticks > 0)) e.burns = null;
    }
    for (let i = game.projectiles.length - 1; i >= 0; i--) {
      const shot = game.projectiles[i];
      if (shot.target?.hp > 0) {
        shot.tx = shot.target.x;
        shot.ty = shot.target.y;
      }
      shot.age += dt;
      if (shot.age < shot.duration) continue;
      impact(game, shot, now, hit);
      game.projectiles.splice(i, 1);
    }
    for (const p of game.players) support(game, p, dt, now, hit);
  }
  function slow(e) {
    return e.chill > 0 ? (e.heavy || e.kind === 'ram' || e.kind === 'rare' ? .75 : .55) : 1;
  }
  return { reset, launch, step, slow };
})();
