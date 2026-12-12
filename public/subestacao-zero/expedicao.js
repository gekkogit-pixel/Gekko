'use strict';
const Expedition = (() => {
  const roles = [
    ['Operário', 'Inicia cada onda com 1,8 s de proteção.', 'Disponível desde o início', () => true],
    ['Eletricista', '+20% de dano elétrico, inclusive nos saltos.', 'Elimine 10 Lebres', k => k.runner >= 10],
    ['Química', '+20% no raio da espuma e das explosões elementais.', 'Elimine 12 pesados', k => k.heavy >= 12],
    ['Mecânica', '+20% de dano de Órbita e Cometa.', 'Derrote um minichefe', k => has(k, 'mini-')],
    ['Paramédica', 'Cura 0,5 a mais e reanima aliados em 1 s.', 'Vença um guardião', k => has(k, 'boss-')],
    ['Sucateiro', 'Coleta a 1 casa extra e recebe +1 a cada 5 moedas.', 'Capture um raro', k => has(k, 'rare-')],
  ];
  const has = (k, key) => Object.keys(k).some(id => id.startsWith(key) && k[id] > 0);
  const relics = [
    ['Motor superaquecido', 'Cadência +35% · Movimento −15%'],
    ['Coração de vidro', 'Dano +50% · Vida máxima −2'],
    ['Bolso dimensional', 'Escolha uma terceira passiva após a onda 7.'],
    ['Contrato da fortuna', 'Ouro em dobro · Horda com 25% mais vida. O efeito vale para a equipe.'],
  ];
  const elites = [
    ['Cristalizado', 'O cristal absorve os primeiros 4 pontos de dano.', '#88e7ff'],
    ['Incandescente', 'Deixa brasas no chão. Desvie do rastro laranja.', '#ff944a'],
    ['Instável', 'Afaste-se do círculo vermelho antes da explosão.', '#ff5363'],
    ['Regenerador', 'Recupera vida depois de 1,5 s sem sofrer dano.', '#aaff76'],
    ['Fantasma', 'Fica translúcido por instantes. Siga a sombra violeta.', '#dbafff'],
    ['Líder', 'Acelera os aliados próximos em 22%. Derrube-o primeiro.', '#ffda60'],
  ];
  const combos = [
    ['Inferno', 'Fogo + Reação em cadeia', 'As detonações deixam fogo no chão por 2,4 s.', 'fire', 'reacao'],
    ['Buraco Negro Glacial', 'Gelo + Aura gravitacional', 'A aura atrai o grupo e congela inimigos comuns em pulsos.', 'ice', 'aura'],
    ['Campo Tesla', 'Choque + Órbita', 'Arcos entre as engrenagens atingem os infectados que cruzam o campo.', 'shock', 'orbit'],
    ['Pelotão Fantasma', 'Pistola + Clone holográfico', 'Cada eco ricocheteia uma vez em outro inimigo próximo.', 'pistol', 'clone'],
    ['Pacto de Sangue', 'Vampirismo + Escudo energético', 'A cura excedente reduz a recarga do escudo em até 5 s.', 'vampiro', 'escudo'],
    ['Febre do Ouro', 'Magnetismo + Sorte', 'Recolher ouro acelera o movimento em 22% por 3 s.', 'ima', 'sorte'],
  ];
  const events = {
    apagao: ['Apagão','Lanternas acesas. Oriente-se pela luz.'],
    invasao: ['Invasão','Os quatro portões se abrem juntos.'],
    ouro: ['Chuva de ouro','Mais moedas por abate.'],
    carga: ['Sobrecarga','Órbita e Cometa 40% mais rápidos.'],
    alerta: ['Alerta vermelho','Uma patrulha de elite entrou na arena.'],
  };
  const d = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  function init(g, selected, numbers) {
    Object.assign(g, { numbers, fields:[], textFx:[], marks:[], event:null, level:1,
      xp:0, xpGoal:g.players.length > 1 ? 40 : 22, levelFlash:0, hitStop:0,
      active:[], found:[], shopAt: Math.random() < .68 ? (Math.random() < .5 ? 2 : 7) : 0,
      endless:false, elapsed:0, paired:0, spent:0, relay:null });
    for (const p of g.players) {
      p.role = selected[p.index] || 0;
      p.stats = { kills:0, damage:0, heal:0, assists:0, saves:0, critical:0, coins:0 };
      p.relic = -1;
      p.fever = p.rescue = 0;
      if (p.role === 5) p.kit.pickupRange += 1;
    }
  }
  function equip(p, id) {
    if (p.relic !== -1 || !relics[id]) return;
    p.relic = id;
    if (id === 1) {
      p.maxHp = Math.max(1, p.maxHp - 2);
      p.hp = Math.min(p.hp, p.maxHp);
    }
  }
  function hasPart(p, part) {
    return p.weapon.kind === part || (part === 'shock' && p.weapon.kind === 'chain') ||
      (part === 'orbit' && p.gears.length > 0) || !!p.traits[part];
  }
  function combine(g) {
    g.active = [];
    for (let i=0; i<combos.length; i++) {
      const [, , , a, b] = combos[i];
      if (g.players.some(p=>hasPart(p,a)) && g.players.some(p=>hasPart(p,b))) g.active.push(i);
    }
    for (const p of g.players) {
      p.pact = g.active.includes(4);
      p.ricochet = g.active.includes(3);
      p.tesla = g.active.includes(2) && p.gears.length > 0;
      p.glacial = g.active.includes(1) && !!p.traits.aura;
      p.glacierTime = .8;
      p.teslaTime = .1;
    }
    return g.active.filter(i=>!g.found.includes(i));
  }
  function newWave(g, forced) {
    const n = Math.max(0, g.wave - 10);
    g.rank = n;
    g.elapsed = 0;
    g.relay = null;
    g.fields.length = g.textFx.length = 0;
    g.boss = g.mini = null;
    g.contract = g.players.some(p=>p.relic === 3);
    const pool = Object.keys(events).filter(id=>id !== g.event);
    g.event = !g.duel && g.wave >= 3 && ![6,10].includes(g.wave) &&
      (n || Math.random() < .56) ? pool[Math.floor(Math.random()*pool.length)] : null;
    if (g.training && Object.hasOwn(events,forced)) g.event = forced;
    g.eliteBag = [0,1,2,3,4,5];
    g.eliteLeft = g.event === 'alerta' ? 6 + Math.min(6,n) : g.wave < 3 ? 0 :
      (g.wave === 3 ? 1 : 2 + Math.floor(g.wave/4) + Math.min(12,n));
    for (const p of g.players) {
      p.rescue = 0;
      p.fever = 0;
      p.haste = g.event === 'carga' ? 1.4 : 1;
    }
    return combine(g);
  }
  function spawn(g, e, slot) {
    const n = g.rank;
    e.hp = Math.ceil(e.hp * (g.contract ? 1.25 : 1) * (1 + .11*n));
    e.speed *= 1 + Math.min(.48,n*.027);
    if (e.kind === 'ram' || !g.eliteLeft ||
      (g.event !== 'alerta' && (slot > 1 || (slot && g.spawnGroup % 2 === 0)))) return;
    if (!g.eliteBag.length) g.eliteBag.push(0,1,2,3,4,5);
    const index = Math.floor(Math.random()*g.eliteBag.length);
    e.elite = g.eliteBag.splice(index,1)[0];
    e.hp = e.maxHp = Math.round(e.hp * 1.4 + 2);
    e.crystal = e.elite === 0 ? 4 : 0;
    e.trailIn = .15;
    e.lastHit = 0;
    g.eliteLeft--;
  }
  function floating(g, p, label, color, large = false) {
    if (g.textFx.length >= 36) g.textFx.shift();
    g.textFx.push({x:p.x,y:p.y,label,color,large,life:.62});
  }
  function beforeHit(g,e,p,damage,electric,effect) {
    if (e === g.boss && g.relay) return 0;
    const boosted = p.role === 1 && electric || p.role === 3 && ['orbit','comet'].includes(effect);
    damage *= (boosted ? 1.2 : 1) * (p.relic === 1 ? 1.5 : 1);
    const direct = !effect || ['fire','ice','max-fire','max-ice'].includes(effect);
    e.critical = direct && Math.random() < .055 + (g.level - 1)*.005;
    if (e.critical) damage *= 1.65;
    if (e.crystal > 0) {
      const spent = Math.min(e.crystal, damage);
      e.crystal -= spent;
      damage -= spent;
      if (!e.crystal) floating(g,e,'CRISTAL','#b1edff');
    }
    return damage;
  }
  function afterHit(g,e,p,damage) {
    p.stats.damage += damage;
    e.attackers = (e.attackers || 0) | (1 << p.index);
    e.lastHit = g.elapsed;
    if (e.critical) {
      p.stats.critical++;
      if (e.hp === 0 || p.weapon.ultimate) g.hitStop = .033;
    }
    if (g.numbers && (e.critical || damage >= 1))
      floating(g,e,(e.critical ? '✦ ' : '') + Balance.format(damage),e.critical ? '#ffe36b' : '#fff',e.critical);
  }
  function field(g,kind,at,r,life,owner) {
    if (g.fields.length >= 56) g.fields.shift();
    g.fields.push({kind,x:at.x,y:at.y,r,life,owner,next:.03});
  }
  function death(g,e) {
    const p = e.defeatedBy;
    if (p) {
      p.stats.kills++;
      for (const other of g.players)
        if (other !== p && (e.attackers & (1 << other.index))) other.stats.assists++;
    }
    if (e.elite === 2) field(g,'blast',e,1.85,1.05);
    if (e.elite !== undefined) g.drops.push({ kind:'gold',x:e.x,y:e.y,value:3+g.sector,life:13 });
    if (g.event === 'ouro' && Math.random() < .55) g.drops.push({kind:'gold',x:e.x+.15,y:e.y,value:1,life:12});
    g.xp += e.elite !== undefined ? 3 : 1;
    if (g.xp >= g.xpGoal && g.level < 10) {
      g.level++;
      g.xp -= g.xpGoal;
      g.xpGoal += 3*g.players.length;
      g.levelFlash = 1.1;
    }
    if (g.marks.length === 56) g.marks.shift();
    g.marks.push({x:e.x,y:e.y,angle:e.phase || g.kills});
  }
  function revive(g,dt,heal) {
    if (g.players.length < 2) return;
    const [a,b] = g.players;
    const distance = d(a,b);
    if (a.hp && b.hp && distance < 2.8) g.paired = 2;
    else g.paired = Math.max(0,g.paired-dt);
    const down = !a.hp ? a : !b.hp ? b : null;
    if (!down || (!a.hp && !b.hp)) return;
    const partner = down === a ? b : a;
    down.rescue = distance > 1.55 ? 0 : down.rescue + dt / (partner.role === 4 ? 1 : 1.8);
    if (down.rescue >= 1) {
      heal(down, partner.role === 4 ? 3 : 2);
      partner.stats.saves++;
      down.safe = 2;
      down.rescue = 0;
      floating(g,down,'SOS +','#a1ffbf',true);
    }
  }
  function relay(g,dt) {
    if (!g.relay) return;
    const [a,b] = g.players;
    const [x,y] = g.relay.pads;
    const ready = a.hp && b.hp && ((d(a,x)<1.35 && d(b,y)<1.35) || (d(a,y)<1.35 && d(b,x)<1.35));
    g.relay.progress = ready ? g.relay.progress + dt / .7 : 0;
    if (g.relay.progress >= 1) {
      g.relay = null;
      for (const p of g.players) { p.safe = 1.4; floating(g,p,'LIGADO','#9bffcc',true); }
    }
  }
  function step(g,dt,hit,hurt,heal) {
    g.elapsed += dt;
    g.levelFlash = Math.max(0,g.levelFlash - dt);
    revive(g,dt,heal);
    relay(g,dt);
    for (let i=g.textFx.length-1;i>=0;i--)
      if ((g.textFx[i].life -= dt) <= 0) g.textFx.splice(i,1);
    for (const e of g.enemies) {
      e.rally = false;
      if (e.frozen > 0) e.frozen -= dt;
      if (e.hp <= 0) continue;
      if (e.elite === 1 && (e.trailIn-=dt) <= 0) {
        e.trailIn=.5;
        field(g,'embers',e,.65,1.85);
      }
      if (e.elite === 3 && g.elapsed-e.lastHit > 1.5) e.hp = Math.min(e.maxHp,e.hp+dt*1.4);
    }
    for (const e of g.enemies) if (e.elite===5 && e.hp>0)
      for (const other of g.enemies) if (other!==e && d(e,other)<2.8) other.rally=true;
    for (const p of g.players) {
      if (!p.hp) continue;
      p.fever = Math.max(0,p.fever-dt);
      if (p.glacial && (p.glacierTime-=dt)<=0) {
        p.glacierTime = 3.1;
        for (const e of g.enemies) {
          if (e.hp<=0 || e.sector || !['worker','runner','heavy'].includes(e.kind)) continue;
          const radius = d(e,p);
          if (radius <= Passives.auraRadius[p.traits.aura]+.35) {
            e.frozen = .72;
            const pull = Math.max(0,radius-1.5)*.52/(radius || 1);
            e.x += (p.x-e.x)*pull;
            e.y += (p.y-e.y)*pull;
          }
        }
      }
      if (p.tesla && (p.teslaTime-=dt)<=0) {
        p.teslaTime=.55;
        let left=4;
        for (const e of g.enemies) {
          if (e.hp<=0 || d(p,e) > (p.gearBoost ? 2.38 : 1.6)) continue;
          hit(e,p,1.35,true,p,0,'pulse');
          if (!--left) break;
        }
      }
    }
    for (let i=g.fields.length-1;i>=0;i--) {
      const f=g.fields[i];
      f.life-=dt;
      if (f.kind === 'fire') {
        if ((f.next-=dt)<=0) {
          f.next=.48;
          for (const e of g.enemies) if (e.hp>0 && d(f,e)<=f.r && !(e.fireTick>g.elapsed)) {
            e.fireTick=g.elapsed+.44;
            hit(e,f,1,false,f.owner,0,'burn');
          }
        }
      } else if (f.kind==='blast' ? f.life<=0 : f.life<1.53) {
        for (const p of g.players) if (p.hp && d(p,f)<f.r) hurt(p,f.kind==='blast'?2:1);
      }
      if (f.life<=0) g.fields.splice(i,1);
    }
  }
  return { roles,relics,elites,combos,events,init,equip,combine,newWave,spawn,field,
    beforeHit,afterHit,death,step,floating };
})();
