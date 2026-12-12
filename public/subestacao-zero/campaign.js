'use strict';
const Campaign = (() => {
  const sectors = [
    [
      'Subestação Zero',
      'Sobrecarga',
      'A alimentação da rede caiu. Saia do círculo âmbar antes da descarga.',
      '#80998a',
      '#ffd48c',
    ],
    [
      'Casa das Caldeiras',
      'Jatos de vapor',
      'As válvulas apitam antes de abrir duas saídas. Atravesse pelo lado curto da faixa.',
      '#ae806c',
      '#ffd3a2',
    ],
    [
      'Docas da Maré',
      'Ressaca',
      'A comporta solta uma frente de água. Cruze a corrente antes que ela empurre você contra o cais.',
      '#518a98',
      '#9af2ef',
    ],
    [
      'Estufa de Esporos',
      'Nuvens de pólen',
      'Os canteiros liberam nuvens que retardam os passos. Saia antes de respirar uma dose inteira.',
      '#75916c',
      '#d3ed93',
    ],
    [
      'Pátio das Prensas',
      'Mandíbulas hidráulicas',
      'Duas prensas fecham juntas. A abertura no meio é larga o bastante para passar.',
      '#a68c59',
      '#ffe086',
    ],
    [
      'Galeria de Gelo',
      'Pista de gelo',
      'O resfriador congela uma faixa. O impulso da entrada continua enquanto você tenta mudar de direção.',
      '#81a4b9',
      '#caf9ff',
    ],
    [
      'Fundição Rubra',
      'Canal de escória',
      'O metal incandescente percorre o canal por trechos. Cruze atrás da frente de lava.',
      '#975e54',
      '#ffc278',
    ],
    [
      'Mina de Ametista',
      'Erupção de cristais',
      'Veios acendem em sequência. As pontas brotam nos círculos menores antes de romper o veio central.',
      '#827398',
      '#efb7ff',
    ],
    [
      'Observatório Orbital',
      'Feixe de varredura',
      'O emissor gira em torno de um pivô. Contorne a base ou recue além da ponta do feixe.',
      '#586c97',
      '#bfe7ff',
    ],
    [
      'Núcleo do Eclipse',
      'Anel de contenção',
      'Um anel se fecha sobre o núcleo. Saia pelo lado de fora ou atravesse antes de ele se formar. A partir da quarta onda, uma falha de outro setor acompanha o anel.',
      '#765568',
      '#ffbdcf',
    ],
  ].map(([name, trap, hint, floor, light], index) => ({ index, name, trap, hint, floor, light }));

  const upgrades = Balance.upgrades;
  const cost = (key, level) => upgrades[key].prices[level];
  const bounded = (value, max) =>
    Number.isSafeInteger(value) ? Math.max(0, Math.min(max, value)) : 0;
  function restore(raw, combat) {
    const data = {
      gold: bounded(raw?.gold, Number.MAX_SAFE_INTEGER),
      cleared: bounded(raw?.cleared, sectors.length),
      levels: {},
    };
    for (const key of Object.keys(upgrades)) {
      const level =
        key === 'damage' || key === 'defense'
          ? (combat?.[key] ?? raw?.levels?.[key])
          : raw?.levels?.[key];
      data.levels[key] = bounded(level, upgrades[key].cap);
    }
    return data;
  }
  function restoreKills(raw) {
    const kills = Object.create(null);
    for (const [id, total] of Object.entries(raw || {})) {
      if (bounded(total, Number.MAX_SAFE_INTEGER) > 0) kills[id] = total;
    }
    return kills;
  }
  function restorePaths(raw) {
    const paths = {
      selected: Object.hasOwn(Balance.difficulties, raw?.selected) ? raw.selected : 'facil',
    };
    for (const key of Object.keys(Balance.difficulties))
      if (key !== 'facil') paths[key] = bounded(raw?.[key], sectors.length);
    return paths;
  }
  let db = null;
  const opened = new Promise((resolve) => {
    try {
      const open = indexedDB.open('subestacao-zero', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('campanha');
      open.onsuccess = () => {
        db = open.result;
        resolve();
      };
      open.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
  const records = {
    turno: { restore: raw => ({
      roles: [0,1].map(i => bounded(raw?.roles?.[i],5)),
      discovered: bounded(raw?.discovered,63),
      numbers: !!raw?.numbers,
      records: restoreKills(raw?.records),
    }), event: 'turnochange' },
    trilhas: { restore: restorePaths, event: 'campaignpaths' },
    equipe: { restore, event: 'campaignprofile' },
    abates: { restore: restoreKills, event: 'bestiarychange' },
    equipamentos: { restore: Equipment.restore, event: 'equipmentchange' },
  };
  function emptySave() {
    return Object.fromEntries(Object.entries(records).map(([key, record]) => [key, record.restore()]));
  }
  const saves = { solo: emptySave(), dupla: emptySave() };
  saves.dupla.equipamentos.partner = {};
  let journey = 'solo';
  let loading;
  // Keep the original keys for Solo so existing campaigns open with all their progress.
  const storageKey = (slot, key) => slot === 'solo' ? key : 'dupla:' + key;
  function transact(change, key, slot) {
    const record = records[key];
    const save = saves[slot];
    if (!db) {
      change(save[key]);
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const tx = db.transaction('campanha', 'readwrite');
      const store = tx.objectStore('campanha');
      // An open tab running the former workshop can still rewrite the three original levels.
      // Read the new tracks first, in the same transaction as the shared wallet.
      const combat = key === 'equipe' ? store.get(storageKey(slot, 'oficina-combate')) : null;
      const forged = key === 'equipamentos' ? store.get(storageKey(slot, 'pecas-forjadas')) : null;
      const partner =
        key === 'equipamentos' && slot === 'dupla' ? store.get(storageKey(slot, 'uniforme-p2')) : null;
      const request = store.get(storageKey(slot, key));
      let draft;
      request.onsuccess = () => {
        let raw = request.result;
        if (forged?.result)
          raw = {
            owned: { ...raw?.owned, ...forged.result.owned },
            equipped: { ...forged.result.equipped, ...raw?.equipped },
          };
        // The former team uniform becomes P1's. P2 can keep any piece with a second owned copy.
        draft = partner
          ? Equipment.restore(raw, partner.result ?? raw?.equipped ?? {})
          : record.restore(raw, combat?.result);
        const changed = change(draft);
        // Keep P2's choices even when an older tab writes the team's inventory.
        if (partner && (changed || partner.result === undefined))
          store.put(draft.partner, storageKey(slot, 'uniforme-p2'));
        if (changed) {
          store.put(draft, storageKey(slot, key));
          if (forged) {
            // Older clients only retain the original item IDs when writing their inventory.
            const owned = Object.fromEntries(
              Object.entries(draft.owned).filter(([id]) => id !== Equipment.byId.get(id).model),
            );
            const equipped = Object.fromEntries(
              Object.entries(draft.equipped).filter(([, id]) => owned[id]),
            );
            if (Object.keys(owned).length || forged.result)
              store.put({ owned, equipped }, storageKey(slot, 'pecas-forjadas'));
          }
          if (
            combat &&
            (draft.levels.damage !== (combat.result?.damage ?? 0) ||
              draft.levels.defense !== (combat.result?.defense ?? 0))
          ) {
            store.put(
              { damage: draft.levels.damage, defense: draft.levels.defense },
              storageKey(slot, 'oficina-combate'),
            );
          }
        }
      };
      tx.oncomplete = () => {
        save[key] = draft;
        resolve();
      };
      tx.onabort = () => reject(tx.error);
    });
  }
  let queue = opened;
  function update(change, key = 'equipe') {
    // A reward or purchase already in the queue belongs to the journey that requested it.
    const slot = journey;
    queue = queue.then(async () => {
      try {
        await transact(change, key, slot);
      } catch {
        db?.close();
        db = null;
        change(saves[slot][key]);
      }
      if (journey === slot) window.dispatchEvent(new Event(records[key].event));
    });
    return queue;
  }
  const refresh = () => Promise.all(Object.keys(records).map((key) => update(() => false, key)));
  return {
    sectors,
    upgrades,
    cost,
    get ready() {
      return (loading ??= refresh());
    },
    useJourney(slot) {
      if (!Object.hasOwn(saves, slot)) throw new RangeError('Jornada desconhecida');
      journey = slot;
      loading = refresh();
      return loading;
    },
    refresh,
    get selectedDifficulty() {
      return saves[journey].trilhas.selected;
    },
    cleared(mode) {
      const save = saves[journey];
      return mode === 'facil' ? save.equipe.cleared : (save.trilhas[mode] ?? 0);
    },
    selectDifficulty(mode) {
      return update((draft) => {
        if (!Object.hasOwn(Balance.difficulties, mode) || draft.selected === mode) return false;
        draft.selected = mode;
        return true;
      }, 'trilhas');
    },
    get gear() {
      return saves[journey].equipamentos;
    },
    async fuse(plan) {
      let ok = false;
      await update((bag) => (ok = Equipment.fuse(bag, plan)), 'equipamentos');
      return ok;
    },
    collectItem(id) {
      return update((bag) => {
        if (!Equipment.byId.has(id)) return false;
        bag.owned[id] = Math.min(Number.MAX_SAFE_INTEGER, (bag.owned[id] || 0) + 1);
        return true;
      }, 'equipamentos');
    },
    equip(slot, id, player = 0, transfer = false) {
      return update((bag) => Equipment.equip(bag, slot, id, player, transfer), 'equipamentos');
    },
    get kills() {
      return saves[journey].abates;
    },
    get extra() { return saves[journey].turno; },
    configure(fn) {
      return update(p => { fn(p); return true; }, 'turno');
    },
    async spend(amount) {
      let ok = false;
      await update(p => {
        ok = Number.isSafeInteger(amount) && amount > 0 && p.gold >= amount;
        if (ok) p.gold -= amount;
        return ok;
      });
      return ok;
    },
    recordKills(counts) {
      return update((records) => {
        for (const [id, count] of Object.entries(counts)) {
          records[id] = Math.min(Number.MAX_SAFE_INTEGER, (records[id] || 0) + count);
        }
        return true;
      }, 'abates');
    },
    get profile() {
      return saves[journey].equipe;
    },
    get persistent() {
      return !!db;
    },
    bank(amount) {
      return update((p) => {
        p.gold += amount;
        return true;
      });
    },
    clear(index, mode = 'facil') {
      if (
        !Object.hasOwn(Balance.difficulties, mode) ||
        !Number.isInteger(index) ||
        index < 0 ||
        index >= sectors.length
      )
        return Promise.resolve();
      const key = mode === 'facil' ? 'cleared' : mode;
      return update(
        (p) => {
          if (p[key] !== index) return false;
          p[key]++;
          return true;
        },
        mode === 'facil' ? 'equipe' : 'trilhas',
      );
    },
    buy(key) {
      return update((p) => {
        if (!Object.hasOwn(upgrades, key)) return false;
        const level = p.levels[key],
          price = cost(key, level);
        if (level >= upgrades[key].cap || p.gold < price) return false;
        p.levels[key]++;
        p.gold -= price;
        return true;
      });
    },
  };
})();
