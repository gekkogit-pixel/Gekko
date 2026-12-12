'use strict';
const GameMotion = (() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const enabled = () => !!window.Motion?.animate && !reduced.matches && !document.hidden;
  const layer = document.createElement('div');
  layer.id = 'motion-layer';
  layer.setAttribute('aria-hidden', 'true');
  document.body.append(layer);
  const byId = (id) => document.getElementById(id);
  const counters = new Map();
  const ephemeral = new Set();
  let batch = 0, lastLoot = -Infinity;

  function point(node) {
    if (!node) return null;
    if (!node.getBoundingClientRect) return node;
    const r = node.getBoundingClientRect();
    return r.width && r.height ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
  }
  function tidy() {
    for (const anim of ephemeral) anim.cancel();
    ephemeral.clear();
    layer.replaceChildren();
    for (const [node, item] of counters) {
      item.anim.stop();
      node.textContent = item.target;
    }
    counters.clear();
  }
  reduced.addEventListener('change', tidy);
  window.addEventListener('resize', tidy);
  document.addEventListener('visibilitychange', tidy);
  function play(node, frames, options) {
    if (!node || !enabled()) return;
    const control = Motion.animate(node, frames, options);
    if (node.parentNode === layer) {
      ephemeral.add(control);
      control.then(() => {
        ephemeral.delete(control);
        node.remove();
      });
    }
    return control;
  }
  function pulse(node, size = 1.17, delay = 0) {
    play(node, { scale: [size, 1] },
      { type:'spring',visualDuration:.22,bounce:.2,delay });
  }
  function count(node, from, target, delay=0) {
    const prior = counters.get(node);
    if (prior) {
      prior.anim.stop();
      counters.delete(node);
      from = Number(node.textContent);
    }
    if (!enabled() || from===target) {
      node.textContent=target;
      return;
    }
    node.textContent=from;
    const anim=Motion.animate(from,target,{
      duration:.36, ease:'easeOut', delay,
      onUpdate:v=>{
        const n=String(Math.round(v));
        if (node.textContent!==n) node.textContent=n;
      },
      onComplete:()=>{
        node.textContent=target;
        counters.delete(node);
      }
    });
    counters.set(node,{anim,target});
  }
  function sprite(cls, at, text='') {
    const node=document.createElement('span');
    node.className='motion-fx '+cls;
    node.style.left=at.x+'px';
    node.style.top=at.y+'px';
    node.textContent=text;
    layer.append(node);
    return node;
  }
  function label(anchor, text, cls='', delay=0, dx=0, dy=-16) {
    if (!enabled()) return;
    const p=point(anchor);
    if (!p) return;
    const node=sprite('motion-label '+cls,{
      x:Math.max(33,Math.min(innerWidth-33,p.x+dx)),
      y:Math.max(42,p.y+dy)
    },text);
    play(node,{
      transform:['translateY(4px) scale(.7)','translateY(-4px) scale(1.12)',
        'translateY(-9px) scale(1)','translateY(-19px) scale(1)','translateY(-28px) scale(.94)'],
      opacity:[0,1,1,1,0]
    },{duration:.81,delay,times:[0,.16,.32,.73,1],ease:'easeOut'});
  }
  function travel(node, a, b, bend, lift, delay, duration) {
    const dx=b.x-a.x,dy=b.y-a.y;
    const frames=[];
    for (let i=0;i<=12;i++){
      const t=i/12, arc=4*t*(1-t);
      frames.push('translate3d('+(dx*t+bend*arc)+'px,'+(dy*t-lift*arc)+'px,0) scale('+(.64+.54*arc)+')');
    }
    play(node,{transform:frames,opacity:[0,1,1,1,1,1,1,1,1,1,1,1,0]},
      {duration,delay,ease:'linear'});
  }
  function coins(source, target, n=4, compact=false) {
    if (!enabled()) return;
    const a=point(source),b=point(target);
    if (!a || !b) return;
    const height=Math.min(70,Math.max(12,Math.min(a.y,b.y)-16));
    for(let i=0;i<n;i++){
      const node=sprite('motion-coin'+(compact?' pocket':''),a);
      node.append(document.createElement('i'));
      travel(node,a,b,(compact?0:15)+(i-(n-1)/2)*(compact?9:13),
        height*(.43+(i%3)*.24),i*.047,compact?.31:.39);
    }
  }
  function sparkle(anchor,delay=0) {
    if (!enabled()) return;
    const p=point(anchor);
    if (!p) return;
    for (let i=0;i<5;i++) {
      const angle=i*1.257-.45;
      const x=Math.cos(angle)*34,y=Math.sin(angle)*31;
      const star=sprite('motion-star',p);
      play(star,{transform:['translate(0px,0px) scale(.15)',
        'translate('+x*.63+'px,'+y*.63+'px) scale(1)',
        'translate('+x+'px,'+y+'px) scale(.2)'],opacity:[0,1,0]},
        {duration:.44,delay:delay+i*.014,ease:'easeOut'});
    }
  }
  function receipt(row, wallet, change) {
    const back=change.delta<0;
    const icon=row.querySelector('.bench-icon'),amount=wallet.querySelector('b');
    const money=wallet.querySelector('i');
    const pip=row.querySelectorAll('.bench-bar i')[change.level-Number(!back)];
    const price=row.querySelector('button');
    const sign=back?'+':'−';
    coins(back?icon:money,back?money:icon,change.price>=90?5:4);
    count(amount,change.before,change.gold,back?.21:0);
    label(money,sign+change.price,'money',back?.26:0,-39,10);
    pulse(price,.87);
    pulse(icon,back?.8:1.3,back?0:.31);
    pulse(money,1.26,back?.36:0);
    if (back && enabled()){
      const bar=document.createElement('b');
      bar.className='emptying';
      pip.append(bar);
      play(bar,{transform:['scaleX(1)','scaleX(0)']},{duration:.22,ease:'easeIn'}).then(()=>bar.remove());
    }else if(!back){
      play(pip.firstElementChild,{transform:['scaleX(0)','scaleX(1)']},{delay:.23,duration:.21,ease:'easeOut'});
    }
    sparkle(back?money:icon,.33);
    label(icon,back?'−1':'+1',back?'return':'gain',back?0:.29,6,-15);
  }
  function rise(nodes) {
    if (!enabled() || !nodes.length) return;
    const group=Array.from(nodes).slice(0,12);
    Motion.animate(group,{opacity:[.42,1],y:[6,0]},{
      duration:.19,ease:[.18,.7,.2,1],delay:Motion.stagger(Math.min(.035,.115/group.length))
    });
  }
  function enter(current, previous){
    batch++;
    tidy();
    if (current==='home' && previous!=='home') rise(document.querySelectorAll('#home .base-links button'));
  }
  function dialog(state) {
    const id=++batch;
    queueMicrotask(()=>{
      if (id!==batch || !enabled()) return;
      const list=byId('modalBtns');
      if (state==='garage') rise(document.querySelectorAll('.bench-row'));
      else if(state==='combos') rise(document.querySelectorAll('.recipes>div'));
      else if(state==='inventory' && list.querySelector('.gear-card.equipped')) pulse(list.querySelector('.equipped .emblem'),1.13);
      else if(state==='crew') pulse(list.querySelector('[aria-pressed=true] .atlas'),1.14);
      else if(state==='specimen') pulse(byId('specimenArt'),.82);
      else if(state==='sector') pulse(document.querySelector('#modalTitle .sector-icon'),.8);
      else rise(list.children);
      if(state==='upgrade') {
        pulse(list.querySelector('.ultimate-card .upgrade-art'),.76,.11);
        pulse(Array.from(document.querySelectorAll('.mastery .filled')).at(-1),.6,.09);
      }
    });
  }
  function select(node) {
    if (!node) return;
    pulse(node,.85);
    sparkle(node);
  }
  function tab(group, update) {
    const active=()=>document.querySelector(group+' [aria-pressed="true"]');
    const start=enabled() && point(active());
    update();
    if (!start) return;
    const end=point(active());
    if (!end) return;
    const mark=sprite('motion-tab',start);
    play(mark,{transform:['translate(0px,0px) scaleX(.45)',
      'translate('+(end.x-start.x)+'px,'+(end.y-start.y)+'px) scaleX(1)'],
      opacity:[.55,1,0]},{duration:.32,ease:[.18,.75,.26,1]});
    pulse(active(),.94);
  }
  function garment(icon,start,player,duo,wearing){
    const canvas=document.querySelector('.fitting canvas');
    if (!enabled() || !canvas || !start) return;
    const r=canvas.getBoundingClientRect();
    const dest={x:r.left+r.width*(duo?(player+.5)/2:.5),y:r.top+r.height*.52};
    const chip=sprite('motion-prize',wearing?start:dest);
    chip.append(icon);
    travel(chip,wearing?start:dest,wearing?dest:start,15,28,0,.3);
    pulse(canvas,wearing?1.08:.94,.25);
    if (wearing) sparkle(dest,.25);
  }
  function card(btn, text, action) {
    const art=btn.querySelector('.upgrade-art, .atlas');
    const start=enabled() && point(art||btn);
    const source=art?.cloneNode(true);
    action();
    if (!start || !enabled()) return;
    const target=byId('xpRail').hidden ? byId('modalTitle') : byId('xpRail').lastElementChild;
    const to=point(target);
    if (source && to){
      const copy=sprite('motion-prize',start);
      copy.append(source);
      travel(copy,start,to,9,27,0,.32);
      pulse(target,1.07,.27);
    }
    label(start,text,'gain',0,0,-6);
  }
  function forge(result) {
    const title=byId('modalTitle');
    const dest=point(result);
    if (!enabled() || !dest) return;
    const top=point(title);
    for(let i=-1;i<=1;i++) {
      const start={x:dest.x+i*48,y:top?.y||dest.y-40};
      const chip=sprite('motion-prize',start);
      chip.append(result.cloneNode());
      travel(chip,start,dest,0,14,.045*(i+1),.28);
    }
    sparkle(result,.3);
    pulse(result,1.4,.34);
    label(result,'+1','gain',.31,12);
  }
  function pickup(drop,value) {
    if (!enabled()) return;
    const now=performance.now();
    if(now-lastLoot<100) return;
    lastLoot=now;
    const gold=byId('goldHud');
    coins(Arena.screenPoint(drop),gold,value>3?2:1,true);
    pulse(gold,1.1,.23);
  }
  return {enter,dialog,count,pulse,select,label,coins,receipt,card,forge,pickup,point,tab,garment};
})();
