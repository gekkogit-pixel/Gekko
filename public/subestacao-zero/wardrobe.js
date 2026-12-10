'use strict';

// Transparent layers share the 208 × 224 coordinate system of the character turnarounds.
const Wardrobe = (() => {
  const outfits = new WeakMap();
  function shape(c, path, fill, stroke = '#4f4140', width = 2) {
    const outline = new Path2D(path);
    c.fillStyle = fill;
    c.fill(outline);
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.stroke(outline);
    }
  }
  function line(c, path, color, width) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke(new Path2D(path));
  }
  function shaded(c, top, bottom, bright, mid, shadow) {
    const g = c.createLinearGradient(0, top, 5, bottom);
    g.addColorStop(0, bright);
    g.addColorStop(0.47, mid);
    g.addColorStop(1, shadow);
    return g;
  }
  function rivet(c, x, y, r, color) {
    c.fillStyle = '#463828';
    c.beginPath();
    c.arc(x, y + 0.9, r + 0.6, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }
  function armor(c, item, team, side, rear) {
    const wood = item.model === 'brigada';
    const shell =
      'M-32 4 Q-28 0 -20 0 Q-8 6 0 6 Q12 6 22 0 Q29 0 33 5 L29 33 Q18 42 0 43 Q-17 41 -28 35 Z';
    shape(c, shell, wood ? '#664027' : '#345965');
    c.save();
    c.clip(new Path2D(shell));
    if (wood) {
      for (let i = 0; i < 4; i++) {
        c.save();
        c.translate(-32 + i * 17, 0);
        shape(
          c,
          'M1 -2 Q8 -4 15 -2 L15 44 L1 44 Z',
          shaded(c, 0, 43, i % 2 ? '#f3c98a' : '#efb87c', i % 2 ? '#bd8952' : '#c28a4d', '#855431'),
          '#734b31',
          1.5,
        );
        line(c, 'M5 4 Q9 13 5 22 Q2 30 6 41 M12 11 Q9 17 11 22', '#926038', 1.2);
        if (i === 1) line(c, 'M9 22 Q3 30 9 31 Q12 28 9 22', '#935b37', 1.2);
        c.restore();
      }
      shape(
        c,
        rear ? 'M-34 5 L-30 0 L34 28 L33 35 Z' : 'M-35 27 Q0 34 35 24 L34 31 Q1 41 -34 34 Z',
        '#73513a',
        '#503a2f',
        1.5,
      );
    } else {
      shape(
        c,
        'M-31 5 L-10 9 L-15 31 L-28 36 Z',
        shaded(c, 2, 37, '#aecfd0', '#648b99', '#415569'),
      );
      shape(c, 'M32 4 L12 10 L15 31 L29 32 Z', '#87a8b6');
      shape(c, 'M0 10 L12 18 L8 32 L0 37 L-10 31 L-12 18 Z', '#345065');
      shape(
        c,
        rear ? 'M-6 16 L6 16 L7 28 L-6 28 Z' : 'M0 13 L7 20 L0 31 L-7 22 Z',
        '#99e5d7',
        '#4e929a',
        1.4,
      );
      line(c, 'M-29 13 L-18 16 M20 14 L29 11', '#daedf0', 2);
    }
    c.restore();
    for (const x of [-22, 22]) rivet(c, x, 9, 2.3, team);
    if (item.tier > 0)
      line(c, 'M-24 34 Q1 44 25 32', Equipment.tiers[item.tier].color, item.tier >= 5 ? 4 : 2.6);
    if (!side && item.tier >= 4) rivet(c, 0, 35, 2.6, Equipment.tiers[item.tier].color);
  }
  function helmet(c, item, team, side, rear, diagonal) {
    const accent = Equipment.tiers[item.tier].color;
    c.save();
    if (side || diagonal) c.transform(1, -0.22, 0, 1, 0, 20);
    const prism = item.model === 'prisma';
    shape(
      c,
      'M-48 40 Q-46 20 -31 10 Q-12 -2 8 1 Q29 2 42 14 L39 22 Q22 12 1 12 Q-28 11 -38 42 Z',
      shaded(
        c,
        0,
        46,
        prism ? '#adcfdb' : '#ffdc94',
        prism ? '#577489' : '#bc864c',
        prism ? '#334859' : '#855a3d',
      ),
    );
    if (rear) {
      shape(c, 'M-51 50 Q0 72 50 49 L49 57 Q1 80 -51 58 Z', '#514b4b');
      shape(c, 'M-11 60 L12 60 L10 68 L-10 68 Z', team);
    } else if (prism) {
      const lens = shaded(c, 30, 61, '#defffd', '#64bec7', '#6472a4');
      shape(
        c,
        'M-29 32 Q-5 24 47 28 L49 44 Q43 59 23 60 L14 50 L-9 55 Q-22 53 -29 43 Z',
        lens,
        '#424b5d',
        3,
      );
      line(c, 'M-17 36 Q9 29 36 32', '#d0f5ef', 3.5);
    } else {
      shape(c, 'M-35 44 Q1 25 52 31 L54 36 Q7 34 -35 51 Z', '#a67948');
      shape(
        c,
        'M9 26 Q13 14 22 15 Q34 16 32 29 Q30 37 21 38 Q10 36 9 26 Z',
        shaded(c, 15, 39, '#faf1b7', team, '#9c8867'),
      );
    }
    if (item.tier > 0) line(c, 'M-32 17 Q-15 4 2 5', accent, 3.6);
    c.restore();
  }
  function layer(outfit, view, index) {
    if (!outfit || !(outfit.armor || outfit.helmet || outfit.necklace || outfit.ring)) return null;
    let views = outfits.get(outfit);
    if (!views) {
      views = new Map();
      outfits.set(outfit, views);
    }
    const key = view + index;
    if (views.has(key)) return views.get(key);
    const image = document.createElement('canvas');
    image.width = 208;
    image.height = 224;
    const c = image.getContext('2d');
    c.lineCap = c.lineJoin = 'round';
    const rear = view === 'back' || view === 'rearDiagonal',
      side = view === 'side',
      diagonal = view.includes('Diagonal');
    const cx = side ? 119 : view === 'frontDiagonal' ? 111 : view === 'rearDiagonal' ? 102 : 104;
    const team = index ? '#94dbda' : '#ffce6b';
    const chestY = view === 'frontDiagonal' ? 114 : 119;
    if (outfit.armor) {
      c.save();
      c.translate(cx, chestY);
      c.scale(side ? 0.65 : diagonal ? 0.86 : 1, 1);
      armor(c, outfit.armor, team, side, rear);
      c.restore();
    }
    if (outfit.necklace) {
      c.save();
      c.translate(cx, chestY - 1);
      c.scale(side ? 0.62 : diagonal ? 0.85 : 1, 1);
      const drop = outfit.necklace.model === 'seiva',
        end = rear ? 11 : 21;
      const chain = 'M-20 0 Q-14 ' + end + ' 2 ' + end + ' Q15 ' + end + ' 22 0';
      line(c, chain, '#554c3a', 3.6);
      line(c, chain, '#f3d78b', 1.9);
      c.translate(2, end);
      if (rear) rivet(c, 0, 0, 2.2, '#d8c495');
      else if (drop) shape(c, 'M0 -2 Q11 9 3 13 Q-5 17 -7 9 Q-8 6 0 -2 Z', '#8de4be');
      else shape(c, 'M-6 0 L-3 0 L-3 5 Q0 9 3 5 L3 0 L7 0 L7 6 Q0 16 -6 7 Z', '#df876a');
      if (outfit.necklace.id !== outfit.necklace.model)
        rivet(c, 0, rear ? 0 : 6, 2.5, Equipment.tiers[outfit.necklace.tier].color);
      c.restore();
    }
    if (outfit.helmet) {
      c.save();
      c.translate(side ? 104 : diagonal ? 100 : 104, index ? 8 : 7);
      helmet(c, outfit.helmet, team, side, rear, diagonal);
      c.restore();
    }
    if (outfit.ring) {
      // The free glove remains visible while the shooting hand holds the weapon.
      const x = side ? 100 : view === 'frontDiagonal' ? 65 : view === 'rearDiagonal' ? 68 : 61;
      c.save();
      c.translate(x, view === 'frontDiagonal' ? 164 : side ? 165 : 167);
      line(c, 'M-6 -1 Q0 4 7 0', '#675035', 5);
      line(c, 'M-6 -2 Q0 2 7 -1', '#f9d382', 3.3);
      rivet(c, 2, -1, 2.8, outfit.ring.model === 'pulso' ? '#ba9cf2' : '#7ad8bc');
      if (outfit.ring.id !== outfit.ring.model)
        line(c, 'M-6 1 Q0 6 7 2', Equipment.tiers[outfit.ring.tier].color, 2);
      c.restore();
    }
    views.set(key, image);
    return image;
  }
  function gun(c, item) {
    if (!item) return;
    const hunt = item.model === 'cacadora',
      trim = Equipment.tiers[item.tier].color;
    shape(
      c,
      hunt
        ? 'M0.30 0.12 L0.40 0.04 L0.73 0.04 L0.79 0.12 L0.71 0.23 L0.34 0.23 Z'
        : 'M0.27 0.12 L0.38 0.08 L0.80 0.08 L0.82 0.22 L0.29 0.25 Z',
      hunt ? '#775a79' : '#8ea99e',
      '#3f4d48',
      0.022,
    );
    c.fillStyle = hunt && item.id === item.model ? '#ffe39a' : trim;
    c.fillRect(0.41, 0.095, hunt ? 0.22 : 0.31, 0.055);
    if (hunt) {
      c.fillStyle = '#d5a3bb';
      c.fillRect(0.76, 0.2, 0.09, 0.18);
    }
  }
  return { layer, gun };
})();
