'use strict';

const CastArt = (() => {
  const circle = Math.PI * 2;
  function oval(c, x, y, w, h, color, a = 0) {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, w, h, a, 0, circle);
    c.fill();
  }

  // Painted eye centres are different in every facing, including the mirror.
  const faces = {
    front: [[86,123,87,105,103],[86,124,89,105,104],[84,122,85,105,101]],
    frontDiagonal: [[109,143,77,131,93],[106,143,84,128,99],[108,145,82,131,96]],
    side: [[137,137,82,147,97],[139,139,86,148,102],[139,139,85,150,98]],
  };
  // The three painted worker variants share facial landmarks. The diagonal
  // eyes sit at different heights because the head is tilted.
  const crewFaces = {
    front: [87, 126, 84, 106, 101, 84],
    frontDiagonal: [109, 142, 79, 130, 89, 68],
    side: [142, 142, 83, 151, 96, 83],
  };
  function expression(c, e, view, hero, t, reduced, y, crew) {
    if (!faces[view] || !e.hp) return;
    const index = hero ? e.index : 2;
    const [left, right, leftY, mx, my, rightY = leftY] = crew ? crewFaces[view] : faces[view][index];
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
      const cy = x === left ? leftY : rightY;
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
    if ((hurting || surprised || strain) && !(crew && view === 'side')) {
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
  return { expression, paint };
})();
