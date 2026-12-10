'use strict';

const Balance = (() => {
  const difficulties = {
    facil: {
      name: 'Fácil',
      horde: 1,
      health: 1,
      speed: 1,
      spawnInterval: 1,
      trapInterval: 1,
      bossHealth: 1,
      bossGold: 1,
      flankFrom: null,
    },
    medio: {
      name: 'Médio',
      horde: 1.12,
      health: 1.2,
      speed: 1.05,
      spawnInterval: 0.94,
      trapInterval: 0.92,
      bossHealth: 1.18,
      bossGold: 1.25,
      flankFrom: null,
    },
    dificil: {
      name: 'Difícil',
      horde: 1.22,
      health: 1.45,
      speed: 1.1,
      spawnInterval: 0.88,
      trapInterval: 0.84,
      bossHealth: 1.38,
      bossGold: 1.5,
      flankFrom: 2,
    },
    hell: {
      name: 'Hell',
      horde: 1.33,
      health: 1.8,
      speed: 1.15,
      spawnInterval: 0.82,
      trapInterval: 0.76,
      bossHealth: 1.65,
      bossGold: 2,
      flankFrom: 1,
    },
  };
  // Each value is the total bonus at that level. Prices buy the next level.
  function track(name, unit, values, prices) {
    return { name, unit, values, prices, cap: prices.length };
  }
  const upgrades = {
    attack: track(
      'Cadência',
      '% de cadência',
      [0, 5, 9, 12, 15, 17, 18],
      [18, 42, 80, 135, 210, 290],
    ),
    move: track('Passada', '% de movimento', [0, 4, 7, 9, 11, 12], [22, 54, 97, 162, 245]),
    life: track('Integridade', ' de vida máxima', [0, 1, 1.5, 2], [35, 105, 235]),
    damage: track('Dano', '% de dano da arma', [0, 4, 8, 11, 13, 15], [26, 62, 115, 185, 275]),
    defense: track('Defesa', '% de redução de dano', [0, 4, 7, 10, 12], [28, 74, 136, 212]),
  };
  function bonus(key, levels) {
    return upgrades[key].values[levels[key] ?? 0];
  }
  function stats(levels) {
    return {
      attackBonus: 1 + bonus('attack', levels) / 100,
      moveBonus: 1 + bonus('move', levels) / 100,
      maxIntegrity: 5 + bonus('life', levels),
      damageBonus: 1 + bonus('damage', levels) / 100,
      incomingDamage: (100 - bonus('defense', levels)) / 100,
    };
  }
  // There are nine choices in one sector. These are cumulative weapon bonuses, reset each run.
  const power = [0, 1, 1.75, 2.25, 2.65, 3, 3.25, 3.5, 3.75];
  const emitterIntervals = [1, 0.88, 0.76];
  const jumpLimit = 5.4;
  const roundHp = (value) => Math.round(value * 100) / 100;
  const format = (value) => String(roundHp(value)).replace('.', ',');
  const goldChance = (duo) => (duo ? 0.19 : 0.35);
  function combatRules(mode, duo) {
    if (!duo) return mode;
    return {
      ...mode,
      health: mode.health * 1.18,
      spawnInterval: mode.spawnInterval * 0.86,
      flankFrom: Math.min(mode.flankFrom ?? 2, 2),
    };
  }
  function guardianHealth(major, sector, players) {
    return Math.round((major ? 192 : 78) * (1 + sector * 0.057) * (players === 2 ? 2.3 : 1));
  }
  const playerSpeed = 2.85 * Math.SQRT2;
  const chain = { dryHops: 2, wetHops: 5, dryDamage: 2, wetDamage: 3 };
  function directDamage(player, wet) {
    return (
      player.weapon.damage +
      (player.weapon.kind === 'pistol'
        ? power[player.pistolPower]
        : power[player.power] + Number(wet))
    );
  }
  const shotInterval = (player, rate) => (player.weapon.interval * player.intervalScale) / rate;
  const waves = [
    {
      count: 10,
      pack: 2,
      interval: 2.1,
      speed: 1.42,
      hp: 1,
      heavyHp: 0,
      splitEvery: 0,
      quickEvery: 0,
    },
    {
      count: 16,
      pack: 3,
      interval: 1.9,
      speed: 1.68,
      hp: 2,
      heavyHp: 0,
      splitEvery: 0,
      quickEvery: 0,
    },
    {
      count: 24,
      pack: 4,
      interval: 1.78,
      speed: 1.9,
      hp: 2,
      heavyHp: 0,
      splitEvery: 3,
      quickEvery: 5,
    },
    {
      count: 30,
      pack: 4,
      interval: 1.68,
      speed: 2.06,
      hp: 3,
      heavyHp: 6,
      splitEvery: 2,
      quickEvery: 4,
    },
    {
      count: 36,
      pack: 4,
      interval: 1.58,
      speed: 2.2,
      hp: 4,
      heavyHp: 7,
      splitEvery: 2,
      quickEvery: 4,
    },
    {
      count: 40,
      pack: 5,
      interval: 1.61,
      speed: 2.28,
      hp: 5,
      heavyHp: 8,
      splitEvery: 2,
      quickEvery: 4,
    },
    {
      count: 46,
      pack: 5,
      interval: 1.53,
      speed: 2.38,
      hp: 5,
      heavyHp: 10,
      splitEvery: 1,
      quickEvery: 3,
    },
    {
      count: 52,
      pack: 6,
      interval: 1.49,
      speed: 2.48,
      hp: 6,
      heavyHp: 12,
      splitEvery: 1,
      quickEvery: 3,
    },
    {
      count: 58,
      pack: 6,
      interval: 1.42,
      speed: 2.58,
      hp: 7,
      heavyHp: 14,
      splitEvery: 1,
      quickEvery: 3,
    },
    {
      count: 62,
      pack: 6,
      interval: 1.36,
      speed: 2.68,
      hp: 8,
      heavyHp: 16,
      splitEvery: 1,
      quickEvery: 3,
    },
  ];
  function waveCount(wave, sector, duo, mode = difficulties.facil) {
    return Math.ceil(wave.count * (duo ? 2.15 : 1) * (1 + sector * 0.052) * mode.horde);
  }
  function packSize(wave, duo) {
    return wave.pack * (duo ? 2 : 1);
  }
  function enemyKind(number, group, slot, count) {
    const wave = waves[number - 1];
    if (number >= 5 && slot === 1 && group % (number <= 6 ? 3 : 2) === 0) return 'ram';
    if (
      wave.heavyHp > 0 &&
      ((group % 2 === 1 && slot === 0) ||
        (number >= 7 && group % Math.max(2, 11 - number) === 0 && slot === count - 1))
    )
      return 'heavy';
    if (wave.quickEvery > 0 && (group + slot) % wave.quickEvery === 1) return 'runner';
    return 'worker';
  }
  const goldValue = (sector, heavy) => 1 + Math.floor(sector / 3) + Number(heavy === true);
  const bossGold = (sector, major, mode = difficulties.facil) =>
    Math.round(((major ? 12 : 5) + sector) * mode.bossGold);
  const weapons = {
    pistol: { name: 'Pistola', kind: 'pistol', level: 1, damage: 1, interval: 0.34 },
    pistol2: { name: 'Pistola II', kind: 'pistol', level: 2, damage: 2, interval: 0.3 },
    pistol3: {
      name: 'Pistola III',
      kind: 'pistol',
      level: 3,
      damage: 3,
      interval: 0.26,
      pierces: true,
    },
    shock: { name: 'Emissor de choque', kind: 'shock', damage: 3, interval: 0.55 },
    chain: { name: 'Arco em cadeia', kind: 'chain', damage: 3, interval: 0.55 },
  };
  const foamUpgrade = {
    art: 'foam',
    title: 'Espuma expansiva',
    desc: 'Mantém sua arma e aumenta o raio da espuma em 35%.',
    apply: (p) => {
      p.radius *= 1.35;
    },
  };
  function equipOption(weapon, desc) {
    return {
      title: weapon.name,
      art: weapon.kind,
      desc,
      apply: (p) => {
        p.weapon = weapon;
      },
    };
  }
  function workshopOptions(player, finalShop) {
    const options = [];
    const weapon = player.weapon;
    if (weapon.kind === 'pistol') {
      if (weapon.level < 3) {
        options.push(
          weapon.level === 1
            ? equipOption(
                weapons.pistol2,
                'Dobra o dano de 1 para 2 por tiro e dispara mais rápido.',
              )
            : equipOption(
                weapons.pistol3,
                'Cada tiro causa 3 de dano e pode atravessar o primeiro alvo.',
              ),
        );
      } else if (player.pistolPower < power.length - 1) {
        options.push({
          title: 'Munição reforçada',
          art: 'pistol',
          desc:
            'Bônus no tiro e na perfuração: +' +
            format(power[player.pistolPower]) +
            ' → +' +
            format(power[player.pistolPower + 1]) +
            ' de dano.',
          apply: (p) => {
            p.pistolPower++;
          },
        });
      }
      options.push(
        equipOption(
          weapons.shock,
          finalShop
            ? 'Causa 3 de dano no alvo e 1 a mais se ele estiver coberto de espuma.'
            : 'Causa 3 de dano e libera o arco em cadeia na próxima oficina.',
        ),
      );
    } else {
      if (weapon.kind === 'shock')
        options.push(
          equipOption(
            weapons.chain,
            'O choque salta entre vizinhos. A espuma permite até cinco saltos.',
          ),
        );
      if (player.power < power.length - 1)
        options.push({
          title: 'Bobina de impacto',
          desc:
            'Bônus no alvo inicial: +' +
            format(power[player.power]) +
            ' → +' +
            format(power[player.power + 1]) +
            ' de dano.',
          apply: (p) => {
            p.power++;
          },
        });
      if (player.emitterLevel < emitterIntervals.length - 1)
        options.push({
          title: 'Emissor rápido',
          desc:
            'Intervalo entre descargas: ' +
            format(weapon.interval * player.intervalScale) +
            ' s → ' +
            format(weapon.interval * emitterIntervals[player.emitterLevel + 1]) +
            ' s, antes da cadência da equipe.',
          apply: (p) => {
            p.emitterLevel++;
            p.intervalScale = emitterIntervals[p.emitterLevel];
          },
        });
    }
    if (player.radius < 4.7) options.push(foamUpgrade);
    if (options.length < 3 && weapon.kind === 'chain' && player.jump < jumpLimit)
      options.push({
        title: 'Alcance condutor',
        desc:
          'Alcance entre alvos com espuma: ' +
          format(player.jump) +
          ' → ' +
          format(Math.min(jumpLimit, player.jump * 1.25)) +
          ' casas.',
        apply: (p) => {
          p.jump = Math.min(jumpLimit, p.jump * 1.25);
        },
      });
    return options;
  }
  return {
    difficulties,
    combatRules,
    guardianHealth,
    upgrades,
    stats,
    power,
    emitterIntervals,
    jumpLimit,
    roundHp,
    format,
    goldChance,
    waves,
    waveCount,
    packSize,
    enemyKind,
    goldValue,
    bossGold,
    weapons,
    workshopOptions,
    playerSpeed,
    chain,
    directDamage,
    shotInterval,
  };
})();
