'use strict';
const Workshop = (() => {
  const names = { attack:'Cadência',move:'Movimento',life:'Vida máxima',damage:'Dano',defense:'Defesa' };
  const arrow = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h17m-6-6 6 6-6 6"/></svg>';
  const check = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 12 5 5 11-11"/></svg>';
  function open(root, { demo, duo, home, map, audio, sound }) {
    const rehearsal = demo ? { gold:85, levels:{attack:3,move:1,life:3,damage:2,defense:1} } : null;
    const profile = () => rehearsal || Campaign.profile;
    const stage = document.createElement('div');
    stage.className = 'bench';
    stage.innerHTML =
      '<div class="bench-top"><i class="bench-mascot" aria-hidden="true"></i>'+
        '<div><strong>Oficina</strong><span class="bench-info"></span></div>'+
        '<div class="bench-gold"><i class="bench-coin" aria-hidden="true"></i><b></b></div>'+
      '</div><div class="bench-list"></div>'+
      '<div class="bench-foot">'+
        '<button type="button" class="bench-back" aria-label="Voltar à base">'+arrow+'Voltar</button>'+
        '<button type="button" class="bench-switch" aria-pressed="false">'+
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4v6h6M3 10a9 9 0 1 1 1 7"/></svg><span></span></button>'+
        '<button type="button" class="bench-map" aria-label="Mapa de fases"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m2 5 6-2.5L16 5l6-2v16l-6 2-8-2.5L2 21V5ZM8 3v15m8-13v16"/></svg>Mapa</button>'+
      '</div><div role="status" class="bench-status"></div>';
    root.replaceChildren(stage);
    const find = cls => stage.querySelector('.bench-'+cls);
    const toggle = find('switch'), wallet = find('gold'), list = find('list'), info = find('info');
    const status = find('status');
    let refund = false, busy = false;
    const rows = {};
    find('back').onclick=home;
    find('map').onclick=()=>map();
    for (const [key,u] of Object.entries(Balance.upgrades)) {
      const row=document.createElement('div');
      row.className='bench-row';
      row.dataset.stat=key;
      row.innerHTML='<i class="bench-icon" aria-hidden="true"></i>'+
        '<div><strong>'+names[key]+'</strong><div class="bench-progress"><span class="bench-bar" aria-hidden="true">'+
        '<i><b></b></i>'.repeat(u.cap)+'</span><small></small></div></div>'+
        '<div class="bench-gain"></div><button class="bench-price" type="button"></button>';
      row.firstElementChild.style.backgroundPosition=list.childElementCount*25+'% top';
      row.querySelector('button').onclick=()=>trade(key);
      list.append(row);
      rows[key]=row;
    }
    function paint(transaction=null) {
      const {gold,levels}=profile();
      stage.classList.toggle('refunding',refund);
      info.textContent= (demo?'Simulação':duo?'Dupla':'Solo')+' · '+
        (refund?'Devolver um nível':demo?'Ouro de teste':Campaign.persistent?'Melhorias permanentes':'Apenas nesta sessão');
      toggle.setAttribute('aria-pressed',String(refund));
      toggle.querySelector('span').textContent=refund?'Melhorar':'Reembolsar';
      toggle.disabled=!refund && !Object.values(levels).some(n=>n>0);
      wallet.setAttribute('aria-label',gold+' de ouro');
      if (!transaction) GameMotion.count(wallet.querySelector('b'),gold,gold);
      for (const [key,u] of Object.entries(Balance.upgrades)) {
        const row=rows[key], n=levels[key], btn=row.querySelector('button');
        const price=u.prices[refund?n-1:n];
        const stat=lv=>'+'+Balance.format(u.values[lv])+(key==='life'?'':'%');
        const next=n+(refund?-1:1);
        row.dataset.level=String(n);
        row.querySelector('small').textContent=n+'/'+u.cap;
        row.querySelectorAll('.bench-bar i').forEach((pip,j)=>pip.classList.toggle('filled',j<n));
        const gain=row.querySelector('.bench-gain');
        gain.innerHTML=price===undefined ? '<b>'+stat(n)+(key==='life'?' de vida':'')+'</b>' : stat(n)+arrow+'<b>'+stat(next)+'</b>';
        btn.classList.toggle('limit',price===undefined);
        btn.disabled=price===undefined || (!refund && gold<price);
        const terminal=refund?'Sem nível':'Máximo';
        btn.innerHTML=price===undefined ? (refund?'':check)+terminal :
          '<i class="bench-coin" aria-hidden="true"></i>'+(refund?'+':'')+price;
        const verb=refund?'Reembolsar':'Melhorar';
        btn.title=price===undefined?terminal:btn.disabled?'Faltam '+(price-gold)+' de ouro':verb+' '+names[key];
        btn.setAttribute('aria-label',price===undefined ? names[key]+' · '+terminal :
          verb+' '+names[key]+' de '+stat(n)+' para '+stat(next)+(refund?', receber ':', pagar ')+price+' de ouro');
      }
    }
    async function trade(key) {
      if (busy || !stage.isConnected) return;
      const row=rows[key],button=row.querySelector('button');
      if (button.disabled) return;
      const n=Number(row.dataset.level),delta=refund?-1:1;
      busy=true;
      try {
        audio();
        const change=demo ? Balance.changeLevel(rehearsal,key,delta,n) : await Campaign.changeLevel(key,delta,n);
        if (!stage.isConnected || document.body.dataset.state!=='garage') return;
        const focused=button.matches(':focus-visible');
        paint(change);
        if (!change) {
          status.textContent='Saldo atualizado. Confira o preço novamente.';
          return;
        }
        const message=names[key]+' · nível '+change.level+' · '+(refund?'+':'−')+change.price+' de ouro';
        status.textContent=message;
        if (button.disabled && focused) toggle.focus({preventScroll:true});
        GameMotion.receipt(row,wallet,change);
        sound(refund?810:590,refund?520:1000,.12,'sine',.034);
      } finally {
        busy=false;
      }
    }
    toggle.onclick=()=>{
      if(busy) return;
      refund=!refund;
      paint();
      status.textContent=refund?'Escolha um atributo para devolver um nível pelo valor indicado.':'Escolha o atributo que deseja melhorar.';
      GameMotion.pulse(toggle.querySelector('svg'),1.3);
    };
    paint();
    stage.tabIndex=-1;
    stage.focus({preventScroll:true});
    return () => {
      if (!busy && !demo && stage.isConnected) paint();
    };
  }
  return {open};
})();
