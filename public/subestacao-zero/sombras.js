'use strict';

const Ground = (() => {
  const ink = '#091f29';
  const soft = document.createElement('canvas');
  soft.width = soft.height = 64;
  const pen = soft.getContext('2d');
  const gradient = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, ink);
  gradient.addColorStop(.35, ink + 'bb');
  gradient.addColorStop(.72, ink + '36');
  gradient.addColorStop(1, ink + '00');
  pen.fillStyle = gradient;
  pen.fillRect(0, 0, 64, 64);

  function contact(c, x, y, rx, ry, density) {
    if (density <= 0) return;
    const a = c.globalAlpha;
    c.globalAlpha = a * density;
    c.drawImage(soft, x - rx, y - ry, 2 * rx, 2 * ry);
    c.globalAlpha = a;
  }

  // One small, soft silhouette per painted pose and facing, shared by the whole horde.
  const silhouettes = new WeakMap();
  function project(c, x, y, size, image, sx, sy, w, h, facing, lift = 0, strength = 1) {
    let masks = silhouettes.get(image);
    if (!masks) silhouettes.set(image, masks = new Map());
    const key = (sy * image.width + sx) * 2 + Number(facing < 0);
    let stamp = masks.get(key);
    if (!stamp) {
      stamp = document.createElement('canvas');
      stamp.width = 96;
      stamp.height = 38;
      const g = stamp.getContext('2d');
      // Cast the source from outside the canvas so only the soft projection is stored.
      g.shadowColor = ink;
      g.shadowBlur = 4;
      g.shadowOffsetX = 128;
      g.setTransform(.84 * facing, 0, -.33, -.28, 34 - 128, 8);
      g.drawImage(image, sx, sy, w, h, -32 * w / h, -64, 64 * w / h, 64);
      masks.set(key, stamp);
    }
    const u = size / 64;
    const alpha = c.globalAlpha;
    c.globalAlpha = alpha * .235 * strength / (1 + lift * .055);
    c.drawImage(stamp, x - 34 * u + lift * .33, y - 8 * u + lift * .28, 96 * u, 38 * u);
    c.globalAlpha = alpha;
  }

  // Baked into the room once, including the irregular bases of the machines.
  function fixture(c, image, sx, sy, cell, x, bottom, size) {
    contact(c, x + size * .04, bottom - size * .07, size * .58, size * .21, .63);
    c.save();
    const k = c.getTransform().a * size;
    c.shadowColor = '#061e28a6';
    c.shadowOffsetX = k * .095;
    c.shadowOffsetY = k * .10;
    c.shadowBlur = k * .105;
    c.drawImage(image, sx, sy, cell, cell, x - size / 2, bottom - size, size, size);
    c.restore();
  }

  return { contact, project, fixture };
})();
