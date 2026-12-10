'use strict';
const Arena = (() => {
  const cols = 18,
    rows = 13,
    tile = 22;
  const cameras = {
    isometrica: {
      width: 606,
      height: 356,
      relief: 1,
      project: (x, y) => ({ x: 258 + (x - y) * 17, y: 63 + (x + y) * 8 }),
      unproject(x, y) {
        const across = (x - 258) / 17;
        const depth = (y - 63) / 8;
        return { x: (depth + across) / 2, y: (depth - across) / 2 };
      },
      movement: (x, y) => ({ x: (x + y) * Math.SQRT1_2, y: (y - x) * Math.SQRT1_2 }),
      horizontal: (dx, dy) => dx - dy,
      depth: (e) => e.x + e.y,
      foamWidth: Math.SQRT2 * 17,
      foamHeight: Math.SQRT2 * 8,
      aimHeight: 14,
    },
    superior: {
      width: 480,
      height: 368,
      relief: 0.18,
      project: (x, y) => ({ x: 42 + x * tile, y: 46 + y * tile }),
      unproject: (x, y) => ({ x: (x - 42) / tile, y: (y - 46) / tile }),
      movement: (x, y) => ({ x, y }),
      horizontal: (dx) => dx,
      depth: (e) => e.y,
      foamWidth: tile,
      foamHeight: tile,
      aimHeight: 10,
    },
  };
  const canvas = document.querySelector('#arena'),
    ctx = canvas.getContext('2d');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let camera = cameras.isometrica,
    scale = 1,
    left = 0,
    top = 0,
    viewport;
  const project = (x, y) => camera.project(x, y);
  const surface = new Image();
  const machinery = new Image();
  const landmarks = new Image();
  let previewSector = 0;
  function refreshRooms() {
    for (const view of Object.values(cameras)) view.scene = null;
  }
  surface.onload = machinery.onload = landmarks.onload = refreshRooms;
  landmarks.src = 'setores.webp';
  surface.src = 'piso-esmaltado.webp';
  machinery.src = 'maquinas-esmaltadas.webp';

  function buildRoom(view, sector) {
    const scene = document.createElement('canvas');
    scene.width = view.width * 2;
    scene.height = view.height * 2;
    const bg = scene.getContext('2d');
    bg.scale(2, 2);
    bg.lineJoin = bg.lineCap = 'round';
    Station.underworks(bg, view);
    Station.deck(bg, view, surface, sector);
    if (sector.index) Station.landmarks(bg, view, landmarks, sector.index);
    else Station.machines(bg, view, machinery);
    return scene;
  }
  // Timings are shared by the simulation, animation and title-screen demonstration.
  const timing = {
    foamLife: 3.35,
    pistolRecoil: 0.19,
    emitterRecoil: 0.22,
    tracerLife: 0.11,
    bulletTravel: 0.04,
    dischargeTravel: 0.038,
    caseLife: 0.34,
    pistolReaction: 0.24,
    bodyCurrent: 0.27,
    fallLife: 0.54,
    hopTravel: 0.088,
    hopRest: 0.082,
    arcLife: 0.225,
  };
  const bodies = {};
  const originalRigs = [
    { hip: 179, knee: 192, ankle: 202, split: 110, glove: [142, 149, 163, 179] },
    { hip: 180, knee: 192, ankle: 202, split: 111, glove: [142, 149, 161, 179] },
    { hip: 164, knee: 184, ankle: 199, split: 101 },
    { hip: 177, knee: 190, ankle: 201, split: 108 },
  ];
  // Each row is a separate painted turnaround. Keep the boot seam at the gap between the feet.
  const turnRigs = [
    ['side', [114, 113, 116, 111], [171, 173, 166, 177]],
    ['rearDiagonal', [107, 109, 107, 101], [176, 175, 168, 177]],
    ['back', [104, 103, 103, 104], [174, 175, 173, 177]],
    ['front', [104, 104, 103, 104], [175, 176, 174, 178]],
  ];
  const octants = [
    ['side', 1],
    ['frontDiagonal', 1],
    ['front', 1],
    ['frontDiagonal', -1],
    ['side', -1],
    ['rearDiagonal', -1],
    ['back', 1],
    ['rearDiagonal', 1],
  ];
  // Paint the equipment onto each turnaround once, before the walking rig slices the sprite.
  function workwear(c, view) {
    const profile = view === 'side' || view === 'rearDiagonal';
    const back = view === 'back';
    const diagonal = view === 'frontDiagonal';
    c.save();
    c.globalCompositeOperation = 'source-atop';
    c.lineCap = 'round';
    c.strokeStyle = '#ffe579';
    c.lineWidth = 11;
    c.beginPath();
    c.moveTo(profile ? 109 : 98, 10);
    c.quadraticCurveTo(profile ? 86 : 94, 23, profile ? 84 : 94, back ? 56 : 38);
    c.stroke();
    const shoulder = profile ? 100 : 72;
    for (const x of profile ? [shoulder] : [shoulder, 139]) {
      c.fillStyle = '#ffd557';
      c.beginPath();
      c.ellipse(x, 137, 12, 6, x < 100 ? -0.55 : 0.55, 0, 2 * Math.PI);
      c.fill();
    }
    c.translate(208, 0);
    // A broad cobalt shell and a raised turquoise lens read even with the welder facing away.
    const metal = c.createLinearGradient(55, 7, 118, 91);
    metal.addColorStop(0, '#9ce8ef');
    metal.addColorStop(0.35, '#448fc7');
    metal.addColorStop(1, '#345782');
    c.fillStyle = metal;
    c.globalAlpha = 0.73;
    c.beginPath();
    c.moveTo(40, 63);
    c.bezierCurveTo(42, 24, 64, 4, 106, 5);
    c.bezierCurveTo(137, 5, 154, 14, 159, back ? 48 : 29);
    c.quadraticCurveTo(profile || diagonal ? 109 : 103, back || profile ? 91 : 45, 40, 76);
    c.closePath();
    c.fill();
    c.globalAlpha = 1;
    c.strokeStyle = '#98f4ed';
    c.lineWidth = 6;
    c.beginPath();
    if (back) {
      c.moveTo(45, 53);
      c.quadraticCurveTo(95, 109, 153, 57);
    } else {
      c.moveTo(profile || diagonal ? 73 : 61, profile || diagonal ? 77 : 45);
      c.quadraticCurveTo(94, profile || diagonal ? 37 : 42, 106, profile || diagonal ? 32 : 39);
      c.lineTo(profile || diagonal ? 150 : 134, profile || diagonal ? 19 : 35);
    }
    c.stroke();
    for (const x of profile ? [102] : [68, 138]) {
      c.fillStyle = '#54c7da';
      c.beginPath();
      c.ellipse(x, 141, 13, 8, x < 100 ? -0.5 : 0.5, 0, 2 * Math.PI);
      c.fill();
    }
    c.restore();
  }
  function preparePose(image, row, rigs, uniformView) {
    const base = document.createElement('canvas');
    base.width = image.naturalWidth;
    base.height = 224;
    const ink = base.getContext('2d');
    ink.drawImage(image, 0, row * 224, base.width, 224, 0, 0, base.width, 224);
    if (uniformView) workwear(ink, uniformView);
    const hit = document.createElement('canvas');
    hit.width = base.width;
    hit.height = 224;
    const pen = hit.getContext('2d');
    pen.drawImage(base, 0, 0);
    pen.globalCompositeOperation = 'source-atop';
    pen.fillStyle = 'rgba(255,226,187,.52)';
    pen.fillRect(0, 0, base.width, 224);
    return { base, hit, rigs };
  }
  const cast = new Image();
  cast.onload = () => {
    const original = preparePose(cast, 0, originalRigs, 'frontDiagonal');
    originalRigs.forEach((rig, index) => {
      if (!rig.glove) return;
      const [x, y, right, bottom] = rig.glove;
      const w = right - x,
        h = bottom - y;
      const mask = new Path2D();
      mask.moveTo(w * 0.25, 0);
      mask.quadraticCurveTo(w * 0.85, 0, w, h * 0.4);
      mask.lineTo(w, h);
      mask.lineTo(w * 0.16, h);
      mask.quadraticCurveTo(-1, h * 0.54, 0, h * 0.2);
      mask.closePath();
      rig.upper = [original.base, original.hit].map((atlas) => {
        const upper = document.createElement('canvas');
        upper.width = 208;
        upper.height = rig.hip + 1;
        const c = upper.getContext('2d');
        c.drawImage(atlas, index * 208, 0, 208, upper.height, 0, 0, 208, upper.height);
        c.translate(x, y);
        c.globalCompositeOperation = 'destination-out';
        c.fill(mask);
        return upper;
      });
      const hand = document.createElement('canvas');
      hand.width = w;
      hand.height = h;
      const c = hand.getContext('2d');
      c.clip(mask);
      c.drawImage(cast, index * 208 + x, y, w, h, 0, 0, w, h);
      rig.hand = hand;
    });
    bodies.frontDiagonal = original;
    window.dispatchEvent(new Event('uniformart'));
  };
  cast.src = 'turma-chibi.webp?v=1';
  const turns = new Image();
  turns.onload = () => {
    turnRigs.forEach(([name, splits, hips], row) => {
      const rigs = splits.map((split, i) => ({
        split,
        hip: hips[i],
        knee: hips[i] + 15,
        ankle: 202,
      }));
      bodies[name] = preparePose(turns, row, rigs, name);
    });
    window.dispatchEvent(new Event('uniformart'));
  };
  turns.src = 'poses-direcionais.webp';
  const eliteBodies = {};
  const eliteAtlas = new Image();
  eliteAtlas.onload = () => {
    const splits = [
      [105, 104],
      [109, 106],
      [107, 105],
      [107, 102],
      [100, 104],
      [105, 105],
    ];
    ['front', 'frontDiagonal', 'side', 'rearDiagonal', 'back', 'brace'].forEach((name, row) => {
      const rigs = splits[row].map((split, i) => ({
        split,
        hip: i ? 182 : 172,
        knee: i ? 193 : 189,
        ankle: 204,
      }));
      eliteBodies[name] = preparePose(eliteAtlas, row, rigs);
    });
  };
  eliteAtlas.src = 'infectados-especiais.webp';
  const animalBodies = {};
  const animalAtlas = new Image();
  animalAtlas.onload = () => {
    const splits = [
      [87, 98],
      [103, 115],
      [109, 104],
      [109, 100],
    ];
    ['front', 'frontDiagonal', 'side', 'rearDiagonal'].forEach((name, row) => {
      const rigs = splits[row].map((split, i) => ({
        split,
        hip: i ? 187 : 160,
        knee: i ? 198 : 181,
        ankle: i ? 206 : 201,
      }));
      animalBodies[name] = preparePose(animalAtlas, row, rigs);
    });
    animalBodies.back = animalBodies.rearDiagonal;
  };
  animalAtlas.src = 'lebre-e-lastro.webp';
  function bodySector(actor, angle) {
    const eighth = Math.PI / 4;
    const previous = actor.bodySector;
    if (actor.bodyView === camera && previous !== undefined) {
      const delta = angle - previous * eighth;
      if (Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))) < eighth * 0.59) return previous;
    }
    actor.bodyView = camera;
    return (actor.bodySector = (Math.round(angle / eighth) + 8) % 8);
  }
  const toolImages = {};
  const displayedTools = new Map();
  for (const kind of ['pistol', 'shock', 'chain', 'foam']) {
    const img = new Image();
    toolImages[kind] = img;
    img.onload = () => {
      for (const [id, tool] of displayedTools)
        if (tool.kind === kind) drawIcon(id, kind, tool.level, tool.item);
      window.dispatchEvent(new Event('uniformart'));
    };
    img.src = 'equip-' + kind + '.webp';
  }
  // The same enamel prop is used by the HUD, workshop and both players.
  function paintTool(c, kind, level, x, y, w, h, item, slide = 0) {
    const img = toolImages[kind];
    if (!img?.naturalWidth) return;
    if (slide > 0) {
      const seam = Math.round(img.naturalHeight * 0.32);
      const topH = h * seam / img.naturalHeight;
      c.drawImage(img, 0, seam, img.naturalWidth, img.naturalHeight - seam, x, y + topH, w, h - topH);
      c.drawImage(img, 0, 0, img.naturalWidth, seam, x - slide, y, w, topH);
    } else c.drawImage(img, x, y, w, h);
    if (kind === 'pistol') {
      c.save();
      c.translate(x - slide, y);
      c.scale(w, h);
      if (level > 1) {
        const trim = c.createLinearGradient(0, 0.19, 0, 0.49);
        trim.addColorStop(0, '#fff3c9');
        trim.addColorStop(0.47, '#e4ae63');
        trim.addColorStop(1, '#936640');
        for (let i = 0; i < level - 1; i++) {
          c.fillStyle = trim;
          c.beginPath();
          c.roundRect(0.59 + i * 0.11, 0.16, 0.075, 0.27, 0.025);
          c.fill();
        }
      }
      c.fillStyle = '#664f42';
      c.beginPath();
      c.roundRect(0.842, 0.118, 0.148, 0.245, 0.034);
      c.fill();
      c.fillStyle = '#fff3c4';
      c.fillRect(0.866, 0.139, 0.099, 0.185);
      Wardrobe.gun(c, item);
      c.restore();
    }
  }
  function equippedGun(c, e, p, angle, bodyFacing, bob, recoil, height) {
    const { kind, level = 1 } = e.weapon;
    const img = toolImages[kind];
    if (!img?.naturalWidth) return;
    const pistol = kind === 'pistol',
      facing = pistol ? bodyFacing : Math.cos(angle) < 0 ? -1 : 1;
    const w = pistol ? 19 + (level - 1) * 1.6 : kind === 'shock' ? 20 : 22;
    const h = (w * img.naturalHeight) / img.naturalWidth;
    c.save();
    const vertical = Math.sin(angle);
    const shoulder = pistol
      ? facing * height * (0.08 + (vertical < 0 ? 0.47 : 0.11) * Math.abs(vertical) ** 3)
      : vertical < -0.65
        ? height * 0.26 * facing
        : 0;
    c.translate(p.x, p.y - camera.aimHeight + bob);
    const wrist = 6.6 - recoil * (pistol ? 4.2 : 2.5);
    const handX = shoulder + Math.cos(angle) * wrist,
      handY = vertical * wrist + 1.7;
    c.strokeStyle = e.index ? '#547975' : '#b67e47';
    c.lineWidth = 3.2;
    c.lineCap = 'round';
    c.beginPath();
    const sleeveX = facing * height * 0.154 + (pistol ? 0 : shoulder);
    c.moveTo(sleeveX, camera.aimHeight - height * 0.315);
    c.quadraticCurveTo((sleeveX + handX) / 2, handY + 2, handX, handY);
    c.stroke();
    c.translate(handX, handY);
    c.rotate(angle);
    c.scale(1, facing);
    c.rotate(-recoil * (pistol ? 0.37 : 0.1));
    const slide = pistol ? Math.max(0, recoil) * w * 0.13 : 0;
    paintTool(c, kind, level, -w * 0.23, -h * 0.6, w, h, e.outfit?.weapon, slide);
    if (e.recoil > 0) {
      if (!pistol) {
        const charge = e.recoil / timing.emitterRecoil;
        const violet = kind === 'chain';
        c.save();
        c.lineWidth = 1.25;
        c.strokeStyle = violet ? '#f6ddff' : '#d3fff3';
        for (let i = 0; i < 2; i++) {
          const strength = motion.matches ? 0.5 : Math.max(0, 1 - Math.abs(1 - charge - i * 0.2) * 2.3);
          c.globalAlpha = charge * strength;
          c.beginPath();
          c.ellipse(w * (0.29 + i * 0.13), -h * 0.27, w * 0.042, h * 0.23, 0.08, -2.55, 1.25);
          c.stroke();
        }
        c.restore();
      }
      const m = c.getTransform();
      const tipX = w * 0.74 - slide,
        tipY = -h * (pistol ? 0.33 : 0.24);
      e.barrelX = (m.a * tipX + m.c * tipY + m.e - left) / scale - p.x;
      e.barrelY = (m.b * tipX + m.d * tipY + m.f - top) / scale - p.y;
      e.barrelAngle = Math.atan2(m.b, m.a);
    }
    c.drawImage(originalRigs[e.index].hand, -2.35, -1.4, 4.65, 4.5);
    c.restore();
  }
  // Each strip shares both joint positions with its neighbour. The boot rolls as one piece.
  function legStrip(c, atlas, srcX, left, width, y0, y1, x0, lift0, x1, lift1) {
    const h = y1 - y0,
      shear = (x1 - x0) / h,
      stretch = (lift1 - lift0) / h;
    c.save();
    c.transform(1, 0, shear, 1 + stretch, x0 - shear * y0, lift0 - stretch * y0);
    c.drawImage(atlas, srcX + left, y0, width, h + 0.7, left, y0, width, h + 0.7);
    c.restore();
  }
  function drawLeg(c, atlas, rig, frame, near, phase, drive, dx, dy, hipY) {
    const sx = frame * 208;
    const left = near ? 0 : rig.split,
      w = near ? rig.split : 208 - rig.split;
    const swing = Math.max(0, -Math.sin(phase)) * drive;
    const reach = Math.cos(phase) * drive * (frame === 3 ? 17 : frame === 2 ? 22 : 24);
    const footX = dx * reach,
      footY = dy * reach * 0.78 - swing * (frame === 3 ? 11 : 19);
    const kneeX = footX * 0.48 + dx * swing * 8,
      kneeY = footY * 0.43 - swing * 3 + hipY * 0.4;
    legStrip(c, atlas, sx, left, w, rig.hip, rig.knee, 0, hipY, kneeX, kneeY);
    legStrip(c, atlas, sx, left, w, rig.knee, rig.ankle, kneeX, kneeY, footX, footY);
    const pivot = rig.split + (near ? -25 : 24);
    c.save();
    c.translate(pivot + footX, rig.ankle + footY);
    c.rotate(dx * Math.sin(phase) * drive * 0.15);
    c.translate(-pivot, -rig.ankle);
    c.drawImage(
      atlas,
      sx + left,
      rig.ankle,
      w,
      224 - rig.ankle,
      left,
      rig.ankle,
      w,
      224 - rig.ankle,
    );
    c.restore();
  }
  function runnerScarf(c, view, gait, drive, hipY) {
    const front = view === 'front';
    const neckX = front ? 86 : 121;
    const neckY = (front ? 109 : 103) + hipY;
    const ripple = Math.sin(gait) * 5 * drive;
    c.save();
    c.translate(neckX, neckY);
    const silk = c.createLinearGradient(0, -13, 0, 11);
    silk.addColorStop(0, '#ff9469');
    silk.addColorStop(0.47, '#f04d41');
    silk.addColorStop(1, '#a22e34');
    c.fillStyle = silk;
    c.strokeStyle = '#67353d';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(-28, 5, -48, -22 + ripple, -76, -11 + ripple);
    c.quadraticCurveTo(-95, 0, -112, -6 - ripple);
    c.quadraticCurveTo(-105, 5, -89, 7);
    c.lineTo(-104, 13 - ripple);
    c.bezierCurveTo(-70, 20, -64, -4 + ripple, -47, 0);
    c.quadraticCurveTo(-19, 14, 0, 7);
    c.closePath();
    c.stroke();
    c.fill();
    c.restore();
  }
  const rareSprites = ['raros', 'raros-costas'].map((name) => {
    const img = new Image();
    img.src = name + '.webp';
    return img;
  });
  function infectedHeight(e) {
    let size = e.heavy ? 43 : 33;
    if (e.sector) size = e.major ? 58 : 43;
    else if (e.kind === 'roller') size = 68;
    else if (e.kind === 'dynamo') size = 59;
    else if (e.kind === 'runner') size = 42;
    else if (e.kind === 'ram') size = 39;
    return size * (camera === cameras.superior ? 0.88 : 1);
  }
  function rareBody(c, e, p, viewName, facing) {
    const back = viewName === 'back' || viewName === 'rearDiagonal';
    const img = rareSprites[Number(back)].naturalWidth ? rareSprites[Number(back)] : rareSprites[0];
    const size = infectedHeight(e);
    c.save();
    c.translate(p.x, p.y);
    if (e.hp > 0) {
      c.fillStyle = '#51412699';
      c.beginPath();
      c.ellipse(0, 1, 10.3, 3.5, 0, 0, 2 * Math.PI);
      c.fill();
      c.strokeStyle = '#ffe899';
      c.lineWidth = 1.2;
      c.stroke();
    }
    const bob = motion.matches ? 0 : Math.abs(Math.sin(e.gait)) * (e.walkBlend || 0) * 1.4;
    c.translate(0, -bob);
    c.scale(facing, 1);
    if (img.naturalWidth) {
      const cell = img.naturalWidth / 5;
      c.drawImage(
        img,
        (e.habitat % 5) * cell,
        Math.floor(e.habitat / 5) * cell,
        cell,
        cell,
        -size / 2,
        -size + 1,
        size,
        size,
      );
    } else {
      c.fillStyle = '#e1ae51';
      c.beginPath();
      c.ellipse(0, -8, 8, 7, 0, 0, 2 * Math.PI);
      c.fill();
    }
    c.fillStyle = '#ffdb79';
    c.strokeStyle = '#62471f';
    c.beginPath();
    c.moveTo(-size * 0.39, -size * 0.87);
    c.lineTo(-size * 0.39 + 3.3, -size * 0.87 + 4);
    c.lineTo(-size * 0.39, -size * 0.87 + 8);
    c.lineTo(-size * 0.39 - 3.3, -size * 0.87 + 4);
    c.closePath();
    c.fill();
    c.stroke();
    if (e.hit > 0.085) {
      c.strokeStyle = '#fff1cd';
      c.beginPath();
      c.arc(0, -size * 0.43, size * 0.42, -1.25, 1.25);
      c.stroke();
    }
    if (e.hp > 0) {
      c.scale(facing, 1);
      c.fillStyle = '#3f352c';
      c.beginPath();
      c.roundRect(-11, -size - 4, 22, 4.2, 2);
      c.fill();
      c.fillStyle = '#ffdb7b';
      c.fillRect(-10, -size - 3, 20 * e.hp / e.maxHp, 2.2);
    }
    c.restore();
  }
  function character(c, e, hero, t) {
    if (!bodies.frontDiagonal) return;
    const p = project(e.x, e.y);
    const firing = hero && e.recoil > 0;
    const aimX = (firing ? e.shotHeadingX : undefined) ?? e.headingX ?? 1;
    const aimY = (firing ? e.shotHeadingY : undefined) ?? e.headingY ?? 0;
    const ahead = project(e.x + aimX, e.y + aimY);
    const angle = Math.atan2(ahead.y - p.y, ahead.x - p.x);
    const [viewName, facing] = octants[bodySector(e, angle)];
    if (e.kind === 'rare') {
      rareBody(c, e, p, viewName, facing);
      return;
    }
    const boss = e.kind === 'dynamo',
      ram = e.kind === 'ram',
      roller = e.kind === 'roller',
      runner = e.kind === 'runner';
    const animal = (runner || roller) && animalBodies[viewName];
    if (
      (e.kind === 'guardian' || e.kind === 'sentinel') &&
      GuardianArt.body(c, camera, e, viewName, facing, motion.matches)
    )
      return;
    if (boss && Transformer.draw(c, camera, e, viewName, facing, motion.matches)) return;
    const elite = (ram || boss) && eliteBodies[viewName];
    const brace = e.attack?.phase === 'windup' && viewName === 'front';
    const pose =
      animal ||
      (elite ? (brace ? eliteBodies.brace : elite) : (bodies[viewName] ?? bodies.frontDiagonal));
    const overhead = camera === cameras.superior;
    const height = hero ? 44 * (overhead ? 0.88 : 1) : infectedHeight(e),
      scale = height / 224;
    const frame = animal ? Number(roller) : elite ? Number(boss) : hero ? e.index : e.heavy ? 3 : 2,
      rig = pose.rigs[frame];
    const down = hero && e.hp === 0,
      still = motion.matches || down;
    const drive = still ? 0 : (e.walkBlend ?? 0);
    const gait = e.gait ?? 0;
    const travel = project(e.x + (e.moveX ?? 0), e.y + (e.moveY ?? 0));
    const tx = travel.x - p.x,
      ty = travel.y - p.y,
      len = Math.hypot(tx, ty) || 1;
    const dx = (tx / len) * facing,
      dy = ty / len;
    const stride = Math.sin(gait) * drive;
    const idle = still ? 0 : Math.sin(t * 2.7 + (e.phase || 0) + frame) * 0.21;
    // Each bound has a push-off, a brief flight and a weighted landing. It follows travelled distance.
    const runPhase = runner ? (gait / (Math.PI * 2)) % 1 : 0;
    const flight = runner ? drive * Math.max(0, 1 - ((runPhase - 0.43) / 0.22) ** 2) : 0;
    const landing = runner ? drive * Math.max(0, 1 - ((runPhase - 0.76) / 0.105) ** 2) : 0;
    const stretch = 0.055 * flight - 0.074 * landing;
    const bob = idle - Math.abs(stride) * (runner ? 0.4 : e.heavy ? 0.68 : 1.05);
    let recoil = 0;
    if (firing && !still) {
      const elapsed =
        1 -
        Math.min(
          1,
          e.recoil / (e.weapon.kind === 'pistol' ? timing.pistolRecoil : timing.emitterRecoil),
        );
      const rise = Math.min(1, 0.48 + elapsed * 5);
      const settle = Math.max(0, elapsed - 0.104);
      recoil = rise * Math.exp(-4.8 * settle) * Math.cos(5.8 * settle);
    }
    const hurt = still ? 0 : Math.max(0, e.hit || 0) * 0.45;
    const lean = down
      ? 0.43
      : (runner ? 0.11 * Math.abs(Math.cos(angle)) : 0) +
        stride * (hero ? 0.021 : e.heavy ? 0.034 : 0.057) -
        recoil * 0.039 +
        hurt;
    const shadowRadius = roller ? 19 : hero || ram ? 10 : e.heavy ? 13 : 8 - flight * 2 + landing;
    c.save();
    if (flight > 0) {
      c.save();
      c.globalAlpha *= 1 - flight * 0.38;
    }
    if (hero || e.hp > 0) {
      c.fillStyle = '#14272d55';
      c.beginPath();
      c.ellipse(p.x + 1, p.y + 0.7, shadowRadius, overhead ? 4 : 3.1, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#14272d45';
      c.beginPath();
      c.ellipse(p.x, p.y + 0.4, shadowRadius * 0.65, 1.9, 0, 0, Math.PI * 2);
      c.fill();
    }
    if (e.hp > 0 && !still && (hero || runner) && drive > 0.45) {
      const step = (gait / Math.PI) % 1;
      if (step < 0.45) {
        c.save();
        c.globalAlpha *= drive * (1 - step / 0.45) * 0.42;
        const offset = 3 + step * 8;
        c.beginPath();
        c.ellipse(
          p.x - (tx / len) * offset,
          p.y - (ty / len) * offset + 1,
          1.5 + step * 3,
          0.8 + step,
          0,
          0,
          Math.PI * 2,
        );
        c.strokeStyle = '#cccfac';
        c.lineWidth = 0.75;
        c.stroke();
        c.restore();
      }
    }
    if (flight > 0) c.restore();
    const behind = hero && !down && (viewName === 'back' || viewName === 'rearDiagonal');
    if (behind) equippedGun(c, e, p, angle, facing, bob, recoil, height);
    const shotAge = t - e.pistolImpact?.at;
    const source = e.hit > 0.085 || (shotAge >= 0 && shotAge < 0.055) ? pose.hit : pose.base;
    c.translate(p.x, p.y - flight * 6.4);
    c.scale(facing * scale * (1 - stretch * 0.45), scale * (down ? 0.72 : 1 + stretch));
    c.rotate(lean + (!still && (ram || roller) && e.attack?.phase === 'dash' ? 0.11 : 0));
    if (!still && e.attack?.phase === 'windup') {
      const load = Math.min(1, 1 - e.attack.left / e.attack.duration);
      c.scale(1 + 0.04 * load, 1 - 0.055 * load);
    }
    c.translate(-104, -224);
    if (down) {
      c.drawImage(source, frame * 208, 0, 208, 224, 0, 0, 208, 224);
    } else {
      const hipY = bob / scale;
      drawLeg(c, source, rig, frame, false, gait + Math.PI, drive, dx, dy, hipY);
      drawLeg(c, source, rig, frame, true, gait, drive, dx, dy, hipY);
      if (rig.upper) c.drawImage(rig.upper[Number(source === pose.hit)], 0, hipY);
      else c.drawImage(source, frame * 208, 0, 208, rig.hip + 1, 0, hipY, 208, rig.hip + 1);
      if (runner && animal) runnerScarf(c, viewName, gait, drive, hipY);
    }
    if (hero) {
      const layer = Wardrobe.layer(
        e.outfit,
        pose === bodies[viewName] ? viewName : 'frontDiagonal',
        e.index,
      );
      if (layer) c.drawImage(layer, 0, down ? 0 : bob / scale);
    }
    if (e.wet > 0) {
      c.fillStyle = '#d4f5e7';
      c.beginPath();
      c.ellipse(80, 208, 9, 5, -0.25, 0, 7);
      c.ellipse(118, 199, 7, 4, 0, 0, 7);
      c.fill();
    }
    c.restore();
    if (hero && !down && !behind) equippedGun(c, e, p, angle, facing, bob, recoil, height);
  }
  // Reuse one transparent layer so current follows the actual moving sprite, including its limbs.
  const bodyLayer = document.createElement('canvas');
  bodyLayer.width = 224;
  bodyLayer.height = 208;
  const bodyInk = bodyLayer.getContext('2d');
  const currentPath = new Path2D(
    'M-29 -52 L-13 -57 L-17 -68 L-6 -74 L3 -89 M-13 -57 L-4 -47 L-9 -41 ' +
    'L8 -35 L1 -27 L10 -19 L5 -12 L17 -4 M-4 -47 L10 -53 L14 -47 L30 -44 ' +
    'M1 -27 L-10 -23 L-7 -16 L-16 -9'
  );
  function inkCurrent(e, p, progress) {
    const ink = bodyInk;
    const end = project(e.x + e.discharge.dx, e.y + e.discharge.dy);
    const height = infectedHeight(e);
    ink.save();
    ink.translate(p.x, p.y);
    ink.scale((end.x < p.x ? -1 : 1) * height / 100, height / 100);
    ink.globalCompositeOperation = 'source-atop';
    const violet = e.discharge.chain;
    const reach = motion.matches ? 60 : Math.min(60, 9 + progress * 98);
    ink.beginPath();
    ink.rect(-52, -52 - reach, 104, reach * 2);
    ink.clip();
    ink.globalAlpha = (1 - progress) * (motion.matches ? 0.13 : 0.26);
    ink.fillStyle = violet ? '#bf9cff' : '#7df7e8';
    ink.fillRect(-52, -96, 104, 94);
    ink.globalAlpha = Math.min(1, (1 - progress) * 2) * (motion.matches ? 0.55 : 0.93);
    ink.lineCap = ink.lineJoin = 'round';
    ink.strokeStyle = violet ? '#9271d9' : '#218b98';
    ink.lineWidth = 8;
    ink.stroke(currentPath);
    ink.strokeStyle = violet ? '#f6e5ff' : '#dcfff5';
    ink.lineWidth = 3.9;
    ink.stroke(currentPath);
    ink.restore();
  }
  function infected(c, e, t, fall) {
    const shotAge = t - e.pistolImpact?.at;
    const shockAge = t - e.discharge?.at;
    const kicked = shotAge >= 0 && shotAge < timing.pistolReaction;
    const charged = shockAge >= 0 && shockAge < timing.bodyCurrent;
    if (!kicked && !charged && !fall) {
      character(c, e, false, t);
      return;
    }
    const p = project(e.x, e.y);
    c.save();
    c.translate(p.x, p.y);
    if (fall) {
      const age = e.finalImpact ? t - e.finalImpact.at : fall.age;
      const u = Math.max(0, Math.min(1, age / 0.25));
      const settle = motion.matches ? 0 : u * u * (3 - 2 * u);
      const hit = e.finalImpact;
      const end = project(
        e.x + (hit?.dx ?? -(e.headingX || 0)),
        e.y + (hit?.dy ?? -(e.headingY || 0)),
      );
      const length = Math.hypot(end.x - p.x, end.y - p.y) || 1;
      const dx = (end.x - p.x) / length, dy = (end.y - p.y) / length;
      const electric = !!hit && hit === e.discharge;
      const height = infectedHeight(e);
      c.globalAlpha *= Math.min(1, (fall.duration - fall.age) / 0.21);
      c.fillStyle = '#24382f48';
      c.beginPath();
      c.ellipse(
        dx * height * settle * (electric ? 0.15 : 0.5), 1 + dy * settle * 3,
        height * (0.22 + settle * Math.abs(dx) * 0.18), 2.8, 0, 0, Math.PI * 2,
      );
      c.fill();
      if (!motion.matches) {
        c.translate(dx * settle * (electric ? 2 : 7), dy * settle * (electric ? 1 : 4));
        c.scale(1 + settle * 0.06, 1 - settle * (electric ? 0.73 : 0.43 + 0.34 * Math.abs(dy)));
        c.rotate(dx * settle * (electric ? 0.48 : 1.16));
      }
    }
    if (kicked && !motion.matches) {
      const u = shotAge / timing.pistolReaction;
      const force = 3.1 * Math.sin(u * 5.2) * Math.exp(-4.8 * u) *
        e.pistolImpact.strength * (e.heavy || e.sector ? 0.58 : 1);
      const direction = project(e.x + e.pistolImpact.dx, e.y + e.pistolImpact.dy);
      const span = Math.hypot(direction.x - p.x, direction.y - p.y) || 1;
      const x = force * (direction.x - p.x) / span;
      const y = force * (direction.y - p.y) / span;
      c.translate(x * 1.5, y * 1.4);
      c.transform(1, 0, -x * 0.24, 1 - force * 0.055 - y * 0.12, 0, 0);
    }
    if (charged || fall) {
      bodyInk.setTransform(1, 0, 0, 1, 0, 0);
      bodyInk.clearRect(0, 0, bodyLayer.width, bodyLayer.height);
      bodyInk.setTransform(2, 0, 0, 2, 112 - p.x * 2, 176 - p.y * 2);
      character(bodyInk, e, false, t);
      if (charged) inkCurrent(e, p, shockAge / timing.bodyCurrent);
      c.drawImage(bodyLayer, -56, -88, 112, 104);
    } else {
      c.translate(-p.x, -p.y);
      character(c, e, false, t);
    }
    c.restore();
  }
  function playerMarkers(players, playing, t) {
    // Keep each segment at least four CSS pixels wide on a zoomed-out phone.
    const unit = Math.max(1, canvas.width / (viewport.width * scale));
    const minX = -left / scale,
      maxX = (canvas.width - left) / scale;
    const minY = -top / scale,
      maxY = (canvas.height - top) / scale;
    let previous;
    for (const p of players) {
      const point = project(p.x, p.y);
      const height = 44 * (camera === cameras.superior ? 0.88 : 1) * (p.hp ? 1 : 0.72);
      const color = p.index ? '#a8edf2' : '#ffce83';
      const name = playing && players.length > 1 ? 'P' + (p.index + 1) : '';
      const tag = p.hp ? name : (name + ' SOS').trim();
      const labelWidth = tag ? tag.length * 4.4 + 3 : 0;
      const width = playing ? labelWidth + p.maxHp * 5 + 4 : 6;
      const h = tag ? 10 : 6.5;
      const x = Math.max(
        minX + (width * unit) / 2 + unit,
        Math.min(maxX - (width * unit) / 2 - unit, point.x),
      );
      let y = Math.max(
        minY + unit,
        Math.min(maxY - (h + 4) * unit, point.y - height - (h + 4) * unit),
      );
      if (
        playing &&
        previous &&
        Math.abs(x - previous.x) < ((width + previous.width) * unit) / 2 &&
        y < previous.y + (previous.h + 3) * unit &&
        y + (h + 3) * unit > previous.y
      ) {
        const above = previous.y - (h + 3) * unit;
        y = above >= minY + unit ? above : previous.y + (previous.h + 3) * unit;
      }
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(unit, unit);
      ctx.fillStyle = color;
      ctx.strokeStyle = '#253733';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-2.6, h - 0.4);
      ctx.lineTo(2.6, h - 0.4);
      ctx.lineTo(0, h + 2.7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (playing) {
        ctx.fillStyle = '#203330';
        ctx.beginPath();
        ctx.roundRect(-width / 2, 0, width, h, 2.1);
        ctx.fill();
        ctx.strokeStyle = '#9aa999';
        ctx.stroke();
        if (tag) {
          ctx.fillStyle = color;
          ctx.font = 'bold 7px monospace';
          ctx.textBaseline = 'middle';
          ctx.fillText(tag, -width / 2 + 2, h / 2 + 0.5);
        }
        for (let i = 0; i < p.maxHp; i++) {
          const x = -width / 2 + 2.5 + labelWidth + i * 5;
          const y = (h - 3.6) / 2;
          const cap = Math.min(1, p.maxHp - i),
            full = Math.max(0, Math.min(cap, p.hp - i));
          ctx.fillStyle = '#52615c';
          ctx.fillRect(x, y, cap * 4, 3.6);
          ctx.fillStyle = p.hp <= 1 ? '#ff8e76' : color;
          ctx.fillRect(x, y, full * 4, 3.6);
          const age = t - (p.segmentChangedAt?.[i] ?? -Infinity);
          if (age >= 0 && age < 0.65) {
            const healed = p.segmentHealed[i];
            ctx.globalAlpha = motion.matches ? 1 : Math.min(1, (0.65 - age) / 0.25);
            ctx.fillStyle = healed ? '#65ed9e' : '#ff746a';
            ctx.fillRect(x, y, cap * 4, 3.6);
            ctx.fillStyle = healed ? '#d4ffe1' : '#ad4849';
            ctx.fillRect(x, healed ? y : y + 2.6, cap * 4, 1);
            ctx.globalAlpha = 1;
          }
        }
      }
      ctx.restore();
      previous = { x, y, width, h };
    }
  }
  // Cache the translucent foam and its highlights once for every pool and camera.
  const foamStamp = document.createElement('canvas');
  foamStamp.width = foamStamp.height = 256;
  {
    const pen = foamStamp.getContext('2d');
    const rim = new Path2D();
    const lobes = [];
    for (let i = 0; i < 54; i++) {
      const a = i * ((2 * Math.PI) / 54);
      const r = 117 + 5.8 * Math.sin(7 * a) + 3.4 * Math.cos(12 * a) + 2.2 * Math.sin(17 * a);
      lobes.push([128 + r * Math.cos(a), 128 + r * Math.sin(a)]);
    }
    const last = lobes[lobes.length - 1];
    rim.moveTo((last[0] + lobes[0][0]) / 2, (last[1] + lobes[0][1]) / 2);
    lobes.forEach(([x, y], i) => {
      const next = lobes[(i + 1) % lobes.length];
      rim.quadraticCurveTo(x, y, (x + next[0]) / 2, (y + next[1]) / 2);
    });
    rim.closePath();
    pen.lineWidth = 5;
    pen.strokeStyle = '#4d9188ac';
    pen.stroke(rim);
    pen.clip(rim);
    const body = pen.createRadialGradient(120, 117, 3, 128, 128, 127);
    body.addColorStop(0, '#a7d8cbcf');
    body.addColorStop(0.78, '#b2ddd2da');
    body.addColorStop(0.93, '#dff4e9');
    body.addColorStop(1, '#9dcdbf');
    pen.fillStyle = body;
    pen.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 66; i++) {
      const a = i * 2.39996,
        r = Math.sqrt(i / 66) * 110;
      const x = 128 + Math.cos(a) * r,
        y = 128 + Math.sin(a) * r;
      const size = 4 + (1 + Math.sin(i * 3.36)) ** 2 * 4.6;
      const bubble = pen.createRadialGradient(x - size * 0.35, y - size * 0.43, 1, x, y, size);
      bubble.addColorStop(0, '#f6fff0d4');
      bubble.addColorStop(0.37, '#dcf4df95');
      bubble.addColorStop(0.8, '#cce9db49');
      bubble.addColorStop(0.95, '#8cbfb475');
      bubble.addColorStop(1, '#acd5c600');
      pen.fillStyle = bubble;
      pen.beginPath();
      pen.arc(x, y, size, 0, 2 * Math.PI);
      pen.fill();
    }
  }
  function foam(c, f, t) {
    const p = project(f.x, f.y);
    c.save();
    const age = Math.max(0, timing.foamLife - f.life);
    const spread = motion.matches ? 1 : 1 - 0.48 * Math.exp(-age * 17);
    c.translate(p.x, p.y);
    c.scale(spread, spread);
    c.translate(-p.x, -p.y);
    c.globalAlpha = 0.82 * Math.min(1, f.life / 0.65);
    const rx = f.r * camera.foamWidth,
      ry = f.r * camera.foamHeight;
    c.drawImage(foamStamp, p.x - rx, p.y - ry, 2 * rx, 2 * ry);
    if (!motion.matches && f.sourceX !== undefined && age >= 0.19 && age < 0.48) {
      const u = (age - 0.19) / 0.29;
      c.save();
      c.globalAlpha *= 1 - u;
      for (let i = 0; i < 5; i++) {
        const angle = i * 2.4 + f.x;
        const x = p.x + Math.cos(angle) * (4 + 15 * u);
        const y = p.y + Math.sin(angle) * (3 + 7 * u) - Math.sin(Math.PI * u) * (7 + i);
        c.beginPath();
        c.ellipse(x, y, 2.3 - u, 2.7 - 1.6 * u, angle * 0.4, 0, 2 * Math.PI);
        c.fillStyle = '#d7f6e7';
        c.fill();
      }
      c.restore();
    }
    for (let i = 0; i < 7; i++) {
      const u = Math.cos(i * 4.1) * Math.sqrt(i / 8),
        v = Math.sin(i * 4.1) * Math.sqrt(i / 8);
      const size = motion.matches ? 1.8 : 1.8 + Math.sin(t * 2 + i) * 0.6;
      c.strokeStyle = '#f5fff2b0';
      c.lineWidth = 0.75;
      c.beginPath();
      c.ellipse(p.x + u * rx, p.y + v * ry, size * 1.5, size, -0.22, 3.1, 5.25);
      c.stroke();
    }
    if (f.charge > 0) {
      c.globalAlpha = (f.charge / 0.32) * 0.8;
      c.strokeStyle = '#ecfffa';
      c.lineWidth = 2;
      c.beginPath();
      const radius = motion.matches ? 0.85 : 1 - (f.charge / 0.32) * 0.72;
      c.ellipse(p.x, p.y, rx * radius, ry * radius, 0, 0, Math.PI * 2);
      c.stroke();
    }
    c.restore();
  }
  function drawDrop(c, drop) {
    const p = project(drop.x, drop.y);
    const flying = drop.fromX !== undefined && drop.life > 17.6 && !motion.matches;
    const progress = flying ? Math.min(1, Math.max(0, (18 - drop.life) / 0.4)) : 1;
    if (flying) {
      const start = project(drop.fromX, drop.fromY);
      const travel = 1 - (1 - progress) ** 2;
      p.x = start.x + (p.x - start.x) * travel;
      p.y = start.y + (p.y - start.y) * travel;
    }
    c.save();
    c.translate(p.x, p.y);
    c.globalAlpha = 0.4 + 0.6 * Math.min(1, drop.life);
    c.fillStyle = '#20312c70';
    c.beginPath();
    c.ellipse(0, 0, 8, 2.6, 0, 0, Math.PI * 2);
    c.fill();
    c.translate(0, -7.5 - 4 * progress * (1 - progress) * 22);
    c.lineJoin = 'round';
    c.lineWidth = 1.5;
    if (drop.kind === 'gold') {
      if (drop.treasure) {
        c.fillStyle = '#c48e3a';
        c.strokeStyle = '#574125';
        for (const dx of [-5, 5]) {
          c.beginPath();
          c.ellipse(dx, 3, 5.1, 5.8, dx * 0.055, 0, 2 * Math.PI);
          c.fill();
          c.stroke();
        }
      }
      c.fillStyle = '#a56835';
      c.strokeStyle = '#594c38';
      c.beginPath();
      c.ellipse(0.6, 0.8, 6.5, 7.2, 0.15, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.fillStyle = '#f7c45f';
      c.beginPath();
      c.ellipse(-0.5, -0.4, 5.8, 6.5, 0.15, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#fff0ae';
      c.beginPath();
      c.moveTo(-0.5, -4.2);
      c.lineTo(2.1, -0.5);
      c.lineTo(-0.4, 3.6);
      c.lineTo(-2.8, -0.3);
      c.closePath();
      c.fill();
    } else if (drop.kind === 'heart') {
      c.beginPath();
      c.moveTo(0, 6.5);
      c.bezierCurveTo(-2.3, 5.4, -8, 1.4, -8, -2.8);
      c.bezierCurveTo(-8, -7.1, -3.1, -8.4, 0, -4.6);
      c.bezierCurveTo(3.1, -8.4, 8, -7.1, 8, -2.8);
      c.bezierCurveTo(8, 1.4, 2.3, 5.4, 0, 6.5);
      c.closePath();
      c.fillStyle = '#ff7980';
      c.fill();
      c.strokeStyle = '#683c49';
      c.stroke();
      c.fillStyle = '#ffded6';
      c.beginPath();
      c.ellipse(-4.7, -3.5, 1.8, 1, -0.65, 0, Math.PI * 2);
      c.fill();
    } else if (drop.kind === 'item' && drop.treasure) {
      const item = Equipment.byId.get(drop.itemId);
      c.fillStyle = '#543b62';
      c.strokeStyle = '#ffe4a5';
      c.beginPath();
      c.roundRect(-10, -12, 20, 19, 5);
      c.fill();
      c.stroke();
      c.drawImage(Equipment.badge(item.slot, true), -12, -15, 24, 24);
    } else {
      c.beginPath();
      c.roundRect(-7, -6.8, 14, 13.6, 3.2);
      c.fillStyle = '#baabef';
      c.fill();
      c.strokeStyle = '#43385c';
      c.stroke();
      c.fillStyle = '#e8defd';
      c.fillRect(-4.7, -5.1, 3, 1.1);
      c.fillStyle = '#423855';
      c.font = 'bold 11px sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('?', 0, 0.6);
    }
    c.restore();
  }
  const impactLights = ['#6cfff4', '#b69aff', '#ffb55c'].map((color) => {
    const light = document.createElement('canvas');
    light.width = light.height = 64;
    const pen = light.getContext('2d'),
      gradient = pen.createRadialGradient(32, 32, 1, 32, 32, 32);
    gradient.addColorStop(0, color + 'cc');
    gradient.addColorStop(0.4, color + '62');
    gradient.addColorStop(1, color + '00');
    pen.fillStyle = gradient;
    pen.fillRect(0, 0, 64, 64);
    return light;
  });
  function spentCase(c, origin, dx, dy, age, seed) {
    if (motion.matches || age < 0.024) return;
    const u = Math.min(1, (age - 0.024) / (timing.caseLife - 0.024));
    const travel = 1 - (1 - u) ** 2;
    const hop = u < 0.72
      ? Math.sin(Math.PI * u / 0.72) * 11
      : Math.sin(Math.PI * (u - 0.72) / 0.28) * 2.2;
    c.save();
    c.translate(
      origin.x + dx * 6 - dy * (10 + seed) * travel,
      origin.y - camera.aimHeight * (1 - travel) + dy * 4 + dx * 5 * travel - hop,
    );
    c.rotate(seed + travel * 5.4);
    c.globalAlpha = Math.min(1, (1 - u) * 5);
    c.fillStyle = '#765136';
    c.fillRect(-2.2, -1.15, 4.4, 2.3);
    c.fillStyle = '#ffe1a0';
    c.fillRect(-1.7, -0.9, 3.6, 1.05);
    c.restore();
  }
  function shotEffect(c, arc) {
    const a = project(arc.sourceActor?.x ?? arc.x, arc.sourceActor?.y ?? arc.y),
      b = project(arc.targetActor?.x ?? arc.tx, arc.targetActor?.y ?? arc.ty);
    const age = arc.duration - arc.life;
    if (age < 0) return;
    const jump = arc.kind === 'jump',
      pistol = arc.kind === 'pistol' || arc.kind === 'pierce';
    if (arc.kind === 'pistol') {
      const span = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      spentCase(c, a, (b.x - a.x) / span, (b.y - a.y) / span, age, arc.seed);
      if (age >= timing.tracerLife) return;
    }
    const shooter = arc.shooter ?? arc.sourceActor;
    const atBarrel = shooter?.weapon && Number.isFinite(shooter.barrelX);
    if (atBarrel) {
      a.x += shooter.barrelX;
      a.y += shooter.barrelY;
    } else a.y -= camera.aimHeight;
    b.y -= camera.aimHeight;
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const angle = Math.atan2(dy, dx);
    const behindBarrel = pistol && atBarrel &&
      dx * Math.cos(shooter.barrelAngle) + dy * Math.sin(shooter.barrelAngle) < 0;
    const length = behindBarrel ? 0 : Math.hypot(dx, dy);
    const alpha = pistol
      ? Math.max(0, 1 - age / timing.tracerLife)
      : Math.min(1, arc.life / arc.duration);
    const muzzle =
      atBarrel || jump || arc.kind === 'pierce' ? 0 : Math.min(length * 0.6, pistol ? 19 : 22);
    c.save();
    c.translate(a.x, a.y);
    c.rotate(angle);
    c.globalAlpha = alpha;
    if (pistol) {
      const travel = timing.bulletTravel * (arc.kind === 'pierce' ? 0.7 : 1);
      const head = motion.matches ? 1 : Math.min(1, 0.12 + age / travel);
      const tail = motion.matches ? 0 : Math.max(0, (age - 0.018) / (timing.tracerLife - 0.018));
      const tip = muzzle + head * (length - muzzle);
      const base = muzzle + tail * (length - muzzle);
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(base, 0);
      c.lineTo(tip, 0);
      c.strokeStyle = '#ae6f36';
      c.lineWidth = 3;
      c.stroke();
      c.strokeStyle = '#ffda89';
      c.lineWidth = 1.55;
      c.stroke();
      if (!motion.matches) {
        c.beginPath();
        c.moveTo(Math.max(base, tip - 7), 0);
        c.lineTo(tip, 0);
        c.strokeStyle = '#fff9db';
        c.lineWidth = 2.15;
        c.stroke();
      }
      if (arc.kind === 'pistol' && age < 0.045) {
        const flare = motion.matches ? 0.65 : 0.6 + alpha * 0.65;
        c.translate(muzzle, 0);
        if (atBarrel) c.rotate(shooter.barrelAngle - angle);
        c.scale(flare, flare);
        if (!motion.matches) c.drawImage(impactLights[2], -9, -12, 27, 24);
        c.fillStyle = '#ed953f';
        c.beginPath();
        c.moveTo(0, -1.4);
        c.lineTo(5, -4);
        c.lineTo(4.3, -1.7);
        c.lineTo(12.8, 0);
        c.lineTo(4.3, 1.6);
        c.lineTo(6, 3.6);
        c.lineTo(0, 1.2);
        c.fill();
        c.fillStyle = '#fff2ad';
        c.beginPath();
        c.ellipse(3.4, 0, 4.6, 1.25, 0, 0, Math.PI * 2);
        c.fill();
      }
    } else {
      c.beginPath();
      c.moveTo(muzzle, 0);
      const violet = arc.kind === 'chain' || jump;
      const travel = jump ? timing.hopTravel : timing.dischargeTravel;
      const front = motion.matches ? 1 : Math.min(1, (jump ? 0 : 0.14) + age / travel);
      const count = Math.min(26, Math.max(5, Math.ceil(length / 7)));
      const phase = motion.matches ? 0 : age * 12;
      const amplitude = jump ? Math.min(5, length * 0.19) : 4.5;
      const wave = (u) =>
        Math.sin(Math.PI * u) *
        Math.sin(Math.round(u * count) * 4.2 + arc.seed + phase) *
        amplitude;
      const xAt = (u) => muzzle + (length - muzzle) * u;
      const last = Math.min(count - 1, Math.floor(front * count));
      for (let i = 1; i <= last; i++) c.lineTo(xAt(i / count), wave(i / count));
      const from = last / count,
        to = (last + 1) / count;
      const tipY = wave(from) + (wave(to) - wave(from)) * (front - from) * count;
      const tipX = xAt(front);
      c.lineTo(tipX, tipY);
      c.lineJoin = c.lineCap = 'round';
      const intensity = jump ? Math.min(1, arc.life / (arc.duration - timing.hopTravel)) : alpha;
      c.globalAlpha = intensity;
      for (const [w, color] of [
        [jump ? 5.5 : 7, violet ? '#7264d778' : '#388a948c'],
        [jump ? 2.9 : 3.8, violet ? '#c2acff' : '#65ddda'],
        [1.25, '#f8fff9'],
      ]) {
        c.strokeStyle = color;
        c.lineWidth = w;
        c.stroke();
      }
      if (!motion.matches) {
        const light = impactLights[violet ? 1 : 0];
        const glow = 9 + 4 * intensity;
        c.drawImage(light, tipX - glow, tipY - glow, glow * 2, glow * 2);
        if (!jump) c.drawImage(light, muzzle - 8, -8, 16, 16);
      }
      c.fillStyle = violet ? '#f2e9ff' : '#d6fff9';
      c.beginPath();
      c.arc(tipX, tipY, jump ? 2.25 : 2.9, 0, 2 * Math.PI);
      c.fill();
    }
    c.restore();
  }
  function treasureBurst(c, b) {
    const p = project(b.x, b.y),
      u = Math.min(1, b.age / b.duration);
    c.save();
    c.translate(p.x, p.y - 5);
    c.globalAlpha = Math.min(1, (1 - u) * 4);
    if (motion.matches) {
      c.strokeStyle = '#ffe29a';
      c.lineWidth = 1.8;
      c.beginPath();
      c.ellipse(0, 0, 19, 8, 0, 0, Math.PI * 2);
      c.stroke();
    } else {
      c.fillStyle = '#ffe4a6';
      for (let i = 0; i < 16; i++) {
        const angle = b.seed + i * 2.39996,
          distance = (20 + (i % 5) * 6) * (1 - (1 - u) ** 2);
        const height = (22 + (i % 4) * 6) * 4 * u * (1 - u);
        const x = Math.cos(angle) * distance,
          y = Math.sin(angle) * distance * 0.44 - height;
        const width = (2.3 + (i % 3) * 0.48) * (0.3 + 0.7 * Math.abs(Math.cos(i + u * 9)));
        c.beginPath();
        c.ellipse(x, y, width, 3.2, i * 0.17, 0, Math.PI * 2);
        c.fillStyle = i % 3 ? '#f9c358' : '#ffdc85';
        c.fill();
        c.lineWidth = 0.85;
        c.strokeStyle = '#96632c';
        c.stroke();
        c.fillStyle = '#fff0bb';
        c.fillRect(x - width * 0.55, y - 1.9, Math.max(0.7, width * 0.65), 1);
      }
    }
    c.restore();
  }
  function burstEffect(c, b) {
    if (b.kind === 'treasure') {
      treasureBurst(c, b);
      return;
    }
    const falling = b.kind === 'fall';
    const age = falling ? b.age - 0.24 : b.age;
    if (age < 0 || (falling && motion.matches)) return;
    const p = project(b.target?.x ?? b.x, b.target?.y ?? b.y),
      u = age / (falling ? b.duration - 0.24 : b.duration),
      electric = b.kind === 'spark';
    c.save();
    c.translate(p.x, p.y - (falling ? 2 : camera.aimHeight));
    c.globalAlpha = 1 - u;
    if (b.kind === 'chip') {
      const ahead = project(b.x + b.dx, b.y + b.dy);
      c.rotate(Math.atan2(ahead.y - p.y, ahead.x - p.x));
      const size = motion.matches ? 2.4 : 4.4 * (1 - u);
      c.fillStyle = '#ffe8a9';
      c.beginPath();
      c.ellipse(0, 0, size * 0.72, size, 0, 0, 2 * Math.PI);
      c.fill();
      if (!motion.matches) {
        const spread = 1 - (1 - u) ** 2;
        c.strokeStyle = '#ffcd81';
        c.lineWidth = 1.65 * (1 - u) + 0.35;
        c.lineCap = 'round';
        c.beginPath();
        for (let i = 0; i < 3; i++) {
          const angle = (i - 1) * 0.84 + Math.sin(b.seed) * 0.3;
          const d = (10 + 3 * (i % 2)) * spread;
          const end = d + 5 * (1 - u);
          c.moveTo(Math.cos(angle) * d, Math.sin(angle) * d + 3 * u * u);
          c.lineTo(Math.cos(angle) * end, Math.sin(angle) * end + 3 * u * u);
        }
        c.stroke();
      }
      c.restore();
      return;
    }
    if (electric) {
      const contact = Math.max(0, 1 - u * 3.1);
      if (contact > 0) {
        const size = 4 + contact * 3;
        c.globalAlpha = contact * (motion.matches ? 0.45 : 0.8);
        c.drawImage(impactLights[b.chain ? 1 : 0], -size, -size, size * 2, size * 2);
      }
      c.globalAlpha = (1 - u) ** 2 * 0.72;
    }
    if (!motion.matches) {
      const debris = falling ? 8 : 4;
      for (let i = 0; i < debris; i++) {
        const a = b.seed + i * 2.39996,
          r = (falling ? 14 : 18) * Math.sqrt(u) * (0.55 + (i % 3) * 0.22);
        const x = Math.cos(a) * r,
          y = Math.sin(a) * r * 0.69 - Math.sin(Math.PI * u) * 5;
        c.fillStyle = falling ? (i % 2 ? '#6c806d' : '#425a58') : (b.chain ? '#e0c9ff' : '#b4f9ee');
        c.beginPath();
        c.ellipse(x, y, falling ? 1.8 : 1.5, falling ? 1.25 : 0.85, a, 0, 2 * Math.PI);
        c.fill();
      }
    }
    c.restore();
  }
  const demo = {
    players: [
      { x: 7, y: 7, index: 0, hp: 5, headingX: 1, headingY: 0, weapon: { kind: 'chain' } },
      {
        x: 8.9,
        y: 6.9,
        index: 1,
        hp: 5,
        headingX: 1,
        headingY: -0.2,
        weapon: { kind: 'pistol', level: 1 },
      },
    ],
    enemies: [
      [6.8, 3.6],
      [9.1, 4.1],
      [8, 2.8],
      [15, 4],
      [7, 2],
      [4, 2],
      [4.6, 10.2],
      [16, 9],
    ].map(([x, y], i) => ({
      x,
      y,
      hp: 5,
      phase: i,
      heavy: i === 3,
      headingX: -1,
      headingY: 0.35,
      wet: i < 3 ? 1 : 0,
    })),
    pools: [{ x: 12, y: 6.5, r: 2.9, life: timing.foamLife - 0.5 }],
  };
  const patrols = demo.players.concat(demo.enemies).map((actor, i) => ({
    actor,
    x: actor.x,
    y: actor.y,
    phase: i * 0.91,
    radius: i < 2 ? 1.12 : actor.heavy ? 0.49 : 0.67,
    rate: i < 2 ? 1.55 : actor.heavy ? 1.05 : 1.4,
    ux: i % 3 === 1 ? 0.6 : 0.94,
    uy: i % 3 === 1 ? 0.8 : -0.34,
  }));
  const [emitter, gunner] = demo.players;
  const [first, third, second] = demo.enemies;
  const showcase = [
    [emitter, first, 'chain', 0.12],
    [first, second, 'jump', 0.12 + timing.hopRest],
    [second, third, 'jump', 0.12 + 2 * timing.hopRest + timing.hopTravel],
    [gunner, first, 'pistol', 1.05],
    [gunner, first, 'pistol', 1.39],
    [gunner, first, 'pistol', 1.73],
  ].map(([sourceActor, targetActor, kind, start], i) => ({
    sourceActor,
    targetActor,
    kind,
    start,
    seed: i * 1.6,
    impact: { at: 0, dx: 0, dy: 0, strength: 1, chain: kind !== 'pistol' },
    duration: kind === 'pistol' ? timing.caseLife : timing.arcLife,
  }));
  function poseDemo(time) {
    const t = motion.matches ? 0.32 : time;
    for (const { actor, x, y, phase, radius, rate, ux, uy } of patrols) {
      const a = t * rate + phase,
        r = a % Math.PI;
      const offset = -Math.cos(a) * radius,
        dir = Math.sign(Math.sin(a));
      actor.x = x + ux * offset;
      actor.y = y + uy * offset;
      actor.moveX = ux * dir;
      actor.moveY = uy * dir;
      actor.walkBlend = Math.min(1, Math.abs(Math.sin(a)) * 1.9);
      actor.gait =
        (2 * Math.floor(a / Math.PI) + 1 - Math.cos(r)) *
        radius *
        (actor.index !== undefined ? 3.68 : actor.heavy ? 4.85 : 6.2);
      if (actor.index === undefined) {
        actor.headingX = actor.moveX;
        actor.headingY = actor.moveY;
        actor.pistolImpact = actor.discharge = null;
      }
    }
    emitter.recoil = gunner.recoil = 0;
    const now = t % 2.8;
    for (const arc of showcase) {
      const age = now - arc.start;
      arc.life = arc.duration - age;
      const source = arc.sourceActor,
        target = arc.targetActor;
      const pistol = arc.kind === 'pistol';
      const travel = pistol ? timing.bulletTravel : arc.kind === 'jump' ? timing.hopTravel : timing.dischargeTravel;
      const sinceHit = age - travel;
      if (sinceHit >= 0 && sinceHit < (pistol ? timing.pistolReaction : timing.bodyCurrent)) {
        arc.impact.at = time - sinceHit;
        arc.impact.dx = target.x - source.x;
        arc.impact.dy = target.y - source.y;
        if (pistol) target.pistolImpact = arc.impact;
        else target.discharge = arc.impact;
      }
      if (arc.kind === 'jump') continue;
      source.headingX = target.x - source.x;
      source.headingY = target.y - source.y;
      const duration = arc.kind === 'pistol' ? timing.pistolRecoil : timing.emitterRecoil;
      if (age >= 0 && age < duration) source.recoil = duration - age;
    }
  }
  const backdrop = document.createElement('canvas');
  let backdropSector = -1;
  function resize() {
    viewport = canvas.getBoundingClientRect();
    const density = Math.min(
      window.devicePixelRatio || 1,
      2,
      Math.sqrt(1800000 / Math.max(1, viewport.width * viewport.height)),
    );
    canvas.width = Math.max(1, Math.round(viewport.width * density));
    canvas.height = Math.max(1, Math.round(viewport.height * density));
    backdrop.width = canvas.width;
    backdrop.height = canvas.height;
    backdropSector = -1;
  }
  function paintBackdrop(sector) {
    const grid = backdrop.getContext('2d');
    const middleX = backdrop.width / 2,
      middleY = backdrop.height * 0.43;
    const haze = grid.createRadialGradient(
      middleX,
      middleY,
      0,
      middleX,
      middleY,
      Math.max(1, Math.hypot(middleX, backdrop.height * 0.57)),
    );
    haze.addColorStop(0, sector.index ? sector.floor : '#435854');
    haze.addColorStop(0.63, sector.index ? '#344048' : '#293f40');
    haze.addColorStop(1, sector.index ? '#1c2834' : '#14282e');
    grid.fillStyle = haze;
    grid.fillRect(0, 0, backdrop.width, backdrop.height);
    if (sector.index) Station.surroundings(grid, backdrop.width, backdrop.height, sector);
    backdropSector = sector.index;
  }
  new ResizeObserver(resize).observe(canvas);
  const touchCamera = matchMedia('(any-pointer: coarse)');
  function frame(state) {
    if (!viewport) resize();
    const w = canvas.width,
      h = canvas.height,
      home = !state;
    scale = home
      ? Math.min(w / camera.width, h / camera.height)
      : Math.min(w / (camera.width - 14), h / (camera.height - 24));
    if (!home && viewport.height > viewport.width * 1.1)
      scale = Math.max(scale, w / (state.boss?.major ? 438 : 382));
    left = (w - scale * camera.width) / 2;
    top = (h - scale * camera.height) / 2;
    if (!home && camera.width * scale > w) {
      const p = project(state.players[0].x, state.players[0].y);
      left = Math.min(0, Math.max(w - camera.width * scale, w / 2 - p.x * scale));
    }
    if (
      !home &&
      camera === cameras.isometrica &&
      (touchCamera.matches || navigator.maxTouchPoints > 0)
    ) {
      // Fit the gates in landscape. In portrait keep them in frame while following the operator.
      const portrait = viewport.height > viewport.width;
      const playerX = project(state.players[0].x, state.players[0].y).x;
      const near = Math.min(143, playerX - 24);
      const far = Math.max(465, playerX + 24);
      const span = portrait && !state.boss ? Math.max(362, far - near) : 548;
      scale = Math.min(w / span, h / 291);
      const half = w / (scale * 2);
      const center =
        portrait && !state.boss ? Math.max(far - half, Math.min(near + half, playerX)) : 301;
      left = w / 2 - scale * center;
      top = h / 2 - scale * 169;
    }
  }
  function pointerPosition(state, clientX, clientY) {
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return null;
    if (canvas.clientWidth !== Math.round(viewport?.width) ||
        canvas.clientHeight !== Math.round(viewport?.height)) resize();
    frame(state);
    const x = ((clientX - bounds.left) * canvas.width / bounds.width - left) / scale;
    const y = ((clientY - bounds.top) * canvas.height / bounds.height - top) / scale;
    return camera.unproject(x, y + camera.aimHeight);
  }
  function render(state, t) {
    frame(state);
    const w = canvas.width,
      h = canvas.height,
      home = !state;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const sector = Campaign.sectors[state?.sector ?? previewSector];
    if (backdropSector !== sector.index) paintBackdrop(sector);
    ctx.drawImage(backdrop, 0, 0);

    ctx.setTransform(scale, 0, 0, scale, left, top);
    ctx.imageSmoothingEnabled = true;
    if (!camera.scene || camera.sceneSector !== sector.index) {
      camera.scene = buildRoom(camera, sector);
      camera.sceneSector = sector.index;
    }
    ctx.drawImage(camera.scene, 0, 0, camera.width, camera.height);
    if (state?.boss?.hp > 0 && state.boss.stage === 3) {
      ctx.fillStyle = '#11243464';
      ctx.fillRect(-left / scale, -top / scale, w / scale, h / scale);
    }
    if (home) poseDemo(t);
    const world = state || demo;
    Station.atmosphere(ctx, camera, t, state, motion.matches, sector);
    Station.shutters(ctx, camera, state, motion.matches ? 0 : t, motion.matches);
    world.pools.forEach((f) => {
      foam(ctx, f, t);
      const age = timing.foamLife - f.life;
      if (!motion.matches && age < 0.24 && f.sourceX !== undefined) {
        const a = project(f.sourceX, f.sourceY),
          b = project(f.x, f.y);
        const bottle = toolImages.foam;
        const flight = Math.min(1, age / 0.19);
        if (bottle.naturalWidth && flight < 1) {
          const x = a.x + (b.x - a.x) * flight;
          const y =
            a.y +
            (b.y - a.y) * flight -
            camera.aimHeight * (1 - flight) -
            Math.sin(flight * Math.PI) * 12;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(flight * 3);
          const w = (7.2 * bottle.naturalWidth) / bottle.naturalHeight;
          ctx.drawImage(bottle, -w / 2, -3.6, w, 7.2);
          ctx.restore();
        }
        for (let i = 0; i < 6; i++) {
          const u = Math.min(1, Math.max(0, age * 7.2 - i * 0.077));
          if (u <= 0 || u >= 1) continue;
          const x = a.x + (b.x - a.x) * u,
            y = a.y + (b.y - a.y) * u - camera.aimHeight * (1 - u) - Math.sin(u * Math.PI) * 10;
          ctx.fillStyle = i % 2 ? '#a1d5c0' : '#d7f0de';
          ctx.beginPath();
          ctx.arc(x, y, 1.8 + i * 0.25, 0, 7);
          ctx.fill();
        }
      }
    });
    if (state) {
      for (const b of state.bursts) {
        if (b.kind !== 'fall') continue;
        infected(ctx, b.target, t, b);
        burstEffect(ctx, b);
      }
      for (const drop of state.drops) drawDrop(ctx, drop);
      Station.overloadZones(ctx, camera, state.overloads, motion.matches);
      Hazards.draw(ctx, camera, state.traps, motion.matches);
      GuardianArt.cast(ctx, camera, state.boss || state.mini, motion.matches);
    }
    if (state?.boss?.hp > 0) {
      if (state.boss.plate) Station.groundPlate(ctx, camera, state.boss, t, motion.matches);
      else GuardianArt.objective(ctx, camera, state.boss, t, motion.matches);
    }
    if (state) Station.attackZones(ctx, camera, state.enemies, motion.matches);
    const actors = world.enemies
      .concat(world.players)
      .sort((a, b) => camera.depth(a) - camera.depth(b));
    for (const e of actors) {
      if (e.index !== undefined) character(ctx, e, true, t);
      else infected(ctx, e, t);
    }
    if (state) {
      if (state.boss?.hp > 0 && state.boss.plate)
        Transformer.current(ctx, camera, state.boss, motion.matches);
      world.arcs.forEach((a) => shotEffect(ctx, a));
      for (const b of state.bursts) {
        if (b.kind === 'guardianFall') GuardianArt.defeat(ctx, camera, b, motion.matches);
        else if (b.kind !== 'fall') burstEffect(ctx, b);
      }
    } else {
      for (const a of showcase) if (a.life > 0 && a.life <= a.duration) shotEffect(ctx, a);
    }
    playerMarkers(world.players, !home, t);
  }
  function previewGear(canvas, outfits, back) {
    const c = canvas.getContext('2d');
    c.clearRect(0, 0, canvas.width, canvas.height);
    if (!bodies.frontDiagonal) return;
    const a = back ? -Math.PI * 0.5 : Math.PI * 0.26;
    const dir = camera.movement(Math.cos(a), Math.sin(a));
    const origin = project(0, 0);
    for (const [i, outfit] of outfits.entries()) {
      c.save();
      c.translate(canvas.width * ((i + 0.5) / outfits.length), canvas.height - 15);
      if (outfits.length > 1) {
        c.fillStyle = i ? '#a8edf2' : '#ffce83';
        c.font = 'bold 16px system-ui';
        c.textAlign = 'center';
        c.fillText('P' + (i + 1), 0, 13);
      }
      const zoom = (canvas.height - 26) / (camera === cameras.superior ? 39 : 44);
      c.scale(zoom, zoom);
      c.translate(-origin.x, -origin.y);
      character(
        c,
        {
          x: 0,
          y: 0,
          index: i,
          hp: 5,
          weapon: Balance.weapons.pistol,
          outfit,
          headingX: dir.x,
          headingY: dir.y,
        },
        true,
        0,
      );
      c.restore();
    }
  }
  function drawIcon(id, kind, level, item) {
    const canvas = document.querySelector(id);
    const c = canvas.getContext('2d'),
      img = toolImages[kind];
    c.clearRect(0, 0, canvas.width, canvas.height);
    if (!img?.naturalWidth) return;
    const factor = Math.min(
      (canvas.width * 0.82) / img.naturalWidth,
      (canvas.height * 0.82) / img.naturalHeight,
    );
    const w = img.naturalWidth * factor,
      h = img.naturalHeight * factor;
    paintTool(c, kind, level, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h, item);
  }
  function icon(id, kind, level = 1, item) {
    displayedTools.set(id, { kind, level, item });
    drawIcon(id, kind, level, item);
  }
  icon('#gunIcon', 'pistol');
  icon('#foamIcon', 'foam');
  return {
    timing,
    render,
    previewGear,
    setUniform(outfits) {
      for (const p of demo.players) p.outfit = outfits[p.index] ?? outfits[0];
    },
    weaponIcon: (weapon, index, item) =>
      icon(index === 0 ? '#gunIcon' : '#partnerIcon', weapon.kind, weapon.level, item),
    cols,
    rows,
    project,
    pointerPosition,
    setCamera(name) {
      camera = cameras[name];
    },
    setSector(index) {
      previewSector = index;
      GuardianArt.warm(index);
    },
    movement(x, y) {
      return camera.movement(x, y);
    },
  };
})();
