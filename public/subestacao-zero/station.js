'use strict';

const Station = (() => {
  const unit = 24,
    width = 18 * unit,
    height = 13 * unit;
  const gates = [
    [8.7, 0.32, 0],
    [0.32, 6, -Math.PI / 2],
    [17.65, 6.5, Math.PI / 2],
    [8.7, 12.65, Math.PI],
  ];
  const rotor = { x: 9 * unit, y: 6.5 * unit, r: 32 };
  function floorSpace(c, view) {
    const o = view.project(0, 0),
      a = view.project(1, 0),
      b = view.project(0, 1);
    c.transform(
      (a.x - o.x) / unit,
      (a.y - o.y) / unit,
      (b.x - o.x) / unit,
      (b.y - o.y) / unit,
      o.x,
      o.y,
    );
  }
  function line(c, points, color, weight) {
    c.strokeStyle = color;
    c.lineWidth = weight;
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
  }
  function disc(c, x, y, r, color) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }
  function lamp(c, x, y, r, color) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'transparent');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function rounded(c, x, y, w, h, r, fill) {
    c.fillStyle = fill;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  }
  function enamel(c, x, y, endX, endY, light, mid, dark) {
    const paint = c.createLinearGradient(x, y, endX, endY);
    paint.addColorStop(0, light);
    paint.addColorStop(0.45, mid);
    paint.addColorStop(1, dark);
    return paint;
  }
  function conduit(c, path, size) {
    c.lineJoin = c.lineCap = 'round';
    for (const [weight, color] of [
      [size + 2, '#263a39'],
      [size, '#88694b'],
      [size * 0.66, '#b98e64'],
      [size * 0.22, '#ddbd8c'],
    ]) {
      c.lineWidth = weight;
      c.strokeStyle = color;
      c.stroke(path);
    }
  }
  function sectorFloor(c, sector) {
    c.fillStyle = sector.floor + 'bc';
    c.fillRect(0, 0, width, height);
    const sheen = c.createLinearGradient(0, 0, width, height);
    sheen.addColorStop(0, sector.light + '55');
    sheen.addColorStop(0.55, '#ffffff00');
    sheen.addColorStop(1, '#18293755');
    c.fillStyle = sheen;
    c.fillRect(0, 0, width, height);
    c.save();
    c.lineCap = 'round';
    c.strokeStyle = sector.light + '65';
    c.lineWidth = 1.5;
    for (let i = 0; i < 7; i++) {
      const x = 23 + ((i * 91) % 385),
        y = 29 + ((i * 73) % 250);
      c.beginPath();
      switch (sector.index) {
        case 1: // Brass pipes leading to pressure vents.
          c.moveTo(x - 30, y);
          c.lineTo(x, y);
          c.quadraticCurveTo(x + 9, y, x + 9, y + 10);
          c.lineTo(x + 9, y + 24);
          break;
        case 2: // Wet decking and mooring rings.
          c.moveTo(0, i * 49);
          c.lineTo(width, i * 49);
          c.moveTo(x + 6, y);
          c.ellipse(x, y, 6, 4, 0.1, 0, Math.PI * 2);
          break;
        case 3:
          c.moveTo(x - 16, y + 8);
          c.quadraticCurveTo(x - 8, y - 15, x + 13, y - 8);
          c.quadraticCurveTo(x + 11, y + 6, x - 16, y + 8);
          c.lineTo(x + 8, y - 6);
          break;
        case 4:
          c.rect(x - 19, y - 9, 38, 18);
          for (let j = -12; j <= 12; j += 8) {
            c.moveTo(x + j - 3, y + 5);
            c.lineTo(x + j + 3, y - 5);
          }
          break;
        case 5:
          c.moveTo(x - 24, y + 17);
          c.lineTo(x, y);
          c.lineTo(x + 6, y - 18);
          c.moveTo(x, y);
          c.lineTo(x + 18, y + 3);
          c.lineTo(x + 27, y - 4);
          break;
        case 6:
          c.moveTo(x - 22, y + 14);
          c.lineTo(x - 6, y + 7);
          c.lineTo(x - 3, y - 2);
          c.lineTo(x + 19, y - 11);
          c.strokeStyle = '#e99d7378';
          c.lineWidth = 2.6;
          break;
        case 7:
          c.moveTo(x - 11, y + 2);
          c.lineTo(x - 4, y - 11);
          c.lineTo(x + 12, y - 3);
          c.lineTo(x + 6, y + 7);
          c.closePath();
          c.moveTo(x - 4, y - 11);
          c.lineTo(x + 6, y + 7);
          break;
        case 8:
          c.moveTo(x - 18, y + 6);
          c.lineTo(x - 4, y - 6);
          c.lineTo(x + 17, y + 2);
          c.stroke();
          for (const [a, b] of [
            [-18, 6],
            [-4, -6],
            [17, 2],
          ])
            disc(c, x + a, y + b, 2.1, sector.light + '98');
          continue;
        case 9:
          c.arc(width / 2, height / 2, 39 + i * 17, 0.22 * i, Math.PI * 1.6 + i * 0.22);
          break;
      }
      c.stroke();
    }
    c.restore();
  }
  function deck(c, view, floor, sector) {
    const depth = 9 * view.relief + 2;
    c.save();
    c.translate(0, depth);
    floorSpace(c, view);
    c.shadowColor = '#020f13df';
    c.shadowOffsetY = 18;
    c.shadowBlur = 32;
    rounded(c, -9, -9, width + 18, height + 18, 20, '#273b3a');
    c.restore();
    c.save();
    floorSpace(c, view);
    rounded(
      c,
      -9,
      -9,
      width + 18,
      height + 18,
      20,
      enamel(c, 0, 0, width, height, '#c8c2a6', '#7e9387', '#4c6664'),
    );
    rounded(c, -4, -4, width + 8, height + 8, 16, '#526d69');
    c.save();
    c.beginPath();
    c.roundRect(0, 0, width, height, 13);
    c.clip();
    c.fillStyle = enamel(c, 0, 0, width, height, '#b8c5ae', '#92aaa0', '#6e8d88');
    c.fillRect(0, 0, width, height);
    const index = sector.index;
    if (floor.naturalWidth) {
      const cols = index < 6 ? 3 : 2, cell = index < 6 ? index : index - 6;
      const sw = floor.naturalWidth / cols, sh = floor.naturalHeight / 2;
      c.drawImage(floor, (cell % cols) * sw + 4, Math.floor(cell / cols) * sh + 4,
        sw - 8, sh - 8, 0, 0, width, height);
      c.fillStyle = index >= 6 ? '#eef5ed1a' : '#0a32412b';
      c.fillRect(0, 0, width, height);
    } else if (index) sectorFloor(c, sector);
    if (index) lamp(c, 45, 6, 110, sector.light + '40');
    else {
      // Recessed perimeter panels. Keep the central area clear for the horde.
      for (const flip of [false, true]) {
        c.save();
        if (flip) {
          c.translate(width, height);
          c.rotate(Math.PI);
        }
        for (const x of [88, 151, 279, 352]) {
          line(c, [[x, 0], [x, 11]], '#29494666', 1.4);
          line(c, [[x + 1, 0], [x + 1, 11]], '#fff2c873', .8);
          for (const offset of [-5, 5]) {
            disc(c, x + offset, 6, 1.6, '#30535b');
            disc(c, x + offset, 5.7, 1, '#bda37b');
          }
        }
        for (const y of [62, 103, 216, 260]) {
          line(c, [[0, y], [10, y]], '#29494677', 1.4);
          line(c, [[0, y + 1], [10, y + 1]], '#fff2c875', .8);
        }
        c.restore();
      }
      const light = enamel(c, 0, 0, width, height, '#ffb35733', '#80e0c209', '#0862794a');
      c.fillStyle = light;
      c.fillRect(0, 0, width, height);
    }

    c.save();
    c.shadowColor = '#061e24c9';
    c.shadowBlur = 32;
    c.strokeStyle = '#173a4099';
    c.lineWidth = 8;
    c.strokeRect(-3, -3, width + 6, height + 6);
    c.restore();

    const safety = new Path2D();
    safety.roundRect(13, 13, width - 26, height - 26, 17);
    c.strokeStyle = '#ead9a580';
    c.lineWidth = 1.6;
    c.setLineDash([18, 7]);
    c.stroke(safety);
    c.setLineDash([]);
    for (const [x, y, w] of [
      [62, 124, 36],
      [318, 85, 32],
    ]) {
      rounded(c, x - 2, y - 2, w + 4, 17, 7, '#c0c3a9');
      rounded(c, x, y, w, 14, 6, '#556c64');
      for (let k = 5; k < w - 4; k += 5) rounded(c, x + k, y + 3, 2.4, 8, 1.2, '#314c4a');
    }
    for (const [gx, gy, angle] of gates) {
      c.save();
      c.translate(gx * unit, gy * unit);
      c.rotate(angle);
      rounded(c, -33, 1, 66, 6, 3, '#546961');
      c.save();
      c.beginPath();
      c.roundRect(-32, 1, 64, 5, 2.5);
      c.clip();
      for (let i = -35; i < 34; i += 10)
        line(
          c,
          [
            [i, 7],
            [i + 6, 0],
          ],
          '#e7b969',
          4,
        );
      c.restore();
      c.restore();
    }

    const { x, y, r } = rotor;
    lamp(c, x, y + 3, r + 18, '#0b2c3bd4');
    disc(c, x, y + 2, r + 8, '#3a5250');
    disc(c, x, y, r + 8, enamel(c, x - r, y - r, x + r, y + r, '#eed7a3', '#b79464', '#806b4f'));
    disc(c, x, y, r + 5, enamel(c, x - r, y - r, x + r, y + r, '#6f928d', '#46645f', '#344e50'));
    disc(c, x, y, r, '#294347');
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4;
      const bx = x + Math.cos(angle) * (r + 5), by = y + Math.sin(angle) * (r + 5);
      disc(c, bx, by + .45, 1.65, '#533924');
      disc(c, bx, by, 1.25, '#ffe1ab');
    }
    lamp(c, 37, 40, 110, '#ffce8652');
    lamp(c, width - 45, height - 20, 105, '#7efbe54c');
    c.restore();

    const pipe = new Path2D();
    pipe.moveTo(16, -9);
    pipe.lineTo(116, -9);
    pipe.quadraticCurveTo(126, -9, 130, -18);
    pipe.quadraticCurveTo(132, -23, 144, -23);
    pipe.lineTo(160, -23);
    pipe.moveTo(width + 10, 207);
    pipe.lineTo(width + 10, 264);
    pipe.quadraticCurveTo(width + 10, 281, width - 5, 281);
    conduit(c, pipe, 5);
    c.restore();
  }
  function underworks(c, view) {
    c.save();
    floorSpace(c, view);
    // Service bridges and cable runs connect the isolated combat floor to the plant.
    for (const [x, y, angle] of [
      [-9, 144, Math.PI],
      [209, -10, -Math.PI / 2],
      [width + 8, 156, 0],
      [209, height + 10, Math.PI / 2],
    ]) {
      c.save();
      c.translate(x, y);
      c.rotate(angle);
      c.fillStyle = enamel(c, 0, -31, 0, 31, '#305158', '#162e32', '#071d24');
      c.fillRect(0, -31, 93, 62);
      for (let n = 1; n < 92; n += 6)
        line(
          c,
          [
            [n, -26],
            [n, 26],
          ],
          '#486061',
          1.4,
        );
      for (const edge of [-30, 30]) {
        line(
          c,
          [
            [0, edge],
            [93, edge],
          ],
          '#886443',
          3.5,
        );
        for (let n = 9; n < 93; n += 22) {
          rounded(c, n, edge - 2.6, 4, 5.2, 1.2, '#c39763');
        }
        lamp(c, 22, edge, 13, '#ffae41bf');
        rounded(c, 19, edge - 1.6, 6, 3.2, 1.4, '#ffe5a0');
      }
      const fade = c.createLinearGradient(16, 0, 93, 0);
      fade.addColorStop(0, '#0000');
      fade.addColorStop(1, '#000');
      c.globalCompositeOperation = 'destination-out';
      c.fillStyle = fade;
      c.fillRect(15, -36, 82, 72);
      c.restore();
    }
    for (const y of [-34, height + 36]) {
      line(
        c,
        [
          [-30, y],
          [width + 30, y],
        ],
        '#15252d',
        11,
      );
      line(
        c,
        [
          [-30, y - 1],
          [width + 30, y - 1],
        ],
        '#344b53',
        6,
      );
      line(
        c,
        [
          [-30, y - 3],
          [width + 30, y - 3],
        ],
        '#5c7374',
        1,
      );
      for (const end of [-31, width + 28])
        rounded(c, end, y - 7, 6, 14, 2, '#967451');
      for (let n = -26; n < width + 28; n += 29)
        line(
          c,
          [
            [n, y - 5],
            [n, y + 4],
          ],
          '#27383e',
          3,
        );
    }
    c.restore();
  }
  function shutters(c, view, game, t, reduced) {
    for (let i = 0; i < gates.length; i++) {
      const [gx, gy] = gates[i],
        side = i === 1 || i === 2;
      const a = view.project(gx - (side ? 0 : 1.52), gy - (side ? 1.52 : 0));
      const b = view.project(gx + (side ? 0 : 1.52), gy + (side ? 1.52 : 0));
      const ix = side ? (i === 1 ? -0.55 : 0.55) : 0,
        iy = side ? 0 : i === 0 ? -0.55 : 0.55;
      const lip = view.project(gx + ix, gy + iy),
        foot = view.project(gx, gy);
      const height = i < 2 ? 23 : 4;
      let open = 0;
      if (game) {
        if (game.pending && game.gates.includes(i)) open = Math.max(0, 1 - game.spawnIn / 0.42);
        if (game.lastGates.includes(i))
          open = Math.max(open, Math.min(1, Math.max(0, (0.8 - game.doorAge) / 0.4)));
      } else open = i === 0 ? (1 + Math.sin(t * 0.9)) * 0.45 : 0;
      if (reduced) open = open > 0.5 ? 1 : 0;
      const gap = 19 * open;
      c.save();
      c.transform(
        (b.x - a.x) / 40,
        (b.y - a.y) / 40,
        (lip.x - foot.x) / 15,
        (lip.y - foot.y - height * view.relief) / 15,
        a.x,
        a.y,
      );
      c.lineCap = 'round';
      rounded(c, -3, -1, 46, 19, 4, '#384f4f');
      rounded(c, -1, 0, 42, 16, 3, '#243a3d');
      for (const [start, w] of [
        [0, 20 - gap],
        [20 + gap, 20 - gap],
      ]) {
        if (w < 1.1) continue;
        rounded(
          c,
          start,
          0.8,
          w,
          14,
          Math.min(2.5, w * 0.45),
          enamel(c, 0, 15, 0, 0, '#c4d0b7', '#85a59a', '#56786f'),
        );
        for (const y of [4.5, 9]) rounded(c, start + w * 0.14, y, w * 0.72, 1.3, 0.6, '#5f7d72');
      }
      for (const x of [-2.8, 40]) {
        rounded(c, x, -1.4, 3.1, 18.8, 1.5, '#c5a46e');
        rounded(c, x + 0.5, 12, 2.1, 3.5, 1, '#ffe5a6');
      }
      c.restore();
    }
  }
  // Feet are anchored to the maintenance strip outside the combat area.
  const fixtures = [
    { x: 2.6, y: -0.1, part: 0, size: 59 },
    { x: 5.3, y: -0.45, part: 1, size: 37 },
    { x: 13.9, y: -0.35, part: 0, size: 53 },
    { x: 16.4, y: -0.4, part: 2, size: 37 },
    { x: -0.25, y: 10.1, part: 2, size: 38 },
    { x: 18.25, y: 10.3, part: 1, size: 42 },
    { x: 4.4, y: 13.35, part: 1, size: 34 },
  ];
  function machines(c, view, atlas) {
    if (!atlas.naturalWidth) return;
    const top = view.relief < 0.5;
    const cell = atlas.naturalWidth / 3;
    c.save();
    floorSpace(c, view);
    c.translate(2.45 * unit, 12.96 * unit);
    const cord = new Path2D();
    cord.moveTo(-24, 3);
    cord.bezierCurveTo(-49, -9, -39, 19, -15, 10);
    for (let i = 0; i < 3; i++) {
      cord.moveTo(17 - i * 6, 0);
      cord.ellipse(0, 0, 17 - i * 6, 10 - i * 3, -0.16, 0, Math.PI * 2);
    }
    conduit(c, cord, 3.5);
    c.restore();
    for (const { x, y, part, size } of fixtures) {
      const p = view.project(x, y);
      const bottom = p.y + (top ? size * 0.42 : 3);
      c.fillStyle = '#263d394d';
      c.beginPath();
      c.ellipse(
        p.x + 1,
        bottom - (top ? size * 0.25 : 2),
        size * 0.4,
        size * (top ? 0.26 : 0.12),
        0,
        0,
        2 * Math.PI,
      );
      c.fill();
      c.drawImage(
        atlas,
        part * cell,
        top ? cell : 0,
        cell,
        cell,
        p.x - size / 2,
        bottom - size,
        size,
        size,
      );
    }
    const panel = view.project(18.2, 9.15);
    c.save();
    c.translate(panel.x, panel.y);
    rounded(c, -13, -19, 26, 20, 3.5, '#354a49');
    rounded(c, -12, -19, 24, 17, 3, enamel(c, 0, -19, 0, -2, '#a5c0b3', '#658b82', '#526d65'));
    for (const x of [-5.4, 5.4]) {
      disc(c, x, -11, 4.4, '#3f5350');
      disc(c, x, -11, 3.5, '#f3dfac');
      line(
        c,
        [
          [x, -10],
          [x + (x < 0 ? -1.7 : 1.2), -12.9],
        ],
        '#945445',
        1.15,
      );
    }
    rounded(c, -6.5, -5, 13, 1.3, 0.6, '#c8d3b8');
    c.restore();
  }
  // Paint the world outside the playable deck once per sector and viewport size.
  function surroundings(c, w, h, sector) {
    const scale = Math.min(h / 300, w / 420);
    const span = w / scale,
      depth = h / scale;
    const { index, light, floor } = sector;
    c.save();
    c.scale(scale, scale);
    c.lineCap = c.lineJoin = 'round';
    for (const right of [false, true]) {
      c.save();
      if (right) {
        c.translate(span, 0);
        c.scale(-1, 1);
      }
      const y = depth * (right ? 0.3 : 0.65);
      c.translate(0, y);
      lamp(c, 32, 0, 144, light + '23');
      if (index === 1 || index === 4) {
        for (let i = 0; i < 3; i++) {
          const x = 16 + i * 34,
            y = 28 - (i % 2) * 33;
          rounded(c, x - 8, y, 17, 70, 6, '#26353b');
          rounded(c, x - 10, y + 3, 21, 5, 2, floor + 'c0');
          if (index === 1) {
            lamp(c, x, y - 4, 17, light + '39');
            for (let j = 0; j < 4; j++) disc(c, x + j * 3, y - 6 - j * 8, 5 + j * 3, '#e9dfcb16');
          } else {
            line(
              c,
              [
                [x, y + 45],
                [x + 34, y + 16],
                [x, y + 16],
                [x + 34, y + 45],
              ],
              '#8e795871',
              2,
            );
          }
        }
        if (index === 4) rounded(c, -12, -6, 128, 8, 3, '#27353b');
      } else if (index === 2 || index === 6) {
        for (let i = 0; i < 11; i++) {
          const x = ((i * 43) % 113) - 15,
            y = i * 12 - 51;
          c.beginPath();
          c.moveTo(x, y);
          c.bezierCurveTo(x + 14, y - 9, x + 19, y + 6, x + 35, y - 3);
          c.strokeStyle = light + (index === 2 ? '4d' : '99');
          c.lineWidth = index === 2 ? 1.6 : 2.1;
          c.stroke();
          if (index === 6) lamp(c, x + 16, y, 17, '#ff753d27');
        }
      } else if (index === 3) {
        for (let i = 0; i < 11; i++) {
          c.save();
          c.translate(-6 + (i % 3) * 14, i * 11 - 57);
          c.rotate((i % 4) * 0.27 - 0.52);
          c.beginPath();
          c.moveTo(0, 18);
          c.quadraticCurveTo(5, -1, 58, -15);
          c.quadraticCurveTo(40, 9, 0, 18);
          c.fillStyle = i % 2 ? '#506650' : '#374e45';
          c.fill();
          line(
            c,
            [
              [0, 18],
              [27, 2],
              [53, -12],
            ],
            '#c6db8c38',
            1,
          );
          disc(c, 61 + (i % 3) * 6, -24, 1.5, light + '8a');
          c.restore();
        }
      } else if (index === 5 || index === 7) {
        for (let i = 0; i < 8; i++) {
          const x = ((i * 29) % 106) - 8,
            y = ((i * 35) % 112) - 49,
            size = 12 + ((i * 11) % 24);
          c.save();
          c.translate(x, y);
          c.rotate(0.17 * ((i % 5) - 2));
          c.beginPath();
          c.moveTo(-size * 0.31, 7);
          c.lineTo(-size * 0.24, -size * 0.57);
          c.lineTo(0, -size);
          c.lineTo(size * 0.28, -size * 0.48);
          c.lineTo(size * 0.32, 5);
          c.closePath();
          c.fillStyle = floor + 'a8';
          c.fill();
          line(
            c,
            [
              [0, -size],
              [size * 0.03, -size * 0.49],
              [-size * 0.12, 6],
            ],
            light + '71',
            1.4,
          );
          c.restore();
        }
      } else {
        for (let i = 0; i < 48; i++) {
          const x = (i * 79) % 233,
            y = ((i * 53) % 237) - 114;
          disc(c, x, y, i % 7 === 0 ? 1.3 : 0.65, light + (i % 4 === 0 ? 'b8' : '66'));
        }
        const x = right ? 45 : 11;
        if (index === 9 && right) {
          lamp(c, x, -8, 57, '#ff9c865d');
          disc(c, x, -8, 24, '#e4a8a3');
          disc(c, x - 2, -10, 23.4, '#32313f');
        } else {
          c.beginPath();
          c.ellipse(x, -5, 58, 16, -0.48, 0, Math.PI * 2);
          c.strokeStyle = light + '50';
          c.lineWidth = 0.9;
          c.stroke();
          disc(c, x - 2, -7, 11, sector.floor);
          lamp(c, x - 7, -11, 8, light + '4e');
        }
      }
      c.restore();
    }
    c.restore();
  }
  function landmarks(c, view, atlas, index) {
    if (!atlas.naturalWidth) return;
    const companions = [0, 3, 1, 2, 6, 2, 1, 6, 7, 8];
    const props = [
      [-0.36, 3.15, index, 73],
      [15.1, -0.6, companions[index], 48],
      [-0.6, 10.8, companions[index], 39],
      [18.05, 10.5, index, 57],
    ];
    for (const [x, y, id, size] of props) {
      const p = view.project(x, y),
        cell = atlas.naturalWidth / 3;
      const bottom = p.y + (view.relief < 0.5 ? size * 0.32 : 4);
      c.fillStyle = '#172e3854';
      c.beginPath();
      c.ellipse(p.x, bottom - 2, size * 0.35, size * 0.1, 0, 0, Math.PI * 2);
      c.fill();
      c.drawImage(
        atlas,
        ((id - 1) % 3) * cell,
        Math.floor((id - 1) / 3) * cell,
        cell,
        cell,
        p.x - size / 2,
        bottom - size,
        size,
        size,
      );
    }
  }
  const gateReflection = document.createElement('canvas');
  gateReflection.width = 120;
  gateReflection.height = 104;
  {
    const g = gateReflection.getContext('2d');
    g.scale(1, 2.8);
    for (const x of [26, 94]) {
      const glow = g.createRadialGradient(x, -2, 0, x, -2, 36);
      glow.addColorStop(0, '#ffe0a3d6');
      glow.addColorStop(0.35, '#ffc16f80');
      glow.addColorStop(1, '#ffac5900');
      g.fillStyle = glow;
      g.fillRect(x - 36, 0, 72, 36);
    }
  }
  function atmosphere(c, view, t, game, reduced, sector) {
    const time = reduced ? 0 : t,
      phase = game?.wave || 2;
    const boss = game?.boss?.hp > 0 ? game.boss : null;
    c.save();
    floorSpace(c, view);
    if (boss?.stage >= 2) {
      c.save();
      c.lineJoin = 'round';
      const cable = new Path2D();
      cable.roundRect(11, 11, width - 22, height - 22, 15);
      c.strokeStyle = '#324644';
      c.lineWidth = 4.7;
      c.stroke(cable);
      c.strokeStyle = boss.stage === 3 ? '#ffa071' : '#b8e6c2';
      c.lineWidth = 1.8;
      c.setLineDash([9, 5, 2, 5]);
      c.lineDashOffset = -time * 17;
      c.stroke(cable);
      c.restore();
    }
    c.save();
    c.translate(rotor.x, rotor.y);
    c.rotate(time * (0.52 + phase * 0.16));
    const blade = enamel(c, -24, -25, 22, 28, '#98c0ad', '#466b6b', '#1e3c44');
    for (let i = 0; i < 8; i++) {
      c.rotate(Math.PI / 4);
      c.fillStyle = blade;
      c.beginPath();
      c.moveTo(5, 0);
      c.quadraticCurveTo(12, -7, 29, -6);
      c.lineTo(31, 0);
      c.quadraticCurveTo(15, -1, 6, 5);
      c.fill();
    }
    c.restore();
    disc(c, rotor.x, rotor.y, 8, '#a78c58');
    disc(c, rotor.x, rotor.y, 6, '#334850');
    disc(c, rotor.x, rotor.y, 3, boss ? '#ff9250' : '#a7ffec');
    StageArt.light(c, boss ? 'hot' : 'ice', rotor.x, rotor.y, 15, 15, .42);
    c.save();
    c.beginPath();
    c.arc(rotor.x, rotor.y, 32, 0, Math.PI * 2);
    c.clip();
    for (let x = -32; x <= 32; x += 6)
      line(
        c,
        [
          [rotor.x + x, rotor.y - 32],
          [rotor.x + x, rotor.y + 32],
        ],
        '#1d333ca8',
        1.4,
      );
    c.restore();
    for (let i = 0; i < 4; i++) {
      const [gx, gy, angle] = gates[i];
      const arrival = game?.bossArrival === 'dynamo';
      const order = arrival ? (i - game.gates[0] + 4) % 4 : 0;
      const dark = boss || (arrival && (reduced || 1.6 - game.spawnIn > 0.2 + order * 0.28));
      const warning =
        !dark &&
        (game ? game.pending > 0 && game.gates.includes(i) && game.spawnIn < 1.05 : i === 0);
      c.save();
      c.translate(gx * unit, gy * unit);
      c.rotate(angle);
      const glow = warning && !reduced ? 0.72 + 0.27 * Math.sin(time * 5) : 1;
      c.globalAlpha = glow;
      if (warning) {
        c.drawImage(gateReflection, -60, 0, 120, 82);
      }
      for (const x of [-34, 32]) {
        disc(c, x, -2, 4.4, '#786749');
        disc(c, x, -2, 3.2, warning ? '#ffc36b' : dark ? '#475956' : '#86c6af');
        disc(c, x - 0.8, -3, 1.25, warning ? '#fff0b3' : dark ? '#69756b' : '#cff6d9');
        if (warning) lamp(c, x, -2, 16, '#ffad555e');
      }
      c.restore();
    }
    if (!reduced && sector?.index > 1) {
      for (let i = 0; i < 6 + sector.index; i++) {
        const f = (time * (sector.index === 6 ? 0.48 : 0.23) + i * 0.618) % 1;
        const x = ((i * 67 + 18) % width) + Math.sin(f * 4 + i) * 5;
        const y = (i % 2 ? height - 26 : 23) + (sector.index === 5 ? 1 : -1) * f * 18;
        c.globalAlpha = Math.sin(Math.PI * f) * 0.48;
        if (sector.index === 2)
          line(
            c,
            [
              [x, y],
              [x + 9, y - 1],
            ],
            sector.light,
            1.1,
          );
        else if (sector.index === 5 || sector.index === 7)
          line(
            c,
            [
              [x, y],
              [x + 2, y + 3],
              [x, y + 5],
            ],
            sector.light,
            1.35,
          );
        else disc(c, x, y, sector.index === 3 ? 2.3 : 1.5, sector.light);
      }
    } else if (!reduced) {
      for (const [vx, vy] of [
        [2.1, 5.4],
        [14.4, 3.6],
      ]) {
        for (let i = 0; i < 5; i++) {
          const life = (time * 0.34 + i * 0.2) % 1;
          c.globalAlpha = Math.sin(life * Math.PI) * 0.13;
          disc(
            c,
            vx * unit + life * 17 + Math.sin(life * 5 + i) * 4,
            vy * unit - life * 22,
            3 + life * 9,
            '#ceebe3',
          );
        }
      }
    }
    c.restore();
  }
  function overloadZones(c, view, fields, reduced) {
    if (!fields?.length) return;
    c.save();
    floorSpace(c, view);
    c.lineJoin = c.lineCap = 'round';
    for (const f of fields) {
      const x = f.x * unit,
        y = f.y * unit,
        r = f.r * unit,
        charging = f.age < f.warning;
      const u = Math.min(1, f.age / f.warning);
      c.save();
      c.translate(x, y);
      c.globalAlpha = charging ? 1 : Math.max(0, 1 - (f.age - f.warning) / 0.35);
      disc(c, 0, 0, r, charging ? '#c7693336' : '#f2a44790');
      c.beginPath();
      c.arc(0, 0, r, 0, 2 * Math.PI);
      c.lineWidth = 2;
      c.strokeStyle = '#78442e';
      c.stroke();
      c.setLineDash([6, 4]);
      c.strokeStyle = '#ffe5a0';
      c.stroke();
      c.setLineDash([]);
      c.beginPath();
      c.arc(0, 0, r - 3, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * u);
      c.lineWidth = 3.3;
      c.strokeStyle = '#ffb94e';
      c.stroke();
      if (!charging && !reduced) {
        for (let i = 0; i < 5; i++) {
          c.rotate((Math.PI * 2) / 5);
          line(
            c,
            [
              [3, 0],
              [r * 0.38, -3],
              [r * 0.49, 3],
              [r * 0.78, -2],
            ],
            '#fff0b6',
            1.9,
          );
        }
      }
      line(
        c,
        [
          [2, -9],
          [-4, 1],
          [3, 1],
          [-2, 9],
        ],
        '#71432c',
        5,
      );
      line(
        c,
        [
          [2, -9],
          [-4, 1],
          [3, 1],
          [-2, 9],
        ],
        '#ffe5a0',
        2.6,
      );
      c.restore();
    }
    c.restore();
  }
  function attackZones(c, view, enemies, reduced) {
    for (const e of enemies) {
      if (e.echo) drawAttackZone(c, view, e.echo, reduced);
      if (e.attack?.zone) drawAttackZone(c, view, e.attack, reduced);
    }
  }
  function groundPlate(c, view, boss, time, reduced) {
    const pos = boss.plate,
      a = boss.attack;
    const opened = a?.phase === 'recover';
    const lit = boss.primed || opened;
    const x = pos.x * unit,
      y = pos.y * unit,
      r = Encounters.plateRadius * unit;
    const bright = lit ? '#94f7de' : '#ffce79';
    c.save();
    floorSpace(c, view);
    c.lineJoin = c.lineCap = 'round';
    const trunk = x < width / 2 ? 11 : width - 11;
    const lead = [
      [trunk, 11],
      [trunk, y],
      [x, y],
    ];
    line(c, lead, '#384b48', 4);
    line(c, lead, lit ? '#94dfc8' : '#ae9273', 1.25);
    if (opened || boss.stage >= 2) {
      const wire = [
        [x, y],
        [x, boss.y * unit],
        [boss.x * unit, boss.y * unit],
      ];
      c.save();
      c.globalAlpha = opened ? 0.92 : 0.48;
      line(c, wire, '#2d494b', 3);
      c.setLineDash([8, 4]);
      c.lineDashOffset = reduced ? 0 : -time * 32;
      line(c, wire, opened ? '#bcfff1' : '#a9c8a4', 1.8);
      c.restore();
    }
    c.translate(x, y);
    lamp(c, 0, 0, r * 1.7, lit ? '#7cffe780' : '#ffcf8068');
    disc(c, 0, 2, r + 1.5, '#344746');
    disc(c, 0, 0, r, enamel(c, -r, -r, r, r, '#f9dda1', '#b49360', '#886e52'));
    disc(c, 0, 0, r - 3.2, '#455858');
    disc(
      c,
      0,
      0,
      r - 5,
      enamel(c, -r, -r, r, r, lit ? '#a8deca' : '#b8b4a1', lit ? '#68a895' : '#8d9788', '#546d64'),
    );
    for (let i = 0; i < 4; i++) {
      const a0 = (i * Math.PI) / 2 + Math.PI / 4;
      disc(c, Math.cos(a0) * (r - 2.2), Math.sin(a0) * (r - 2.2), 1.2, '#e7d9af');
    }
    c.strokeStyle = bright;
    c.lineWidth = 1.9;
    c.setLineDash(lit ? [] : [5.2, 3]);
    c.beginPath();
    c.arc(0, 0, r + 3.5, 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([]);
    for (const [path, w] of [
      [
        [
          [0, -12],
          [0, 1],
          [-10, 1],
          [10, 1],
        ],
        2.8,
      ],
      [
        [
          [-6, 5],
          [6, 5],
        ],
        2.5,
      ],
      [
        [
          [-2.5, 9],
          [2.5, 9],
        ],
        2.3,
      ],
    ]) {
      line(c, path, '#354c4e', w + 2.2);
      line(c, path, lit ? '#c7ffeb' : '#ffe8ad', w);
    }
    c.restore();
  }
  function drawAttackZone(c, view, a, reduced) {
    const z = a.zone;
    c.save();
    floorSpace(c, view);
    c.beginPath();
    c.rect(0, 0, width, height);
    c.clip();
    c.scale(unit, unit);
    c.translate(z.x, z.y);
    const u = Math.min(1, Math.max(0, 1 - a.left / a.duration));
    const shape = new Path2D();
    if (z.shape === 'lane') {
      c.rotate(Math.atan2(z.uy, z.ux));
      shape.roundRect(-z.width, -z.width, z.length + 2 * z.width, 2 * z.width, z.width);
    } else if (z.shape === 'clamp') {
      if (!z.acrossX) c.rotate(Math.PI / 2);
      shape.rect(-z.edge, -z.length, z.edge - z.gap, 2 * z.length);
      shape.rect(z.gap, -z.length, z.edge - z.gap, 2 * z.length);
    } else if (z.shape === 'ring' || z.shape === 'pulse' || z.shape === 'bolt') {
      shape.arc(0, 0, z.outer, 0, 2 * Math.PI);
      if (z.shape === 'ring') {
        shape.moveTo(z.inner, 0);
        shape.arc(0, 0, z.inner, 0, 2 * Math.PI, true);
      }
    } else {
      const w = z.width,
        l = z.length;
      const points = [
        [-w, -l],
        [w, -l],
        [w, -w],
        [l, -w],
        [l, w],
        [w, w],
        [w, l],
        [-w, l],
        [-w, w],
        [-l, w],
        [-l, -w],
        [-w, -w],
      ];
      points.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
      shape.closePath();
    }
    const lane = z.shape === 'lane',
      echo = a.phase === 'echo',
      impact = a.phase === 'impact' || a.phase === 'dash';
    c.fillStyle =
      z.shape === 'bolt'
        ? a.phase === 'tracking'
          ? '#ffe2a231'
          : impact
            ? '#fff0aaad'
            : '#de86376b'
        : echo
          ? '#e6af4085'
          : lane
            ? impact
              ? '#dd5b4140'
              : '#bb382f64'
            : impact
              ? '#95f2eaad'
              : '#376d8163';
    c.fill(shape, 'evenodd');
    c.lineJoin = c.lineCap = 'round';
    c.lineWidth = 0.135;
    c.strokeStyle = lane ? '#8b3b31' : '#384e66';
    c.stroke(shape);
    c.lineWidth = 0.073;
    c.setLineDash(impact || echo ? [] : [0.32, 0.19]);
    c.strokeStyle = echo ? '#ffde81' : lane ? '#ffe4b3' : '#bcfbf5';
    c.stroke(shape);
    c.setLineDash([]);
    if (z.shape === 'bolt') {
      c.strokeStyle = a.phase === 'tracking' ? '#ffe594' : '#fff0bb';
      c.lineWidth = a.phase === 'tracking' ? 0.12 : 0.16;
      for (let i = 0; i < 4; i++) {
        line(
          c,
          [
            [z.outer + 0.18, 0],
            [z.outer - 0.48, 0],
          ],
          c.strokeStyle,
          c.lineWidth,
        );
        c.rotate(Math.PI / 2);
      }
      line(
        c,
        [
          [0.28, -0.75],
          [-0.23, 0.04],
          [0.2, 0.04],
          [-0.27, 0.75],
        ],
        '#fff3c7',
        0.19,
      );
      if (impact) {
        line(
          c,
          [
            [0, 0],
            [-0.4, -0.7],
            [0.3, -1.1],
            [0, -2],
          ],
          '#fff9d8',
          0.29,
        );
      }
    } else if (z.shape === 'clamp') {
      for (const side of [-1, 1])
        for (let y = -5; y <= 5; y += 2.5)
          line(
            c,
            [
              [side * 2.7, y - 0.27],
              [side * 2.32, y],
              [side * 2.7, y + 0.27],
            ],
            '#d2faeb',
            0.12,
          );
    } else if (lane) {
      const offset = reduced ? 0 : u * 0.42;
      for (let x = 0.5 + offset; x < z.length - 0.1; x += 1.1)
        line(
          c,
          [
            [x - 0.22, -0.23],
            [x + 0.06, 0],
            [x - 0.22, 0.23],
          ],
          '#ffddac',
          0.095,
        );
    } else if (z.shape === 'ring' || z.shape === 'pulse') {
      const inner = z.inner || 0;
      c.beginPath();
      c.arc(0, 0, inner + (z.outer - inner) * (impact || reduced ? 1 : u), 0, Math.PI * 2);
      c.strokeStyle = '#b6f4dba8';
      c.stroke();
      if (z.shape === 'ring') {
        c.beginPath();
        c.arc(0, 0, z.inner, 0, Math.PI * 2);
        c.strokeStyle = '#c4ffe0';
        c.lineWidth = 0.14;
        c.stroke();
      } else if (z.shape === 'pulse') {
        for (let i = 0; i < 4; i++) {
          line(
            c,
            [
              [1.55, -0.37],
              [2.1, 0],
              [1.55, 0.37],
            ],
            '#dcfff1',
            0.15,
          );
          c.rotate(Math.PI / 2);
        }
      }
    } else {
      const l = z.length;
      for (let i = 0; i < 4; i++) {
        line(
          c,
          [
            [0.35, 0],
            [l * 0.46, -0.15],
            [l * 0.54, 0.18],
            [l * (impact || echo || reduced ? 1 : 0.6 + 0.4 * u), 0],
          ],
          '#ccfff0',
          0.095,
        );
        if (echo) {
          const x = 1.8 + (reduced ? 0.36 : (u * 2.3 + i * 0.42) % 1) * 2.3;
          line(
            c,
            [
              [x - 0.25, 0.15],
              [x, -0.21],
              [x + 0.08, 0],
              [x + 0.34, -0.31],
            ],
            '#fff1bb',
            0.135,
          );
        }
        c.rotate(Math.PI / 2);
      }
    }
    c.restore();
  }
  return {
    deck,
    machines,
    landmarks,
    surroundings,
    atmosphere,
    underworks,
    shutters,
    overloadZones,
    attackZones,
    groundPlate,
  };
})();
