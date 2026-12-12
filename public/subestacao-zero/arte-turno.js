'use strict';
const TurnArt = (() => {
  const tau = Math.PI*2;
  const sheet=new Image();
  sheet.src='turno-extra.webp';
  const dark=document.createElement('canvas');
  dark.width=640; dark.height=480;
  const fog=dark.getContext('2d');
  const colors=['#ffbd5f','#81eaff','#a0fc7d','#ffb465','#ff839c','#dec2ff'];
  function ring(c,x,y,r,color,w=1,amount=1) {
    c.beginPath();
    c.arc(x,y,r,-Math.PI/2,tau*amount-Math.PI/2);
    c.strokeStyle=color; c.lineWidth=w; c.stroke();
  }
  function line(c,a,b,color,width) {
    c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);
    c.strokeStyle=color;c.lineWidth=width;c.stroke();
  }
  function label(c,x,y,text,color,size) {
    c.textAlign='center'; c.font='900 '+size+'px system-ui';
    c.lineJoin='round';c.lineWidth=2.6;c.strokeStyle='#0d1f29';
    c.strokeText(text,x,y);c.fillStyle=color;c.fillText(text,x,y);
  }
  function blackout(c,view,players) {
    // Cover the overscan outside the playfield on tall and ultrawide screens.
    c.save();
    c.fillStyle='#061323ba';
    c.beginPath();
    c.rect(-4096,-4096,8192,8192);
    c.rect(-80,-56,640,480);
    c.fill('evenodd');
    c.restore();
    fog.clearRect(0,0,640,480);
    fog.save();
    fog.fillStyle='#061323ba';fog.fillRect(0,0,640,480);
    fog.globalCompositeOperation='destination-out';
    for (const p of players) {
      if (!p.hp) continue;
      const o=view.project(p.x,p.y);
      fog.save();fog.translate(o.x+80,o.y+56);
      fog.rotate(Math.atan2(p.headingY,p.headingX));
      const halo=fog.createRadialGradient(0,0,18,0,0,89);
      halo.addColorStop(0,'#fff');halo.addColorStop(1,'#fff0');
      fog.fillStyle=halo;fog.fillRect(-90,-90,180,180);
      const cone=fog.createRadialGradient(0,0,90,0,0,181);
      cone.addColorStop(0,'#fff');cone.addColorStop(1,'#fff0');
      fog.fillStyle=cone;fog.beginPath();fog.moveTo(0,0);
      fog.arc(0,0,182,-.48,.48);fog.fill();fog.restore();
    }
    fog.restore();c.drawImage(dark,-80,-56);
  }
  function floor(c,view,g,t,reduced) {
    if (!g.marks) return;
    c.save();
    for (const m of g.marks) {
      const q=view.project(m.x,m.y);
      c.beginPath();c.ellipse(q.x,q.y,6,3,m.angle,0,tau);
      c.fillStyle='#233b4030';c.fill();
      for (let i=0;i<3;i++) {
        const a=m.angle+i*2;
        const x=q.x+Math.cos(a)*7,y=q.y+Math.sin(a)*5;
        c.fillStyle='#19383e3b';c.fillRect(x,y,1.75,1.2);
      }
    }
    for (const f of g.fields) {
      const q=view.project(f.x,f.y), r=f.r*22, red=f.kind!=='fire';
      const tint=red?'#ff5034':'#ffc548';
      ring(c,q.x,q.y,r,tint,1.3);
      c.fillStyle=red?'#e7382248':'#ffa93144';c.fill();
      if (f.kind==='blast') {
        ring(c,q.x,q.y,r*(reduced?1:Math.min(1,f.life)),'#ffeec9',2);
        label(c,q.x,q.y+4,'!','#ffeba0',13);
      } else for(let i=0;i<6;i++){
        const a=tau*i/6;
        const x=q.x+Math.cos(a)*r*.7,y=q.y+Math.sin(a)*r*.69;
        StageArt.star(c,x,y,3+(reduced?0:Math.sin(t*7+i)),i%2?tint:'#fff4b6');
      }
    }
    if (g.relay) for (let i=0;i<2;i++) {
      const pad=g.relay.pads[i],o=view.project(pad.x,pad.y);
      const on=g.players.some(p=>p.hp && Math.hypot(p.x-pad.x,p.y-pad.y)<1.35);
      ring(c,o.x,o.y,29.7,on?'#88ffb2':'#37c8ff',3);
      c.fillStyle=on?'#1d925b80':'#004b8385';c.fill();
      ring(c,o.x,o.y,26,'#dfffff',1);
      ring(c,o.x,o.y,30,'#fff',4,g.relay.progress);
      if(!on) label(c,o.x,o.y+4,'⚡','#b6fbff',15);
    }
    if(g.paired>0 && g.players.every(p=>p.hp)){
      const [a,b]=g.players.map(p=>view.project(p.x,p.y));
      line(c,a,b,'#c2fff1a0',1.6);
    }
    for (const p of g.players) {
      if (!p.hp) continue;
      const o=view.project(p.x,p.y);
      if(p.glacial && p.glacierTime>2.4){
        ring(c,o.x,o.y,Passives.auraRadius[p.traits.aura]*22,'#b9ffff',2);
      }
      if (p.tesla) for(let i=0;i<p.gears.length;i++){
        const a=p.gears[i],b=p.gears.length===1?p:p.gears[(i+1)%p.gears.length];
        const x=view.project(a.x,a.y),y=view.project(b.x,b.y);
        c.beginPath();
        c.moveTo(x.x,x.y-9);
        for(let j=1;j<=8;j++) c.lineTo(x.x+(y.x-x.x)*j/8,x.y-9+(y.y-x.y)*j/8+
          (j===8?0:2*Math.sin(j*15+(reduced?0:t*28))));
        c.lineWidth=3.2;c.strokeStyle='#735be578';c.stroke();
        c.lineWidth=1.1;c.strokeStyle='#d1fdff';c.stroke();
      }
    }
    c.restore();
  }
  function badge(c,view,e,t,reduced) {
    const o=view.project(e.x,e.y);
    c.save();
    if (e.frozen>0 || e.crystal>0) {
      c.beginPath();
      for(let i=0;i<6;i++) c.lineTo(o.x+Math.cos(i*tau/6)*15,o.y-14+Math.sin(i*tau/6)*20);
      c.closePath();c.fillStyle='#84dbff49';c.fill();
      c.strokeStyle='#c2f8ff';c.lineWidth=1.2;c.stroke();
    }
    if (e.elite!==undefined) {
      const i=e.elite+6,color=Expedition.elites[e.elite][2];
      const y=o.y-(e.heavy?40:32);
      ring(c,o.x,o.y,10,color,1.4);
      if(e.elite===5)ring(c,o.x,o.y,61.6,'#ffd44e88',1.5);
      if(e.elite===1)StageArt.light(c,'hot',o.x,o.y-20,13,23,.52);
      if(e.elite===3 && e.hp<e.maxHp)StageArt.star(c,o.x+8,y+6,4,color);
      c.beginPath();c.arc(o.x,y,8.2,0,tau);c.fillStyle='#12202b';c.fill();
      ring(c,o.x,y,8,color,1.3,e.hp/e.maxHp);
      if(sheet.naturalWidth)c.drawImage(sheet,(i%4)*208,Math.floor(i/4)*208,208,208,o.x-7,y-7,14,14);
    } else if (e.rally) StageArt.star(c,o.x+7,o.y-19,2.8,'#ffe371');
    c.restore();
  }
  const uniforms=new WeakMap();
  function uniform(source, role, index, view) {
    if (!role) return source;
    let variants=uniforms.get(source);
    if (!variants) { variants=[];uniforms.set(source,variants); }
    const key=role*2+index;
    if (variants[key]) return variants[key];
    const canvas=document.createElement('canvas');
    canvas.width=source.width;canvas.height=source.height;
    const pen=canvas.getContext('2d');
    pen.drawImage(source,0,0);
    pen.translate(index*208,0);
    pen.globalCompositeOperation='source-atop';
    const fabric=['','#296bf3','#3cdbac','#0a9984','#f7f8ff','#a039ac'][role];
    const cap=pen.createLinearGradient(0,0,0,78);
    cap.addColorStop(0,'#fff9ed');
    cap.addColorStop(.28,fabric);
    cap.addColorStop(.76,fabric);
    cap.addColorStop(1,fabric+'00');
    pen.globalAlpha=.8;
    pen.fillStyle=cap;
    pen.fillRect(0,0,208,78);
    pen.globalAlpha=.42;
    pen.fillStyle=role===4?'#d93e53':fabric;
    pen.fillRect(0,137,208,39);
    const back=view==='back'||view==='rearDiagonal';
    const x=view==='side'?134:view==='frontDiagonal'?127:103;
    pen.globalAlpha=1;
    pen.beginPath();pen.arc(x,39,14,0,tau);
    pen.fillStyle='#192e3d';pen.fill();
    pen.lineWidth=2;pen.strokeStyle='#ffe1a2';pen.stroke();
    if(back){
      pen.fillStyle=colors[role];pen.fillRect(x-8,35,16,7);
    } else label(pen,x,45,['','ϟ','✦','⚙','♥','◆'][role],colors[role],18);
    variants[key]=canvas;
    return canvas;
  }
  function front(c,view,g,t,reduced) {
    if (!g.textFx) return;
    c.save();
    if(g.event==='apagao') blackout(c,view,g.players);
    for(const p of g.players){
      const q=view.project(p.x,p.y);
      if(!p.hp) {
        ring(c,q.x,q.y-8,19,'#7cdcff',1.25);
        ring(c,q.x,q.y-8,19,'#a0ffae',3.5,p.rescue);
        continue;
      }
      if (p.role) {
        const color=colors[p.role];
        ring(c,q.x,q.y,12,color,1.3);
        StageArt.star(c,q.x+10,q.y+5,2.7,color);
      }
      if (p.fever>0) StageArt.light(c,'gold',q.x,q.y,21,10,.8);
    }
    for(const n of g.textFx){
      const q=view.project(n.x,n.y);
      const u=1-n.life/.62;
      c.globalAlpha=Math.min(1,n.life*5);
      label(c,q.x,q.y-30-(reduced?5:15*(1-(1-u)**3)),n.label,n.color,n.large?11:8);
    }
    c.globalAlpha=1;
    if(g.levelFlash>0 && !g.boss && !g.mini) {
      const p=g.players.find(p=>p.hp);
      if(p){
        const q=view.project(p.x,p.y);
        label(c,q.x,q.y+23,'NÍVEL '+g.level,'#fff39b',9);
      }
    }
    c.restore();
  }
  return {floor,badge,front,uniform};
})();
