'use strict';

const CastArt = (() => {
  const circle = Math.PI * 2;
  // Keep the original rig. Replace dye only on cool hair and rust-coloured
  // fabric, using the same shading on turnarounds and on the 3D fall sheet.
  const dyes = [
    null,
    { hair: [1.55, .8, .58], fabric: [.48, .94, 1.24] },
    { hair: [1.16, .76, 1.51], fabric: [1.28, 1.04, .48] },
    { hair: [.6, 1.24, 1.32], fabric: [1.31, .64, .83] },
  ];
  function dye(c, index) {
    if (location.protocol === 'file:') return;
    const img = c.getImageData(0, 0, c.canvas.width, c.canvas.height);
    const pixels = img.data;
    for (let i = 0; i < pixels.length; i += 4) {
      if (!pixels[i + 3]) continue;
      const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
      const y = c.canvas.width === 208 ? Math.floor(i / (208 * 4)) : null;
      const hair = (y !== null && y < 48) ||
        (g + 8 > r && b + 14 > r && g < 138 && (y === null || y < 114));
      const cloth = y === null || (y > 106 && y < 198);
      const mix = hair ? .94 : cloth ? Math.min(1, (r - g * 1.15) / 22, (r - b * 1.32) / 23,
        (235 - r) / 35, y === null ? 1 : (198 - y) / 12) : 0;
      if (mix <= 0) continue;
      const tone = hair ? dyes[index].hair : dyes[index].fabric;
      const value = r * .3 + g * .58 + b * .12;
      for (let k = 0; k < 3; k++) pixels[i + k] += (value * tone[k] - pixels[i + k]) * mix;
    }
    c.putImageData(img, 0, 0);
  }
  function oval(c, x, y, w, h, color, a = 0) {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, w, h, a, 0, circle);
    c.fill();
  }
  function accessory(c, view, index) {
    const side = view === 'side', front = view === 'front', back = view === 'back';
    const cx = side ? 94 : 104;
    c.lineCap = 'round';
    if (index === 1) {
      // Copper curls in a knot tied with green ribbon.
      for (const [x, y, r] of [[-19,28,17],[7,19,18],[-9,19,15],[11,30,12]]) {
        const curl = c.createRadialGradient(cx + x - 6, y - 6, 2, cx + x, y, r);
        curl.addColorStop(0, '#dc9862');
        curl.addColorStop(.65, '#8b482e');
        curl.addColorStop(1, '#50291f');
        oval(c, cx + x, y, r, r * .94, curl);
      }
      oval(c, cx, 38, 19, 5, '#15544f', .1);
      oval(c, cx, 36, 17, 3, '#59ccb0', .1);
    } else if (index === 2) {
      // A worn pair of copper ear defenders and a curved band.
      c.strokeStyle = '#392c35';
      c.lineWidth = 10;
      c.beginPath();
      if (front || back) {
        c.moveTo(cx - 60, 80);
        c.bezierCurveTo(cx - 62, -7, cx + 44, -5, cx + 58, 81);
      } else {
        c.moveTo(side ? 96 : 66, 81);
        c.quadraticCurveTo(side ? 79 : 48, 19, side ? 100 : 124, 14);
      }
      c.stroke();
      c.strokeStyle = '#a58367';
      c.lineWidth = 3;
      c.stroke();
      for (const x of front || back ? [42,166] : [side ? 95 : 65]) {
        oval(c,x,82,16,20,'#362635');
        oval(c,x-2,81,12,16,'#bd7330');
        oval(c,x-4,78,9,12,'#ffbd4f');
        oval(c,x-4,77,4,6,'#754733');
      }
    } else {
      const hat = c.createLinearGradient(0, 5, 0, 48);
      hat.addColorStop(0,'#ffb795');
      hat.addColorStop(.5,'#c44568');
      hat.addColorStop(1,'#561e40');
      c.fillStyle = hat;
      c.beginPath();
      c.moveTo(cx - 55, 47);
      c.bezierCurveTo(cx - 47, -12, cx + 39, -7, cx + 51, 42);
      c.quadraticCurveTo(cx, 29, cx - 55, 47);
      c.fill();
      c.strokeStyle = '#6d244f66';
      c.lineWidth = 2;
      for (const dx of [-32, -16, 0, 16, 32]) {
        c.beginPath();
        c.moveTo(cx + dx * .52, 10 + Math.abs(dx) * .19);
        c.quadraticCurveTo(cx + dx, 26, cx + dx, 39);
        c.stroke();
      }
      c.beginPath();
      c.moveTo(cx - 55, 48);
      c.quadraticCurveTo(cx, 30, cx + 51, 43);
      c.strokeStyle = '#5c2440';
      c.lineWidth = 15;
      c.stroke();
      c.strokeStyle = '#cb6980';
      c.lineWidth = 9;
      c.stroke();
      oval(c,cx-29,43,7,6,'#ffda83');
    }
  }
  function worker(sheet, view, index) {
    if (!index) return sheet;
    const variants = sheet.costumes ??= [];
    if (variants[index]) return variants[index];
    const canvas = document.createElement('canvas');
    canvas.width = view ? 208 : sheet.image.naturalWidth;
    canvas.height = view ? 224 : sheet.image.naturalHeight;
    const c = canvas.getContext('2d');
    if (view) c.drawImage(sheet.base, 416, 0, 208, 224, 0, 0, 208, 224);
    else c.drawImage(sheet.image, 0, 0);
    dye(c, index);
    if (!view) return (variants[index] = { image: canvas, anchors: sheet.anchors });
    accessory(c, view, index);
    const hit = document.createElement('canvas');
    hit.width = 208;
    hit.height = 224;
    const flash = hit.getContext('2d');
    flash.drawImage(canvas, 0, 0);
    flash.globalCompositeOperation = 'source-atop';
    flash.fillStyle = '#ffddb585';
    flash.fillRect(0, 0, 208, 224);
    return (variants[index] = { base: canvas, hit });
  }

  // Painted eye centres are different in every facing, including the mirror.
  const faces = {
    front: [[86,123,87,105,103],[86,124,89,105,104],[84,122,85,105,101]],
    frontDiagonal: [[109,143,77,131,93],[106,143,84,128,99],[108,145,82,131,96]],
    side: [[137,137,82,147,97],[139,139,86,148,102],[139,139,85,150,98]],
  };
  function expression(c, e, view, hero, t, reduced, y) {
    if (!faces[view] || !e.hp) return;
    const index = hero ? e.index : 2;
    const [left, right, cy, mx, my] = faces[view][index];
    const hurting = hero ? e.hit > .035 : t - e.pistolImpact?.at < .19 && t >= e.pistolImpact.at;
    const surprised = !hero && t >= e.discharge?.at && t - e.discharge.at < .24;
    const strain = hero && e.recoil > .07;
    const blink = !reduced && t > 0 && ((t + (e.phase || index * .81)) % 4.35 < .105);
    c.save();
    c.translate(0, y);
    const dark = index === 1;
    const skin = dark ? '#87462a' : index === 2 ? '#cfc9a9' : '#f9ba82';
    for (const x of left === right ? [left] : [left,right]) {
      const s = x === left ? 1 : -1;
      if (hurting || blink) {
        oval(c,x,cy,left === right ? 6 : 10,11,skin);
        c.lineWidth = 3.2;
        c.strokeStyle = '#462623';
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(x-s*6,cy+(hurting ? -4 : 1));
        c.quadraticCurveTo(x,cy-1,x+s*5,cy+1);
        if (hurting) c.lineTo(x-s*5,cy+5);
        c.stroke();
      } else {
        oval(c,x-2,cy-3,2.2,2.4,hero ? '#fff7d8' : '#ffe568');
        if (strain) oval(c,x,cy-10,8,2.4,'#542b1f',.29*s);
      }
    }
    if (hurting || surprised || strain) {
      oval(c,mx,my,5,hurting || surprised ? 5 : 2.7,'#5f261e');
      oval(c,mx,my+1.5,3,1.4, strain ? '#fff4cb' : '#ed9281');
    }
    c.restore();
  }

  // Shape the cloth, hair and metal once while the turnaround loads.
  function paint(c, count) {
    c.save();
    c.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < count; i++) {
      const x = i * 208;
      const sheen = c.createRadialGradient(x+75,32,6,x+95,72,145);
      sheen.addColorStop(0,'#fff3ac34');
      sheen.addColorStop(.45,'#ffeccd00');
      sheen.addColorStop(1,'#20113750');
      c.fillStyle = sheen;
      c.fillRect(x,0,208,224);
      const rim = c.createLinearGradient(x+26,0,x+183,0);
      rim.addColorStop(0,'#ffd57f77');
      rim.addColorStop(.24,'#ffcc8300');
      rim.addColorStop(.72,'#4b163700');
      rim.addColorStop(1,'#250c3877');
      c.fillStyle = rim;
      c.fillRect(x,0,208,224);
    }
    c.restore();
  }
  function helmet(c, view, heavy) {
    const profile = view === 'side' || view === 'rearDiagonal';
    const rear = view === 'back' || view === 'rearDiagonal';
    const diagonal = view === 'frontDiagonal';
    c.save();
    c.translate(heavy ? 624 : 0, 0);
    if (heavy) {
      // A broad reinforced crest and a pair of brass clips for the tank.
      const x = profile ? 102 : 104;
      oval(c,x,14,23,9,'#614329');
      oval(c,x,11,20,8,'#c68b44');
      oval(c,x,8,15,4,'#ffe2a1');
      for (const side of [-1,1]) {
        const bx = x + side * (profile ? 36 : 52);
        oval(c,bx,34,7,10,'#664436',.3*side);
        oval(c,bx,32,5,8,'#e5a756',.3*side);
      }
    } else if (!rear) {
      // Amber lamps set into the ram's red helmet.
      const xs = profile ? [143] : diagonal ? [103,148] : [81,128];
      for (const x of xs) {
        const y = profile ? 31 : 30;
        oval(c,x,y,12,13,'#75392b');
        oval(c,x,y-1,10,11,'#eda851');
        oval(c,x,y-2,8,9,'#fff4a5');
        oval(c,x-2,y-5,4,4,'#fffef0');
      }
    }
    c.restore();
  }
  return { worker, expression, paint, helmet };
})();
