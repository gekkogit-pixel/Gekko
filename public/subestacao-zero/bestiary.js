'use strict';

const RareCreatures = (() => {
  const species = [
    ['Pirilampo de Carga', 'As asas claras e a barriga de bateria brilham entre os cabos.'],
    ['Ouriço de Cobre', 'Os tubos de cobre nas costas carregam o ouro das caldeiras.'],
    ['Ermitão do Cofre', 'Arrasta pelo cais um baú que virou a sua concha.'],
    ['Perereca Dourada', 'Transporta sementes e moedas numa cápsula presa ao lombo.'],
    ['Pangolim de Latão', 'As escamas de latão escondem o pagamento dos operários.'],
    ['Raposa de Geada', 'Leva um guizo de ouro no pescoço e deixa a cauda à mostra no gelo.'],
    ['Escaravelho da Forja', 'Carrega uma pequena concha de fundição ainda acesa.'],
    ['Geco de Ametista', 'Os cristais nas costas denunciam a passagem deste pequeno coletor.'],
    ['Esquilo Astral', 'Cruza o observatório com um mapa de estrelas bordado nas asas.'],
    ['Mariposa do Eclipse', 'Duas luas douradas nas asas refletem a luz do núcleo.'],
  ].map(([name, note], i) => ({ name, note, gold: 18 + 3 * i }));
  const chance = 0.3;
  const waves = [2, 3, 4, 5, 7, 8, 9];
  function rollWave(random = Math.random) {
    return random() < chance ? waves[Math.floor(random() * waves.length)] : 0;
  }
  function make(index, gate, gates, duo) {
    const [x, y] = gates[gate],
      [exitX, exitY] = gates[[3, 2, 1, 0][gate]];
    const bend = (Math.random() < 0.5 ? -1 : 1) * 2.1;
    const maxHp = 3 + Math.floor(index / 2) + (duo ? 2 : 0);
    return {
      kind: 'rare',
      habitat: index,
      x,
      y,
      hp: maxHp,
      maxHp,
      entryPause: 0.8,
      speed: 1.72 + index * 0.055,
      wet: 0,
      hit: 0,
      gait: 0,
      phase: 0,
      headingX: exitX - x,
      headingY: exitY - y,
      route: [
        {
          x: 9 + (gate === 0 || gate === 3 ? bend : 0),
          y: 6.5 + (gate === 1 || gate === 2 ? bend : 0),
        },
        { x: exitX, y: exitY },
      ],
      waypoint: 0,
    };
  }
  function move(e, dt) {
    if (e.entryPause > 0) {
      e.entryPause -= dt;
      return false;
    }
    const target = e.route[e.waypoint];
    const dx = target.x - e.x,
      dy = target.y - e.y,
      d = Math.hypot(dx, dy);
    const step = Math.min(d, e.speed * (e.wet > 0 ? 0.53 : 1) * dt);
    if (d > 0) {
      e.headingX = dx / d;
      e.headingY = dy / d;
      e.x += e.headingX * step;
      e.y += e.headingY * step;
    }
    if (step >= d) e.waypoint++;
    return e.waypoint === e.route.length;
  }
  return { species, chance, rollWave, make, move };
})();

const Bestiary = (() => {
  const categories = { horde: 'Infectados', elite: 'Elites', mini: 'Minichefes', boss: 'Chefes', rare: 'Raros' };
  const entries = [];
  function add(id, name, group, habitat, note, art, columns, rows, cell, reward = 0) {
    entries.push({ id, name, group, habitat, note, art, columns, rows, cell, reward });
  }
  add(
    'worker',
    'Operário infectado',
    'horde',
    'Todos os setores · desde a onda 1',
    'Avança em linha reta até o jogador mais próximo. A pistola abre espaço antes que o grupo cerque você.',
    'turma-chibi',
    4,
    1,
    2,
  );
  add(
    'runner',
    'Lebre',
    'horde',
    'Todos os setores · desde a onda 3',
    'O lenço vermelho denuncia a corredora. Ela tenta cortar o seu caminho. Vire para ela antes do disparo.',
    'lebre-e-lastro',
    2,
    4,
    0,
  );
  add(
    'heavy',
    'Infectado pesado',
    'horde',
    'Todos os setores · desde a onda 4',
    'Anda devagar e aguenta mais tiros. Prenda o grupo na espuma para abrir uma rota de fuga.',
    'turma-chibi',
    4,
    1,
    3,
  );
  add(
    'ram',
    'Aríete',
    'horde',
    'Todos os setores · desde a onda 5',
    'Marca uma faixa no piso antes de investir. Saia de lado e aproveite a parada para atirar.',
    'infectados-especiais',
    2,
    6,
    0,
  );
  for (const s of Campaign.sectors) {
    const i = s.index,
      n = i - 1;
    for (const major of [false, true]) {
      const group = major ? 'boss' : 'mini';
      add(
        group + '-' + i,
        Guardians.title(i, major),
        group,
        s.name + ' · onda ' + (major ? '10' : '6'),
        Guardians.briefing(i, major),
        i
          ? major
            ? 'guardioes'
            : 'sentinelas'
          : major
            ? 'dinamo-transformador'
            : 'lebre-e-lastro',
        i ? 3 : major ? 4 : 2,
        i ? 3 : major ? 2 : 4,
        i ? n : major ? 0 : 1,
      );
    }
    const rare = RareCreatures.species[i];
    add(
      'rare-' + i,
      rare.name,
      'rare',
      s.name,
      rare.note + ' Tente interceptar o caminho até o portão de saída. A espuma retarda a fuga.',
      'raros',
      5,
      2,
      i,
      rare.gold,
    );
  }
  Expedition.elites.forEach(([name,note],i) => add('elite-'+i, name, 'elite',
    'Desde a onda 3 · Recompensa extra em ouro', note, 'turno-extra', 4, 4, i+6));
  const ids = new Set(entries.map((s) => s.id));
  function idFor(enemy, game) {
    if (enemy === game.mini) return 'mini-' + game.sector;
    if (enemy === game.boss) return 'boss-' + game.sector;
    if (enemy.kind === 'rare') return 'rare-' + enemy.habitat;
    return ids.has(enemy.kind) ? enemy.kind : null;
  }
  function portrait(entry) {
    const node = document.createElement('span');
    node.className = 'specimen-portrait';
    node.setAttribute('aria-hidden', 'true');
    const { columns, rows, cell } = entry;
    node.style.backgroundImage = 'url(' + entry.art + '.webp)';
    node.style.backgroundSize = columns * 100 + '% ' + rows * 100 + '%';
    node.style.backgroundPosition =
      ((cell % columns) * 100) / Math.max(1, columns - 1) +
      '% ' +
      (Math.floor(cell / columns) * 100) / Math.max(1, rows - 1) +
      '%';
    return node;
  }
  return { entries, categories, idFor, portrait };
})();
