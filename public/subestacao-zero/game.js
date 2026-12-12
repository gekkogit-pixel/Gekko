'use strict';
(() => {
  const el = (id) => document.getElementById(id);
  const touchDevice = matchMedia('(any-pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  const keys = new Set(),
    stick = { x: 0, y: 0, id: null };
  const mouse = { x: 0, y: 0, active: false, held: false };
  let state = 'home',
    game = null,
    duo = false,
    sound = true,
    audio,
    ambience,
    heldZap = false,
    heldSpray = false;
  let clock = 0,
    last = 0,
    noticeTime = 0,
    helpReturn = 'home',
    choiceIndex = 0,
    focusReturn = null;
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v)),
    distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const heartChance = 0.03,
    crateChance = 0.02;
  const aimHalfAngle = (18 * Math.PI) / 180;
  const minAimCosine = Math.cos(aimHalfAngle);
  const { waves, weapons, workshopOptions } = Balance;
  const waveNumber = (n) => String(n).padStart(2, '0');
  const totalLabel = waveNumber(waves.length);
  function initAudio() {
    if (!sound) return;
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      if (!audio) {
        audio = new Audio();
        ambience = audio.createGain();
        ambience.gain.value = 0;
        ambience.connect(audio.destination);
        for (const frequency of [53, 106.5]) {
          const motor = audio.createOscillator();
          motor.frequency.value = frequency;
          motor.type = 'sine';
          motor.connect(ambience);
          motor.start();
        }
      }
      if (audio.state === 'suspended') audio.resume().catch(() => {});
    } catch {}
  }
  function tone(start, end, duration, type = 'sine', volume = 0.045) {
    if (!sound || !audio || audio.state !== 'running') return;
    const osc = audio.createOscillator(),
      gain = audio.createGain(),
      t = audio.currentTime;
    osc.type = type;
    osc.frequency.setValueAtTime(start, t);
    osc.frequency.exponentialRampToValueAtTime(end, t + duration);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(t);
    osc.stop(t + duration + 0.01);
  }
  function machineVolume() {
    if (ambience)
      ambience.gain.setTargetAtTime(sound && state === 'play' ? 0.013 : 0, audio.currentTime, 0.12);
  }
  function clearInput() {
    keys.clear();
    mouse.active = mouse.held = false;
    heldZap = false;
    heldSpray = false;
    stick.id = null;
    stick.x = stick.y = 0;
    el('stick').firstElementChild.style.transform = '';
  }
  function setState(next) {
    GameMotion.enter(next, state);
    state = next;
    machineVolume();
    document.body.dataset.state = next;
    clearInput();
    el('home').hidden = next !== 'home';
    el('arrival').hidden = next !== 'play' || !game?.bossArrival;
    el('arenaLabel').hidden = next !== 'home';
    el('liveHud').hidden = !game || next === 'home';
    el('xpRail').hidden = next !== 'play';
    el('awakening').hidden = true;
    el('pause').hidden = next !== 'play';
    el('touch').hidden = next !== 'play' || !touchDevice;
    el('overlay').hidden = ['play', 'home'].includes(next);
    el('help').disabled = !['play', 'home', 'pause'].includes(next);
    const labels = {
      home: 'SISTEMA PRONTO',
      play: 'CONTENÇÃO ATIVA',
      crew: 'OPERADORES',
      combos: 'LIVRO DE SINERGIAS',
      upgrade: 'OFICINA DISPONÍVEL',
      pause: 'SISTEMA EM PAUSA',
      help: 'MANUAL DE OPERAÇÃO',
      won: 'SETOR SEGURO',
      lost: 'SINAL PERDIDO',
      map: 'MAPA DA REDE',
      sector: 'SELEÇÃO DE FASE',
      garage: 'BASE DA EQUIPE',
      inventory: 'EQUIPAMENTOS DA EQUIPE',
      forge: 'FORJA DA EQUIPE',
      bestiary: 'BESTIÁRIO DA EQUIPE',
      specimen: 'FICHA DA CRIATURA',
    };
    const weapon = game?.players[0].weapon ?? (duel ? weapons.pistol3 : servicePistol());
    el('systemText').textContent =
      next === 'play'
        ? duo
          ? waveThreeTest && touchDevice && game.wave === 3
            ? 'P1 · TIRO E ESPUMA   /   P2 · COBERTURA AUTOMÁTICA'
            : 'P1 · WASD / MOUSE / E     P2 · SETAS / ENTER / SHIFT DIR.'
          : touchDevice
            ? ({
                pistol: 'ESPUMA RETARDA OS INFECTADOS',
                shock: 'CHOQUE · IMPACTO EM UM ALVO',
                chain: 'ESPUMA CONDUZ A DESCARGA',
                fire: 'FOGO · QUEIMA APÓS O IMPACTO',
                ice: 'GELO · DESACELERA A HORDA',
              })[weapon.kind]
            : 'WASD · MOVER    /    MOUSE · MIRAR E ATIRAR    /    E · ESPUMA'
        : labels[next];
    el('weaponName').textContent = weapon.name;
    el('weaponLabel').textContent = next === 'home' ? 'ARMA INICIAL' : 'ARMA EQUIPADA';
    if (game && !duo) el('weaponLabel').textContent = Expedition.roles[game.players[0].role][0].toUpperCase();
    el('zap').textContent = ({ pistol: 'Tiro', fire: 'Fogo', ice: 'Gelo' })[weapon.kind] || 'Choque';
    const partner = game?.players[1];
    el('partnerLoadout').hidden = !partner;
    Arena.weaponIcon(
      weapon,
      0,
      game?.players[0].outfit?.weapon ?? Equipment.byId.get(Campaign.gear.equipped.weapon),
    );
    if (partner) {
      el('weaponLabel').textContent = 'P1 · '+Expedition.roles[game.players[0].role][0].toUpperCase();
      el('partnerLoadout').querySelector('small').textContent='P2 · '+Expedition.roles[partner.role][0].toUpperCase();
      el('partnerWeapon').textContent = partner.weapon.name;
      Arena.weaponIcon(partner.weapon, 1, partner.outfit?.weapon);
    }
    el('notice').textContent = '';
    noticeTime = 0;
    if (next === 'play') document.activeElement?.blur();
    if (next === 'home') {
      el('healthLabel').textContent = 'ONDAS';
      el('health').innerHTML =
        (duel === 'mini' ? '06' : duel === 'boss' ? '10' : waveThreeTest ? '03' : '01') +
        ' <em>/</em> ' +
        totalLabel;
      showSelected();
      el('start').focus({ preventScroll: true });
    }
    hud();
  }
  function announce(s, seconds = 1.7) {
    el('notice').textContent = s;
    noticeTime = seconds;
  }
  function hud() {
    updateBossHud();
    if (!game || state === 'home') return;
    el('wave').textContent =
      game.rules.name +
      ' · F' +
      waveNumber(game.sector + 1) +
      ' · ONDA ' +
      waveNumber(game.wave) +
      ' / ' +
      (game.endless ? '∞' : totalLabel);
    const xp = el('xpRail');
    xp.firstElementChild.style.transform = 'scaleX(' + (game.level===10 ? 1 : game.xp/game.xpGoal) + ')';
    xp.lastElementChild.textContent = 'NV ' + game.level + (game.event ? ' · ' +
      Expedition.events[game.event][0] : '');
    el('goldHud').textContent = game.gold + ' ouro';
    const remaining =
      game.enemies.length +
      game.pending +
      Number(game.bossArrival === 'roller' || (game.bossRemaining && !game.bossArrival));
    el('remaining').textContent = remaining + (remaining === 1 ? ' restante' : ' restantes');
    el('healthLabel').textContent = 'INTEGRIDADE';
    el('health').textContent = game.players
      .map(
        (p) =>
          (duo ? 'P' + (p.index + 1) + ' ' : '') +
          Balance.format(p.hp) +
          '/' +
          Balance.format(p.maxHp),
      )
      .join(' · ');
  }
  function dialog(tag, title, body, buttons) {
    el('modalTag').textContent =
      ['map', 'sector', 'garage', 'inventory', 'forge', 'bestiary', 'specimen', 'won', 'lost'].includes(state)
        ? journeyLabel() + ' · ' + tag
        : tag;
    el('modalTitle').textContent = title;
    el('modalText').replaceChildren();
    for (const s of body) {
      const p = document.createElement('p');
      p.textContent = s;
      el('modalText').append(p);
    }
    el('modalBtns').replaceChildren();
    for (const [label, fn, detail, art] of buttons) {
      const b = document.createElement('button'),
        strong = document.createElement('strong');
      strong.textContent = label;
      if (state === 'garage' && art) {
        b.classList.add('stat-card');
        b.prepend(emblem(art));
      } else if (art === 'elements') {
        const stack = document.createElement('span');
        stack.className = 'upgrade-art trio';
        for (const kind of ['fire', 'ice', 'shock']) {
          const icon = new Image();
          icon.src = 'equip-' + kind + '.webp';
          icon.alt = '';
          stack.append(icon);
        }
        b.dataset.art = art;
        strong.prepend(stack);
      } else if (art) {
        const image = new Image();
        image.src = 'equip-' + art + '.webp';
        image.alt = '';
        image.className = 'upgrade-art';
        b.dataset.art = art;
        strong.prepend(image);
      }
      b.append(strong);
      if (detail) {
        const small = document.createElement('small');
        small.textContent = detail;
        b.append(small);
      }
      b.onclick = fn;
      b.disabled = !fn;
      el('modalBtns').append(b);
    }
    el('modalBtns').querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
    el('overlay').querySelector('section').scrollTop = 0;
    GameMotion.dialog(state);
  }
  const params = new URLSearchParams(window.location.search);
  const modes = Balance.difficulties;
  const modeKeys = Object.keys(modes);
  const requestedMode = params.get('dificuldade');
  let difficulty = Object.hasOwn(modes, requestedMode) ? requestedMode : 'facil';
  let mapProgress = '';
  const progressStamp = () => modeKeys.map((key) => Campaign.cleared(key)).join('/');
  let waveThreeTest = params.get('teste') === 'onda3';
  const trialParam = Number(params.get('treino'));
  let training =
    waveThreeTest ||
    (Number.isInteger(trialParam) && trialParam >= 1 && trialParam <= Campaign.sectors.length);
  let selected = training && !waveThreeTest ? trialParam - 1 : 0;
  let duel =
    training && !waveThreeTest && ['mini', 'boss'].includes(params.get('duelo'))
      ? params.get('duelo')
      : null;
  let rarePractice = training && !duel && params.get('teste') === 'raro';
  const testWeapons = { fogo: 'fire', gelo: 'ice', choque: 'chain', pistola: 'pistol' };
  let trialElement = training && !duel && Object.hasOwn(testWeapons, params.get('teste'))
    ? testWeapons[params.get('teste')] : null;
  const testMax = params.get('max') === '1';
  const demoSlots = [...new Set((params.get('passivas') || '').split(',')
    .filter(id => Object.hasOwn(Passives.catalog, id)))].slice(0, 2);
  const trialWave = demoSlots.length ? 9 : 7;
  const endlessTrial = params.get('infinito') === '1';
  function testLoadout(index) {
    const other = { fire: 'ice', ice: 'fire', chain: 'pistol', pistol: 'chain' };
    const kind = index ? other[trialElement] : trialElement;
    const weapon = { fire: weapons.fire2, ice: weapons.ice2, chain: weapons.chain, pistol: weapons.pistol3 }[kind];
    return {
      weapon: testMax ? Balance.finalForm({ weapon }) : weapon,
      firstSupport: kind === 'fire' || kind === 'pistol' ? 'orbit' : 'comet',
      pistolPower: kind === 'pistol' ? 2 : 0,
      power: kind === 'pistol' ? 0 : 2,
    };
  }
  let ready = false;
  const journeyLabel = () => (duo ? 'Jornada Dupla' : 'Jornada Solo');
  // Keep the live map preview for training, later sectors and slow image loads.
  let showingCover = false;
  function updateCover() {
    showingCover = !training && selected === 0 && !!el('cover').naturalWidth;
    el('home').classList.toggle('illustrated', showingCover);
  }
  el('cover').addEventListener('load', updateCover);
  function showSelected() {
    const role=(training?practiceRoles:Campaign.extra.roles)[0];
    el('crew').firstElementChild.style.setProperty('--col',role%4);
    el('crew').firstElementChild.style.setProperty('--row',Math.floor(role/4));
    const sector = Campaign.sectors[selected];
    updateCover();
    Arena.setSector(selected);
    el('arenaLabel').textContent =
      'FASE ' + waveNumber(selected + 1) + ' / ' + sector.name.toUpperCase();
    el('arena').setAttribute('aria-label', sector.name + ' · vista de cima');
    if (trialElement) {
      const weapon = testLoadout(0).weapon;
      const number = endlessTrial ? 11 : trialWave;
      el('health').innerHTML = waveNumber(number) + ' <em>/</em> ' + (endlessTrial ? '∞' : totalLabel);
      document.querySelector('#home .kicker').textContent = (endlessTrial ? 'Infinito · Treino · ' : 'Treino · ') + 'Onda ' + waveNumber(number);
      document.querySelector('#home p').textContent = weapon.name + (demoSlots.length
        ? ' com ' + demoSlots.map(id => Passives.catalog[id].final).join(' e ') + '. '
        : ' com Órbita e Cometa. ') +
        (duo ? 'P2 usa ' + testLoadout(1).weapon.name + '. ' : '') + 'O treino não altera a campanha.';
      el('weaponName').textContent = weapon.name;
      Arena.weaponIcon(weapon, 0);
      el('start').lastChild.textContent = endlessTrial ? ' Testar infinito' : demoSlots.length ? ' Testar passivas' : ' Testar ' + weapon.name;
      return;
    }
    if (waveThreeTest) {
      el('health').firstChild.textContent = '03 ';
      document.querySelector('#home .kicker').textContent = journeyLabel() + ' · Teste da onda 03';
      document.querySelector('#home p').textContent =
        'Procure o lenço vermelho da Lebre no meio da horda. P1 usa pistola e espuma.' +
        (duo ? ' P2 usa arco em cadeia.' : '') +
        (duo && touchDevice ? ' Neste teste, P2 dispara sozinho durante a terceira onda.' : '');
      el('start').lastChild.textContent = ' Testar onda 3';
      return;
    }
    document.querySelector('#home .kicker').textContent =
      (training ? 'Treino' : journeyLabel()) +
      ' · ' +
      modes[difficulty].name +
      ' · Fase ' +
      waveNumber(selected + 1) +
      ' / 10';
    document.querySelector('#home p').textContent = selected
      ? sector.name + '. ' + sector.hint
      : duo
        ? 'Defendam os portões juntos. A horda é maior e o ouro é da equipe.'
        : 'Sobreviva a dez ondas e derrote o Dínamo para reativar a subestação.';
    if (rarePractice)
      document.querySelector('#home p').textContent =
        'Treino de caça · ' +
        RareCreatures.species[selected].name +
        ' entra na primeira onda. Use espuma para retardar a fuga. As recompensas ficam no treino.';
    if (duel)
      document.querySelector('#home p').textContent =
        Guardians.title(selected, duel === 'boss') +
        ' · ' +
        Guardians.briefing(selected, duel === 'boss') +
        ' Duelo de treino com pistola III e espuma.';
    el('start').lastChild.textContent = duel
      ? ' Iniciar duelo'
      : rarePractice
        ? ' Treinar caça ao raro'
        : training
          ? ' Treinar nesta fase'
          : ' Jogar fase ' + waveNumber(selected + 1);
  }
  function chooseSector(index, trial, encounter = null, openMap = false) {
    if (!trial && index > Campaign.cleared(difficulty)) return;
    selected = index;
    training = trial;
    rarePractice = trial && encounter === 'raro';
    duel = trial && !rarePractice ? encounter : null;
    waveThreeTest = false;
    trialElement = null;
    const url = new URL(location.href);
    url.searchParams.set('dificuldade', difficulty);
    url.searchParams.delete('teste');
    url.searchParams.delete('max');
    if (rarePractice) url.searchParams.set('teste', 'raro');
    if (openMap) url.searchParams.set('base', 'mapa');
    else url.searchParams.delete('base');
    if (trial) url.searchParams.set('treino', String(index + 1));
    else url.searchParams.delete('treino');
    if (duel) url.searchParams.set('duelo', duel);
    else url.searchParams.delete('duelo');
    if (location.protocol !== 'file:') history.replaceState(history.state, '', url);
    if (openMap) mapRoom(true);
    else home();
  }
  function changeDifficulty(key) {
    difficulty = key;
    Campaign.selectDifficulty(key);
    chooseSector(Math.min(Campaign.sectors.length - 1, Campaign.cleared(key)), false, null, true);
  }
  function mapRoom(focusMode = false) {
    game = null;
    setState('map');
    const cleared = Campaign.cleared(difficulty);
    mapProgress = progressStamp();
    const mode = modes[difficulty];
    const { flankFrom } = Balance.combatRules(mode, duo);
    const extraPercent = (value) => '+' + Math.round((value - 1) * 100) + '%';
    dialog(
      mode.name + ' · ' + cleared + ' / 10 restauradas',
      'Mapa da rede',
      [
        difficulty === 'facil'
          ? 'Ritmo original da campanha.'
          : extraPercent(mode.horde) +
            ' de infectados · ' +
            extraPercent(mode.bossHealth) +
            ' de vida e ' +
            extraPercent(mode.bossGold) +
            ' de ouro nos chefes.',
        ...(flankFrom
          ? ['Entradas por portões opostos a partir da onda ' + flankFrom + '.']
          : []),
      ],
      [
        ...Campaign.sectors.map((s) => [
          waveNumber(s.index + 1) + ' · ' + s.name,
          () => sectorRoom(s.index),
          s.index < cleared
            ? 'Restaurada'
            : s.index === cleared
              ? 'Disponível'
              : 'Treino disponível',
        ]),
        ['Voltar', home],
      ],
    );
    const selector = document.createElement('div');
    selector.className = 'difficulty-picker';
    selector.setAttribute('role', 'group');
    selector.setAttribute('aria-label', 'Dificuldade da campanha');
    for (const key of modeKeys) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.difficulty = key;
      button.setAttribute('aria-pressed', String(key === difficulty));
      const name = document.createElement('strong');
      name.textContent = modes[key].name;
      const score = document.createElement('small');
      score.textContent = Campaign.cleared(key) + '/10';
      button.append(name, score);
      button.onclick = () => {
        if (difficulty !== key) {
          GameMotion.tab('.difficulty-picker',()=>changeDifficulty(key));
        }
      };
      selector.append(button);
    }
    el('modalText').prepend(selector);
    if (focusMode === true)
      selector.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
    Campaign.sectors.forEach((s, i) => {
      const b = el('modalBtns').children[i];
      b.classList.add('sector-entry');
      b.style.setProperty('--sector-color', s.light);
      b.prepend(sectorIcon(i));
      if (i === selected) b.setAttribute('aria-current', 'true');
    });
  }
  function sectorIcon(index) {
    const icon = document.createElement('span');
    icon.className = 'sector-icon';
    icon.setAttribute('aria-hidden', 'true');
    if (index) {
      icon.style.backgroundPosition =
        ((index - 1) % 3) * 50 + '% ' + Math.floor((index - 1) / 3) * 50 + '%';
    } else icon.classList.add('station-icon');
    return icon;
  }
  function guardianIcon(index, major) {
    const icon = sectorIcon(index);
    icon.classList.remove('station-icon');
    icon.classList.add(major ? 'guardian-icon' : 'sentinel-icon');
    if (!index) icon.classList.add('substation-duel');
    return icon;
  }
  function emblem(key) {
    const badge = document.createElement('span');
    badge.className = 'emblem';
    badge.setAttribute('aria-hidden', 'true');
    const order = ['attack','move','life','damage','defense','weapon','helmet','armor','ring','necklace'];
    const cell = order.indexOf(key);
    badge.style.backgroundPosition = (cell % 5) * 25 + '% ' + (cell < 5 ? 0 : 100) + '%';
    return badge;
  }
  function sectorRoom(index) {
    const s = Campaign.sectors[index],
      unlocked = index <= Campaign.cleared(difficulty);
    setState('sector');
    Arena.setSector(index);
    dialog(
      modes[difficulty].name + ' · Fase ' + waveNumber(index + 1) + ' / 10',
      s.name,
      [
        s.hint,
        unlocked
          ? 'Dez ondas. Recolha ouro e derrote o guardião para restaurar o setor.'
          : 'Restaure a fase anterior para liberar a campanha aqui.',
      ],
      [
        ...(unlocked ? [['Selecionar fase', () => chooseSector(index, false)]] : []),
        [
          'Treinar nesta fase',
          () => chooseSector(index, true),
          'O treino permite experimentar o setor. As recompensas ficam só na tentativa.',
        ],
        [
          'Treinar contra ' + Guardians.title(index, false),
          () => chooseSector(index, true, 'mini'),
          'Minichefe · onda 06',
        ],
        [
          'Treinar contra ' + Guardians.title(index, true),
          () => chooseSector(index, true, 'boss'),
          'Chefe · onda 10',
        ],
        ['Mapa de fases', mapRoom],
      ],
    );
    el('modalTitle').prepend(sectorIcon(index));
    const buttons = el('modalBtns').children;
    for (const major of [false, true]) {
      const button = buttons[buttons.length - (major ? 2 : 3)];
      button.classList.add('duel-choice');
      button.prepend(guardianIcon(index, major));
    }
  }
  let refreshWorkshop;
  function garage(demo = false) {
    game = null;
    setState('garage');
    dialog(journeyLabel(),'Oficina',[],[]);
    refreshWorkshop=Workshop.open(el('modalText'), {
      demo: demo === true, duo, home, map:mapRoom, audio:initAudio, sound:tone
    });
  }
  function servicePistol(player = 0) {
    const item = Equipment.byId.get(Equipment.loadout(Campaign.gear, player).weapon);
    return item ? { ...weapons.pistol, name: item.name } : weapons.pistol;
  }
  let gearSlot = null,
    gearPlayer = 0;
  let fittingId = null,
    fittingBack = false,
    paintFitting = null,
    forgeBase = null,
    forging = false;
  window.addEventListener('uniformart', () => {
    if (state === 'inventory') paintFitting?.();
  });
  function playerSelector(redraw) {
    if (!duo) return;
    const group = document.createElement('div');
    group.className = 'gear-players';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', 'Escolher jogador');
    for (const index of [0, 1]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.player = index;
      button.textContent = 'P' + (index + 1);
      button.setAttribute('aria-pressed', String(index === gearPlayer));
      button.onclick = () => {
        if (index === gearPlayer) return;
        gearPlayer = index;
        fittingId = null;
        GameMotion.tab('.gear-players',redraw);
        el('modalText').querySelector('[data-player="' + index + '"]').focus({ preventScroll: true });
      };
      group.append(button);
    }
    el('modalText').prepend(group);
  }
  function fitting(slot, bag) {
    const box = document.createElement('div');
    box.className = 'fitting';
    const portrait = document.createElement('canvas');
    portrait.width = 420;
    portrait.height = 155;
    portrait.setAttribute('role', 'img');
    box.append(portrait);
    const controls = document.createElement('div');
    controls.className = 'fitting-controls';
    const select = document.createElement('select');
    if (slot) {
      select.setAttribute('aria-label', 'Experimentar no personagem');
      select.add(new Option('Sem peça neste espaço', ''));
      for (const item of Equipment.byId.values())
        if (item.slot === slot) select.add(new Option(Equipment.label(item), item.id));
      select.value = fittingId ?? Equipment.loadout(bag, gearPlayer)[slot] ?? '';
      const label = document.createElement('label');
      label.textContent = 'Experimentar';
      label.append(select);
      controls.append(label);
      select.onchange = () => {
        fittingId = select.value;
        paintFitting();
        GameMotion.pulse(portrait,.96);
      };
    }
    const turn = document.createElement('button');
    turn.type = 'button';
    controls.append(turn);
    const paint = () => {
      const outfits = teamOutfits(bag);
      if (slot) {
        if (select.value) outfits[gearPlayer][slot] = Equipment.byId.get(select.value);
        else delete outfits[gearPlayer][slot];
      }
      Arena.previewGear(portrait, outfits, fittingBack);
      portrait.setAttribute(
        'aria-label',
        outfits.map((outfit, i) => {
          const pieces = Object.values(outfit).map((o) => o.name).join(', ');
          return 'P' + (i + 1) + (fittingBack ? ' de costas · ' : ' de frente · ') +
            (pieces || 'uniforme inicial');
        }).join('. '),
      );
      turn.textContent = fittingBack ? 'Ver de frente' : 'Ver de costas';
    };
    turn.onclick = () => {
      fittingBack = !fittingBack;
      paint();
      GameMotion.pulse(portrait,.92);
    };
    paintFitting = paint;
    paint();
    box.append(controls);
    el('modalText').append(box);
  }
  function forge(id = null, message = '') {
    game = null;
    forgeBase = id;
    setState('forge');
    const bag = Campaign.gear;
    const base = Equipment.byId.get(id);
    const plan = Equipment.recipe(bag, id, gearPlayer);
    const rows = [];
    if (!plan) {
      forgeBase = null;
      const choices = Object.keys(bag.owned)
        .map((key) => Equipment.byId.get(key))
        .filter((i) => Equipment.nextId(i));
      for (const item of choices) {
        const recipe = Equipment.recipe(bag, item.id, gearPlayer);
        rows.push([
          Equipment.label(item),
          recipe ? () => forge(item.id) : null,
          recipe
            ? 'Disponíveis para fusão · ' + (10 - recipe.remaining) + '/10'
            : 'Em uso por P' + (2 - gearPlayer),
        ]);
      }
      rows.push(['Voltar aos equipamentos', () => inventory()]);
      dialog(
        'Equipamentos da equipe',
        'Forja',
        [
          ...(message ? [message] : []),
          choices.length
            ? 'Escolha o modelo que quer evoluir. Você pode combinar peças diferentes da mesma raridade.'
            : 'Recolha peças nas caixinhas ou nos raros para começar uma fusão.',
          Equipment.tiers.map((t) => t.name).join(' → '),
          'Os bichinhos das fases 4, 6, 8 e 10 passam a deixar Super raro, Épico, Lendário e Mítico, respectivamente. O Único vem da fusão.',
        ],
        rows,
      );
      playerSelector(() => forge());
      return;
    }
    const result = Equipment.byId.get(Equipment.nextId(base));
    const active = Equipment.loadout(bag, gearPlayer)[base.slot] === id;
    let submit;
    async function confirm() {
      if (forging || submit.disabled) return;
      forging = true;
      submit.disabled = true;
      try {
        const ok = await Campaign.fuse({ ...plan, costs: { ...plan.costs } });
        if (state === 'forge' && forgeBase === id) {
          forge(
            null,
            ok
              ? 'Fusão concluída · ' + Equipment.label(result)
              : 'Os materiais disponíveis mudaram. Confira a receita novamente.',
          );
          if (ok) {
            const output=el('modalText').querySelector('p'), icon=emblem(result.slot);
            output.className='forged-item';
            output.prepend(icon);
            GameMotion.forge(icon);
            tone(440,1040,.19,'sine',.04);
          }
        }
      } finally {
        forging = false;
      }
    }
    dialog(
      'Forja · ' + Equipment.tiers[base.tier].name,
      'Fundir ' + base.name,
      [
        'Resultado · ' + Equipment.label(result),
        result.detail,
        ...(active ? [duo ? 'P' + (gearPlayer + 1) + ' vai vestir a peça promovida.' : 'A peça promovida será equipada automaticamente.'] : []),
      ],
      [
        ['Fundir 10 peças', confirm],
        ['Voltar à forja', () => forge()],
      ],
    );
    submit = el('modalBtns').firstElementChild;
    const fields = document.createElement('fieldset');
    fields.className = 'forge-costs';
    const legend = document.createElement('legend');
    legend.textContent = 'Materiais consumidos';
    fields.append(legend);
    const counts = document.createElement('output');
    function tally() {
      const n = Object.values(plan.costs).reduce((a, b) => a + b, 0);
      const valid = [...fields.querySelectorAll('input')].every((input) => input.validity.valid);
      counts.textContent = n + ' / 10 selecionados';
      submit.disabled = n !== 10 || !valid;
    }
    for (const item of [
      base,
      ...[...Equipment.byId.values()].filter((item) => item.id !== id && item.tier === base.tier),
    ]) {
      const max = Equipment.available(bag, item, id, gearPlayer);
      if (max < 1) continue;
      const label = document.createElement('label');
      label.textContent = item.name + ' · ' + max + ' disponíveis';
      const input = document.createElement('input');
      input.type = 'number';
      input.inputMode = 'numeric';
      input.min = item.id === id ? '1' : '0';
      input.max = String(Math.min(10, max));
      input.step = '1';
      input.required = true;
      input.value = String(plan.costs[item.id] || 0);
      input.oninput = () => {
        if (input.valueAsNumber > 0) plan.costs[item.id] = input.valueAsNumber;
        else delete plan.costs[item.id];
        tally();
        if (!submit.disabled) GameMotion.pulse(submit,1.04);
      };
      label.append(input);
      fields.append(label);
    }
    fields.append(counts);
    el('modalText').append(fields);
    tally();
  }
  async function changeOutfit(slot, id, transfer=false) {
    const player=gearPlayer;
    const selector=id ? '[data-item="'+id+'"] .emblem' : '.equipped .emblem';
    const from=GameMotion.point(el('modalBtns').querySelector(selector));
    fittingId=id || '';
    await Campaign.equip(slot,id,player,transfer);
    if (state!=='inventory'||gearSlot!==slot||gearPlayer!==player) return;
    if ((Equipment.loadout(Campaign.gear,player)[slot]||null)!==id) return;
    GameMotion.garment(emblem(slot),from,player,duo,!!id);
  }
  function inventory(slot = null, focus = null) {
    game = null;
    if (gearSlot !== slot) fittingId = null;
    gearSlot = slot;
    setState('inventory');
    const bag = Campaign.gear;
    const worn = Equipment.loadout(bag, gearPlayer);
    const other = Equipment.loadout(bag, 1 - gearPlayer);
    const entries = slot
      ? [...Equipment.byId.values()].filter(
          (item) => item.slot === slot && (item.model === item.id || bag.owned[item.id]),
        )
      : Object.keys(Equipment.slots).map((key) => ({ slot: key, id: worn[key] }));
    const rows = [];
    if (slot) {
      for (const item of entries) {
        const n = bag.owned[item.id] || 0;
        const active = worn[slot] === item.id;
        const transfer = other?.[slot] === item.id && n === 1;
        rows.push([
          item.name,
          n && !active ? () => changeOutfit(slot,item.id,transfer) : null,
          (active
            ? 'Equipado'
            : transfer
              ? 'Transferir de P' + (2 - gearPlayer) + ' para P' + (gearPlayer + 1)
              : n
                ? 'Equipar'
                : item.rare
                  ? 'Encontre em um raro'
                  : 'Encontre em uma caixinha') +
            ' · ' +
            Equipment.tiers[item.tier].name +
            ' · ' +
            item.detail +
            (n > 1 ? ' · ' + n + ' cópias' : ''),
        ]);
      }
      if (worn[slot])
        rows.push([
          'Desequipar',
          () => changeOutfit(slot,null),
        ]);
      rows.push(['Voltar aos equipamentos', () => inventory(null, slot)]);
    } else {
      for (const [key, label] of Object.entries(Equipment.slots)) {
        const item = Equipment.byId.get(worn[key]);
        const count = new Set(
          Object.keys(bag.owned)
            .map((id) => Equipment.byId.get(id))
            .filter((i) => i.slot === key)
            .map((i) => i.model),
        ).size;
        rows.push([
          label,
          () => inventory(key),
          (item ? Equipment.label(item) : 'Sem equipamento') + ' · ' + count + '/2 modelos',
        ]);
      }
      rows.push(
        ['Forja', () => forge(), '10 peças da mesma raridade → 1 do próximo nível'],
        ['Voltar à base', home],
      );
    }
    dialog(
      duo ? 'Equipamento de P' + (gearPlayer + 1) : (slot ? 'Equipamentos da equipe' : 'Base da equipe'),
      slot ? Equipment.slots[slot] : 'Equipamentos',
      slot
        ? []
        : [
            duo
              ? 'Escolha quem vai usar cada peça. Para os dois usarem a mesma, a equipe precisa de duas cópias.'
              : 'Escolha uma peça por espaço para a próxima partida. Caixinhas roxas e bichinhos raros deixam equipamentos.',
          ],
      rows,
    );
    const buttons = el('modalBtns').children;
    playerSelector(() => inventory(slot));
    fitting(slot, bag);
    entries.forEach((entry, i) => {
      const button = buttons[i];
      button.classList.add('gear-card');
      if (entry.id) button.dataset.item=entry.id;
      const item = Equipment.byId.get(entry.id);
      button.prepend(emblem(entry.slot));
      if (item) {
        button.style.setProperty('--tier-color', Equipment.tiers[item.tier].color);
        button.dataset.tier = item.tier;
        if (item.rare) button.classList.add('rare-model');
      }
      if (item && worn[entry.slot] === item.id) button.classList.add('equipped');
      if (slot && !bag.owned[entry.id]) button.classList.add('undiscovered');
      if (entry.slot === focus) button.focus({ preventScroll: true });
    });
  }
  let bookCategory = 'horde',
    activeEntry = null;
  function journalCounts() {
    const counts = Campaign.kills;
    if (state === 'specimen' && activeEntry) {
      const n = counts[activeEntry.id] || 0;
      el('specimenCount').textContent = n + (n === 1 ? ' abate' : ' abates') + ' na campanha';
      el('specimenNote').textContent = n
        ? activeEntry.note
        : 'Derrote esta criatura na campanha para revelar as notas de campo.';
      el('specimenArt').classList.toggle('undiscovered', !n);
    } else if (state === 'bestiary') {
      const found = Bestiary.entries.filter((s) => counts[s.id]).length;
      el('modalTag').textContent =
        journeyLabel() + ' · ' + found + ' / ' + Bestiary.entries.length + ' espécies';
      for (const b of el('modalBtns').querySelectorAll('[data-species]')) {
        const n = counts[b.dataset.species] || 0;
        b.classList.toggle('undiscovered', !n);
        b.querySelector('small').textContent = n
          ? n + (n === 1 ? ' abate' : ' abates')
          : 'Sem abates';
      }
    }
  }
  function specimenRoom(entry) {
    activeEntry = entry;
    setState('specimen');
    const notes = [entry.habitat];
    if (entry.reward)
      notes.push(
        'Recompensa · ' +
          entry.reward +
          ' de ouro em moedas e um equipamento de raridade ' +
          Equipment.tiers[Equipment.rareTiers[Number(entry.id.slice(5))]].name +
          '.',
      );
    dialog(Bestiary.categories[entry.group], entry.name, notes, [
      ...(entry.group === 'rare'
        ? [['Treinar caça ao raro', () => chooseSector(Number(entry.id.slice(5)), true, 'raro')]]
        : []),
      ['Voltar ao bestiário', () => bookRoom(bookCategory, entry.id)],
    ]);
    const art = Bestiary.portrait(entry);
    art.id = 'specimenArt';
    el('modalTitle').prepend(art);
    for (const id of ['specimenCount', 'specimenNote']) {
      const line = document.createElement('p');
      line.id = id;
      el('modalText').append(line);
    }
    journalCounts();
  }
  function bookRoom(group = 'horde', focusId = null) {
    game = null;
    activeEntry = null;
    bookCategory = group;
    setState('bestiary');
    const entries = Bestiary.entries.filter((s) => s.group === group);
    dialog(
      'Coleção da equipe',
      'Bestiário',
      [
        group === 'rare'
          ? 'Cada tentativa tem ' +
            Math.round(RareCreatures.chance * 100) +
            '% de chance de receber um raro. Ele cruza a arena uma vez. Intercepte-o antes que alcance o outro portão.'
          : 'O primeiro abate na campanha revela o retrato e as notas de cada espécie.',
      ],
      [
        ...entries.map((s) => [s.name, () => specimenRoom(s), 'Sem abates']),
        ['Voltar à base', home],
      ],
    );
    const filters = document.createElement('div');
    filters.className = 'book-filters';
    filters.setAttribute('role', 'group');
    filters.setAttribute('aria-label', 'Tipo de criatura');
    for (const [id, label] of Object.entries(Bestiary.categories)) {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.textContent = label;
      tab.setAttribute('aria-pressed', String(id === group));
      tab.onclick = () => GameMotion.tab('.book-filters',()=>bookRoom(id, 'filter'));
      filters.append(tab);
    }
    el('modalText').append(filters);
    const buttons = el('modalBtns').children;
    entries.forEach((s, i) => {
      const b = buttons[i];
      b.classList.add('book-entry');
      b.dataset.species = s.id;
      b.prepend(Bestiary.portrait(s));
    });
    journalCounts();
    if (focusId === 'filter') filters.querySelector('[aria-pressed="true"]').focus();
    else if (focusId)
      el('modalBtns')
        .querySelector('[data-species="' + focusId + '"]')
        ?.focus();
    else filters.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
  }
  el('bestiary').onclick = () => bookRoom();
  window.addEventListener('bestiarychange', journalCounts);
  el('map').onclick = mapRoom;
  el('garage').onclick = garage;
  el('inventory').onclick = () => inventory();
  function teamOutfits(bag) {
    return (duo ? [0, 1] : [0]).map((i) => Equipment.outfit(Equipment.loadout(bag, i)));
  }
  window.addEventListener('equipmentchange', () => {
    Arena.setUniform(teamOutfits(Campaign.gear));
    if (state === 'inventory') inventory(gearSlot);
    if (state === 'forge' && !forgeBase && !forging) forge();
    if (state === 'home' && !duel && !waveThreeTest && !trialElement) {
      const pistol = servicePistol();
      el('weaponName').textContent = pistol.name;
      Arena.weaponIcon(pistol, 0, Equipment.byId.get(Campaign.gear.equipped.weapon));
    }
  });
  window.addEventListener('campaignprofile', () => {
    el('wallet').textContent = Campaign.profile.gold;
    if (state === 'garage') refreshWorkshop?.();
    if (state === 'map' && progressStamp() !== mapProgress) mapRoom();
  });
  window.addEventListener('campaignpaths', () => {
    if (state === 'map' && progressStamp() !== mapProgress) mapRoom();
  });
  const homeActions = ['start', 'map', 'garage', 'inventory', 'bestiary', 'crew', 'combos'];
  function atlas(index) {
    const art = document.createElement('i');
    art.className = 'atlas';
    art.setAttribute('aria-hidden','true');
    art.style.setProperty('--col',index%4);
    art.style.setProperty('--row',Math.floor(index/4));
    return art;
  }
  function crewRoom(index = 0) {
    game = null;
    setState('crew');
    const roles = Campaign.extra.roles;
    dialog(journeyLabel() + ' · P' + (index+1),'Operadores',
      [training ? 'Todos disponíveis para testar. A seleção do treino é temporária.' :
        'Desbloqueie especialidades na campanha. Seus equipamentos continuam ativos.'],
      [...Expedition.roles.map(([name,trait,challenge,unlocked],id) => {
        const open = training || unlocked(Campaign.kills);
        return [name, open ? async () => {
          if (training) practiceRoles[index]=id;
          else await Campaign.configure(s => { s.roles[index]=id; });
          if (state==='crew') {
            crewRoom(index);
            GameMotion.select(el('modalBtns').querySelector('[aria-pressed=true] .atlas'));
          }
        } : null, open ? trait : challenge];
      }),['Voltar à base',home]]);
    const buttons = el('modalBtns').children;
    Expedition.roles.forEach((r,i) => {
      const b=buttons[i];
      b.prepend(atlas(i));
      b.dataset.role=i;
      b.setAttribute('aria-pressed',String((training ? practiceRoles : roles)[index]===i));
    });
    if (duo) {
      const tabs=document.createElement('div');
      tabs.className='book-filters';
      [0,1].forEach(i=>{
        const b=document.createElement('button');
        b.textContent='P'+(i+1)+' · '+Expedition.roles[(training?practiceRoles:roles)[i]][0];
        b.setAttribute('aria-pressed',String(index===i));
        b.onclick=()=>GameMotion.tab('.book-filters',()=>crewRoom(i));
        tabs.append(b);
      });
      el('modalText').append(tabs);
    }
    buttons[(training ? practiceRoles : roles)[index]].focus({preventScroll:true});
  }
  const practiceRoles = [0,0];
  function comboRoom() {
    game=null;
    setState('combos');
    const bits=Campaign.extra.discovered;
    const found=Expedition.combos.filter((_,i)=>bits & 1<<i).length;
    const best=Math.max(0,...Object.values(Campaign.extra.records));
    dialog(journeyLabel()+' · '+found+'/6 descobertas','Livro de sinergias',
      ['Combine as habilidades na mesma fase. Na Dupla, o parceiro pode completar o par.',
       'Recorde infinito da jornada · '+(best ? 'Onda '+best : 'Ainda sem registro')],[['Voltar à base',home]]);
    const list=document.createElement('div');
    list.className='recipes';
    Expedition.combos.forEach(([title,recipe,desc,a,b],i)=>{
      const seen=!!(bits & 1<<i);
      const row=document.createElement('div');
      row.className=seen?'known':'';
      for (const part of [a,b]) {
        const art=new Image();
        art.src='equip-'+part+'.webp';
        art.alt='';
        row.append(art);
      }
      const name=document.createElement('strong');
      name.textContent=(seen?'✦ ':'')+title;
      const text=document.createElement('span');
      text.textContent=recipe;
      const note=document.createElement('small');
      note.textContent=seen?desc:'Ative na campanha para revelar o efeito.';
      row.append(name,text,note);
      list.append(row);
    });
    el('modalText').append(list);
  }
  el('crew').onclick=()=>crewRoom();
  el('combos').onclick=comboRoom;
  function initialJourney() {
    const requested = params.get('jornada');
    if (requested === 'solo' || requested === 'dupla') return requested;
    if (waveThreeTest) return 'dupla';
    try {
      return localStorage.getItem('subestacao-zero:jornada') === 'dupla' ? 'dupla' : 'solo';
    } catch {
      return 'solo';
    }
  }
  async function selectJourney(slot, initial = false) {
    if (!initial && (state !== 'home' || (slot === 'dupla') === duo)) return;
    duo = slot === 'dupla';
    gearPlayer = 0;
    fittingId = null;
    ready = false;
    el('solo').setAttribute('aria-pressed', String(!duo));
    el('duo').setAttribute('aria-pressed', String(duo));
    for (const id of homeActions) el(id).disabled = true;
    const load = Campaign.useJourney(slot);
    await load;
    if (load !== Campaign.ready) return;
    if (initial && Object.hasOwn(modes, requestedMode)) difficulty = requestedMode;
    else if (initial || !training) difficulty = Campaign.selectedDifficulty;
    if (!training && difficulty !== Campaign.selectedDifficulty) Campaign.selectDifficulty(difficulty);
    if (!training) selected = Math.min(Campaign.sectors.length - 1, Campaign.cleared(difficulty));
    const url = new URL(location.href);
    url.searchParams.set('jornada', slot);
    url.searchParams.delete('vista');
    if (!initial) {
      url.searchParams.delete('base');
      url.searchParams.delete('espaco');
      url.searchParams.set('dificuldade', difficulty);
    }
    if (location.protocol !== 'file:') history.replaceState(history.state, '', url);
    if (!training) {
      try {
        localStorage.setItem('subestacao-zero:jornada', slot);
      } catch {}
    }
    ready = true;
    for (const id of homeActions) el(id).disabled = false;
    showSelected();
    if (!initial) return;
    if (params.get('base') === 'mapa') mapRoom();
    else if (params.get('base') === 'operadores') crewRoom();
    else if (params.get('base') === 'sinergias') comboRoom();
    else if (params.get('base') === 'bestiario') bookRoom();
    else if (params.get('base') === 'oficina') garage(params.get('previa')==='1');
    else if (params.get('base') === 'equipamentos') {
      const slot = params.get('espaco');
      inventory(Object.hasOwn(Equipment.slots, slot) ? slot : null);
    } else if (params.get('base') === 'forja') forge();
  }
  el('solo').onclick = () => GameMotion.tab('.mode',()=>selectJourney('solo'));
  el('duo').onclick = () => GameMotion.tab('.mode',()=>selectJourney('dupla'));
  selectJourney(initialJourney(), true);
  window.addEventListener('focus', () => {
    if (
      ready &&
      ['home', 'map', 'garage', 'inventory', 'forge', 'bestiary', 'specimen'].includes(state)
    )
      Campaign.refresh();
  });
  function start() {
    if (!ready || (!training && selected > Campaign.cleared(difficulty))) return;
    initAudio();
    const stats = Balance.stats(Campaign.profile.levels);
    const integrity = stats.maxIntegrity;
    Arena.setSector(selected);
    game = {
      sector: selected,
      difficulty,
      rules: Balance.combatRules(modes[difficulty], duo),
      training,
      duel,
      rareWave: rarePractice ? 1 : duel || waveThreeTest || trialElement ? 0 : RareCreatures.rollWave(),
      pendingKills: null,
      gold: 0,
      traps: [],
      ...stats,
      players: [],
      enemies: [],
      pools: [],
      drops: [],
      items: {},
      arcs: [],
      wave: duel === 'mini' ? 5 : duel === 'boss' ? 9 : waveThreeTest ? 2 : trialElement ? trialWave - 1 : 0,
      pending: 0,
      spawnIn: 0,
      kills: 0,
      chains: 0,
      bursts: [],
      jumps: [],
      overloads: [],
      boss: null,
      mini: null,
      bossArrival: null,
      bossRemaining: false,
      gates: [],
      lastGates: [],
    };
    for (let i = 0; i < (duo ? 2 : 1); i++) {
      const kit = Equipment.bonuses(Campaign.gear, i);
      game.players.push({
        index: i,
        outfit: Equipment.outfit(Equipment.loadout(Campaign.gear, i)),
        kit,
        x: 8 + i * (waveThreeTest ? 2.5 : 1.2),
        y: 6.5,
        hp: integrity,
        maxHp: integrity,
        segmentChangedAt: Array(Math.ceil(integrity)).fill(-Infinity),
        segmentHealed: Array(Math.ceil(integrity)).fill(false),
        shot: 0,
        spray: 0,
        safe: 0,
        firstShield: kit.shield,
        slots: [],
        hit: 0,
        headingX: waveThreeTest && i === 0 ? -1 : 1,
        headingY: waveThreeTest && i === 1 ? 1 : -1,
        walkBlend: 0,
        weapon: duel
          ? weapons.pistol3
          : waveThreeTest
            ? i
              ? weapons.chain
              : weapons.pistol2
            : servicePistol(i),
        intervalScale: 1,
        emitterLevel: 0,
        power: 0,
        pistolPower: 0,
        recoil: 0,
        gait: 0,
        radius: 2.65,
        jump: 3.6,
      });
    }
    if (trialElement) {
      for (const p of game.players) {
        Object.assign(p, testLoadout(p.index));
        if (demoSlots.length) {
          p.slots = demoSlots.slice();
          p.gearBoost = p.cometBoost = testMax;
        }
      }
    }
    Expedition.init(game,training ? practiceRoles : Campaign.extra.roles,Campaign.extra.numbers);
    if (trialElement && endlessTrial) {
      game.wave = 10;
      game.endless = true;
    }
    nextWave();
    if (waveThreeTest) {
      // Stage two packs so the wave-three test starts with enemies in the arena.
      for (let group = 0; group < 2; group++) {
        const first = game.enemies.length;
        spawn();
        for (let i = first; i < game.enemies.length; i++) {
          const slot = i - first;
          const e = game.enemies[i];
          e.x = (group ? 12.4 : 4.1) + (slot % 3) * 0.71;
          e.y = (group ? 8.8 : 3.5) + Math.floor(slot / 3) * 0.73 + (slot % 2) * 0.24;
        }
      }
      game.lastGates = [];
      game.doorAge = 1;
    }
  }
  function nextWave() {
    game.wave++;
    Elements.reset(game);
    Passives.reset(game, clock);
    const found = Expedition.newWave(game, params.get('evento'));
    if (found.length) {
      game.found.push(...found);
      if (!game.training) Campaign.configure(extra => {
        for (const i of found) extra.discovered |= 1 << i;
      });
    }
    game.floorMarks = [];
    game.bossRemaining = game.wave === waves.length || (game.endless && game.rank % 3 === 0);
    game.pending = Balance.waveCount(waves[Math.min(game.wave,10) - 1], game.sector, duo, game.rules) +
      Math.min(75, game.rank * 4);
    game.spawnIn = 1.05;
    game.overloads.length = 0;
    game.overloadIn = 4.1;
    game.overloadCount = 0;
    game.traps.length = 0;
    game.trapIn = game.wave === 1 ? 4.2 : 3.2;
    game.trapTurn = game.wave - 1;

    game.clearIn = 0.55;
    game.spawnGroup = 0;
    game.warned = false;
    game.lastGates = [];
    game.gates = nextGates();
    game.doorAge = 1;
    game.bursts.length = 0;
    game.pools = [];
    game.arcs = [];
    const awakening=[];
    for (const p of game.players) {
      if (!p.hp) setIntegrity(p, 2);
      else if (game.wave > 1 && game.wave % 2 === 1) setIntegrity(p, p.hp + 1);
      p.safe = p.role===0 ? 1.8 : 1.5;
      p.spray = p.shot = p.recoil = p.walkBlend = 0;
      if (p.weapon.ultimate && p.transformedAt === undefined) {
        p.transformedAt = clock;
        awakening.push(p);
        tone(520, 1040, .34, 'triangle', .057);
        tone(780, 1560, .5, 'sine', .042);
      }
    }
    setState('play');
    if (awakening.length) {
      const banner = el('awakening');
      banner.querySelector('img').src='equip-'+awakening[0].weapon.art+'.webp';
      banner.querySelector('strong').textContent=awakening.map(p=>p.weapon.name).join(' + ');
      banner.hidden=false;
      game.spawnIn=1.55;
    }
    if (game.duel) {
      game.pending = 0;
      callBoss(game.duel === 'mini' ? 'roller' : 'dynamo');
      return;
    }
    if (game.wave === 6) {
      callBoss('roller');
      return;
    }
    const waveNotice =
      {
        3: 'LEBRES · ELAS CORTAM CAMINHO',
        4: game.sector
          ? Campaign.sectors[game.sector].trap.toUpperCase()
          : 'SOBRECARGA · OBSERVE O CHÃO',
        5: 'ARÍETE · DESVIE DA FAIXA VERMELHA',
        [waves.length]: 'ONDA FINAL · ' + Guardians.title(game.sector, true).toUpperCase(),
      }[game.wave] ||
      'ONDA ' +
        waveNumber(game.wave) +
        ' / ' +
        (duo ? 'DUPLA' : game.players[0].weapon.name.toUpperCase());
    announce(
      game.wave === 1 && game.sector
        ? Campaign.sectors[game.sector].name.toUpperCase() +
            ' · ' +
            Campaign.sectors[game.sector].trap
        : waveNotice,
      1.8,
    );
    if (game.event) announce(Expedition.events[game.event].join(' · '),2.8);
    if (found.length) {
      announce('✦ '+found.map(i=>Expedition.combos[i][0]).join(' + '),2.4);
      GameMotion.select(el('notice'));
    }
    tone(290, 560, 0.14);
  }
  function home() {
    game = null;
    setState('home');
  }
  function pause() {
    if (state !== 'play') return;
    setState('pause');
    dialog(
      'Pausa',
      'Partida pausada',
      ['Nível '+game.level+' · Crítico '+Balance.format(5.5+(game.level-1)*.5)+'% · Dano ×1,65',
        ...(game.active.length ? ['✦ '+game.active.map(i=>Expedition.combos[i][0]).join(' · ')] : []),
        ...game.players.map(p=>'P'+(p.index+1)+' · '+Expedition.roles[p.role][0]+(p.relic>=0?' · '+Expedition.relics[p.relic][0]:'')+
          ' · '+Math.round(p.stats.damage)+' de dano · '+p.stats.kills+' abates'),
        ...game.players.flatMap(p => p.slots.map(id => {
        const n = p.traits[id], data = Passives.catalog[id];
        return (duo ? 'P' + (p.index + 1) + ' · ' : '') +
          (n === 3 ? '✦ ' + data.final : data.name + (n === 1 ? ' I' : ' II')) + ' · ' + data.notes[n - 1];
      }))],
      [
        ['Continuar', () => setState('play')],
        ['Números de dano · '+(game.numbers?'Ligados':'Desligados'), () => {
          game.numbers=!game.numbers;
          const show=game.numbers;
          if (!game.training) Campaign.configure(s=>{s.numbers=show;});
          setState('play');pause();
          el('modalBtns').children[1].focus();
        }],
        ['Ver controles', showHelp],
        ['Voltar ao início', home],
      ],
    );
  }
  function showHelp() {
    if (!['play', 'home', 'pause'].includes(state)) return;
    helpReturn = state;
    focusReturn = document.activeElement;
    setState('help');
    dialog(
      'Manual de operação',
      'Controles',
      [
        'PC · Mova com WASD. Mire com o mouse e segure o botão esquerdo ou Espaço para atirar. E lança espuma onde você aponta.',
        'Só no teclado · Mova para apontar e use Espaço para atirar. A assistência de mira cobre até 18° para cada lado. No Solo, as setas também movem.',
        'Dupla · P1 usa WASD, mouse ou Espaço para o tiro, e E para espuma. P2 usa as setas, Enter para disparar e Shift direito para espuma.',
        'No toque · Aponte com o direcional, segure Tiro ou Choque e toque em Espuma.',
        'Os portões acesos anunciam a horda. Na subestação, as descargas começam na quarta onda. Nos outros setores, a armadilha local marca o chão antes de agir.',
        'Na oficina, melhore a pistola ou toque em Trocar de arma para escolher choque, fogo ou gelo.',
        'Quatro melhorias na mesma arma liberam a carta dourada da forma máxima. Espuma e apoios evoluem à parte.',
        'Após a onda 2, escolha Órbita ou Cometa. O segundo apoio entra na onda 6. Ambos atacam sozinhos e evoluem nesta fase.',
        'Após as ondas 3 e 5, escolha uma passiva extra. Você pode trocar o trio uma vez por escolha. As passivas chegam ao máximo nas ondas 7 e 9. Consulte os efeitos na pausa.',
        'Depois da carta dourada, procure Serra Planetária e Chuva de Cometas para transformar os dois apoios.',
        'Veja os pares em Sinergias. Derrote elites para ganhar ouro extra e XP. Cada nível aumenta em 0,5 ponto percentual a chance de crítico.',
        'Na Dupla, lutem perto para ganhar 12% de cadência. Fique junto do parceiro caído para reanimá-lo. Contra o guardião, ocupem os dois círculos azuis ao mesmo tempo.',
        'Na onda 4, escolha uma relíquia ou passe. O mercador aceita apenas ouro recolhido nesta fase. Após a vitória, continue no infinito para disputar o recorde da jornada.',
        'Cada jogador escolhe por conta própria. Você recupera um ponto de integridade ao entrar nas ondas 3, 5, 7 e 9.',
        'Passe sobre corações para recuperar vida e sobre caixinhas roxas para recolher equipamentos comuns. Bichinhos raros deixam moedas e um equipamento de Raro a Mítico, conforme a fase. Na base, equipe as peças ou funda dez da mesma raridade.',
        'As moedas recolhidas na campanha ficam na carteira da equipe mesmo após uma derrota. Gaste o ouro na oficina da base. Uma vitória libera a fase seguinte.',
        Guardians.title(selected, true) + ' · ' + Guardians.briefing(selected, true),
      ],
      [['Entendi', closeHelp]],
    );
  }
  function closeHelp() {
    if (helpReturn === 'pause') {
      setState('play');
      pause();
    } else {
      setState(helpReturn);
      if (helpReturn === 'home') focusReturn?.focus();
    }
  }
  el('start').onclick = start;
  el('pause').onclick = pause;
  el('help').onclick = showHelp;
  el('sound').onclick = () => {
    sound = !sound;
    el('sound').setAttribute('aria-pressed', String(sound));
    el('sound').setAttribute('aria-label', sound ? 'Desativar som' : 'Ativar som');
    el('sound').lastElementChild.textContent = sound ? 'Som ligado' : 'Som desligado';
    el('sound').firstElementChild.textContent = sound ? '◖))' : '◖×';
    if (sound) {
      initAudio();
      tone(420, 580, 0.09);
    }
    machineVolume();
  };
  function supportSummary(p, wave) {
    if (!p.firstSupport) return '';
    const names = [];
    for (const kind of ['orbit', 'comet']) {
      const rank = Balance.supportLevel(p, kind, wave);
      if (kind === 'orbit' && p.gearBoost) names.push('Serra Planetária');
      else if (kind === 'comet' && p.cometBoost) names.push('Chuva de Cometas');
      else if (rank) names.push(Balance.supports[kind].name + ' ' + ['','I','II','III'][rank]);
    }
    return names.join(' + ');
  }
  function nextChoice() {
    choiceIndex++;
    if (choiceIndex < game.players.length) upgrade();
    else if (game.wave===game.shopAt) merchant();
    else nextWave();
  }
  function merchant() {
    const run=game;
    let busy=false;
    async function buy(price, apply, index) {
      if (busy || state!=='upgrade' || run!==game || run.gold<price) return;
      const target=GameMotion.point(el('modalBtns').children[index].querySelector('.upgrade-art'));
      busy=true;
      for (const b of el('modalBtns').children) b.disabled=true;
      const paid=run.training || await Campaign.spend(price);
      if (game!==run) return;
      if (!paid) {
        run.shopAt=0;
        nextWave();
        announce('Saldo insuficiente · Ouro preservado');
        return;
      }
      run.gold-=price;
      run.spent+=price;
      apply();
      nextWave();
      GameMotion.coins(el('goldHud'),target,3);
      GameMotion.label(target,'−'+price,'money');
    }
    const price=game.wave===2 ? 3 : 8;
    const canHeal=game.players.some(p=>p.hp && p.hp<p.maxHp);
    dialog('Ouro da partida · '+game.gold,'Mercador misterioso',
      ['Uma compra para a equipe. A oferta vale só nesta fase.'],[
        ['Kit de campo',canHeal && game.gold>=price ? ()=>buy(price,()=>{
          for(const p of game.players) if(p.hp) setIntegrity(p,p.hp+2);
        },0) : null,price+' ouro · Cura 2 de vida de cada jogador ativo.','vampiro'],
        ['Bobina reserva',game.gold>=price+2 ? ()=>buy(price+2,()=>{
          for(const p of game.players) p.firstShield+=2;
        },1):null,(price+2)+' ouro · Absorve até 2 do próximo golpe de cada jogador.','escudo'],
        ['Seguir viagem',nextWave,'Guarde o ouro.'],
      ]);
  }
  function relicChoice(p) {
    const ids=[0,1,2,3].filter(i=>i!==3 || !game.players.some(other=>other.relic===3));
    const picks=[ids.splice(Math.floor(Math.random()*ids.length),1)[0],ids[Math.floor(Math.random()*ids.length)]];
    const choose=id=>{
      if (state!=='upgrade' || game.players[choiceIndex]!==p) return;
      if (id<0) return nextChoice();
      Expedition.equip(p,id);
      GameMotion.card(el('modalBtns').querySelector('[data-relic="'+id+'"]'),'+1 relíquia',nextChoice);
    };
    dialog('Achado da onda 04'+(duo?' · P'+(p.index+1):''),'Escolha uma relíquia',
      ['O efeito dura até o fim da tentativa.'],[
        ...picks.map(id=>[Expedition.relics[id][0],()=>choose(id),Expedition.relics[id][1]]),
        ['Passar',()=>choose(-1),'Mantenha sua configuração.'],
      ]);
    picks.forEach((id,i)=>{
      const b=el('modalBtns').children[i];
      b.dataset.relic=id;
      b.prepend(atlas(12+id));
    });
  }
  function showSlots(p, wave) {
    if (!p.slots.length) return;
    const row = document.createElement('div');
    row.className = 'traits';
    p.slots.forEach((id, i) => {
      const data = Passives.catalog[id];
      const level = Passives.levelAt(i, wave);
      const badge = document.createElement('span'), icon = new Image();
      icon.src = 'equip-' + id + '.webp';
      icon.alt = '';
      badge.className = level === 3 ? 'evolved' : '';
      badge.title = data.notes[level - 1];
      badge.append(icon, level === 3 ? '✦ ' + data.final : data.name + (level === 1 ? ' I' : ' II'));
      row.append(badge);
    });
    el('modalText').append(row);
  }
  function passiveChoice(p, wave, deck, offset = 0) {
    const slot = p.slots.length;
    const valid = () => state === 'upgrade' && game.players[choiceIndex] === p &&
      game.wave === wave && p.slots.length === slot;
    const hand = deck.slice(offset, offset + 3);
    dialog(
      'Bônus da onda ' + waveNumber(wave) + (duo ? ' / P' + (p.index + 1) : ''),
      'Escolha uma passiva',
      [slot===2 ? 'Bolso dimensional · Evolui na onda 9 e chega ao máximo na 10.'
        : 'Evolui na onda ' + (wave + 3) + ' e chega ao máximo na ' + (wave + 4) + '.'],
      hand.map(id => {
        const data = Passives.catalog[id];
        return [data.name, () => {
          if (!valid()) return;
          p.slots.push(id);
          tone(560, 910, .16, 'sine');
          GameMotion.card(el('modalBtns').querySelector('[data-art="'+id+'"]'),'+1 passiva',nextChoice);
        }, data.notes[0], id];
      }),
    );
    showSlots(p, wave + 1);
    for (const button of el('modalBtns').children) {
      const data = Passives.catalog[button.dataset.art];
      button.style.setProperty('--glow', data.color);
      const hint = document.createElement('span');
      hint.className = 'final-hint';
      hint.textContent = '✦ ' + data.final;
      button.append(hint);
    }
    if (!offset && deck.length >= 6) {
      const reroll = document.createElement('button');
      reroll.id = 'reroll';
      reroll.textContent = 'Trocar trio · 1 grátis';
      reroll.onclick = () => { if (valid()) passiveChoice(p, wave, deck, 3); };
      el('modalText').append(reroll);
    }
  }
  function upgrade(branch = null) {
    setState('upgrade');
    const p = game.players[choiceIndex];
    const wave = game.wave;
    const options = branch || workshopOptions(p, wave === waves.length - 1, wave);
    const support = !p.firstSupport && options[0].art === 'orbit';
    const readyToEvolve = !!options[0].ultimate;
    const remaining = waves.length - wave - Number(!p.firstSupport);
    const briefing = wave === waves.length - 1
      ? Guardians.title(game.sector, true) + ' · ' + Guardians.briefing(game.sector, true)
      : wave === 5
        ? Guardians.title(game.sector, false) + ' abre a sexta onda. ' + Guardians.briefing(game.sector, false)
        : wave === 4
          ? 'A Aríete trava uma faixa no chão antes de investir.'
          : '';
    const next = supportSummary(p, wave + 1);
    const lines = branch
      ? [remaining >= 5
          ? 'A arma escolhida substitui a pistola e começa com 1 de 4 melhorias.'
          : 'A troca é definitiva. Já não há ondas suficientes para a forma máxima do novo elemento.']
      : support
        ? ['O primeiro apoio chega na próxima onda e evolui até o nível III. O outro entra na onda 6.', ...lootSummary()]
        : [p.weapon.name + (next ? '  ·  ' + next : '') + '  ·  Onda ' + waveNumber(wave + 1),
            ...(briefing ? [briefing] : []), ...lootSummary()];
    dialog(
      'Onda ' + waveNumber(wave) + ' concluída' + (duo ? ' / P' + (p.index + 1) : ''),
      branch ? 'Escolha o elemento' : support ? 'Qual apoio vem primeiro?'
        : readyToEvolve ? 'Evolução máxima' : 'Escolha uma melhoria',
      lines,
      options.map((u,optionIndex) => [
        u.title,
        () => {
          if (state !== 'upgrade' || game.players[choiceIndex] !== p || game.wave !== wave) return;
          if (u.choices) return upgrade(u.choices);
          const button=el('modalBtns').children[optionIndex];
          const feedback=u.ultimate?'Máximo':support?'+1 apoio':branch?'Equipado':'+1';
          GameMotion.card(button,feedback,()=>{
            u.apply(p);
            if (wave===4) return relicChoice(p);
            if (wave === 3 || wave === 5 || (wave===7 && p.relic===2))
              return passiveChoice(p, wave, Passives.draw(p));
            nextChoice();
          });
        },
        u.desc,
        u.art ?? p.weapon.kind,
      ]),
    );
    if (!branch) showSlots(p, wave + 1);
    if (readyToEvolve) {
      Grip.warmFinals();
      const card = el('modalBtns').firstElementChild;
      card.classList.add('ultimate-card');
      const boost = document.createElement('span');
      boost.className = 'final-damage';
      boost.textContent = '✦ ' + options[0].damage;
      card.append(boost);
    } else if (!branch && !p.weapon.ultimate && Balance.mastery(p) + remaining >= 5) {
      const rank = Balance.mastery(p);
      if (rank >= 3) Grip.warmFinals();
      const track = document.createElement('div');
      track.className = 'mastery';
      const goal = Balance.finals[Balance.finalKind(p)].name;
      const meter = document.createElement('span');
      meter.setAttribute('aria-hidden', 'true');
      for (let i = 0; i < 4; i++) {
        const slot = document.createElement('i');
        if (i < rank) slot.className = 'filled';
        meter.append(slot);
      }
      track.append('✦ ' + goal, meter, rank + '/4 melhorias');
      el('modalText').append(track);
    }
    if (branch) {
      if (remaining >= 5) for (const card of el('modalBtns').children) {
        const goal = document.createElement('span');
        goal.className = 'final-hint';
        const kind = card.dataset.art === 'shock' ? 'chain' : card.dataset.art;
        goal.textContent = '✦ ' + Balance.finals[kind].name;
        card.append(goal);
      }
      const back = document.createElement('button');
      back.id = 'backToKit';
      back.textContent = '‹ Voltar às melhorias';
      back.onclick = () => {
        upgrade();
        el('modalBtns').querySelector('[data-art="elements"]')?.focus({ preventScroll: true });
      };
      el('modalText').append(back);
    }
  }
  function lootSummary() {
    const items = Object.entries(game.items);
    return items.length
      ? [
          'Equipamentos recolhidos · ' +
            items
              .map(([id, n]) => Equipment.label(Equipment.byId.get(id)) + (n > 1 ? ' ×' + n : ''))
              .join(', '),
        ]
      : [];
  }
  function recordWave() {
    if (!game.endless || game.training) return;
    const key = game.difficulty+'-'+game.sector, wave=game.wave;
    return Campaign.configure(extra=>{extra.records[key]=Math.max(extra.records[key] || 0,wave);});
  }
  function addReport() {
    const report=document.createElement('div');
    report.className='run-report';
    for(const p of game.players) {
      const s=p.stats,row=document.createElement('div');
      const title=document.createElement('strong');
      title.textContent='P'+(p.index+1)+' · '+Expedition.roles[p.role][0]+' · '+p.weapon.name;
      const details=document.createElement('small');
      details.textContent=s.kills+' abates · '+Math.round(s.damage)+' de dano · '+s.critical+' críticos · '+
        Balance.format(s.heal)+' de cura'+(duo?' · '+s.assists+' assistências · '+s.saves+' resgates':'');
      row.append(atlas(p.role),title,details);
      report.append(row);
    }
    const best=Object.keys(game.items).map(id=>Equipment.byId.get(id)).sort((a,b)=>b.tier-a.tier)[0];
    if(best){
      const label=document.createElement('strong');
      label.textContent='✦ Melhor achado · '+Equipment.label(best);
      label.style.color=Equipment.tiers[best.tier].color;
      report.append(label);
    }
    if (game.found.length) {
      const skills=document.createElement('strong');
      skills.textContent='✦ '+game.found.map(i=>Expedition.combos[i][0]).join(' · ');
      report.append(skills);
    }
    el('modalText').prepend(report);
  }
  async function finish(win) {
    if (state !== 'play') return;
    setState(win ? 'won' : 'lost');
    tone(win ? 440 : 210, win ? 880 : 60, 0.35);
    const stage = game.sector,
      final = win && stage === Campaign.sectors.length - 1,
      savedRun = game;
    const nextMode = modeKeys[modeKeys.indexOf(savedRun.difficulty) + 1];
    if (win) {
      const loose = game.drops.reduce((n, d) => n + (d.kind === 'gold' ? d.value : 0), 0);
      for (const drop of game.drops) if (drop.kind === 'item') collectGear(drop);
      game.drops = game.drops.filter((d) => d.kind !== 'gold' && d.kind !== 'item');
      if (loose) awardGold(loose);
      if (!game.training) await Campaign.clear(stage, game.difficulty);
      if (game !== savedRun) return;
    }
    dialog(
      (game.training ? 'Treino · ' : 'Fase ' + waveNumber(stage + 1) + ' · ') +
        Campaign.sectors[stage].name +
        ' · ' +
        game.rules.name,
      game.endless ? 'Infinito · Onda '+game.wave : win && game.training
        ? 'Treino concluído'
        : final
          ? 'Rede restaurada'
          : win
            ? 'Setor seguro'
            : 'Fim da tentativa',
      [
        (win
          ? 'Vitória sobre ' +
            Guardians.title(stage, game.duel !== 'mini') +
            '. ' +
            (game.duel ? '' : trialElement ? 'Treino de arma concluído. ' : waves.length + ' ondas contidas. ')
          : 'Você chegou à onda ' + game.wave + '. ') +
          game.kills +
          ' infectados neutralizados e ' +
          game.chains +
          ' saltos de choque.',
        ...(game.endless ? ['Recorde deste setor · Onda '+Math.max(game.wave,Campaign.extra.records[game.difficulty+'-'+stage]||0)] : []),
        ...lootSummary(),
        game.training
          ? 'Ouro de treino · ' + game.gold
          : 'Ouro guardado nesta tentativa · ' + game.gold,
      ],
      [
        ...(win && !game.duel ? [['Continuar no infinito',()=>{
          if (state!=='won' || game!==savedRun) return;
          game.endless=true;
          nextWave();
          recordWave();
        },'Mantenha suas melhorias. A cada três ondas, dois chefes lutam juntos.']]:[]),
        ...(win && !game.training && !final
          ? [
              [
                'Avançar para ' + Campaign.sectors[stage + 1].name,
                () => {
                  chooseSector(stage + 1, false);
                  start();
                },
              ],
            ]
          : []),
        ...(win && !game.training && final && nextMode
          ? [['Continuar no ' + modes[nextMode].name, () => changeDifficulty(nextMode)]]
          : []),
        ['Jogar novamente', start],
        ['Oficina da equipe', garage],
        ['Equipamentos', () => inventory()],
        ['Bestiário', () => bookRoom()],
        ['Mapa de fases', mapRoom],
        ['Escolher modo', home],
      ],
    );
    addReport();
    const earnings=el('modalText').lastElementChild;
    const total=document.createElement('b');
    earnings.className='run-earnings';
    earnings.textContent=game.training?'Ouro de treino':'Ouro guardado';
    const coin=document.createElement('i');
    coin.className='bench-coin';
    earnings.append(coin,total);
    GameMotion.count(total,0,game.gold,.08);
    if (game.gold) GameMotion.pulse(coin,1.24,.23);
  }

  const entrances = [
    [8.7, 0.35],
    [0.35, 6],
    [17.6, 6.5],
    [8.7, 12.6],
  ];
  function callBoss(kind) {
    // Pick the most distant gate from the closest living player, including in co-op.
    let gate = 0,
      best = -1;
    entrances.forEach(([x, y], i) => {
      const closest = Math.min(
        ...game.players.filter((p) => p.hp > 0).map((p) => Math.hypot(p.x - x, p.y - y)),
      );
      if (closest > best) {
        best = closest;
        gate = i;
      }
    });
    game.bossArrival = kind;
    const arrival = el('arrival');
    const major = kind === 'dynamo';
    arrival.style.setProperty('--entrance', (game.sector*33+(major?12:186))+'deg');
    arrival.dataset.sector=game.sector;
    arrival.style.setProperty('--slide', (game.sector%2?1:-1)*(12+game.sector*2)+'px');
    arrival.querySelector('.sector-icon')?.remove();
    arrival.prepend(guardianIcon(game.sector, major));
    arrival.querySelector('small').textContent =
      'Onda ' + waveNumber(game.wave) + (major ? ' · Guardião' : ' · Minichefe');
    arrival.querySelector('strong').textContent = Guardians.title(game.sector, major) +
      (major && game.endless ? ' + '+Guardians.title(game.sector,false) : '');
    arrival.hidden = false;
    if (kind === 'dynamo') game.pending = 1;
    game.gates = [gate];
    game.spawnIn = 1.6;
    game.warned = false;
    game.overloads.length = 0;
    game.traps.length = 0;
    game.clearIn = 0.65;
    announce(
      'ONDA ' +
        waveNumber(game.wave) +
        ' · ' +
        Guardians.title(game.sector, kind === 'dynamo').toUpperCase() +
        ' NO PORTÃO',
      1.55,
    );
    tone(95+game.sector*8, (major?195:265)+game.sector*19, 0.5, 'triangle', 0.09);
    hud();
  }
  const bossMoves = {
    lane: 'Investida',
    pulse: 'Pulso de repulsão',
    cross: 'Descarga em cruz',
    ring: 'Anel de indução',
    clamp: 'Pinça magnética',
    bolt: 'Raio de retorno',
  };
  function updateBossHud() {
    const boss = game?.boss?.hp > 0 ? game.boss : game?.mini,
      node = el('bossHud');
    const visible = state === 'play' && boss?.hp > 0;
    node.hidden = !visible;
    if (!visible) return;
    node.classList.toggle('weak-point', boss.attack?.phase === 'recover');
    const bar = el('bossHp');
    if (bar.max !== boss.maxHp) bar.max = boss.maxHp;
    if (bar.value !== boss.hp) bar.value = boss.hp;
    const name = el('bossName');
    const second=el('secondBoss');
    second.hidden=!(game.mini?.hp>0 && game.boss?.hp>0);
    if (!second.hidden) {
      second.firstElementChild.textContent=Guardians.title(game.sector,false);
      second.lastElementChild.max=game.mini.maxHp;
      second.lastElementChild.value=game.mini.hp;
    }
    if (game.relay) {
      name.textContent=Guardians.title(game.sector,true);
      el('bossMove').textContent='Circuito duplo';
      el('bossObjective').textContent='Um jogador em cada círculo azul por 0,7 s.';
      return;
    }
    if (boss.sector) {
      const [move, hint] = Guardians.status(boss);
      for (const [node, text] of [
        [name, boss.name],
        [el('bossMove'), move],
        [el('bossObjective'), hint],
      ])
        if (node.textContent !== text) node.textContent = text;
      return;
    }
    if (boss.kind === 'roller') {
      if (name.textContent !== 'Lastro') name.textContent = 'Lastro';
      const phase = boss.attack?.phase;
      const label =
        phase === 'windup'
          ? 'Preparando investida'
          : phase === 'dash'
            ? 'Investida'
            : phase === 'recover'
              ? 'Exausto'
              : 'Aproximando';
      const hint =
        phase === 'recover'
          ? 'Acerte o flanco exposto'
          : boss.hp <= boss.maxHp / 2
            ? 'Atenção à segunda faixa'
            : 'Desvie para o lado';
      if (el('bossMove').textContent !== label) el('bossMove').textContent = label;
      if (el('bossObjective').textContent !== hint) el('bossObjective').textContent = hint;
      return;
    }
    const title = 'Dínamo · ' + ['I', 'II', 'III'][boss.stage - 1];
    if (name.textContent !== title) name.textContent = title;
    const a = boss.attack;
    const label =
      !a || a.phase === 'rest'
        ? 'Núcleo blindado'
        : a.phase === 'recover'
          ? 'Núcleo exposto'
          : a.zone.shape === 'bolt'
            ? bossMoves.bolt
            : boss.beat + 1 + '/' + boss.sequence.length + ' · ' + bossMoves[a.zone.shape];
    if (el('bossMove').textContent !== label) el('bossMove').textContent = label;
    const hint =
      a?.phase === 'recover'
        ? 'Acerte o núcleo aberto'
        : a?.phase === 'tracking'
          ? (duo ? 'P' + (a.target + 1) + ' · ' : '') +
            (a.aligned ? 'Na placa · aguarde a trava' : 'Leve a mira até a placa')
          : a?.zone?.shape === 'bolt'
            ? 'Mira travada · saia do círculo!'
            : boss.primed
              ? 'Placa armada · atraia o raio'
              : 'Pise na placa e use espuma';
    const objective = el('bossObjective');
    if (objective.textContent !== hint) objective.textContent = hint;
  }
  function nextGates() {
    let primary = (game.wave + game.spawnGroup) % 4;
    if (game.wave >= 3 && game.spawnGroup % 2 === 1) {
      const living = game.players.filter((p) => p.hp > 0);
      const p = living[Math.floor(game.spawnGroup / 2) % living.length];
      const ahead = Encounters.ahead(p, 4.5);
      let best = Infinity;
      entrances.forEach(([x, y], gate) => {
        const d = Math.hypot(x - ahead.x, y - ahead.y);
        if (d < best) {
          best = d;
          primary = gate;
        }
      });
    }
    if (game.event === 'invasao') return [0,1,2,3];
    let every = waves[Math.min(game.wave,10) - 1].splitEvery;
    if (game.rules.flankFrom && game.wave >= game.rules.flankFrom) every = Math.min(every || 2, 2);
    if (duo && game.wave >= 4) every = 1;
    return every && game.pending > 1 && (game.spawnGroup + 1) % every === 0
      ? [primary, 3 - primary]
      : [primary];
  }
  function spawn() {
    if (game.bossArrival) {
      const [x, y] = entrances[game.gates[0]];
      if (game.bossArrival === 'roller') {
        game.mini = game.sector
          ? Guardians.make(game.sector, false, x, y, game.players.length)
          : Encounters.makeRoller(x, y, game.players.length);
      } else {
        game.boss = game.sector
          ? Guardians.make(game.sector, true, x, y, game.players.length)
          : Encounters.makeBoss(x, y, game.players.length, game.gates[0]);
        game.pending = 0;
        game.bossRemaining = false;
      }
      const guardian = game.bossArrival === 'roller' ? game.mini : game.boss;
      // The three cells of the Dínamo must have exact HP boundaries.
      const unit = guardian.kind === 'dynamo' ? 3 : 1;
      guardian.maxHp = unit * Math.round((guardian.maxHp * game.rules.bossHealth * (1+game.rank*.045)) / unit);
      guardian.hp = guardian.maxHp;
      game.enemies.push(guardian);
      if (guardian === game.boss && duo)
        game.relay={pads:[{x:5.5,y:6.5},{x:12.5,y:6.5}],progress:0};
      if (guardian === game.boss && game.endless) {
        const [mx,my]=entrances[(game.gates[0]+2)%4];
        game.mini=game.sector ? Guardians.make(game.sector,false,mx,my,game.players.length)
          : Encounters.makeRoller(mx,my,game.players.length);
        game.mini.hp=game.mini.maxHp=Math.round(game.mini.hp * game.rules.bossHealth * (1+game.rank*.035));
        game.enemies.push(game.mini);
      }
      game.lastGates = game.gates;
      game.gates = [];
      game.doorAge = 0;
      game.bossArrival = null;
      el('arrival').hidden = true;
      hud();
      return;
    }
    const wave = waves[Math.min(game.wave,10) - 1];
    const count = Math.min(game.pending, Balance.packSize(wave, duo));
    const gates = game.gates;
    game.lastGates = gates;
    game.doorAge = 0;
    for (let i = 0; i < count; i++) {
      const gate = gates[i % gates.length];
      const lane = Math.floor(i / gates.length);
      const inLane = Math.ceil((count - (i % gates.length)) / gates.length);
      const a = (lane - (inLane - 1) / 2) * 0.58 + (Math.random() - 0.5) * 0.18;
      const [gx, gy] = entrances[gate];
      const x = gx + (gate === 0 || gate === 3 ? a : 0),
        y = gy + (gate === 1 || gate === 2 ? a : 0);
      const kind = Balance.enemyKind(Math.min(game.wave,10), game.spawnGroup, i, count);
      const ram = kind === 'ram',
        heavy = kind === 'heavy',
        quick = kind === 'runner';
      const nearestPlayer = nearest({ x, y }, game.players, (p) => p.hp > 0);
      const health =
        (ram ? wave.hp + 6 : heavy ? wave.heavyHp : wave.hp) +
        Math.floor((game.sector * (Math.min(game.wave,10) + 2)) / 23);
      game.enemies.push({
        x,
        y,
        kind,
        styleIndex: (i + game.spawnGroup * 3 + game.sector + game.wave) % 4,
        cooldown: ram ? 0.22 : 0,
        hp: Math.round(health * game.rules.health),
        gait: Math.random() * 6,
        heavy,
        speed:
          wave.speed *
          (heavy ? 0.82 : quick ? 1.46 : 1) *
          (1 + Math.random() * 0.08) *
          (1 + game.sector * 0.023) *
          game.rules.speed,
        phase: Math.random() * 6,
        wet: 0,
        hit: 0,
        headingX: nearestPlayer.x - x,
        headingY: nearestPlayer.y - y,
      });
      Expedition.spawn(game,game.enemies[game.enemies.length-1],i);
    }
    if (game.rareWave === game.wave && game.spawnGroup === 1) {
      game.rareWave = 0;
      const rare = RareCreatures.make(game.sector, gates[0], entrances, duo);
      game.enemies.push(rare);
      announce('RARO · ' + RareCreatures.species[game.sector].name.toUpperCase(), 2);
      tone(640, 920, 0.19, 'sine', 0.06);
    }
    game.spawnGroup++;
    game.warned = false;
    game.pending -= count;
    game.gates = nextGates();
    game.spawnIn = (wave.interval * game.rules.spawnInterval) /
      (1 + game.sector * 0.04 + Math.min(.9,game.rank*.055));
    hud();
  }
  function nearest(p, list, accept = () => true) {
    let best = null,
      min = Infinity;
    for (const e of list) {
      if (!accept(e)) continue;
      const d = distance(p, e);
      if (d < min) {
        best = e;
        min = d;
      }
    }
    return best;
  }
  function rollDrop(enemy) {
    if (enemy.kind === 'rare') {
      const value = RareCreatures.species[enemy.habitat].gold;
      const stacks = 6,
        seed = Math.random() * Math.PI * 2;
      for (let i = 0; i < stacks; i++) {
        const angle = seed + (i * Math.PI * 2) / stacks;
        game.drops.push({
          kind: 'gold',
          treasure: true,
          value: Math.floor(value / stacks) + Number(i < value % stacks),
          x: clamp(enemy.x + Math.cos(angle) * 1.1, 0.35, 17.65),
          y: clamp(enemy.y + Math.sin(angle) * 1.1, 0.35, 12.65),
          life: 18,
          fromX: enemy.x,
          fromY: enemy.y,
        });
      }
      dropGear(enemy, true);
      game.bursts.push({ kind: 'treasure', x: enemy.x, y: enemy.y, age: 0, duration: 0.95, seed });
      announce(
        'TESOURO · ' +
          value +
          ' DE OURO + EQUIPAMENTO ' +
          Equipment.tiers[Equipment.rareTiers[enemy.habitat]].name.toUpperCase(),
        2,
      );
      tone(640, 1280, 0.19, 'sine', 0.045);
      return;
    }
    if (enemy === game.boss || enemy === game.mini) {
      game.drops.push({
        kind: 'gold',
        x: enemy.x,
        y: enemy.y,
        life: 12,
        value: Balance.bossGold(game.sector, enemy === game.boss, game.rules),
      });
      if (enemy === game.boss) return;
    }
    const limit = heartChance + crateChance + Balance.goldChance(duo);
    const { value: roll, lucky, doubleGold } = Passives.roll(enemy.defeatedBy, limit);
    if (lucky) burst(enemy.x, enemy.y, 'perk-sorte');
    if (roll >= heartChance && roll < heartChance + crateChance) {
      dropGear(enemy, false);
      return;
    }
    if (roll >= limit) return;
    game.drops.push({
      kind: roll < heartChance ? 'heart' : 'gold',
      value: Balance.goldValue(game.sector, enemy.heavy) * (doubleGold ? 2 : 1),
      x: enemy.x,
      y: enemy.y,
      life: 12,
    });
  }
  function dropGear(enemy, rare) {
    const itemId = Equipment.roll(
      rare,
      Campaign.gear.owned,
      game.items,
      enemy.habitat ?? game.sector,
    );
    game.drops.push({
      kind: 'item',
      itemId,
      treasure: rare,
      x: enemy.x,
      y: enemy.y,
      life: rare ? 18 : 12,
    });
  }
  function collectGear(drop) {
    const item = Equipment.byId.get(drop.itemId);
    game.items[item.id] = (game.items[item.id] || 0) + 1;
    if (!game.training) Campaign.collectItem(item.id);
    return item;
  }
  function awardGold(value) {
    if (game.contract) value*=2;
    game.gold += value;
    if (!game.training) Campaign.bank(value);
    el('goldHud').textContent = game.gold + ' ouro';
  }
  function updateDrops(dt) {
    for (let i = game.drops.length - 1; i >= 0; i--) {
      const drop = game.drops[i];
      drop.life -= dt;
      if (drop.life <= 0) {
        game.drops.splice(i, 1);
        continue;
      }
      if (drop.fromX !== undefined && drop.life > 17.6) continue;
      Passives.attract(drop, game.players, dt);
      const heart = drop.kind === 'heart';
      const range = drop.treasure ? 1.12 : 0.85;
      const player = nearest(drop, game.players, (p) =>
        p.hp > 0 && (!heart || p.hp < p.maxHp) && distance(p, drop) <= range + p.kit.pickupRange);
      if (!player) continue;
      game.drops.splice(i, 1);
      if (drop.kind === 'gold') {
        player.stats.coins++;
        const value=drop.value+Number(player.role===5 && player.stats.coins%5===0);
        awardGold(value);
        GameMotion.pickup(drop,value);
        if (game.active.includes(5)) player.fever=3;
        tone(880, 1180, 0.075, 'sine', 0.025);
      } else if (heart) {
        const received = 1 + player.kit.extraHeal + (player.role===4 ? .5 : 0);
        const recovered = Math.min(received, player.maxHp - player.hp);
        if (player.pact) {
          const owner=game.players.find(q=>q.hp && q.barrier>0);
          if (owner) owner.barrier=Math.max(0,owner.barrier-5*(received-recovered));
        }
        setIntegrity(player, player.hp + recovered);
        hud();
        GameMotion.pulse(el('health'),1.14);
        tone(520, 790, 0.16);
        if (noticeTime <= 0)
          announce(
            (duo ? 'P' + (player.index + 1) + ' · ' : '') +
              '+' +
              Balance.format(recovered) +
              ' de vida',
          );
      } else {
        const item = collectGear(drop);
        GameMotion.label(Arena.screenPoint(player),'+1','gain',0,0,-28);
        tone(720, 1020, 0.11, 'triangle');
        announce(Equipment.label(item), 1.8);
      }
    }
  }
  function weaponRange(player) {
    const { weapon, kit } = player;
    if (weapon.range) return weapon.range;
    return weapon.kind === 'pistol'
      ? 5.9 + (weapon.level - 1) * 0.4 + kit.pistolRange
      : 5.6 + kit.shockRange;
  }
  function aim(p, range) {
    const { headingX: dx, headingY: dy } = p;
    const length = Math.hypot(dx, dy) || 1;
    const threshold = length * minAimCosine;
    let e = null;
    let closest = range;
    for (const enemy of game.enemies) {
      if (enemy.hp <= 0) continue;
      const d = distance(p, enemy);
      if (!d || d > closest) continue;
      const tx = enemy.x - p.x,
        ty = enemy.y - p.y;
      if (dx * tx + dy * ty < threshold * d) continue;
      e = enemy;
      closest = d;
    }
    return {
      e,
      point: e || {
        x: p.x + (3 * Math.SQRT2 * p.headingX) / length,
        y: p.y + (3 * Math.SQRT2 * p.headingY) / length,
      },
    };
  }
  function mouseAim(p, range) {
    const length = Math.hypot(p.headingX, p.headingY) || 1;
    const dx = p.headingX / length,
      dy = p.headingY / length;
    let closest = range;
    let e = null;
    for (const enemy of game.enemies) {
      if (enemy.hp <= 0) continue;
      const x = enemy.x - p.x,
        y = enemy.y - p.y;
      const along = x * dx + y * dy;
      const radius = enemy === game.boss ? 0.95 : enemy.heavy ? 0.64 : 0.48;
      if (along > 0 && along <= closest && Math.abs(x * dy - y * dx) <= radius) {
        closest = along;
        e = enemy;
      }
    }
    return { e, point: e || { x: p.x + dx * range, y: p.y + dy * range } };
  }
  function burst(x, y, kind, target = null, source = null, delay = 0, chain = false) {
    if (kind==='perk-reacao' && game.active.includes(0))
      Expedition.field(game,'fire',{x,y},1.85,2.4,target);
    if (game.bursts.length >= 90) game.bursts.shift();
    game.bursts.push({
      x,
      y,
      kind,
      target,
      dx: source ? x - source.x : 0,
      dy: source ? y - source.y : 0,
      age: -delay,
      chain,
      duration: kind === 'fall'
        ? Arena.timing.fallLife * (target.heavy || target.major || target.kind === 'roller' ? 1.2 : 1)
        : 0.32,
      seed: Math.random() * 6.28,
    });
  }
  function trace(a, b, kind, elapsed = 0, owner = a) {
    const duration = kind === 'pistol'
      ? Arena.timing.caseLife
      : kind === 'pierce' ? Arena.timing.tracerLife : Arena.timing.arcLife;
    game.arcs.push({
      x: a.x,
      y: a.y,
      tx: b.x,
      ty: b.y,
      sourceActor: kind === 'jump' ? a : null,
      shooter: a.index !== undefined ? a : null,
      targetActor: kind === 'jump' ? b : null,
      ultimate: !!owner.weapon?.ultimate,
      kind,
      life: duration - elapsed,
      duration,
      seed: Math.random() * 6.28,
    });
  }
  function strike(e, source, damage, electric, shooter = source, delay = 0, effect = null) {
    if (e.hp <= 0) return false;
    damage=Expedition.beforeHit(game,e,shooter,damage,electric,effect);
    if (!damage) return false;
    if (!electric && !effect && e.kind === 'rare') damage += shooter.kit.rareDamage;
    const dealt = e.sector
      ? Guardians.strike(e, damage, game.damageBonus)
      : Encounters.strike(e, damage, electric, game.damageBonus);
    if (!dealt) {
      if (e === game.boss) e.shieldHit = 0.14;
      return false;
    }
    const before=e.hp;
    e.hp = Math.max(0, Balance.roundHp(e.hp - Balance.roundHp(dealt)));
    Expedition.afterHit(game,e,shooter,before-e.hp);
    if (e === game.boss || e === game.mini) updateBossHud();
    const impact = { at: clock + delay, dx: e.x - source.x, dy: e.y - source.y };
    if (effect) {
      impact.kind = effect;
      e.elementHit = impact;
    } else if (electric) {
      impact.chain = shooter.weapon.kind === 'chain';
      e.discharge = impact;
    } else {
      impact.strength = Math.min(1.22, 0.86 + dealt * 0.08);
      e.pistolImpact = impact;
    }
    if (e.hp === 0) {
      e.finalImpact = impact;
      e.defeatedBy = shooter;
    }
    const special = !effect && shooter.weapon.ultimate ? 'max-' + shooter.weapon.kind : null;
    burst(e.x, e.y, effect || special || (electric ? 'spark' : 'chip'), electric ? e : null, source, delay,
      shooter.weapon.kind === 'chain');
    if (electric) for (const f of game.pools) if (distance(f, e) <= f.r) f.charge = 0.32;
    return true;
  }
  function fire(p, requireTarget = false) {
    if (p.shot > 0 || (!game.pending && !game.enemies.length)) return;
    const weapon = p.weapon;
    const electric = weapon.kind === 'shock' || weapon.kind === 'chain';
    const target = p.index === 0 && mouse.active ? mouseAim : aim;
    const { e, point } = target(p, weaponRange(p));
    if (requireTarget && !e) return;
    Passives.echo(game, p, e, point);
    const rate=game.attackBonus*(p.relic===0?1.35:1)*(game.paired>0?1.12:1);
    p.shot = Math.min(p.shot, 0) + Balance.shotInterval(p, rate);
    p.recoil = weapon.kind === 'pistol' ? Arena.timing.pistolRecoil : Arena.timing.emitterRecoil;
    if (distance(p, point) > 0.001) {
      p.shotHeadingX = point.x - p.x;
      p.shotHeadingY = point.y - p.y;
    }
    if (weapon.kind === 'fire' || weapon.kind === 'ice') {
      Elements.launch(game, p, weapon.kind, point, e);
      if (weapon.ultimate) tone(weapon.kind === 'fire' ? 128 : 1480,
        weapon.kind === 'fire' ? 38 : 2100, .21, 'sine', .05);
      if (weapon.kind === 'fire') {
        tone(205, 54, .18, 'triangle', .09);
        tone(420, 100, .13, 'sawtooth', .021);
      } else {
        tone(1220, 660, .095, 'sine', .049);
        tone(1730, 1180, .14, 'triangle', .026);
      }
      return;
    }
    trace(p, point, weapon.kind);
    if (weapon.ultimate) tone(electric ? 220 : 860, electric ? 740 : 1720, .12, 'sine', .038);
    if (electric) {
      tone(680, 108, 0.18, 'sawtooth', 0.041);
      tone(128, 42, 0.25, 'sine', 0.12);
    } else {
      tone(172, 45, 0.068, 'triangle', 0.11);
      tone(1150, 190, 0.025, 'square', 0.024);
    }
    if (!e) return;
    const impactDelay = electric ? Arena.timing.dischargeTravel : Arena.timing.bulletTravel;
    strike(e, p, Balance.directDamage(p, e.wet > 0), electric, p, impactDelay);
    if (weapon.pierces) {
      const length = distance(p, e);
      if (length > 0.001) {
        const ux = (e.x - p.x) / length,
          uy = (e.y - p.y) / length;
        const second = nearest(e, game.enemies, (n) => {
          const dx = n.x - e.x,
            dy = n.y - e.y,
            forward = dx * ux + dy * uy;
          return (
            n !== e && n.hp > 0 && forward > 0 && forward <= 4 && Math.abs(dx * uy - dy * ux) <= 0.7
          );
        });
        if (second) {
          trace(e, second, 'pierce', -Arena.timing.bulletTravel, p);
          strike(second, e, Balance.directDamage(p, false), false, p, Arena.timing.bulletTravel * 1.7);
        }
        if (weapon.ultimate) {
          const lastHit = second || e;
          const bounce = nearest(lastHit, game.enemies, n => n.hp > 0 && n !== e &&
            n !== second && distance(lastHit, n) <= 3);
          if (bounce) {
            const wait = Arena.timing.bulletTravel * (second ? 1.7 : 1);
            trace(lastHit, bounce, 'pierce', -wait, p);
            strike(bounce, lastHit, Balance.directDamage(p, false) * .5, false, p, wait + .03);
          }
        }
      }
    }
    if (weapon.kind === 'chain') {
      game.jumps.push({
        owner: p,
        source: e,
        target: null,
        visited: new Set([e]),
        hits: 0,
        delay: Arena.timing.hopRest,
      });
    }
  }
  function advanceChain(packet, dt) {
    packet.delay -= dt;
    if (packet.delay > 0) return true;
    if (!packet.target) {
      const source = packet.source;
      const canJump = (n) => {
        if (n.hp <= 0 || packet.visited.has(n)) return false;
        const conductive = source.wet > 0 && n.wet > 0;
        return (
          (packet.hits < Balance.chain.dryHops || conductive) &&
          distance(source, n) <= (conductive ? packet.owner.jump : 2.1)
        );
      };
      const target = nearest(source, game.enemies, canJump);
      if (!target) return false;
      packet.target = target;
      packet.visited.add(target);
      trace(source, target, 'jump', -packet.delay, packet.owner);
      if (packet.owner.weapon.ultimate && packet.hits === 0) {
        packet.fork = nearest(source, game.enemies, canJump);
        if (packet.fork) {
          packet.visited.add(packet.fork);
          trace(source, packet.fork, 'jump', -packet.delay, packet.owner);
        }
      }
      packet.delay += Arena.timing.hopTravel;
      return true;
    }
    const target = packet.target;
    const extra = packet.owner.weapon.ultimate ? 1 : 0;
    if (packet.fork) {
      const fork = packet.fork;
      packet.fork = null;
      if (fork.hp > 0) {
        strike(fork, packet.source, (fork.wet > 0 ? Balance.chain.wetDamage : Balance.chain.dryDamage) + extra,
          true, packet.owner);
        packet.branched = true;
        game.chains++;
      }
    }
    if (target.hp <= 0) return false;
    strike(
      target,
      packet.source,
      (target.wet > 0 ? Balance.chain.wetDamage : Balance.chain.dryDamage) + extra,
      true,
      packet.owner,
    );
    game.chains++;
    packet.hits++;
    announce((extra ? 'TEMPESTADE ×' : 'DESCARGA EM CADEIA ×') +
      (packet.hits + 1 + Number(!!packet.branched)), 0.75);
    tone(440 + packet.hits * 85, 310 + packet.hits * 32, 0.07, 'triangle', 0.036);
    packet.source = target;
    packet.target = null;
    packet.delay += Arena.timing.hopRest;
    return packet.hits < Balance.chain.wetHops;
  }
  function spray(p, pointer = null) {
    if (p.spray > 0) return;
    p.spray = 4.6 - p.kit.foamHaste;
    const boss = game.boss;
    const arm =
      boss?.hp > 0 &&
      !boss.primed &&
      boss.attack?.phase !== 'recover' &&
      Encounters.onPlate(boss, p);
    const pad =
      boss?.major &&
      boss.attack?.phase !== 'recover' &&
      ['valve', 'roots', 'shadow'].includes(boss.mechanism)
        ? boss.pads.find((s) => !s.done && distance(s, p) <= 1.12)
        : null;
    const point = arm ? boss.plate : pad || pointer || aim(p, Infinity).point;
    if (arm) {
      boss.primed = true;
      updateBossHud();
      tone(420, 790, 0.19, 'sine', 0.06);
    }
    const d = distance(p, point),
      v = d ? Math.min(d, 6.4) / d : 0;
    const f = {
      x: clamp(p.x + (point.x - p.x) * v, 0.2, 17.8),
      y: clamp(p.y + (point.y - p.y) * v, 0.2, 12.8),
      sourceX: p.x,
      sourceY: p.y,
      r: (p.radius + p.kit.foamRadius) * (p.role===2?1.2:1),
      life: Arena.timing.foamLife,
    };
    game.pools.push(f);
    for (const e of game.enemies) if (distance(e, f) <= f.r) e.wet = 1.25;
    tone(520, 130, 0.23, 'triangle', 0.06);
  }
  const codeOn = (k) => (keys.has(k) ? 1 : 0);
  function advanceWalk(actor, oldX, oldY, dt, cadence) {
    const dx = actor.x - oldX,
      dy = actor.y - oldY,
      length = Math.hypot(dx, dy);
    const moving = length > 0.0001;
    if (moving) {
      actor.moveX = dx / length;
      actor.moveY = dy / length;
      actor.gait += length * cadence;
    }
    const strength = Math.min(
      1,
      length / Math.max(0.001, dt * (actor.index !== undefined ? 2 : 0.65)),
    );
    const blend = actor.walkBlend ?? 0;
    actor.walkBlend = blend + (strength - blend) * (1 - Math.exp(-dt * (moving ? 20 : 30)));
    if (actor.walkBlend < 0.004) actor.walkBlend = 0;
  }
  function readMovement(p) {
    const a = p.index === 0,
      arrows = !a || !duo;
    let sx =
      (a ? codeOn('KeyD') - codeOn('KeyA') + stick.x : 0) +
      (arrows ? codeOn('ArrowRight') - codeOn('ArrowLeft') : 0);
    let sy =
      (a ? codeOn('KeyS') - codeOn('KeyW') + stick.y : 0) +
      (arrows ? codeOn('ArrowDown') - codeOn('ArrowUp') : 0);
    const m = Math.max(1, Math.hypot(sx, sy));
    sx /= m;
    sy /= m;
    if ((!a || !mouse.active) && Math.hypot(sx, sy) > 0.1) {
      p.headingX = sx;
      p.headingY = sy;
    }
    return { x: sx, y: sy };
  }
  function pointWithMouse(p) {
    const point = Arena.pointerPosition(game, mouse.x, mouse.y);
    if (!point) return null;
    const x = point.x - p.x,
      y = point.y - p.y;
    if (Math.hypot(x, y) > 0.02) {
      p.headingX = x;
      p.headingY = y;
    }
    return point;
  }
  function playerStep(p, dt) {
    p.recoil = Math.max(0, p.recoil - dt);
    p.hit -= dt;
    p.safe -= dt;
    // Keep the fraction of the last frame only while firing, so small rate upgrades work at 30 Hz too.
    p.shot = p.shot > 0 ? p.shot - dt : 0;
    p.spray -= dt;
    if (!p.hp) return;
    const velocity = readMovement(p);
    const a = p.index === 0;
    const stride = Balance.playerSpeed * dt * game.moveBonus * (p.terrainSpeed ?? 1) *
      (p.relic===0 ? .85 : 1)*(p.fever>0?1.22:1);
    const oldX = p.x,
      oldY = p.y;
    p.x = clamp(p.x + velocity.x * stride, 0.35, 17.65);
    p.y = clamp(p.y + velocity.y * stride, 0.35, 12.65);
    const pointer = a && mouse.active ? pointWithMouse(p) : null;
    advanceWalk(p, oldX, oldY, dt, 3.68);
    const cover = !a && waveThreeTest && touchDevice && game.wave === 3;
    const shooting = a ? keys.has('Space') || heldZap || mouse.held : keys.has('Enter');
    if (a ? keys.has('KeyE') || heldSpray : keys.has('ShiftRight')) spray(p, pointer);
    if (shooting || cover) fire(p, !shooting);
    else p.shot = Math.max(0, p.shot);
  }
  function setIntegrity(p, value) {
    const next = Balance.roundHp(clamp(value, 0, p.maxHp));
    if (next === p.hp) return;
    for (let i = Math.floor(Math.min(p.hp, next)); i < Math.ceil(Math.max(p.hp, next)); i++) {
      p.segmentChangedAt[i] = clock;
      p.segmentHealed[i] = next > p.hp;
    }
    if (next>p.hp && p.stats) p.stats.heal+=next-p.hp;
    p.hp = next;
  }
  function hurtPlayer(p, amount) {
    if (!p.hp || p.safe > 0) return;
    if (Passives.block(game, p, burst)) {
      tone(920, 360, .19, 'triangle', .055);
      return;
    }
    const damage = Math.max(0, amount - p.firstShield) * game.incomingDamage;
    const shieldGrace = p.firstShield > 0 ? p.kit.shieldGrace : 0;
    if (p.firstShield > 0) {
      p.firstShield = 0;
      announce('Armadura absorveu parte do golpe', 0.9);
    }
    setIntegrity(p, p.hp - damage);
    p.safe = 1.15 + p.kit.grace + shieldGrace;
    p.hit = 0.2;
    tone(95, 48, 0.17, 'square', 0.038);
    hud();
    if (!game.players.some((player) => player.hp > 0)) finish(false);
    else if (!p.hp)
      announce(
        'P' +
          (p.index + 1) +
          ' · Aproxime-se para reanimar',
      );
  }
  function overloads(dt) {
    if (game.wave < 4 || game.bossArrival || game.boss || game.mini) return;
    const pressure = (Math.min(game.wave,10) - 4) / (waves.length - 4);
    game.overloadIn -= dt;
    if (game.overloadIn <= 0 && (game.pending || game.enemies.length)) {
      const live = game.players.filter((p) => p.hp > 0);
      const target = live[game.overloadCount % live.length];
      const targets = game.wave === waves.length ? live : [target];
      for (const p of targets)
        game.overloads.push({
          ...Encounters.ahead(p, game.overloadCount % 3 === 2 ? 0 : 3.6),
          r: 1.7 + pressure * 0.52,
          age: 0,
          warning: 1.33 - pressure * 0.21,
        });
      if (game.overloadCount === 0) announce('SOBRECARGA · SAIA DO CÍRCULO', 1.2);
      tone(380, 585, 0.18, 'triangle', 0.06);
      game.overloadCount++;
      game.overloadIn = (5.1 - pressure * 1.9) * game.rules.trapInterval;
    }
    for (const field of game.overloads) {
      const before = field.age;
      field.age += dt;
      if (before < field.warning && field.age >= field.warning) {
        tone(170, 58, 0.16, 'sine', 0.08);
        for (const p of game.players)
          if (distance(p, field) <= field.r) hurtPlayer(p, game.wave >= 7 ? 2 : 1);
      }
    }
    game.overloads = game.overloads.filter((field) => field.age < field.warning + 0.35);
  }
  const trapPitches = [0, 660, 300, 560, 220, 890, 260, 760, 480, 370];
  function signalTrap(sector) {
    const pitch = trapPitches[sector];
    tone(pitch, pitch * 1.25, 0.15, 'sine', 0.035);
  }
  function step(dt) {
    if (game.elapsed>1.35 && !el('awakening').hidden) el('awakening').hidden=true;
    const locked=game.relay;
    Expedition.step(game, dt, strike, hurtPlayer, setIntegrity);
    if (state!=='play') return;
    if (locked && !game.relay) {updateBossHud();tone(410,910,.28);}
    game.doorAge += dt;
    for (const b of game.bursts) b.age += dt;
    game.bursts = game.bursts.filter((b) => b.age < b.duration);
    if ((game.pending > 0 || game.bossArrival) && !game.mini && game.enemies.length<95) {
      game.spawnIn -= dt;
      if (!game.warned && game.spawnIn < 0.72) {
        tone(310, 280, 0.13, 'sine', 0.035);
        game.warned = true;
      }
      if (game.spawnIn <= 0) spawn();
    }
    for (const f of game.pools) {
      f.life -= dt;
      f.charge = Math.max(0, (f.charge || 0) - dt);
    }
    game.pools = game.pools.filter((f) => f.life > 0);
    for (const a of game.arcs) a.life -= dt;
    game.arcs = game.arcs.filter((a) => a.life > 0);
    game.jumps = game.jumps.filter((packet) => advanceChain(packet, dt));
    if (game.sector) Hazards.step(game, dt, hurtPlayer, signalTrap);
    if (state !== 'play') return;
    for (const p of game.players) playerStep(p, dt);
    Elements.step(game, dt, clock, strike, burst);
    Passives.step(game, dt, strike);
    updateDrops(dt);
    for (let i = game.enemies.length - 1; i >= 0; i--) {
      const e = game.enemies[i];
      if (e.hp <= 0) {
        burst(e.x, e.y, 'fall', e, null, Math.max(0, (e.finalImpact?.at ?? clock) - clock));
        const fall = game.bursts[game.bursts.length - 1];
        StageArt.mark(game, e, fall.seed);
        game.enemies.splice(i, 1);
        if (!game.pending && !game.enemies.length && !game.bossRemaining) {
          game.bursts.push({ kind: 'finale', x: e.x, y: e.y, age: fall.age, duration: .5, seed: fall.seed });
        }
        game.kills++;
        const level=game.level;
        Expedition.death(game,e);
        if (level!==game.level) {
          GameMotion.pulse(el('xpRail').lastElementChild,1.16);
          GameMotion.label(el('xpRail').lastElementChild,'+1 nível','small');
        }
        if (!game.training) {
          const id = Bestiary.idFor(e, game);
          if (id) {
            const counts = (game.pendingKills ??= Object.create(null));
            counts[id] = (counts[id] || 0) + 1;
            if (e.elite!==undefined) {
              const key='elite-'+e.elite;
              counts[key]=(counts[key] || 0)+1;
            }
          }
        }
        Passives.killed(game, e, (p, hp) => {
          setIntegrity(p, hp);
          hud();
          tone(480, 780, .15);
        }, burst);
        rollDrop(e);
        if (e === game.mini || e === game.boss) {
          if (!(game.mini?.hp>0 || game.boss?.hp>0)) game.traps.length = 0;
          game.bursts.push({
            kind: 'guardianFall',
            sector: game.sector,
            x: e.x,
            y: e.y,
            age: 0,
            duration: 0.6,
          });
        }
        if (e === game.mini) {
          game.mini = null;
          game.gates = nextGates();
          game.warned = false;
          game.spawnIn = 1.6;
          announce(Guardians.title(game.sector, false).toUpperCase() + ' FORA DE COMBATE', 1.5);
        }
        hud();
        continue;
      }
      const p = nearest(e, game.players, (p) => p.hp > 0);
      if (!p) continue;
      e.hit -= dt;
      e.wet -= dt;
      for (const f of game.pools)
        if (distance(e, f) <= f.r) {
          e.wet = 1.25;
          break;
        }
      if (e.kind === 'rare') {
        const x = e.x,
          y = e.y;
        if (RareCreatures.move(e, e.wet > 0 ? dt : dt * Math.min(Elements.slow(e), Passives.slow(e, game.players)))) {
          game.enemies.splice(i, 1);
          hud();
          announce('O RARO ESCAPOU', 1.2);
        } else advanceWalk(e, x, y, dt, 6.2);
        continue;
      }
      if (e.frozen>0 || (e===game.boss && game.relay)) continue;
      if (e.sector || e.kind === 'ram' || e.kind === 'roller' || e.kind === 'dynamo') {
        const beforeX = e.x,
          beforeY = e.y,
          previousPhase = e.attack?.phase,
          previousTarget = e.attack?.target,
          wasAligned = e.attack?.aligned,
          previousMark = e.marked;
        const dedicated = e.sector
          ? Guardians.step(e, p, dt, game, hurtPlayer)
          : e.kind !== 'dynamo'
            ? Encounters.ram(e, p, dt, game.players, hurtPlayer)
            : Encounters.dynamo(e, p, dt, game.players, hurtPlayer);
        if (previousPhase !== e.attack?.phase) {
          if (e.kind === 'roller' || e.sector) updateBossHud();
          if (e.sector && e.attack?.phase === 'recover') tone(255, 850, 0.24, 'sine', 0.065);
          if (e.kind === 'dynamo') {
            updateBossHud();
            if (e.attack?.phase === 'recover') tone(255, 850, 0.32, 'sine', 0.09);
            if (e.attack?.phase === 'tracking') tone(320, 610, 0.25, 'triangle', 0.06);
          }
          if (e.attack?.phase === 'windup')
            tone(
              e.kind === 'ram' ? 250 : 170,
              e.kind === 'ram' ? 415 : 485,
              0.28,
              'triangle',
              0.055,
            );
          if (e.attack?.phase === 'impact' || e.attack?.phase === 'dash')
            tone(160, 49, 0.14, 'sine', 0.07);
        } else if (previousMark !== e.marked) {
          updateBossHud();
          tone(510, 740, 0.14, 'sine', 0.04);
        } else if (
          e.kind === 'dynamo' &&
          (previousTarget !== e.attack?.target || wasAligned !== e.attack?.aligned)
        )
          updateBossHud();
        if (state !== 'play') return;
        if (dedicated) {
          advanceWalk(e, beforeX, beforeY, dt, e.heavy ? 4.85 : 6.2);
          continue;
        }
      }
      const d = Math.max(0.01, distance(e, p)),
        speed = e.speed * (e.rally?1.22:1) * Math.min(Elements.slow(e), Passives.slow(e, game.players),
          e.wet > 0 ? (e.heavy ? 0.68 : 0.42) : 1);
      const oldX = e.x,
        oldY = e.y;
      const target = e.kind === 'runner' ? Encounters.ahead(p, clamp((d - 1.1) * 0.75, 0, 3.8)) : p;
      const reach = Math.max(0.01, distance(e, target));
      let dx = (target.x - e.x) / reach,
        dy = (target.y - e.y) / reach;
      for (const n of game.enemies) {
        if (n === e) continue;
        const spacing = distance(n, e);
        if (spacing > 0.01 && spacing < 0.75) {
          dx += ((e.x - n.x) / spacing) * (0.75 - spacing) * 1.7;
          dy += ((e.y - n.y) / spacing) * (0.75 - spacing) * 1.7;
        }
      }
      e.x = clamp(e.x + dx * dt * speed, 0.2, 17.8);
      e.y = clamp(e.y + dy * dt * speed, 0.2, 12.8);
      advanceWalk(e, oldX, oldY, dt, e.heavy ? 4.85 : 6.2);
      e.headingX = dx;
      e.headingY = dy;
      if (d < 0.74) hurtPlayer(p, 1);
      if (state !== 'play') return;
    }
    if (!game.sector) overloads(dt);
    if (state !== 'play') return;
    if (
      !game.bossArrival &&
      !game.enemies.length &&
      !game.pending &&
      !game.jumps.length &&
      (game.clearIn -= dt) <= 0
    ) {
      if (game.bossRemaining) callBoss('dynamo');
      else if (game.endless) {
        nextWave();
        recordWave();
      }
      else if (game.wave === waves.length || game.duel) finish(true);
      else {
        choiceIndex = 0;
        upgrade();
      }
      return;
    }
    if (noticeTime > 0 && (noticeTime -= dt) <= 0) el('notice').textContent = '';
    if (touchDevice) {
      const p = game.players[0];
      const boss = game.boss;
      const label =
        p.spray > 0
          ? Math.ceil(p.spray) + ' s'
          : boss?.hp > 0 &&
              !boss.primed &&
              boss.attack?.phase !== 'recover' &&
              Encounters.onPlate(boss, p)
            ? 'Armar'
            : 'Espuma';
      if (el('spray').textContent !== label) el('spray').textContent = label;
    }
  }
  window.addEventListener('keydown', (ev) => {
    if (state === 'upgrade' && ev.repeat && (ev.code === 'Enter' || ev.code === 'Space')) {
      ev.preventDefault();
      return;
    }
    if (state === 'play') {
      if (
        [
          'ArrowLeft',
          'ArrowRight',
          'ArrowUp',
          'ArrowDown',
          'Space',
          'Enter',
          'ShiftRight',
          'KeyE',
          'Escape',
          'KeyP',
        ].includes(ev.code)
      )
        ev.preventDefault();
      if ((ev.code === 'Escape' || ev.code === 'KeyP') && !ev.repeat) {
        pause();
        return;
      }
      keys.add(ev.code);
      if (
        [
          'KeyW',
          'KeyA',
          'KeyS',
          'KeyD',
          'ArrowLeft',
          'ArrowRight',
          'ArrowUp',
          'ArrowDown',
        ].includes(ev.code)
      ) {
        const p = game.players[duo && ev.code.startsWith('Arrow') ? 1 : 0];
        if (p.hp) readMovement(p);
      }
    } else if (ev.code === 'Escape' && !ev.repeat) {
      if (state === 'upgrade') el('backToKit')?.click();
      else if (state === 'help') closeHelp();
      else if (state === 'pause') setState('play');
      else if (state === 'sector') mapRoom();
      else if (state === 'specimen') bookRoom(bookCategory, activeEntry.id);
      else if (state === 'inventory') gearSlot ? inventory(null, gearSlot) : home();
      else if (state === 'forge') forgeBase ? forge() : inventory();
      else if (['map','garage','bestiary','crew','combos'].includes(state)) home();
    }
    if (ev.key === 'Tab' && !el('overlay').hidden) {
      const controls = el('overlay').querySelectorAll(
          'button:not(:disabled),select:not(:disabled),input:not(:disabled)',
        ),
        first = controls[0],
        end = controls[controls.length - 1];
      if (ev.shiftKey && document.activeElement === first) {
        ev.preventDefault();
        end.focus();
      } else if (!ev.shiftKey && document.activeElement === end) {
        ev.preventDefault();
        first.focus();
      }
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  const arena = el('arena');
  function trackMouse(e) {
    if (state !== 'play' || e.pointerType !== 'mouse') return false;
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
    return true;
  }
  arena.addEventListener('pointermove', trackMouse);
  arena.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !trackMouse(e)) return;
    e.preventDefault();
    mouse.held = true;
    const p = game.players[0];
    if (p.hp) {
      pointWithMouse(p);
      fire(p);
    }
  });
  arena.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse') mouse.active = mouse.held = false;
  });
  for (const type of ['pointerup', 'pointercancel']) {
    window.addEventListener(type, (e) => {
      if (e.pointerType === 'mouse' && (type === 'pointercancel' || e.button === 0)) mouse.held = false;
    });
  }
  function hold(id, set) {
    const b = el(id);
    b.addEventListener('pointerdown', (e) => {
      if (state !== 'play' || e.pointerType === 'mouse') return;
      mouse.active = mouse.held = false;
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      set(true);
      if (game.players[0].hp) {
        if (id === 'spray') spray(game.players[0]);
        else fire(game.players[0]);
      }
    });
    for (const evt of ['pointerup', 'pointercancel', 'lostpointercapture'])
      b.addEventListener(evt, (e) => {
        if (e.pointerType !== 'mouse') set(false);
      });
  }
  hold('zap', (v) => (heldZap = v));
  hold('spray', (v) => (heldSpray = v));
  const pad = el('stick');
  function moveStick(e) {
    if (e.pointerId !== stick.id) return;
    const r = pad.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / (r.width * 0.38),
      y = (e.clientY - r.top - r.height / 2) / (r.height * 0.38);
    const m = Math.max(1, Math.hypot(x, y));
    stick.x = x / m;
    stick.y = y / m;
    if (state === 'play' && game.players[0].hp) readMovement(game.players[0]);
    pad.firstElementChild.style.transform =
      'translate(' + stick.x * 18 + 'px,' + stick.y * 18 + 'px)';
  }
  pad.onpointerdown = (e) => {
    if (stick.id !== null || e.pointerType === 'mouse') return;
    mouse.active = mouse.held = false;
    e.preventDefault();
    stick.id = e.pointerId;
    pad.setPointerCapture(e.pointerId);
    moveStick(e);
  };
  pad.onpointermove = moveStick;
  pad.onlostpointercapture = (e) => {
    if (e.pointerId === stick.id) {
      stick.id = null;
      stick.x = stick.y = 0;
      pad.firstElementChild.style.transform = '';
    }
  };
  window.addEventListener('blur', () => {
    if (state === 'play') pause();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'play') pause();
  });
  function tick(time) {
    const dt = Math.min(0.06, (time - last) / 1000);
    last = time;
    if (state === 'play') {
      if (game.hitStop>0 && !reduceMotion.matches) game.hitStop-=dt;
      else {
        clock += dt;
        step(dt);
      }
      if (game?.pendingKills) {
        Campaign.recordKills(game.pendingKills);
        game.pendingKills = null;
      }
    } else if (state === 'home') clock += dt;
    if (state !== 'home' || !showingCover) Arena.render(game, clock);
    requestAnimationFrame(tick);
  }
  const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
  if (touchDevice && !waveThreeTest) el('duo').textContent = 'Dupla no teclado';
  document.body.dataset.state = 'home';
  requestAnimationFrame(tick);
})();
