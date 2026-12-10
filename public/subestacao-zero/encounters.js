'use strict';

const Encounters = (() => {
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  function action(phase, duration, zone) {
    return { phase, duration, left: duration, zone };
  }
  function ahead(p, lead) {
    const stride = lead * (p.walkBlend || 0);
    return {
      x: clamp(p.x + (p.moveX || 0) * stride, 0.35, 17.65),
      y: clamp(p.y + (p.moveY || 0) * stride, 0.35, 12.65),
    };
  }
  const plates = [
    { x: 4.8, y: 7.8 },
    { x: 13.3, y: 8.2 },
    { x: 8.7, y: 3.15 },
  ];
  const plateRadius = 1.38;
  function onPlate(e, p) {
    return !!e.plate && Math.hypot(e.plate.x - p.x, e.plate.y - p.y) <= plateRadius;
  }
  function makeBoss(x, y, players, gate) {
    const maxHp = Balance.guardianHealth(true, 0, players);
    return {
      kind: 'dynamo',
      x,
      y,
      hp: maxHp,
      maxHp,
      heavy: true,
      speed: 3.25,
      gait: 0,
      phase: 0,
      headingX: 0,
      headingY: 1,
      hit: 0,
      wet: 0,
      attack: null,
      cooldown: 1.05,
      stage: 1,
      gate,
      plate: plates[0],
      primed: false,
      returnReady: true,
      cycle: 0,
      beat: 0,
      sequence: null,
      echo: null,
    };
  }
  function lane(e, p, maxLength = 12, width = 0.63, overshoot = 1.65) {
    const dx = p.x - e.x,
      dy = p.y - e.y,
      d = Math.hypot(dx, dy);
    if (d < 0.01) return null;
    const ux = dx / d,
      uy = dy / d;
    const roomX = ux > 0 ? (17.8 - e.x) / ux : ux < 0 ? (0.2 - e.x) / ux : Infinity;
    const roomY = uy > 0 ? (12.8 - e.y) / uy : uy < 0 ? (0.2 - e.y) / uy : Infinity;
    return {
      shape: 'lane',
      x: e.x,
      y: e.y,
      ux,
      uy,
      length: Math.min(maxLength, d + overshoot, roomX, roomY),
      width,
    };
  }
  function advanceDash(e, z, step, players, hurt, damage) {
    const old = e.dashDistance;
    e.dashDistance = Math.min(z.length, old + step);
    e.x = z.x + z.ux * e.dashDistance;
    e.y = z.y + z.uy * e.dashDistance;
    for (const target of players) {
      const bit = 1 << target.index;
      if (!target.hp || e.dashHits & bit) continue;
      const along = clamp((target.x - z.x) * z.ux + (target.y - z.y) * z.uy, old, e.dashDistance);
      if (Math.hypot(target.x - z.x - z.ux * along, target.y - z.y - z.uy * along) <= z.width) {
        e.dashHits |= bit;
        hurt(target, damage);
      }
    }
  }
  function makeRoller(x, y, players) {
    const maxHp = Balance.guardianHealth(false, 0, players);
    return {
      kind: 'roller',
      x,
      y,
      hp: maxHp,
      maxHp,
      heavy: true,
      speed: 2.45,
      gait: 0,
      phase: 0,
      headingX: 0,
      headingY: 1,
      hit: 0,
      wet: 0,
      attack: null,
      cooldown: 0.65,
      followup: false,
    };
  }
  function lineUp(e, p, again = false) {
    const roller = e.kind === 'roller';
    const z = roller ? lane(e, ahead(p, 1.9), 16, 0.94, 2.7) : lane(e, ahead(p, 2.5));
    if (!z || z.length < 1) return false;
    e.headingX = z.ux;
    e.headingY = z.uy;
    e.attack = action('windup', roller ? (again ? 0.85 : 1.08) : 0.82, z);
    return true;
  }
  function ram(e, p, dt, players, hurt) {
    const a = e.attack;
    const roller = e.kind === 'roller';
    if (!a) {
      e.cooldown -= dt;
      if (e.cooldown > 0 || Math.hypot(p.x - e.x, p.y - e.y) > (roller ? 15 : 9)) return false;
      e.followup = roller && e.hp <= e.maxHp / 2;
      return lineUp(e, p);
    }
    const z = a.zone;
    a.left -= dt;
    if (a.phase === 'windup' && a.left <= 0) {
      e.attack = action('dash', z.length / 12.5, z);
      e.dashDistance = 0;
      e.dashHits = 0;
    } else if (a.phase === 'dash') {
      advanceDash(e, z, dt * 12.5 * (e.wet > 0 ? 0.56 : 1), players, hurt, 2);
      if (e.dashDistance >= z.length) {
        if (e.followup) {
          e.followup = false;
          const live = players.find((player) => player.hp > 0);
          if (live && lineUp(e, p.hp > 0 ? p : live, true)) return true;
        }
        e.attack = action('recover', roller ? 1.6 : 0.8, null);
      }
    } else if (a.phase === 'recover' && a.left <= 0) {
      e.attack = null;
      e.cooldown = roller ? 1.15 : 1.9;
    }
    return true;
  }
  const sequences = [
    [
      ['lane', 'pulse'],
      ['clamp', 'ring'],
    ],
    [
      ['cross', 'lane', 'pulse'],
      ['clamp', 'ring', 'cross'],
    ],
    [
      ['cross', 'lane', 'pulse', 'ring'],
      ['clamp', 'ring', 'cross', 'pulse'],
    ],
  ];

  function charge(e, p) {
    const shape = e.sequence[e.beat];
    let zone;
    if (shape === 'lane') {
      zone = lane(e, ahead(p, 2.9), 20, 1.12, 3.5);
      if (zone && zone.length < 0.5) zone = null;
    } else if (shape === 'ring') zone = { shape, x: e.x, y: e.y, inner: 1.95, outer: 8.15 };
    else if (shape === 'cross') zone = { shape, ...ahead(p, 1.9), length: 7.2, width: 0.88 };
    else if (shape === 'clamp')
      zone = {
        shape,
        ...ahead(p, 2),
        acrossX: Math.abs(p.x - e.x) < Math.abs(p.y - e.y),
        gap: 0.98,
        edge: 3.45,
        length: 7.2,
      };
    if (!zone) zone = { shape: 'pulse', x: e.x, y: e.y, outer: 3.15 };
    const warning = { lane: 1.0, pulse: 1.18, cross: 1.14, ring: 1.3, clamp: 1.2 }[zone.shape];
    e.headingX = zone.shape === 'lane' ? zone.ux : p.x - e.x;
    e.headingY = zone.shape === 'lane' ? zone.uy : p.y - e.y;
    e.attack = action('windup', warning - (e.stage - 1) * 0.085, zone);
  }
  function chargeAtLivingPlayer(e, players) {
    const living = players.filter((p) => p.hp > 0);
    if (living.length) charge(e, living[(e.cycle + e.beat) % living.length]);
  }
  function tryReturn(e, players) {
    if (!e.primed || !e.returnReady) return false;
    let bait = null;
    for (const p of players)
      if (
        p.hp > 0 &&
        (!bait ||
          Math.hypot(p.x - e.plate.x, p.y - e.plate.y) <
            Math.hypot(bait.x - e.plate.x, bait.y - e.plate.y))
      )
        bait = p;
    if (!bait) return false;
    e.attack = action('tracking', 1.45, { shape: 'bolt', x: bait.x, y: bait.y, outer: 2.2 });
    e.attack.target = bait.index;
    e.attack.aligned = onPlate(e, bait);
    e.returnReady = false;
    return true;
  }
  function cellFloor(e) {
    return (3 - e.stage) * (e.maxHp / 3);
  }
  function discharge(a, players, hurt) {
    const z = a.zone;
    for (const p of players) {
      const bit = 1 << p.index;
      if (!p.hp || a.hitMask & bit) continue;
      const dx = Math.abs(p.x - z.x),
        dy = Math.abs(p.y - z.y);
      const radius = dx * dx + dy * dy;
      const span = z.acrossX ? dx : dy;
      const inside =
        z.shape === 'cross'
          ? Math.min(dx, dy) <= z.width && Math.max(dx, dy) <= z.length
          : z.shape === 'clamp'
            ? span >= z.gap && span <= z.edge && (z.acrossX ? dy : dx) <= z.length
            : radius <= z.outer * z.outer && (z.shape !== 'ring' || radius >= z.inner * z.inner);
      if (inside) {
        a.hitMask |= bit;
        hurt(p, 2);
      }
    }
  }
  function nextBeat(e, players) {
    if (tryReturn(e, players)) return;
    e.returnReady = true;
    e.beat++;
    if (e.beat < e.sequence.length) chargeAtLivingPlayer(e, players);
    else {
      e.attack = action('rest', 0.55, null);
      e.cycle++;
    }
  }
  function dynamo(e, p, dt, players, hurt) {
    e.shieldHit = Math.max(0, (e.shieldHit || 0) - dt);
    if (e.echo) {
      e.echo.left -= dt;
      if (e.echo.left <= 0) e.echo = null;
      else discharge(e.echo, players, hurt);
    }
    const a = e.attack;
    if (!a) {
      e.cooldown -= dt;
      if (e.cooldown > 0) return false;
      if (tryReturn(e, players)) return true;
      e.sequence = sequences[e.stage - 1][e.cycle % 2];
      e.beat = 0;
      if (e.cycle === 0) charge(e, p);
      else chargeAtLivingPlayer(e, players);
      return true;
    }
    a.left -= dt;
    if (a.phase === 'tracking') {
      const target =
        players.find((p) => p.index === a.target && p.hp > 0) || players.find((p) => p.hp > 0);
      if (!target) return true;
      a.target = target.index;
      a.aligned = onPlate(e, target);
      a.zone.x = target.x;
      a.zone.y = target.y;
      e.headingX = target.x - e.x;
      e.headingY = target.y - e.y;
      if (a.left <= 0) e.attack = action('windup', 1.1 - 0.07 * (e.stage - 1), a.zone);
      return true;
    }
    if (a.phase === 'recover' && e.hp <= cellFloor(e) && e.stage < 3) {
      e.stage++;
      e.plate = plates[e.stage - 1];
      e.attack = null;
      e.cooldown = 1.15;
      e.returnReady = true;
      return true;
    }
    if (a.phase === 'dash') {
      advanceDash(e, a.zone, dt * (14 + e.stage) * (e.wet > 0 ? 0.76 : 1), players, hurt, 3);
      if (e.dashDistance >= a.zone.length) nextBeat(e, players);
      return true;
    }
    if (a.left > 0) {
      if (a.phase === 'impact') discharge(a, players, hurt);
      return true;
    }
    if (a.phase === 'windup') {
      if (a.zone.shape === 'lane') {
        e.dashDistance = e.dashHits = 0;
        e.attack = action('dash', a.zone.length / (14 + e.stage), a.zone);
      } else {
        e.attack = action('impact', 0.26, a.zone);
        e.attack.hitMask = 0;
        discharge(e.attack, players, hurt);
      }
    } else if (a.phase === 'impact') {
      if (a.zone.shape === 'bolt') {
        if (onPlate(e, a.zone)) {
          e.hp = Math.max(cellFloor(e), e.hp - Math.round(e.maxHp * 0.13));
          e.primed = false;
          e.echo = null;
          e.attack = action('recover', 4.25 - 0.25 * e.stage, null);
          e.returnReady = true;
        } else {
          e.attack = action('rest', 0.55, null);
        }
        e.cycle++;
        return true;
      }
      if (a.zone.shape === 'cross' && e.stage >= 2) {
        e.echo = action('echo', e.stage === 3 ? 2.2 : 1.65, a.zone);
        e.echo.hitMask = a.hitMask;
      }
      nextBeat(e, players);
    } else {
      e.attack = null;
      e.cooldown = 1.05 - e.stage * 0.12;
    }
    return true;
  }
  function strike(e, damage, electric, weaponBonus = 1) {
    if (e.kind === 'roller')
      return e.attack?.phase === 'recover'
        ? Math.ceil(damage * 1.6) * weaponBonus
        : Math.max(1, Math.round(damage * 0.5)) * weaponBonus;
    if (e.kind === 'dynamo')
      return e.attack?.phase === 'recover'
        ? Math.min(
            e.hp - cellFloor(e),
            Math.ceil(damage * (electric && e.wet > 0 ? 2.1 : 1.65)) * weaponBonus,
          )
        : 0;
    return damage * weaponBonus;
  }
  return {
    makeBoss,
    makeRoller,
    ram,
    dynamo,
    strike,
    ahead,
    onPlate,
    plateRadius,
    lane,
    advanceDash,
  };
})();
