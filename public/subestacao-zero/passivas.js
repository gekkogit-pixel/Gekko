'use strict';

const Passives = (() => {
  // A player owns two independent slots during one run. The level follows the
  // wave rather than the number of purchases in the weapon workshop.
  const catalog = {
    ima: {
      name: 'Magnetismo', final: 'Superímã', color: '#ffac86',
      notes: ['Atrai ouro, itens e corações úteis a até 3 casas.', 'Atrai recompensas a até 4,5 casas.',
        'Atrai recompensas mais rápido a até 6 casas.'],
    },
    escudo: {
      name: 'Escudo energético', final: 'Escudo de retorno', color: '#86deff',
      notes: ['Bloqueia um golpe. Recarga de 16 s.', 'Bloqueia um golpe a cada 12 s.',
        'Bloqueia a cada 9 s e revida com um pulso de 2 de dano.'],
    },
    vampiro: {
      name: 'Vampirismo', final: 'Coração noturno', color: '#ffa5c1',
      notes: ['5% de chance de curar 0,5 de vida por abate. Recarga de 5 s.',
        '7% de chance de curar 0,75 de vida por abate. Recarga de 5 s.',
        '10% de chance de recuperar 1 de vida por eliminação. Até uma cura a cada 5 s.'],
    },
    reacao: {
      name: 'Reação em cadeia', final: 'Supernova', color: '#ffb679',
      notes: ['15% de chance de explodir um infectado abatido e ferir os vizinhos.',
        '22% de chance de explodir. Atinge até quatro vizinhos.',
        '30% de chance de explodir. Pode detonar mais uma vez em cadeia.'],
    },
    aura: {
      name: 'Aura gravitacional', final: 'Singularidade', color: '#d6aeff',
      notes: ['Reduz a velocidade de inimigos próximos em até 16%.',
        'Desacelera em até 24% num raio de 2,5 casas.',
        'Desacelera em até 35% num raio de 3 casas. Chefes resistem.'],
    },
    sorte: {
      name: 'Sorte', final: 'Trevo dourado', color: '#a4f892',
      notes: ['Se um abate não der nada, 12% de chance de sortear o saque outra vez.',
        '24% de chance de repetir um sorteio vazio.',
        '40% de chance de repetir um sorteio vazio. As moedas extras valem o dobro.'],
    },
    clone: {
      name: 'Clone holográfico', final: 'Gêmeos de luz', color: '#83ffef',
      notes: ['Uma cópia acompanha seus tiros com 20% do dano direto.',
        'Seu clone dispara com 32% do dano direto.',
        'Dois clones disparam com 22% do dano direto cada.'],
    },
  };
  const keys = Object.keys(catalog);
  const shieldTime = [0, 16, 12, 9];
  const auraRadius = [0, 2.1, 2.5, 3];
  const cloneX = 1.44, cloneY = .96;
  const levelAt = (slot, wave) => {
    if (slot === 2) return Math.max(0,Math.min(3,wave-7));
    const age = wave - (4 + slot * 2);
    return age < 0 ? 0 : age < 2 ? 1 : age < 3 ? 2 : 3;
  };
  function draw(p, rand = Math.random) {
    const deck = keys.filter(id => !p.slots.includes(id));
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck.slice(0, 6);
  }
  function reset(game, now) {
    game.echoes = [];
    game.pulses = [];
    for (const p of game.players) {
      p.traits ??= {};
      p.barrier ??= 0;
      p.drain ??= 0;
      for (let i = 0; i < p.slots.length; i++) {
        const id = p.slots[i], level = levelAt(i, game.wave);
        if (p.traits[id] !== level) {
          (p.unlocked ??= {})[id] = now;
          if (id === 'escudo') p.barrier = 0;
        }
        p.traits[id] = level;
      }
    }
  }
  function attract(drop, players, dt) {
    let owner, closest = Infinity;
    for (const p of players) {
      const n = p.traits.ima;
      if (!p.hp || !n || (drop.kind === 'heart' && p.hp >= p.maxHp)) continue;
      const d = Math.hypot(p.x - drop.x, p.y - drop.y);
      if (d < closest && d <= 1.5 + n * 1.5) {
        owner = p;
        closest = d;
      }
    }
    if (!owner || closest < .01) return;
    const speed = owner.traits.ima === 3 ? 14 : 9;
    const step = Math.min(1, dt * speed / closest);
    drop.x += (owner.x - drop.x) * step;
    drop.y += (owner.y - drop.y) * step;
  }
  function roll(p, limit, rand = Math.random) {
    let value = rand();
    const n = p?.traits.sorte;
    const retry = value >= limit && !!n && rand() < [0,.12,.24,.4][n];
    if (retry) value = rand();
    return { value, lucky: retry && value < limit, doubleGold: retry && n === 3 };
  }
  function slow(e, players) {
    if (e.major || e.sector || e.kind === 'dynamo' || e.kind === 'roller') return 1;
    let strongest = 0;
    for (const p of players) {
      const n = p.traits.aura;
      if (!p.hp || !n || n <= strongest) continue;
      const x = p.x - e.x, y = p.y - e.y;
      if (x*x + y*y <= auraRadius[n] ** 2) strongest = n;
    }
    if (!strongest) return 1;
    const resistance = e.heavy || e.kind === 'ram' || e.kind === 'rare' ? .5 : 1;
    return 1 - [0,.16,.24,.35][strongest] * resistance;
  }
  function pulse(game, owner, at, radius, damage, depth, limit) {
    game.pulses.push({ owner, x: at.x, y: at.y, radius, damage, depth, limit, wait: .1 });
  }
  function block(game, p, burst) {
    const n = p.traits.escudo;
    if (!p.hp || !n || p.barrier > 0 || p.safe > 0) return false;
    p.barrier = shieldTime[n];
    p.safe = .85;
    if (n === 3) pulse(game, p, p, 2, 2, 1, 4);
    burst(p.x, p.y, 'perk-escudo', p);
    return true;
  }
  function killed(game, enemy, heal, burst, rand = Math.random) {
    const p = enemy.defeatedBy;
    if (!p?.hp) return;
    const v = p.traits.vampiro, r = p.traits.reacao;
    const recipient = p.pact && game.players.find(other => other.hp && other.barrier > 0);
    if (v && (p.hp < p.maxHp || recipient) && p.drain <= 0 && rand() < [0,.05,.07,.1][v]) {
      p.drain = 5;
      const hp = p.hp + .25 * (v + 1);
      if (recipient && hp > p.maxHp) recipient.barrier = Math.max(0,recipient.barrier - 5*(hp-p.maxHp));
      heal(p, hp);
      burst(p.x, p.y, 'perk-vampiro', p);
    }
    if (!r || enemy === game.boss || enemy === game.mini) return;
    const depth = enemy.reactionDepth || 0;
    if (depth === 0 ? rand() < [0,.15,.22,.3][r] : depth === 1 && r === 3) {
      const damage = depth ? 1.5 : [0,1.8,2.4,3][r];
      pulse(game, p, enemy, 1.25 + .25 * r, damage, depth + 1, depth ? 2 : 4);
      burst(enemy.x, enemy.y, 'perk-reacao', p);
    }
  }
  function echo(game, p, target, point) {
    const n = p.traits.clone;
    if (!n) return;
    const damage = Balance.directDamage(p, target?.wet > 0) * [0,.2,.32,.22][n];
    for (let i = 0; i < (n === 3 ? 2 : 1); i++) {
      const side = i ? 1 : -1;
      game.echoes.push({ owner:p, target, x:p.x + side * cloneX, y:p.y + cloneY,
        tx:point.x, ty:point.y, damage, age:0, duration:.14 + i * .04 });
    }
  }
  function step(game, dt, hit) {
    for (const p of game.players) {
      if (!p.hp) continue;
      p.barrier = Math.max(0, p.barrier - dt);
      p.drain = Math.max(0, p.drain - dt);
    }
    for (let i = game.echoes.length - 1; i >= 0; i--) {
      const s = game.echoes[i];
      if (s.target?.hp > 0) { s.tx = s.target.x; s.ty = s.target.y; }
      if ((s.age += dt) < s.duration) continue;
      game.echoes.splice(i, 1);
      if (s.target?.hp > 0 && game.enemies.includes(s.target))
        hit(s.target, s, s.damage, false, s.owner, 0, 'echo');
      if (s.owner.ricochet && s.target && !s.bounced) {
        const other = game.enemies.find(e => e !== s.target && e.hp > 0 && Math.hypot(e.x-s.tx,e.y-s.ty) < 2.6);
        if (other) game.echoes.push({ ...s, x:s.tx,y:s.ty,tx:other.x,ty:other.y,
          target:other,age:0,damage:s.damage*.65,bounced:true });
      }
    }
    for (let i = game.pulses.length - 1; i >= 0; i--) {
      const s = game.pulses[i];
      if ((s.wait -= dt) > 0) continue;
      game.pulses.splice(i, 1);
      let remaining = s.limit;
      for (const e of game.enemies) {
        if (e.hp <= 0 || Math.hypot(e.x - s.x, e.y - s.y) > s.radius) continue;
        if (!hit(e, s, s.damage, false, s.owner, 0, 'pulse')) continue;
        if (e.hp === 0) e.reactionDepth = s.depth;
        if (!--remaining) break;
      }
    }
  }
  return { catalog, keys, levelAt, shieldTime, auraRadius, cloneX, cloneY, draw, reset, attract, roll, slow,
    block, killed, echo, step };
})();
