'use strict';

const Elements = (() => {
  const { orbit, comet } = Balance.supports;
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const isBoss = (e) => e.major || e.sector || e.kind === 'dynamo' || e.kind === 'roller';
  function reset(game) {
    game.projectiles = [];
    for (const p of game.players) {
      const count = Balance.supportLevel(p, 'orbit', game.wave);
      p.orbitLevel = count;
      p.gears = Array.from({ length: count }, (_, i) => ({
        x: p.x, y: p.y, angle: i * 2 * Math.PI / count + p.index * Math.PI,
      }));
      if (count && p.gearBoost) {
        for (let i = 0; i < 2; i++) p.gears.push({
          x: p.x, y: p.y, angle: i * Math.PI + Math.PI * .5, outer: true,
        });
      }
      p.comet = Balance.supportLevel(p, 'comet', game.wave);
      p.cometTime = .35 + p.index * .24;
      p.contacts = new WeakMap();
      position(p, 0);
    }
  }
  function position(p, dt) {
    for (const gear of p.gears) {
      gear.angle += dt * orbit.speed * (gear.outer ? -.8 : 1) * (p.haste || 1);
      const radius = gear.outer ? 2.38 : orbit.radius;
      gear.x = p.x + Math.cos(gear.angle) * radius;
      gear.y = p.y + Math.sin(gear.angle) * radius;
    }
  }
  function launch(game, p, kind, point, target, secondary = false) {
    const auto = kind === 'comet';
    game.projectiles.push({
      kind, owner: p, target, secondary, x: p.x, y: p.y, tx: point.x, ty: point.y,
      ultimate: !auto && !!p.weapon.ultimate,
      age: 0, duration: auto ? .12 + distance(p, point) * .036
        : p.weapon.ultimate ? (kind === 'fire' ? .18 : .115) + distance(p, point) * .012
          : .056 + distance(p, point) * .017,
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
        hit(e, gear, orbit.damage[p.orbitLevel] * (p.gearBoost ? 1.25 : 1), false, p, 0, 'orbit');
      }
    }
    if (!p.comet || (p.cometTime -= dt) > 0) return;
    let target = null, second = null, closest = comet.range, next = comet.range;
    for (const e of game.enemies) {
      if (e.hp <= 0 || ((e.kind === 'dynamo' || e.major) && e.attack?.phase !== 'recover')) continue;
      const d = distance(p, e);
      if (d <= closest) {
        second = target;
        next = closest;
        target = e;
        closest = d;
      } else if (p.cometBoost && d <= next) {
        second = e;
        next = d;
      }
    }
    if (!target) return;
    p.cometTime = comet.interval[p.comet] * (p.cometBoost ? .8 : 1) / (p.haste || 1);
    launch(game, p, 'comet', target, target);
    if (p.cometBoost && second) launch(game, p, 'comet', second, second, true);
  }
  function apply(e, p, kind, now) {
    if (e.hp <= 0) return;
    if (kind === 'fire') {
      // Refresh without postponing the next burn tick. Each operator owns one stack.
      const burns = e.burns ??= [];
      const burn = burns[p.index] ??= { owner: p, next: now + Balance.burnInterval };
      burn.ticks = 2;
    } else if (!isBoss(e)) {
      e.chill = Math.max(e.chill || 0, p.weapon.ultimate ? 1.6 : 1.2);
      if (p.weapon.ultimate) e.deepChill = 1.6;
    }
  }
  function impact(game, shot, now, hit, burst) {
    const { kind, owner: p, target } = shot;
    const landed = target?.hp > 0 && game.enemies.includes(target);
    if (!landed && !shot.ultimate) return;
    if (kind === 'comet') {
      hit(target, shot, comet.damage[p.comet] * (shot.secondary ? .5 : 1), false, p, 0, 'comet');
      return;
    }
    const effect = shot.ultimate ? 'max-' + kind : kind;
    if (landed) {
      if (!hit(target, shot, Balance.directDamage(p, false), false, p, 0, effect)) return;
      apply(target, p, kind, now);
    } else {
      // A teammate can finish the target mid-flight. Detonate where it was last seen.
      burst?.(shot.tx, shot.ty, effect);
      if (!target) return;
    }
    const center = landed ? target : { x: shot.tx, y: shot.ty };
    if (p.weapon.level !== 2) return;
    const radius = (shot.ultimate ? (kind === 'fire' ? 2.25 : 2.45) : kind === 'fire' ? 1.78 : 2.1) *
      (p.role === 2 ? 1.2 : 1);
    const nearby = game.enemies.filter(e => e !== target && e.hp > 0 && distance(e, center) <= radius);
    nearby.sort((a, b) => distance(a, center) - distance(b, center));
    const splash = Balance.splashDamage(p);
    for (let i = 0; i < Math.min(shot.ultimate ? 4 : 3, nearby.length); i++) {
      const e = nearby[i];
      if (hit(e, center, splash, false, p, 0, kind)) apply(e, p, kind, now);
    }
  }
  function step(game, dt, now, hit, burst) {
    for (const e of game.enemies) {
      if (e.chill > 0) e.chill = Math.max(0, e.chill - dt);
      if (e.deepChill > 0) e.deepChill = Math.max(0, e.deepChill - dt);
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
      impact(game, shot, now, hit, burst);
      game.projectiles.splice(i, 1);
    }
    for (const p of game.players) support(game, p, dt, now, hit);
  }
  function slow(e) {
    if (!(e.chill > 0)) return 1;
    if (e.heavy || e.kind === 'ram' || e.kind === 'rare') return e.deepChill > 0 ? .65 : .75;
    return e.deepChill > 0 ? .4 : .55;
  }
  return { reset, launch, step, slow };
})();
