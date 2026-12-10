'use strict';
const Guardians = (() => {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const pairs = [
    [
      ['Lastro', 'Desvie da investida e acerte o flanco quando ele parar.'],
      ['Dínamo', 'Use espuma na placa, atraia o raio para ela e atire no núcleo exposto.'],
    ],
    [
      ['Chaleirinho', 'Salto de pressão', 'leap', 'Assobio triplo', 'fan'],
      ['Touro da Caldeira', 'Purga dupla', 'terrain', 'Arrancada a vapor', 'rush'],
    ],
    [
      ['Boia-Viva', 'Onda da cauda', 'ripple', 'Mergulho de proa', 'leap'],
      ['Rei da Comporta', 'Queda da âncora', 'slam', 'Maré alta', 'terrain'],
    ],
    [
      ['Caracol de Vidro', 'Trilha de pólen', 'trail', 'Espirro de sementes', 'bloom'],
      ['Orquídea Trina', 'Floração tóxica', 'terrain', 'Três corolas', 'fan'],
    ],
    [
      ['Mordente', 'Bote de torno', 'rush', 'Mordida hidráulica', 'jaws'],
      ['Atlas Hidráulico', 'Prensa gêmea', 'terrain', 'Punho de chumbo', 'slam'],
    ],
    [
      ['Patim', 'Rasante no gelo', 'rush', 'Trilha congelada', 'terrain'],
      ['Mamute Boreal', 'Carga glacial', 'rush', 'Degelo súbito', 'terrain'],
    ],
    [
      ['Brasa-Miúda', 'Rastro de brasas', 'trail', 'Salto de fornalha', 'leap'],
      ['Cadinho', 'Sangria do forno', 'terrain', 'Marola de escória', 'ripple'],
    ],
    [
      ['Broca-Violeta', 'Túnel de estilhaços', 'burrow', 'Coroa de pontas', 'bloom'],
      ['Cervo de Ametista', 'Galhada sísmica', 'slam', 'Veios em erupção', 'terrain'],
    ],
    [
      ['Coruja de Órbita', 'Varredura noturna', 'sweep', 'Pulso lunar', 'ripple'],
      ['Astrolábia', 'Meridianos gêmeos', 'twinSweep', 'Chuva de cometas', 'trail'],
    ],
    [
      ['Vésper', 'Pulso crescente', 'ripple', 'Voo rasante', 'leap'],
      ['Esfinge do Eclipse', 'Queda da lua', 'slam', 'Conjunção', 'terrain', 'Coroa solar', 'fan'],
    ],
  ];
  const hints = {
    valve: 'Cubra a válvula marcada com espuma.',
    anchor: 'Atraia a queda da âncora até a boia e saia do círculo.',
    roots: 'Cubra as duas raízes marcadas com espuma.',
    press: 'Fique no centro da marca quando as prensas fecharem.',
    ice: 'Alinhe a investida com a fissura e desvie.',
    furnace: 'Cubra o casco com espuma enquanto o forno estiver quente.',
    gems: 'Atraia a galhada até cada um dos dois veios.',
    lenses: 'Permaneça em cada lente até acendê-la.',
    seal: 'Permaneça no selo até completar o círculo.',
    moon: 'Atraia a queda da lua até o selo.',
    shadow: 'Cubra o selo lunar com espuma.',
  };
  const mechanisms = [
    '',
    'valve',
    'anchor',
    'roots',
    'press',
    'ice',
    'furnace',
    'gems',
    'lenses',
    'seal',
  ];
  const evasions = {
    leap: 'Saia do círculo de pouso.',
    rush: 'Atravesse a faixa de lado.',
    trail: 'Cruze depois do último impacto.',
    ripple: 'Abra distância do anel em expansão.',
    fan: 'Passe entre os três feixes.',
    bloom: 'Use os espaços entre os círculos.',
    jaws: 'Passe pela abertura central.',
    burrow: 'Saia da marca antes que ele emerja.',
    sweep: 'Contorne a base do feixe.',
    terrain: 'Cruze a faixa de gelo pelo lado curto.',
  };
  const pads = [
    [4.3, 4.4],
    [13.6, 8.8],
    [12.9, 3.7],
    [5.1, 9.7],
  ];
  function title(sector, major) {
    return pairs[sector][Number(major)][0];
  }
  function briefing(sector, major) {
    const row = pairs[sector][Number(major)];
    if (!sector) return row[1];
    return major ? hints[mechanisms[sector]] : evasions[row[2]] + ' Ataque durante a recuperação.';
  }
  function place(e) {
    e.mechanism = e.sector === 9 ? ['seal', 'moon', 'shadow'][e.breaks % 3] : mechanisms[e.sector];
    const count = ['roots', 'gems', 'lenses'].includes(e.mechanism) ? 2 : 1;
    e.pads = Array.from({ length: count }, (_, i) => {
      const [x, y] = pads[(e.breaks + e.sector + i) % pads.length];
      return { x, y, done: false, charge: 0 };
    });
  }
  function make(sector, major, x, y, players) {
    const maxHp = Balance.guardianHealth(major, sector, players);
    const e = {
      kind: major ? 'guardian' : 'sentinel',
      sector,
      major,
      name: title(sector, major),
      x,
      y,
      hp: maxHp,
      maxHp,
      heavy: true,
      speed: (major ? 2.18 : 2.45) + sector * 0.055,
      gait: 0,
      phase: 0,
      headingX: 0,
      headingY: 1,
      hit: 0,
      wet: 0,
      cooldown: 1.15,
      attack: null,
      turn: 0,
      breaks: 0,
      age: 0,
      pads: [],
      shieldHit: 0,
    };
    if (major) place(e);
    return e;
  }
  function action(phase, duration, move = {}) {
    return { ...move, phase, duration, left: duration };
  }
  function windup(e, game, p) {
    const row = pairs[e.sector][Number(e.major)];
    const slot = 1 + 2 * (e.turn % ((row.length - 1) / 2));
    const type = row[slot + 1],
      target = Encounters.ahead(p, type === 'rush' ? 1.25 : 0.4);
    const origin = { x: e.x, y: e.y },
      a = Math.atan2(target.y - e.y, target.x - e.x);
    const warn = (e.major ? 1.4 : 1.17) - e.sector * 0.025 - (e.hp < e.maxHp * 0.5 ? 0.09 : 0);
    const size = e.major ? 2.15 : 1.48,
      first = game.traps.length;
    let route = null;
    function field(shape, x, y, props = {}) {
      const f = {
        shape,
        kind: e.sector,
        x,
        y,
        angle: 0,
        age: 0,
        hit: 0,
        warning: warn,
        duration: 0.43,
        damage: e.major ? 2 : 1,
        strike: true,
        ...props,
      };
      game.traps.push(f);
      return f;
    }
    if (type === 'terrain' || type === 'jaws') {
      const point = e.mechanism === 'press' && type === 'terrain' ? e.pads[0] : target;
      Hazards.pattern(type === 'jaws' ? 4 : e.sector, game, point);
      game.trapTurn++;
    } else if (type === 'rush') {
      route = Encounters.lane(e, target, 22, e.major ? 0.94 : 0.72, 3.7);
      if (route)
        field('box', e.x + (route.ux * route.length) / 2, e.y + (route.uy * route.length) / 2, {
          angle: a,
          w: route.length,
          h: route.width * 2,
          previewOnly: true,
          duration: route.length / 12,
        });
      else field('disc', e.x, e.y, { r: size });
    } else if (type === 'fan' || type === 'sweep' || type === 'twinSweep') {
      const angles =
        type === 'fan'
          ? [-0.52, 0, 0.52]
          : type === 'twinSweep'
            ? [-0.65, Math.PI - 0.65]
            : [-0.65];
      for (const offset of angles)
        field('beam', e.x, e.y, {
          angle: a + offset,
          w: type === 'fan' ? 8.7 : 7.9,
          h: 0.81,
          spin: type === 'fan' ? 0 : 1.15,
          duration: type === 'fan' ? 0.6 : 2.15,
        });
    } else if (type === 'trail') {
      for (let i = 1; i <= 5; i++)
        field('disc', e.x + ((target.x - e.x) * i) / 5, e.y + ((target.y - e.y) * i) / 5, {
          r: 1.06 + i * 0.1,
          age: -(i - 1) * 0.22,
        });
    } else if (type === 'ripple') {
      field('ring', e.x, e.y, { r: 1.12, thick: 0.82, shrink: -2.7, duration: 2.1 });
    } else if (type === 'bloom') {
      for (let i = 0; i < 5; i++) {
        const theta = (i * 2 * Math.PI) / 5 + e.turn;
        field('disc', target.x + Math.cos(theta) * 2.25, target.y + Math.sin(theta) * 2.25, {
          r: 1.15,
          age: -i * 0.12,
        });
      }
    } else field('disc', target.x, target.y, { r: size, duration: 0.56 });
    const fields = game.traps.slice(first);
    const warning = Math.min(...fields.map((f) => f.warning - f.age));
    const active = Math.max(...fields.map((f) => f.warning - f.age + f.duration)) - warning;
    e.attack = action('windup', warning, { type, label: row[slot], origin, target, route, active });
    e.headingX = Math.cos(a);
    e.headingY = Math.sin(a);
    e.turn++;
  }
  function expose(e, g) {
    e.hp = Math.max(1, e.hp - Math.ceil(e.maxHp * 0.12));
    e.breaks++;
    e.attack = action('recover', 4.2 - e.sector * 0.045);
    g.traps.length = 0;
  }
  function mark(e, g, pad) {
    e.marked = (e.marked || 0) + 1;
    pad.done = true;
    pad.charge = 1;
    if (e.pads.every((s) => s.done)) expose(e, g);
  }
  function counter(e, g, dt) {
    const a = e.attack;
    if (!e.major || a?.phase === 'recover') return;
    const mode = e.mechanism;
    if (mode === 'furnace') {
      if (a?.phase === 'impact' && e.wet > 0) expose(e, g);
      return;
    }
    const pad = e.pads.find((s) => !s.done);
    if (!pad) return;
    if (['valve', 'roots', 'shadow'].includes(mode)) {
      for (const s of e.pads)
        if (!s.done && g.pools.some((f) => f.life > 0 && distance(f, s) <= f.r)) {
          mark(e, g, s);
        }
    } else if (mode === 'lenses' || mode === 'seal') {
      const occupied = g.players.some((p) => p.hp > 0 && distance(p, pad) <= 1.05);
      pad.charge = clamp(
        pad.charge + (occupied ? dt : -dt * 1.5) / (mode === 'seal' ? 1.15 : 0.85),
        0,
        1,
      );
      if (pad.charge >= 1) mark(e, g, pad);
    } else if (a?.phase === 'impact') {
      if (
        ['anchor', 'moon', 'gems'].includes(mode) &&
        a.type === 'slam' &&
        distance(a.target, pad) <= 1.62
      )
        mark(e, g, pad);
      if (
        mode === 'press' &&
        a.type === 'terrain' &&
        a.duration - a.left >= 0.69 &&
        g.players.some((p) => p.hp > 0 && distance(p, pad) <= 0.78)
      )
        mark(e, g, pad);
      if (mode === 'ice' && a.type === 'rush' && distance(e, pad) <= 1.25) mark(e, g, pad);
    }
  }
  function step(e, p, dt, g, hurt) {
    e.age += dt;
    e.shieldHit = Math.max(0, e.shieldHit - dt);
    let a = e.attack;
    if (a) {
      a.left -= dt;
      if (a.phase === 'windup' && (a.type === 'leap' || a.type === 'burrow')) {
        const u = clamp((1 - a.left / a.duration - 0.36) / 0.64, 0, 1),
          v = u * u * (3 - 2 * u);
        e.x = a.origin.x + (a.target.x - a.origin.x) * v;
        e.y = a.origin.y + (a.target.y - a.origin.y) * v;
      }
      if (a.phase === 'impact' && a.route) {
        Encounters.advanceDash(e, a.route, dt * 12, g.players, hurt, e.major ? 2 : 1);
      }
      counter(e, g, dt);
      if (e.attack !== a) return true;
      if (a.left <= 0 || (a.phase === 'recover' && e.major && e.hp <= shieldFloor(e))) {
        if (a.phase === 'windup') {
          e.dashDistance = e.dashHits = 0;
          e.attack = action('impact', a.active, {
            type: a.type,
            label: a.label,
            route: a.route,
            target: a.target,
          });
          counter(e, g, 0);
        } else if (a.phase === 'impact' && !e.major) e.attack = action('recover', 1.65);
        else {
          if (a.phase === 'recover' && e.major) place(e);
          e.attack = null;
          e.cooldown = e.major ? 1.1 : 0.96;
        }
      }
      return true;
    }
    counter(e, g, dt);
    if (e.attack) return true;
    e.cooldown -= dt;
    if (e.cooldown > 0) return false;
    const living = g.players.filter((p) => p.hp > 0);
    const target = living[e.turn % living.length] || p;
    windup(e, g, target);
    return true;
  }
  function status(e) {
    const a = e.attack;
    if (a?.phase === 'recover')
      return [e.major ? 'Núcleo exposto' : 'Recuperando o fôlego', 'Atire agora!'];
    let hint = e.major ? hints[e.mechanism] : evasions[a?.type] || briefing(e.sector, false);
    if (e.major && e.pads.length > 1) hint += ' ' + e.pads.filter((p) => p.done).length + '/2';
    const label =
      e.mechanism === 'furnace' && a?.phase === 'impact'
        ? 'Casco quente'
        : a
          ? (a.phase === 'windup' ? 'Preparando · ' : '') + a.label
          : 'Aproximando';
    return [label, hint];
  }
  function shieldFloor(e) {
    const phases = e.sector === 9 ? 3 : 2;
    return Math.max(0, Math.ceil((e.maxHp * (phases - e.breaks)) / phases));
  }
  function strike(e, damage, weaponBonus = 1) {
    if (e.attack?.phase === 'recover') {
      const floor = e.major ? shieldFloor(e) : 0;
      return Math.max(
        0,
        Math.min(e.hp - floor, Math.ceil(damage * (e.major ? 1.9 : 1.55)) * weaponBonus),
      );
    }
    return e.major ? 0 : Math.max(1, Math.round(damage * 0.65)) * weaponBonus;
  }
  return { title, briefing, make, step, status, strike };
})();
