'use strict';
const Arena = (() => {
  const cols = 18,
    rows = 13,
    tile = 22;
  const camera = {
    width: 480,
    height: 368,
    relief: 0.18,
    project: (x, y) => ({ x: 42 + x * tile, y: 46 + y * tile }),
    unproject: (x, y) => ({ x: (x - 42) / tile, y: (y - 46) / tile }),
    aimHeight: 10,
  };
  const spriteScale = 0.88;
  const canvas = document.querySelector('#arena'),
    ctx = canvas.getContext('2d');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let scale = 1,
    left = 0,
    top = 0,
    viewport;
  const project = (x, y) => camera.project(x, y);
  const floors = [new Image(), new Image()];
  const machinery = new Image();
  const gateArt = new Image();
  const landmarks = new Image();
  let previewSector = 0;
  function refreshRooms() {
    camera.scene = null;
  }
  floors[0].onload = floors[1].onload = machinery.onload = landmarks.onload = refreshRooms;
  gateArt.onload = refreshRooms;
  gateArt.src = 'comportas.webp';
  landmarks.src = 'setores.webp';
  floors[0].src = 'pisos-setores-a.webp';
  machinery.src = 'maquinas-esmaltadas.webp';

  // Paint the bridge ends beyond the camera bounds so they fade into the plant.
  const apron = 64;
  function buildRoom(view, sector) {
    const scene = document.createElement('canvas');
    scene.width = (view.width + 2 * apron) * 2;
    scene.height = (view.height + 2 * apron) * 2;
    const bg = scene.getContext('2d');
    bg.scale(2, 2);
    bg.translate(apron, apron);
    bg.lineJoin = bg.lineCap = 'round';
    Station.underworks(bg, view, gateArt);
    const floor = floors[sector.index < 6 ? 0 : 1];
    if (!floor.src) floor.src = 'pisos-setores-b.webp';
    Station.deck(bg, view, floor, sector);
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
    fallLife: 0.88,
    hopTravel: 0.088,
    hopRest: 0.082,
    arcLife: 0.225,
  };
  const bodies = {};
  const originalRigs = [
    { hip: 179, knee: 192, ankle: 202, split: 110 },
    { hip: 180, knee: 192, ankle: 202, split: 111 },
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
  function workwear(c, view, armed) {
    const profile = view === 'side' || view === 'rearDiagonal';
    const back = view === 'back';
    const diagonal = view === 'frontDiagonal';
    c.save();
    c.globalCompositeOperation = 'source-atop';
    c.lineCap = 'round';
    const stripe = c.createLinearGradient(0, 7, 0, 60);
    stripe.addColorStop(0, '#fff7b4');
    stripe.addColorStop(.6, '#ffdb6d');
    stripe.addColorStop(1, '#ffb74091');
    c.strokeStyle = stripe;
    c.lineWidth = 9;
    c.beginPath();
    c.moveTo(profile ? 109 : 98, 10);
    c.quadraticCurveTo(profile ? 86 : 94, 23, profile ? 84 : 94, back ? 56 : 38);
    c.stroke();
    const shoulder = profile ? 100 : 72;
    if (!armed) for (const x of profile ? [shoulder] : [shoulder, 139]) {
      c.fillStyle = '#ffd557';
      c.beginPath();
      c.ellipse(x, 137, 12, 6, x < 100 ? -0.55 : 0.55, 0, 2 * Math.PI);
      c.fill();
    }
    c.translate(208, 0);
    // Tint only the crown, preserving the cloth grain and the original goggle frame.
    const metal = c.createLinearGradient(55, 7, 118, 91);
    metal.addColorStop(0, '#6bcddff0');
    metal.addColorStop(0.36, '#188cd8b3');
    metal.addColorStop(1, '#1e599300');
    c.fillStyle = metal;
    c.beginPath();
    c.moveTo(40, 63);
    c.bezierCurveTo(42, 24, 64, 4, 106, 5);
    c.bezierCurveTo(137, 5, 154, 14, 159, back ? 48 : 29);
    c.quadraticCurveTo(profile || diagonal ? 109 : 103, back || profile ? 91 : 45, 40, 76);
    c.closePath();
    c.fill();
    c.globalAlpha = 1;
    c.strokeStyle = '#7aede6';
    c.lineWidth = 4;
    c.beginPath();
    if (back) {
      c.moveTo(59, 57);
      c.bezierCurveTo(68, 101, 138, 100, 151, 55);
    } else if (view === 'front') {
      c.moveTo(70, 40);
      c.quadraticCurveTo(65, 15, 74, 14);
      c.quadraticCurveTo(106, 10, 137, 15);
      c.quadraticCurveTo(143, 17, 140, 31);
    } else {
      c.moveTo(diagonal ? 87 : 76, diagonal ? 76 : 89);
      c.lineTo(diagonal ? 113 : 106, diagonal ? 32 : 51);
    }
    c.stroke();
    if (!back && view !== 'rearDiagonal') {
      // Catchlights on the glass match the amber headlamp.
      const x = view === 'front' ? 106 : 141;
      const glass = c.createRadialGradient(x, 24, 1, x, 24, 32);
      glass.addColorStop(0, '#9afff6ab');
      glass.addColorStop(1, '#8bffe900');
      c.fillStyle = glass;
      c.fillRect(x - 32, 0, 64, 57);
    }
    if (!armed) for (const x of profile ? [102] : [68, 138]) {
      c.fillStyle = '#54c7da';
      c.beginPath();
      c.ellipse(x, 141, 13, 8, x < 100 ? -0.5 : 0.5, 0, 2 * Math.PI);
      c.fill();
    }
    c.restore();
  }
  // Bake the edge light into each cell once. It follows the walking rig without
  // adding a filter pass over the arena or tinting enemies on the same sheet.
  function rimLight(ink) {
    const mask = document.createElement('canvas');
    mask.width = 416;
    mask.height = 224;
    const light = mask.getContext('2d');
    light.drawImage(ink.canvas, 0, 0);
    light.globalCompositeOperation = 'source-in';
    light.fillStyle = '#ffde83';
    light.fillRect(0, 0, 416, 224);
    light.globalCompositeOperation = 'source-atop';
    light.fillStyle = '#7bf8f4';
    light.fillRect(208, 0, 208, 224);
    ink.save();
    ink.globalCompositeOperation = 'destination-over';
    ink.globalAlpha = .72;
    for (const [x, y] of [[-5, -2], [5, -2], [0, -5], [0, 3]])
      ink.drawImage(mask, x, y);
    ink.restore();
  }
  function preparePose(image, row, rigs, uniformView, armed = false) {
    const base = document.createElement('canvas');
    base.width = image.naturalWidth;
    base.height = 224;
    const ink = base.getContext('2d');
    ink.drawImage(image, 0, row * 224, base.width, 224, 0, 0, base.width, 224);
    if (uniformView) workwear(ink, uniformView, armed);
    CastArt.paint(ink, base.width / 208);
    if (armed) rimLight(ink);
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
  // Each row is a complete character with the accessories in the painting.
  // Columns turn from front to back. Align each leg split with its boot seam.
  const crewRigs = {
    front:         { column: 0, split: 106, hip: 176, knee: 191, ankle: 201 },
    frontDiagonal: { column: 1, split: 98,  hip: 169, knee: 187, ankle: 200 },
    side:          { column: 2, split: 122, hip: 176, knee: 190, ankle: 201 },
    rearDiagonal:  { column: 3, split: 106, hip: 176, knee: 190, ankle: 201 },
    back:          { column: 4, split: 104, hip: 175, knee: 190, ankle: 201 },
  };
  const crew = [];
  const crewAtlas = new Image();
  crewAtlas.onload = () => {
    for (let row = 0; row < 3; row++) crew[row + 1] = preparePose(crewAtlas, row, crewRigs);
  };
  crewAtlas.src = 'turma-infectada.webp';
  const armedBodies = {};
  const operators = new Image();
  operators.onload = () => {
    ['side', 'rearDiagonal', 'back', 'front', 'frontDiagonal'].forEach((view, row) => {
      armedBodies[view] = preparePose(operators, row, null, view, true);
    });
    window.dispatchEvent(new Event('uniformart'));
  };
  operators.src = 'operadores-em-mira.webp';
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
    if (previous !== undefined) {
      const delta = angle - previous * eighth;
      if (Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))) < eighth * 0.59) return previous;
    }
    return (actor.bodySector = (Math.round(angle / eighth) + 8) % 8);
  }
  const toolImages = {};
  const displayedTools = new Map();
  for (const kind of ['pistol', 'shock', 'chain', 'foam', 'fire', 'ice',
      'max-pistol', 'max-chain', 'max-fire', 'max-ice']) {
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
  function paintTool(c, kind, level, x, y, w, h, item) {
    const img = toolImages[kind];
    if (!img?.naturalWidth) return;
    c.drawImage(img, x, y, w, h);
    if (kind === 'pistol') {
      c.save();
      c.translate(x, y);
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
    const sx = (rig.column ?? frame) * 208;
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
    return size * spriteScale;
  }
  function rareBody(c, e, p, viewName, facing, shadowOnly) {
    const back = viewName === 'back' || viewName === 'rearDiagonal';
    const img = rareSprites[Number(back)].naturalWidth ? rareSprites[Number(back)] : rareSprites[0];
    const size = infectedHeight(e);
    const bob = motion.matches ? 0 : Math.abs(Math.sin(e.gait)) * (e.walkBlend || 0) * 1.4;
    if (shadowOnly) {
      const cell = img.naturalWidth / 5;
      if (cell) Ground.project(c, p.x, p.y, size, img, (e.habitat % 5) * cell,
        Math.floor(e.habitat / 5) * cell, cell, cell, facing, bob);
      Ground.contact(c, p.x, p.y, 13, 4.7, .61 - bob * .12);
      return;
    }
    c.save();
    c.translate(p.x, p.y);
    if (e.hp > 0) {
      c.fillStyle = '#a9651929';
      c.beginPath();
      c.ellipse(0, 1, 10.3, 3.5, 0, 0, 2 * Math.PI);
      c.fill();
      c.strokeStyle = '#ffe899';
      c.lineWidth = 1.2;
      c.stroke();
    }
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
  function character(c, e, hero, t, shadowOnly = false) {
    if (!bodies.frontDiagonal) return;
    const p = project(e.x, e.y);
    const firing = hero && e.recoil > 0;
    const aimX = (firing ? e.shotHeadingX : undefined) ?? e.headingX ?? 1;
    const aimY = (firing ? e.shotHeadingY : undefined) ?? e.headingY ?? 0;
    const angle = Math.atan2(aimY, aimX);
    const [viewName, facing] = octants[bodySector(e, angle)];
    if (e.kind === 'rare') {
      rareBody(c, e, p, viewName, facing, shadowOnly);
      return;
    }
    const boss = e.kind === 'dynamo',
      ram = e.kind === 'ram',
      roller = e.kind === 'roller',
      runner = e.kind === 'runner';
    const animal = (runner || roller) && animalBodies[viewName];
    if (
      (e.kind === 'guardian' || e.kind === 'sentinel') &&
      GuardianArt.body(c, camera, e, viewName, facing, motion.matches, shadowOnly)
    )
      return;
    if (boss && Transformer.draw(c, camera, e, viewName, facing, motion.matches, shadowOnly)) return;
    const elite = (ram || boss) && eliteBodies[viewName];
    const brace = e.attack?.phase === 'windup' && viewName === 'front';
    const worker = !hero && e.kind === 'worker';
    const costume = worker && crew[e.styleIndex];
    const pose =
      costume || animal ||
      (elite ? (brace ? eliteBodies.brace : elite) : (bodies[viewName] ?? bodies.frontDiagonal));
    const height = hero ? 44 * spriteScale : infectedHeight(e),
      scale = height / 224;
    const frame = animal ? Number(roller) : elite ? Number(boss) : hero ? e.index : e.heavy ? 3 : 2,
      rig = pose.rigs[costume ? viewName : frame];
    const down = hero && e.hp === 0,
      still = motion.matches || down;
    const drive = still ? 0 : (e.walkBlend ?? 0);
    const gait = e.gait ?? 0;
    const tx = e.moveX ?? 0,
      ty = e.moveY ?? 0,
      len = Math.hypot(tx, ty) || 1;
    const dx = (tx / len) * facing,
      dy = ty / len;
    const stride = Math.sin(gait) * drive;
    const idle = still ? 0 : Math.sin(t * 2.7 + (e.phase || 0) + frame) * 0.21;
    // Each bound has a push-off, a brief flight and a weighted landing. It follows travelled distance.
    const runPhase = runner ? (gait / (Math.PI * 2)) % 1 : 0;
    const flight = runner ? drive * Math.max(0, 1 - ((runPhase - 0.43) / 0.22) ** 2) : 0;
    const landing = runner ? drive * Math.max(0, 1 - ((runPhase - 0.76) / 0.105) ** 2) : 0;
    const holding = hero && !down;
    const armed = holding && armedBodies[viewName];
    if (shadowOnly) {
      const lift = flight * 6.4;
      const size = height * (down ? .72 : 1);
      const weight = down ? .72 : roller || e.heavy ? 1.08 : 1;
      Ground.project(c, p.x, p.y, size, (armed || pose).base, (rig.column ?? frame) * 208,
        0, 208, 224, facing, lift, weight);
      const width = height * (roller || ram || e.heavy ? .42 : .36);
      Ground.contact(c, p.x + .6, p.y - 1.1, width * (1 + landing * .15),
        height * .136, (.5 + .12 * landing) * (1 - .76 * flight));
      if (down || flight > .9) return;
      // Match the phase and reach of drawLeg. The rising boot loses contact first.
      const reach = Math.cos(gait) * drive * (frame === 3 ? 17 : frame === 2 ? 22 : 24);
      for (let foot = -1; foot <= 1; foot += 2) {
        const planted = 1 - Math.max(0, foot * stride);
        const footX = (rig.split - 104 + foot * (24 - dx * reach)) * scale * facing;
        const footY = -foot * dy * reach * .78 * scale;
        Ground.contact(c, p.x + footX, p.y + footY - 1.24, height * .164, height * .064,
          .59 * planted * (1 - flight));
      }
      return;
    }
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
    c.save();
    if (holding) {
      c.fillStyle = e.index ? '#0b546655' : '#8c4c1955';
      c.strokeStyle = e.index ? '#83fffa' : '#ffde84';
      c.lineWidth = 1.15;
      c.beginPath();
      c.ellipse(p.x, p.y - .25, 11.4, 4.5, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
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
    const behind = viewName === 'back' || viewName === 'rearDiagonal';
    const grip = holding && {
      angle, view: viewName, bodyFacing: facing, bob, lean, recoil, height, reduced: still, armed: !!armed,
    };
    if (grip && behind) Grip.draw(c, e, p, grip, paintTool);
    const shotAge = t - e.pistolImpact?.at;
    const artwork = armed || pose;
    const normal = hero ? TurnArt.uniform(artwork.base,e.role,e.index,viewName) : artwork.base;
    const source = e.hit > 0.085 || (shotAge >= 0 && shotAge < 0.055) ? artwork.hit : normal;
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
      c.drawImage(source, (rig.column ?? frame) * 208, 0, 208, rig.hip + 1, 0, hipY, 208, rig.hip + 1);
      if (hero || worker) CastArt.expression(c, e, viewName, hero, t, still, hipY, !!costume);
      if (runner && animal) runnerScarf(c, viewName, gait, drive, hipY);
    }
    if (hero) {
      const layer = Wardrobe.layer(
        e.outfit,
        pose === bodies[viewName] ? viewName : 'frontDiagonal',
        e.index,
        !!armed,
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
    if (grip && !behind) Grip.draw(c, e, p, grip, paintTool);
    if (hero && !down) {
      if (firing) {
        const pistol = e.weapon.kind === 'pistol';
        const power = Math.min(1, e.recoil / (pistol ? timing.pistolRecoil : timing.emitterRecoil));
        const color = pistol ? 'amber' : e.weapon.kind === 'fire' ? 'hot' : e.weapon.kind === 'chain' ? 'violet' : 'ice';
        StageArt.light(c, color, p.x + Math.cos(angle) * 5, p.y - height * .53,
          14, 17, power ** 2 * (still ? .2 : .58));
      }
      if (e.outfit) {
        const gear = e.outfit;
        const tier = Math.max(gear.weapon?.tier || 0, gear.armor?.tier || 0, gear.helmet?.tier || 0,
          gear.ring?.tier || 0, gear.necklace?.tier || 0);
        if (tier >= 2) {
          const glow = still ? .6 : .6 + Math.sin(3 * t + frame) * .27;
          StageArt.star(c, p.x - 9, p.y - height * .76, (1.7 + tier * .38) * glow, Equipment.tiers[tier].color);
          if (tier >= 5) StageArt.light(c, tier === 6 ? 'pink' : 'gold', p.x, p.y, 14, 4.5, .46 * glow);
        }
      }
    }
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
  function inkCurrent(e, p, progress, blend = 'source-atop') {
    const ink = bodyInk;
    const end = project(e.x + e.discharge.dx, e.y + e.discharge.dy);
    const height = infectedHeight(e);
    ink.save();
    ink.translate(p.x, p.y);
    ink.scale((end.x < p.x ? -1 : 1) * height / 100, height / 100);
    ink.globalCompositeOperation = blend;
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
  const fallSheets = new Map();
  function fallSheet(e) {
    let kind = e.kind || (e.heavy ? 'heavy' : 'worker');
    if (e.kind === 'rare') kind = 'rare-' + e.habitat;
    else if (e.sector) kind = (e.major ? 'major-' : 'mini-') + (e.sector - 1);
    else if (kind === 'worker' && crew[e.styleIndex]) kind += '-' + e.styleIndex;
    if (!FallFrames[kind]) return null;
    if (!fallSheets.has(kind)) {
      const image = new Image();
      image.src = 'quedas/' + kind + '.webp';
      fallSheets.set(kind, { image, anchors: FallFrames[kind] });
    }
    return fallSheets.get(kind);
  }
  function fallen(c, b, t) {
    const e = b.target;
    const sheet = fallSheet(e);
    const u = Math.max(0, b.age / b.duration);
    const hit = e.finalImpact;
    const dx = hit?.dx || 0, dy = hit?.dy || 0;
    const hasDirection = Math.hypot(dx, dy) > 0.001;
    const pushX = hasDirection ? dx : -(e.headingX || 0);
    const pushY = hasDirection ? dy : -(e.headingY || 0);
    const angle = Math.atan2(Math.abs(pushX), -pushY);
    const row = Math.min(4, Math.round(angle * 4 / Math.PI));
    const mirror = Math.abs(pushX) > 0.02 ? Math.sign(pushX) : Math.cos(b.seed) < 0 ? -1 : 1;
    const p = project(b.x, b.y);
    const size = e.kind === 'dynamo' ? 58 * 216 / 204 : infectedHeight(e);
    const fade = Math.min(1, Math.max(0, (1 - u) / 0.24));
    const electric = hit && hit === e.discharge;
    const lead = electric ? 0.095 : 0.05;
    if (u < lead || !sheet?.image.naturalWidth) {
      c.save();
      c.globalAlpha *= fade;
      character(c, e, false, t, true);
      infected(c, e, t);
      c.restore();
      return;
    }
    const weight = e.heavy || e.major || e.kind === 'roller';
    const contact = weight ? .49 : electric ? .46 : .39 + .035 * Math.cos(b.seed);
    let frame = 12;
    if (!motion.matches) {
      frame = u < contact
        ? 1 + Math.floor(7 * (u - lead) / (contact - lead))
        : Math.min(12, 8 + Math.floor((u - contact) * 24));
    }
    const w = sheet.image.naturalWidth / 13;
    const h = sheet.image.naturalHeight / 5;
    const anchor = (row * 13 + frame) * 2;
    const unit = size / 64;
    const x = sheet.anchors[anchor] * unit, y = sheet.anchors[anchor + 1] * unit;
    c.save();
    const f = motion.matches ? 1 : Math.min(1, Math.max(0, (u - lead) / (contact - lead)));
    const flight = 4 * f * (1 - f);
    const drift = motion.matches ? 0 : electric ? 1.6 : weight ? 2 : 3.8 + Math.sin(b.seed);
    c.translate(p.x + mirror * Math.sin(angle) * f * drift, p.y - Math.cos(angle) * f * drift);
    c.globalAlpha *= fade;
    // Spread the contact from the boots to the torso and head in the fall direction.
    const spreadX = mirror * Math.sin(angle) * f * size;
    const spreadY = -Math.cos(angle) * f * size;
    const contactWeight = 1 - flight * .58;
    Ground.contact(c, 1, 0, size * .32, size * .124, (.58 - f * .27) * contactWeight);
    Ground.contact(c, 1 + spreadX * .33, 1 + spreadY * .22, size * .38, size * .18, .55 * contactWeight);
    Ground.contact(c, 2 + spreadX * .66, 1 + spreadY * .44, size * .32, size * .18, .6 * f * contactWeight);
    c.translate(0, -flight * (weight ? .7 : electric ? 2 : 3.7));
    c.scale(mirror, 1);
    c.drawImage(sheet.image, frame * w, row * h, w, h, x, y, w * unit, h * unit);
    const shockAge = t - e.discharge?.at;
    if (electric && shockAge >= 0 && shockAge < timing.bodyCurrent) {
      bodyInk.save();
      bodyInk.setTransform(1, 0, 0, 1, 0, 0);
      bodyInk.clearRect(0, 0, bodyLayer.width, bodyLayer.height);
      bodyInk.setTransform(2, 0, 0, 2, 112 - p.x * 2, 176 - p.y * 2);
      inkCurrent(e, p, shockAge / timing.bodyCurrent, 'source-over');
      bodyInk.globalCompositeOperation = 'destination-in';
      bodyInk.drawImage(sheet.image, frame * w, row * h, w, h, p.x + x, p.y + y, w * unit, h * unit);
      bodyInk.restore();
      c.drawImage(bodyLayer, -56, -88, 112, 104);
    }
    if (!motion.matches && u >= contact && u < contact + 0.24) {
      const dust = (u - contact) / 0.24;
      const radius = size * (0.07 + (weight ? .52 : .35) * dust);
      c.translate(Math.sin(angle) * size * 0.62, -Math.cos(angle) * size * 0.44);
      c.globalAlpha *= (1 - dust) ** 2 * 0.53;
      c.fillStyle = electric ? '#9afff5' : '#f4ce93';
      for (let i = 0; i < (weight ? 10 : 6); i++) {
        const a = b.seed + i * 2.39996;
        if (electric) {
          StageArt.star(c, Math.cos(a)*radius, Math.sin(a)*radius*.6-3, 2.6, hit.chain ? '#f7ceff' : '#d6ffff');
          continue;
        }
        c.beginPath();
        c.ellipse(Math.cos(a) * radius, Math.sin(a) * radius * 0.47 - 2 * Math.sin(dust * Math.PI),
          0.6 + dust * 1.55, 0.45 + dust * 0.83, a, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.restore();
  }
  function infected(c, e, t) {
    const shotAge = t - e.pistolImpact?.at;
    const shockAge = t - e.discharge?.at;
    const kicked = shotAge >= 0 && shotAge < timing.pistolReaction;
    const charged = shockAge >= 0 && shockAge < timing.bodyCurrent;
    if (!kicked && !charged) {
      character(c, e, false, t);
      return;
    }
    const p = project(e.x, e.y);
    c.save();
    c.translate(p.x, p.y);
    if (kicked && !motion.matches) {
      const u = shotAge / timing.pistolReaction;
      const force = 3.7 * Math.sin(u * 5.2) * Math.exp(-4.8 * u) *
        e.pistolImpact.strength * (e.heavy || e.sector ? 0.58 : 1);
      const direction = project(e.x + e.pistolImpact.dx, e.y + e.pistolImpact.dy);
      const span = Math.hypot(direction.x - p.x, direction.y - p.y) || 1;
      const x = force * (direction.x - p.x) / span;
      const y = force * (direction.y - p.y) / span;
      c.translate(x * 1.5, y * 1.4);
      c.transform(1, 0, -x * 0.24, 1 - force * 0.055 - y * 0.12, 0, 0);
    }
    if (charged) {
      bodyInk.setTransform(1, 0, 0, 1, 0, 0);
      bodyInk.clearRect(0, 0, bodyLayer.width, bodyLayer.height);
      bodyInk.setTransform(2, 0, 0, 2, 112 - p.x * 2, 176 - p.y * 2);
      character(bodyInk, e, false, t);
      inkCurrent(e, p, shockAge / timing.bodyCurrent);
      c.drawImage(bodyLayer, -56, -88, 112, 104);
    } else {
      c.translate(-p.x, -p.y);
      character(c, e, false, t);
    }
    c.restore();
  }
  const heartMark = new Path2D('M0 3.5C-9 -2 -3 -6 0 -2.5C3 -6 9 -2 0 3.5Z');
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
      const height = 44 * spriteScale * (p.hp ? 1 : 0.72);
      const color = p.index ? '#87f6fa' : '#ffcf69';
      const name = playing && players.length > 1 ? 'P' + (p.index + 1) : '';
      const tag = p.hp ? name : (name + ' SOS').trim();
      const labelWidth = tag ? tag.length * 5.5 + 5 : 10;
      const width = playing ? labelWidth + p.maxHp * 5 + 6 : 6;
      const h = tag ? 12 : 10;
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
        const critical = p.hp > 0 && p.hp <= 1;
        ctx.fillStyle = critical ? '#511e28' : '#0d2227';
        ctx.beginPath();
        ctx.roundRect(-width / 2, 0, width, h, h * .4);
        ctx.fill();
        ctx.strokeStyle = critical ? '#ff9b86' : color;
        ctx.stroke();
        if (tag) {
          ctx.fillStyle = color;
          ctx.font = 'bold 9px monospace';
          ctx.textBaseline = 'middle';
          ctx.fillText(tag, -width / 2 + 4, h / 2 + 0.5);
        } else {
          ctx.save();
          ctx.translate(-width/2 + 7, h/2 + .3);
          ctx.scale(.84, .84);
          ctx.fillStyle = critical ? '#ff9b86' : color;
          ctx.fill(heartMark);
          ctx.restore();
        }
        for (let i = 0; i < p.maxHp; i++) {
          const x = -width / 2 + 3.5 + labelWidth + i * 5;
          const y = (h - 4.5) / 2;
          const cap = Math.min(1, p.maxHp - i),
            full = Math.max(0, Math.min(cap, p.hp - i));
          ctx.fillStyle = '#52615c';
          ctx.fillRect(x, y, cap * 4, 4.5);
          ctx.fillStyle = p.hp <= 1 ? '#ff8e76' : color;
          ctx.fillRect(x, y, full * 4, 4.5);
          ctx.fillStyle = '#ffffff8c';
          ctx.fillRect(x, y, full * 4, 1.05);
          const age = t - (p.segmentChangedAt?.[i] ?? -Infinity);
          if (age >= 0 && age < 0.65) {
            const healed = p.segmentHealed[i];
            ctx.globalAlpha = motion.matches ? 1 : Math.min(1, (0.65 - age) / 0.25);
            ctx.fillStyle = healed ? '#65ed9e' : '#ff746a';
            ctx.fillRect(x, y, cap * 4, 4.5);
            ctx.fillStyle = healed ? '#d4ffe1' : '#ad4849';
            ctx.fillRect(x, healed ? y : y + 3.5, cap * 4, 1);
            ctx.globalAlpha = 1;
          }
        }
      }
      ctx.restore();
      previous = { x, y, width, h };
    }
  }
  // Cache the translucent foam and reuse it for every pool.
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
    const rx = f.r * tile,
      ry = rx;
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
  const coinArt = new Image();
  coinArt.src = 'moeda-da-subestacao.webp';
  function coin(c, x, y, size, turns) {
    if (!coinArt.naturalWidth) {
      c.fillStyle = '#ffd269';
      c.beginPath();
      c.arc(x, y, size * 0.40, 0, Math.PI * 2);
      c.fill();
      return;
    }
    const cell = coinArt.naturalHeight;
    const frame = Math.round(turns * 32) & 31;
    c.drawImage(coinArt, frame * cell, 0, cell, cell, x - size / 2, y - size / 2, size, size);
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
    const lift = 4 * progress * (1 - progress);
    const radius = drop.treasure ? 13 : drop.kind === 'gold' ? 9.5 : 8.5;
    Ground.contact(c, 1.6 + lift * 5, .6 + lift * 3, radius + lift * 3, 3.9 + lift * 2, .52 - .35 * lift);
    Ground.contact(c, 0, 0, radius * .61, 1.9, .48 * (1 - lift));
    c.translate(0, -7.5 - lift * 22);
    c.lineJoin = 'round';
    c.lineWidth = 1.5;
    if (drop.kind === 'gold') {
      const phase = drop.x * 1.7 + drop.y * 0.81;
      const glint = motion.matches ? .5 : .56 + .4 * Math.sin(drop.life * 3 + phase);
      StageArt.light(c, 'gold', 0, 1.5, 16, 13, glint * .62);
      let turns = 0.0625;
      if (!motion.matches) turns += flying
        ? (progress - 1) * 1.25 : 0.038 * Math.sin(drop.life * 1.8 + phase);
      if (drop.treasure) {
        coin(c, 3.8, 1.5, 16.5, turns + 0.09);
        coin(c, -3.1, 1, 17, turns - 0.045);
      }
      coin(c, 0, drop.treasure ? -2.9 : 0, drop.treasure ? 18.5 : 19, turns);
      StageArt.star(c, 5, -5, 1 + glint * 3, '#fff6bd');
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
      if (!arc.ultimate) spentCase(c, a, (b.x - a.x) / span, (b.y - a.y) / span, age, arc.seed);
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
    if (arc.ultimate) FinalArt.beam(c, arc, length, age, motion.matches);
    else if (pistol) {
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
  function treasureBurst(c, b, shadowOnly = false) {
    const p = project(b.x, b.y),
      u = Math.min(1, b.age / b.duration);
    c.save();
    c.translate(p.x, p.y - (shadowOnly ? 0 : 5));
    c.globalAlpha = Math.min(1, (1 - u) * 4);
    if (motion.matches) {
      c.strokeStyle = '#ffe29a';
      c.lineWidth = 1.8;
      c.beginPath();
      c.ellipse(0, 0, 19, 8, 0, 0, Math.PI * 2);
      c.stroke();
    } else {
      if (!shadowOnly) StageArt.light(c, 'gold', 0, 0, 55, 34, (1-u)*.92);
      for (let i = 0; i < 21; i++) {
        const angle = b.seed + i * 2.39996,
          distance = (20 + (i % 5) * 6) * (1 - (1 - u) ** 2);
        const flight = Math.min(1, u * (1.2 + (i % 3) * .13));
        const bounce = Math.max(0, u * 1.4 - 1) * 2.5;
        const height = (22 + (i % 4) * 6) * 4 * flight * (1 - flight) + 6 * Math.sin(bounce * Math.PI);
        const x = Math.cos(angle) * distance,
          y = Math.sin(angle) * distance * 0.44 - height;
        if (shadowOnly) {
          Ground.contact(c, x + height * .24, y + height * 1.15, 5.5, 2.4, .39 / (1 + height * .12));
          continue;
        }
        coin(c, x, y, 8.2 + i % 3, i * 0.37 + u * (1.15 + (i % 3) * 0.18));
        if (i % 3 === 0) StageArt.star(c, x + 3, y - 4, 2.7, '#fff1af');
      }
    }
    c.restore();
  }
  function burstEffect(c, b) {
    if (b.kind === 'treasure') {
      treasureBurst(c, b);
      return;
    }
    const age = b.age;
    if (age < 0) return;
    if (b.kind.startsWith('max-')) return FinalArt.impact(c, camera, b, motion.matches);
    if (b.kind.startsWith('perk-')) return PassiveArt.impact(c, camera, b, motion.matches);
    if (ElementArt.impact(c, camera, b, motion.matches)) return;
    const p = project(b.target?.x ?? b.x, b.target?.y ?? b.y),
      u = age / b.duration,
      electric = b.kind === 'spark';
    c.save();
    c.translate(p.x, p.y - camera.aimHeight);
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
      for (let i = 0; i < 4; i++) {
        const a = b.seed + i * 2.39996,
          r = 18 * Math.sqrt(u) * (0.55 + (i % 3) * 0.22);
        const x = Math.cos(a) * r,
          y = Math.sin(a) * r * 0.69 - Math.sin(Math.PI * u) * 5;
        c.fillStyle = b.chain ? '#e0c9ff' : '#b4f9ee';
        c.beginPath();
        c.ellipse(x, y, 1.5, 0.85, a, 0, 2 * Math.PI);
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
      kind: i === 3 ? 'heavy' : 'worker',
      styleIndex: i % 4,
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
  const sublevel = new Image();
  const surroundings = new Image();
  sublevel.onload = surroundings.onload = () => { backdropSector = -1; };
  sublevel.src = 'subsolo.webp';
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
    if (sector.index && !surroundings.src) surroundings.src = 'arredores.webp';
    const image = sector.index ? surroundings : sublevel;
    if (image.naturalWidth) {
      // Each of the nine later sectors occupies one cell of the painted atlas.
      // Inset the crop so filtering never picks up the neighbouring sector.
      const count = sector.index ? 3 : 1;
      const cell = Math.max(0, sector.index - 1);
      const sw = image.naturalWidth / count, sh = image.naturalHeight / count;
      const sx = (cell % count) * sw, sy = Math.floor(cell / count) * sh;
      grid.save();
      const w = Math.max(backdrop.width, backdrop.height);
      const h = Math.min(backdrop.width, backdrop.height);
      grid.translate(backdrop.width / 2, backdrop.height / 2);
      if (backdrop.height > backdrop.width) grid.rotate(Math.PI / 2);
      const span = Math.max(h, w * .54);
      grid.globalAlpha = sector.index ? .78 : .91;
      grid.drawImage(image, sx + 3, sy + 3, sw - 6, sh - 6, -w / 2, -span / 2, w, span);
      grid.restore();
    } else if (sector.index) {
      Station.surroundings(grid, backdrop.width, backdrop.height, sector);
    }
    backdropSector = sector.index;
  }
  new ResizeObserver(resize).observe(canvas);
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
    if (!motion.matches && (sector.index ? surroundings : sublevel).naturalWidth)
      StageArt.environment(ctx, w, h, sector.index, t);

    ctx.setTransform(scale, 0, 0, scale, left, top);
    ctx.imageSmoothingEnabled = true;
    if (!camera.scene || camera.sceneSector !== sector.index) {
      camera.scene = buildRoom(camera, sector);
      camera.sceneSector = sector.index;
    }
    ctx.drawImage(camera.scene, -apron, -apron, camera.scene.width / 2, camera.scene.height / 2);
    if (state?.boss?.hp > 0 && state.boss.stage === 3) {
      ctx.fillStyle = '#11243464';
      ctx.fillRect(-left / scale, -top / scale, w / scale, h / scale);
    }
    if (home) poseDemo(t);
    const world = state || demo;
    Station.atmosphere(ctx, camera, t, state, motion.matches, sector);
    Station.shutters(ctx, camera, state, motion.matches ? 0 : t, motion.matches, gateArt);
    if (state) StageArt.deck(ctx, camera, state, t, motion.matches);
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
          const lift = a.y + (b.y - a.y) * flight - y;
          Ground.contact(ctx, x + lift * .34, y + lift * 1.26, 5, 2.3, .4 / (1 + lift * .09));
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
    // Draw the entire shadow pass on the floor, below bodies and danger indicators.
    for (const e of world.enemies) if (e.hp > 0) character(ctx, e, false, t, true);
    for (const e of world.players) character(ctx, e, true, t, true);
    if (state) {
      for (const b of state.bursts) {
        if (b.kind === 'treasure' && !motion.matches) treasureBurst(ctx, b, true);
        if (b.kind === 'fall') fallen(ctx, b, t);
      }
      for (const drop of state.drops) drawDrop(ctx, drop);
      PassiveArt.floor(ctx, camera, state.players, t, motion.matches);
      Station.overloadZones(ctx, camera, state.overloads, motion.matches);
      Hazards.draw(ctx, camera, state.traps, motion.matches);
      if (state.boss?.hp>0) GuardianArt.cast(ctx, camera, state.boss, motion.matches);
      if (state.mini?.hp>0) GuardianArt.cast(ctx, camera, state.mini, motion.matches);
    }
    if (state) TurnArt.floor(ctx,camera,state,t,motion.matches);
    if (state?.boss?.hp > 0 && !state.relay) {
      if (state.boss.plate) Station.groundPlate(ctx, camera, state.boss, t, motion.matches);
      else GuardianArt.objective(ctx, camera, state.boss, t, motion.matches);
    }
    if (state) Station.attackZones(ctx, camera, state.enemies, motion.matches);
    if (state) {
      ElementArt.orbit(ctx, camera, state.players, false, motion.matches);
      PassiveArt.clones(ctx, camera, state.players, t, motion.matches, character);
    }
    // Give operators one tile of visual priority in a crush. Positions and
    // collisions stay on the simulation plane.
    const depth = (actor) => actor.y + (actor.index === undefined ? 0 : 1);
    const actors = world.enemies.concat(world.players).sort((a, b) => depth(a) - depth(b));
    for (const e of actors) {
      if (e.index !== undefined) character(ctx, e, true, t);
      else {
        if (state) fallSheet(e);
        if (e.elite===4) {
          ctx.save();
          ctx.globalAlpha=motion.matches ? .57 : .62+.35*Math.sin(t*4+e.phase);
          infected(ctx,e,t);
          ctx.restore();
        } else infected(ctx, e, t);
        if (state && (e.elite!==undefined || e.rally || e.frozen>0))
          TurnArt.badge(ctx,camera,e,t,motion.matches);
        if (state) ElementArt.status(ctx, camera, e, t, motion.matches);
      }
    }
    if (state) {
      PassiveArt.front(ctx, camera, state, t, motion.matches);
      ElementArt.orbit(ctx, camera, state.players, true, motion.matches);
      for (const shot of state.projectiles) ElementArt.projectile(ctx, camera, shot, motion.matches);
      if (state.boss?.hp > 0 && state.boss.plate)
        Transformer.current(ctx, camera, state.boss, motion.matches);
      world.arcs.forEach((a) => shotEffect(ctx, a));
      for (const b of state.bursts) {
        if (b.kind === 'finale') {
          if (!motion.matches) StageArt.finish(ctx, camera, b);
        } else if (b.kind === 'guardianFall') GuardianArt.defeat(ctx, camera, b, motion.matches);
        else if (b.kind !== 'fall') burstEffect(ctx, b);
      }
    } else {
      for (const a of showcase) if (a.life > 0 && a.life <= a.duration) shotEffect(ctx, a);
    }
    if (state) for (const p of state.players)
      if (p.weapon.ultimate) FinalArt.reveal(ctx, camera, p, t, motion.matches, state.players[1 - p.index]);
    if (state) TurnArt.front(ctx,camera,state,t,motion.matches);
    playerMarkers(world.players, !home, t);
  }
  function previewGear(canvas, outfits, back) {
    const c = canvas.getContext('2d');
    c.clearRect(0, 0, canvas.width, canvas.height);
    if (!bodies.frontDiagonal) return;
    const a = back ? -Math.PI * 0.5 : Math.PI * 0.26;
    const origin = project(0, 0);
    for (const [i, outfit] of outfits.entries()) {
      c.save();
      const padding = outfits.length > 1 ? 32 : 16;
      c.translate(canvas.width * ((i + 0.5) / outfits.length), canvas.height - padding);
      if (outfits.length > 1) {
        c.fillStyle = i ? '#a8edf2' : '#ffce83';
        c.font = 'bold 16px system-ui';
        c.textAlign = 'center';
        c.fillText('P' + (i + 1), 0, 30);
      }
      const zoom = (canvas.height - padding - 10) / 39;
      c.scale(zoom, zoom);
      c.translate(-origin.x, -origin.y);
      const operator = {
        x: 0, y: 0, index: i, hp: 5,
        weapon: Balance.weapons.pistol, outfit,
        headingX: Math.cos(a), headingY: Math.sin(a),
      };
      character(c, operator, true, 0, true);
      character(c, operator, true, 0);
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
    weaponIcon(weapon, index, item) {
      if (weapon.ultimate) Grip.warmFinals();
      icon(index === 0 ? '#gunIcon' : '#partnerIcon', weapon.art || weapon.kind, weapon.level, item);
    },
    cols,
    rows,
    project,
    screenPoint(point) {
      const bounds = canvas.getBoundingClientRect();
      const p = project(point.x, point.y);
      return { x: bounds.left + (left + p.x * scale) * bounds.width / canvas.width,
        y: bounds.top + (top + p.y * scale) * bounds.height / canvas.height };
    },
    pointerPosition,
    setSector(index) {
      if (index !== previewSector) fallSheets.clear();
      fallSheet({ kind: 'worker' });
      previewSector = index;
      GuardianArt.warm(index);
    },
  };
})();
