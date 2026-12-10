'use strict';

const Equipment = (() => {
  const slots = {
    weapon: 'Arma',
    helmet: 'Capacete',
    armor: 'Armadura',
    ring: 'Anel',
    necklace: 'Colar',
  };
  const fmt = (n) => String(Number(n.toFixed(3))).replace('.', ',');
  const describe = (template, stat, value) =>
    template.replace('{valor}', fmt(stat === 'extraHeal' ? 1 + value : value));
  const tiers = [
    ['Comum', '#c2cec2'],
    ['Incomum', '#92d991'],
    ['Raro', '#83cced'],
    ['Super raro', '#baa9fa'],
    ['Épico', '#e39ded'],
    ['Lendário', '#ffcb67'],
    ['Mítico', '#ff9386'],
    ['Único', '#fff0b6'],
  ].map(([name, color]) => ({ name, color }));
  const catalog = [
    [
      'vigia',
      'weapon',
      'Pistola de vigia',
      'As pistolas alcançam {valor} casa a mais.',
      'pistolRange',
      0.8,
    ],
    [
      'obra',
      'helmet',
      'Capacete de obra',
      'Após um golpe, a proteção dura mais {valor} s.',
      'grace',
      0.12,
    ],
    [
      'brigada',
      'armor',
      'Colete de brigada',
      'Armadura de madeira. Absorve até {valor} de dano no primeiro golpe da fase.',
      'shield',
      0.5,
    ],
    [
      'vedacao',
      'ring',
      'Anel de vedação',
      'A espuma alcança mais {valor} casa de raio.',
      'foamRadius',
      0.25,
    ],
    [
      'ima',
      'necklace',
      'Colar de ímã',
      'Recolhe achados a mais {valor} casa de distância.',
      'pickupRange',
      0.45,
    ],
    [
      'cacadora',
      'weapon',
      'Pistola caçadora',
      'Os tiros de pistola causam +{valor} de dano base aos bichinhos raros.',
      'rareDamage',
      1,
      true,
    ],
    [
      'prisma',
      'helmet',
      'Visor de prisma',
      'O primeiro alvo do choque pode estar {valor} casa mais longe.',
      'shockRange',
      0.7,
      true,
    ],
    [
      'rele',
      'armor',
      'Couraça de relé',
      'Absorve até {valor} de dano no primeiro golpe da fase.',
      'shield',
      1,
      true,
    ],
    [
      'pulso',
      'ring',
      'Anel de pulso',
      'O lançador de espuma recarrega {valor} s mais cedo.',
      'foamHaste',
      0.5,
      true,
    ],
    [
      'seiva',
      'necklace',
      'Gota de seiva',
      'Cada coração recolhido cura até {valor} de vida.',
      'extraHeal',
      0.25,
      true,
    ],
  ].map(([id, slot, name, template, stat, value, rare = false]) => ({
    id,
    slot,
    name,
    template,
    detail: describe(template, stat, value),
    stat,
    value,
    rare,
    model: id,
    tier: rare ? 2 : 0,
  }));
  const byId = new Map();
  function nextId(item) {
    return item.tier < tiers.length - 1 ? item.model + '~' + (item.tier + 1) : null;
  }
  for (const base of catalog) {
    byId.set(base.id, base);
    let previous = base;
    for (let tier = base.tier + 1; tier < tiers.length; tier++) {
      const steps = tier - base.tier;
      const value =
        base.stat === 'shield'
          ? base.value
          : Math.round(base.value * (1 + 0.05 * steps) * 1000) / 1000;
      const shieldGrace = base.stat === 'shield' ? steps * 0.05 : 0;
      const detail = shieldGrace
        ? base.detail +
          ' A proteção desse golpe dura mais ' +
          fmt(Number(shieldGrace.toFixed(2))) +
          ' s.'
        : describe(base.template, base.stat, value);
      const item = { ...base, tier, id: nextId(previous), value, detail, shieldGrace };
      byId.set(item.id, item);
      previous = item;
    }
  }
  function label(item) {
    return item.name + ' · ' + tiers[item.tier].name;
  }
  function loadout(bag, player = 0) {
    return player === 0 ? bag.equipped : player === 1 ? bag.partner : undefined;
  }
  function equip(bag, slot, id, player, transfer) {
    const target = loadout(bag, player);
    if (!target || !Object.hasOwn(slots, slot)) return false;
    if (id === null) {
      delete target[slot];
      return true;
    }
    if (!bag.owned[id] || byId.get(id)?.slot !== slot) return false;
    const other = loadout(bag, 1 - player);
    if (other?.[slot] === id && bag.owned[id] === 1) {
      if (!transfer) return false;
      delete other[slot];
    }
    target[slot] = id;
    return true;
  }
  // The smith may promote the selected player's worn base. All other worn copies are reserved.
  function available(bag, item, baseId, player = 0) {
    const worn = loadout(bag, player);
    if (!worn) return 0;
    const other = loadout(bag, 1 - player);
    return (
      (bag.owned[item.id] || 0) -
      Number(other?.[item.slot] === item.id) -
      Number(item.id !== baseId && worn[item.slot] === item.id)
    );
  }
  function recipe(bag, baseId, player = 0) {
    const base = byId.get(baseId);
    if (!base || !nextId(base) || available(bag, base, baseId, player) < 1) return null;
    const costs = {};
    let remaining = 10;
    for (const item of [base, ...byId.values()]) {
      if (item.tier !== base.tier || costs[item.id]) continue;
      const take = Math.min(available(bag, item, baseId, player), remaining);
      if (take) costs[item.id] = take;
      remaining -= take;
      if (!remaining) break;
    }
    return { baseId, costs, remaining, player };
  }
  function fuse(bag, plan) {
    if (!plan?.costs) return false;
    const base = byId.get(plan.baseId);
    const player = plan.player ?? 0;
    if (!base || !nextId(base) || !Object.hasOwn(plan.costs, base.id)) return false;
    const entries = Object.entries(plan.costs);
    let total = 0;
    for (const [id, n] of entries) {
      const item = byId.get(id);
      if (
        !item ||
        item.tier !== base.tier ||
        !Number.isInteger(n) ||
        n <= 0 ||
        n > 10 ||
        available(bag, item, base.id, player) < n
      )
        return false;
      total += n;
    }
    const result = nextId(base);
    if (total !== 10 || bag.owned[result] === Number.MAX_SAFE_INTEGER) return false;
    for (const [id, n] of entries) {
      bag.owned[id] -= n;
      if (!bag.owned[id]) delete bag.owned[id];
    }
    bag.owned[result] = (bag.owned[result] || 0) + 1;
    const worn = loadout(bag, player);
    if (worn[base.slot] === base.id) worn[base.slot] = result;
    return true;
  }
  function restore(raw, partner) {
    const bag = { owned: {}, equipped: {} };
    for (const item of byId.values()) {
      const n = raw?.owned?.[item.id];
      if (!Number.isSafeInteger(n) || n < 1) continue;
      bag.owned[item.id] = n;
      if (raw?.equipped?.[item.slot] === item.id) bag.equipped[item.slot] = item.id;
    }
    if (partner !== undefined) {
      bag.partner = {};
      for (const [slot, id] of Object.entries(partner)) equip(bag, slot, id, 1, false);
    }
    return bag;
  }
  const rareTiers = [2, 2, 2, 3, 3, 4, 4, 5, 5, 6];
  function roll(rare, owned, found, sector = 0) {
    const tier = rare ? rareTiers[sector] : 0;
    const pool = catalog
      .filter((item) => item.rare === rare)
      .map((item) => (tier === item.tier ? item : byId.get(item.model + '~' + tier)));
    const missing = pool.filter((item) => !owned[item.id] && !found[item.id]);
    const choices = missing.length ? missing : pool;
    return choices[Math.floor(Math.random() * choices.length)].id;
  }
  function bonuses(bag, player = 0) {
    const result = {
      pistolRange: 0,
      rareDamage: 0,
      grace: 0,
      shockRange: 0,
      shield: 0,
      shieldGrace: 0,
      foamRadius: 0,
      foamHaste: 0,
      pickupRange: 0,
      extraHeal: 0,
    };
    for (const id of Object.values(loadout(bag, player))) {
      const item = byId.get(id);
      result[item.stat] = item.value;
      if (item.shieldGrace) result.shieldGrace = item.shieldGrace;
    }
    return result;
  }
  function outfit(equipped) {
    return Object.fromEntries(Object.entries(equipped).map(([slot, id]) => [slot, byId.get(id)]));
  }
  // Shared enamel emblems for the locker and the small item left on the arena floor.
  const artwork = new Map();
  function badge(slot, rare) {
    const key = slot + rare;
    if (artwork.has(key)) return artwork.get(key);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 96;
    const c = canvas.getContext('2d');
    c.scale(2, 2);
    c.lineJoin = c.lineCap = 'round';
    const dark = rare ? '#52405e' : '#364f53',
      metal = rare ? '#d3a2e0' : '#95c5ba',
      light = rare ? '#ffdc95' : '#ffe6b3';
    c.strokeStyle = dark;
    c.lineWidth = 2.2;
    function shape(path, fill) {
      const p = new Path2D(path);
      c.fillStyle = fill;
      c.fill(p);
      c.stroke(p);
    }
    if (slot === 'weapon') {
      shape(
        'M8 16 Q8 13 11 13 L37 13 Q40 13 40 17 L40 21 Q40 23 37 23 L22 23 L16 34 Q15 36 12 35 L8 32 L13 22 Q8 22 8 19 Z',
        metal,
      );
      shape('M30 13 L37 13 Q40 13 40 17 L40 21 L30 21 Z', light);
      c.fillStyle = dark;
      c.fillRect(13, 16, 9, 2);
    } else if (slot === 'helmet') {
      shape('M8 27 Q8 10 23 9 Q37 8 39 26 L41 28 Q42 31 39 32 L10 32 Q6 32 7 29 Z', metal);
      shape('M13 26 Q23 23 35 25 L34 30 Q24 35 15 30 Z', dark);
      c.fillStyle = light;
      c.fillRect(21, 12, 5, 9);
    } else if (slot === 'armor') {
      shape(
        'M12 10 L18 9 Q23 17 29 9 L36 11 L39 20 L34 23 L33 34 Q25 39 15 34 L14 23 L8 20 Z',
        metal,
      );
      shape('M24 18 L31 20 L30 27 L24 31 L18 27 L17 20 Z', light);
    } else if (slot === 'ring') {
      c.beginPath();
      c.ellipse(24, 28, 10, 9, -0.3, 0, Math.PI * 2);
      c.lineWidth = 7;
      c.stroke();
      c.lineWidth = 3.5;
      c.strokeStyle = light;
      c.stroke();
      c.strokeStyle = dark;
      c.lineWidth = 2;
      shape('M16 15 L20 10 L28 10 L33 15 L25 23 L22 22 Z', metal);
    } else {
      c.beginPath();
      c.moveTo(9, 9);
      c.quadraticCurveTo(22, 40, 38, 9);
      c.stroke();
      shape('M24 22 Q26 22 30 29 Q32 35 26 38 Q18 40 17 33 Q17 29 24 22 Z', metal);
      c.fillStyle = light;
      c.beginPath();
      c.ellipse(22, 31, 2, 3, 0.35, 0, Math.PI * 2);
      c.fill();
    }
    artwork.set(key, canvas);
    return canvas;
  }
  function icon(slot, rare) {
    const node = document.createElement('canvas');
    node.width = node.height = 96;
    node.setAttribute('aria-hidden', 'true');
    node.getContext('2d').drawImage(badge(slot, rare), 0, 0);
    return node;
  }
  return {
    slots,
    tiers,
    catalog,
    byId,
    label,
    nextId,
    rareTiers,
    available,
    loadout,
    equip,
    recipe,
    fuse,
    restore,
    roll,
    bonuses,
    outfit,
    badge,
    icon,
  };
})();
