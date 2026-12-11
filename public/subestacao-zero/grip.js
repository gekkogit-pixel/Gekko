'use strict';

const Grip = (() => {
  const tools = new Image();
  const elevation = 43 * Math.PI / 180;
  const sinElevation = Math.sin(elevation), cosElevation = Math.cos(elevation);
  // Source-image shoulder sockets for the firing arm and the supporting arm.
  const sockets = {
    side: [101, 130, 119, 128],
    frontDiagonal: [81, 132, 139, 131],
    front: [77, 132, 132, 132],
    rearDiagonal: [135, 132, 83, 130],
    back: [134, 132, 76, 132],
  };
  const models = {
    pistol: { row: 0, x: .23, y: .67, aspect: 216 / 256, tip: [.987, .235], support: [.34, .69] },
    shock: { row: 1, x: .16, y: .69, aspect: 163 / 256, tip: [.99, .33], support: [.48, .53] },
    chain: { row: 2, x: .16, y: .69, aspect: 152 / 256, tip: [.99, .31], support: [.47, .52] },
  };
  const uniforms = [
    { edge: '#64432f', cloth: '#c88a4c', light: '#efbd79', cuff: '#f2d5a2', glove: '#75503b', seam: '#ad8058' },
    { edge: '#384851', cloth: '#47747d', light: '#76a2a5', cuff: '#afd0c4', glove: '#8c6850', seam: '#c39a71' },
  ];

  function sleeve(c, sx, sy, ex, ey, palette) {
    c.save();
    c.translate(sx, sy);
    c.rotate(Math.atan2(ey - sy, ex - sx));
    const length = Math.hypot(ex - sx, ey - sy);
    const shade = c.createLinearGradient(0, -2.4, 0, 2.4);
    shade.addColorStop(0, palette.light);
    shade.addColorStop(.43, palette.cloth);
    shade.addColorStop(1, palette.edge);
    c.fillStyle = shade;
    c.strokeStyle = palette.edge;
    c.lineWidth = .64;
    c.beginPath();
    c.moveTo(0, -2.45);
    c.quadraticCurveTo(length * .5, -2.65, length, -1.95);
    c.quadraticCurveTo(length + .9, 0, length, 1.95);
    c.quadraticCurveTo(length * .45, 2.5, -.2, 2.4);
    c.bezierCurveTo(-2.6, 2.2, -2.6, -2.2, 0, -2.45);
    c.fill();
    c.stroke();
    c.strokeStyle = palette.light;
    c.lineWidth = .5;
    c.beginPath();
    c.moveTo(-.65, -1.6);
    c.quadraticCurveTo(length * .32, -1.9, length * .55, -1.63);
    c.stroke();
    c.strokeStyle = palette.cuff;
    c.lineWidth = .97;
    c.beginPath();
    c.moveTo(length - 1.05, -1.8);
    c.quadraticCurveTo(length - .3, 0, length - 1.05, 1.7);
    c.stroke();
    c.restore();
  }

  function arm(c, shoulder, palm, outward, palette) {
    const ex = shoulder.x + (palm.x - shoulder.x) * .41 + outward * 1.65;
    const ey = shoulder.y + (palm.y - shoulder.y) * .46 + 2.7;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(ex, ey);
    c.lineTo(palm.x, palm.y);
    c.lineWidth = 3.65;
    c.strokeStyle = palette.edge;
    c.stroke();
    c.lineWidth = 2.75;
    c.strokeStyle = palette.glove;
    c.stroke();
    sleeve(c, shoulder.x, shoulder.y, ex, ey, palette);
  }

  function fingers(c, hand, mirror, support, palette, ring) {
    c.save();
    c.translate(hand.x, hand.y);
    c.scale(mirror, 1);
    c.rotate(support ? -.20 : -.35);
    c.lineWidth = .55;
    c.strokeStyle = palette.edge;
    c.fillStyle = palette.glove;
    c.beginPath();
    c.roundRect(-1.6, -1.05, support ? 3.25 : 3.6, support ? 2.45 : 2.75, [1.1, .85, 1, .95]);
    c.fill();
    c.stroke();
    c.strokeStyle = palette.seam;
    c.lineCap = 'round';
    c.lineWidth = .8;
    c.beginPath();
    c.moveTo(-1.1, -.48);
    c.quadraticCurveTo(-.55, -1.07, .87, -1.02);
    c.stroke();
    c.strokeStyle = palette.edge;
    c.lineWidth = .35;
    c.beginPath();
    c.moveTo(.48, .18);
    c.lineTo(1.62, 0);
    c.moveTo(.55, .82);
    c.lineTo(1.66, .57);
    c.stroke();
    if (ring) {
      c.scale(.18, .18);
      Wardrobe.ring(c, ring);
    }
    c.restore();
  }

  function draw(c, e, p, pose, paintTool) {
    const { angle, view, bodyFacing, bob, lean, recoil, height, reduced, armed } = pose;
    const model = models[e.weapon.kind];
    if (!model) return;
    const pistol = e.weapon.kind === 'pistol';
    const level = e.weapon.level || 1;
    const width = pistol ? 17.6 + (level - 1) * 1.3 : model.row === 1 ? 19 : 21;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const mirror = dx < -0.0001 ? -1 : dx > .0001 ? 1 : bodyFacing;
    const yaw = Math.atan2(dy / sinElevation, Math.abs(dx));
    const column = Math.round((yaw / Math.PI + .5) * 32);
    const snapped = (column / 32 - .5) * Math.PI;
    const cs = Math.cos(snapped), sn = Math.sin(snapped);
    const residual = Math.atan2(dy, Math.abs(dx)) - Math.atan2(sn * sinElevation, cs);
    const rc = Math.cos(residual), rs = Math.sin(residual);
    const kick = Math.min(3, Math.max(0, Math.round(recoil * 3)));
    const pitch = kick / 3 * (pistol ? .16 : .065);
    const ct = Math.cos(pitch), st = Math.sin(pitch);
    const slide = pistol ? kick / 3 * .088 : 0;
    const palette = uniforms[e.index];
    const socket = sockets[view];
    const unit = height / 224;
    const co = Math.cos(lean), si = Math.sin(lean);
    // Match the torso's bob, mirror and lean at the two sleeve seams.
    function shoulder(i) {
      const x = (socket[i] - 104) * unit, y = (socket[i + 1] - 224) * unit + bob;
      return { x: bodyFacing * (co * x - si * y), y: si * x + co * y };
    }
    // Mirroring the torso swaps the painted shoulders, but the trigger hand stays the same.
    const primary = shoulder(bodyFacing > 0 ? 0 : 2);
    const secondary = shoulder(bodyFacing > 0 ? 2 : 0);
    const rear = Math.max(0, -dy);
    const reach = (pistol ? 8.6 : 8.9) + 6 * rear * Math.abs(dx) - recoil * (pistol ? 2.6 : 1.7);
    const palm = {
      x: primary.x * .33 + dx * reach + rear ** 10 * height * .266,
      y: primary.y + 3.5 + dy * reach * (dy > 0 ? .28 : .64),
    };
    if (!armed) {
      palm.x = primary.x;
      palm.y = (163 - 224) * unit + bob;
    }
    // The same projection positions the supporting glove, weapon trim and muzzle.
    function point(x, y, depth = 0, shift = 0) {
      const along = x - model.x - shift, rise = (model.y - y) * model.aspect;
      const forward = along * ct - rise * st;
      const up = along * st + rise * ct;
      const a = forward * cs - depth * sn;
      const b = (forward * sn + depth * cs) * sinElevation - up * cosElevation;
      return { x: palm.x + mirror * width * (rc * a - rs * b), y: palm.y + width * (rs * a + rc * b) };
    }
    const towardSupport = (secondary.x - primary.x) * -sn * mirror + (secondary.y - primary.y) * cs * sinElevation;
    const support = point(...model.support, .10 * Math.tanh(towardSupport * .58));
    c.save();
    c.translate(p.x, p.y);
    if (armed) {
      arm(c, secondary, support, Math.sign(secondary.x - primary.x), palette);
      arm(c, primary, palm, Math.sign(primary.x - secondary.x), palette);
    }
    c.save();
    c.translate(palm.x, palm.y);
    c.scale(mirror, 1);
    if (tools.naturalWidth) {
      c.rotate(residual);
      const scale = width / 66;
      c.drawImage(tools, column * 104, (model.row * 4 + kick) * 104, 104, 104,
        -29 * scale, -61 * scale, 104 * scale, 104 * scale);
    } else {
      c.rotate(Math.atan2(dy, Math.abs(dx)));
      paintTool(c, e.weapon.kind, level, -model.x * width, -model.y * model.aspect * width,
        width, width * model.aspect, e.outfit?.weapon);
    }
    c.restore();
    if (pistol && tools.naturalWidth && (e.outfit?.weapon || level > 1)) {
      const topView = cs < .45;
      const origin = topView ? point(0, .09, -.095, slide) : point(0, 0, .086, slide);
      const end = topView ? point(1, .09, -.095, slide) : point(1, 0, .086, slide);
      const bottom = topView ? point(0, .09, .43, slide) : point(0, 1, .086, slide);
      c.save();
      c.transform(end.x - origin.x, end.y - origin.y, bottom.x - origin.x,
        bottom.y - origin.y, origin.x, origin.y);
      Wardrobe.gun(c, e.outfit?.weapon);
      c.fillStyle = '#ffd792';
      for (let i = 1; i < level; i++) c.fillRect(.48 + i * .105, .16, .059, .21);
      c.restore();
    }
    const tip = point(...model.tip, 0, slide);
    if (pistol && sn > .18) {
      // The dark inset at the end of the cream enamel barrel faces the viewer.
      c.fillStyle = '#73513d';
      c.beginPath();
      for (let i = 0; i <= 12; i++) {
        const a = i * Math.PI / 6;
        const lip = point(model.tip[0], model.tip[1] + .062 * Math.sin(a), .058 * Math.cos(a), slide);
        if (i) c.lineTo(lip.x, lip.y);
        else c.moveTo(lip.x, lip.y);
      }
      c.fill();
    }
    if (!pistol && e.recoil > 0) {
      c.save();
      c.strokeStyle = model.row === 2 ? '#f6ddff' : '#d3fff3';
      c.lineWidth = 1;
      c.globalAlpha *= Math.min(1, e.recoil / .22) * (reduced ? .45 : .82);
      for (const x of [.53, .66]) {
        const top = point(x, .12), side = point(x, .36, .13);
        c.beginPath();
        c.moveTo(top.x, top.y);
        c.quadraticCurveTo(side.x, top.y, side.x, side.y);
        c.stroke();
      }
      c.restore();
    }
    if (armed) fingers(c, support, mirror, true, palette, e.outfit?.ring);
    fingers(c, palm, mirror, false, palette);
    c.restore();
    if (e.recoil > 0) {
      const breech = point(model.tip[0] - .2, model.tip[1], 0, slide);
      e.barrelX = tip.x;
      e.barrelY = tip.y;
      e.barrelAngle = Math.atan2(tip.y - breech.y, tip.x - breech.x);
    }
  }
  tools.onload = () => window.dispatchEvent(new Event('uniformart'));
  tools.src = 'armas-em-mira.webp';
  return { draw, get ready() { return tools.naturalWidth > 0; } };
})();
