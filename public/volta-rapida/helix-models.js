// Orthographic scenery: rotate only the floor plan. World height always
// projects straight up the screen, even when the counter faces away from us.
function helixModel(item){
  const faces=[],lines=[],w=item.w;
  const a=item.angle??0,cs=Math.cos(a),sn=Math.sin(a);
  function vertex([x,y,z]){return {x:x*cs-y*sn,y:x*sn+y*cs,z};}
  function face(points,color,texture,uv){
    faces.push({v:points.map(vertex),color,texture,uv});
  }
  function wallSkin(x,y,z,b,d,h,front,rear,side){
    const plane=(l,r,tex,u0=0,u1=1)=>{
      const pts=[[...l,z],[...r,z],[...r,z+h],[...l,z+h]];
      face(pts,'#62777d',tex,[[u0,1],[u1,1],[u1,0],[u0,0]]);
    };
    const left=x-b/2,right=x+b/2,far=y-d/2,near=y+d/2;
    plane([left,near],[right,near],front);plane([right,far],[left,far],rear);
    plane([right,near],[right,far],side,.32,.95);plane([left,far],[left,near],side,.03,.63);
  }
  function line(points,color,width=1){lines.push({v:points.map(vertex),color,width});}
  function rim(points,color,width){line([...points,points[0]],color,width);}
  function prism(base,h,z,roof,front,side){
    const lower=base.map(([x,y])=>[x,y,z]),upper=base.map(([x,y])=>[x,y,z+h]);
    for(let i=0;i<base.length;i++){
      const j=(i+1)%base.length;
      face([lower[i],lower[j],upper[j],upper[i]],i===2?front:side);
      line([lower[i],upper[i]],'#253942',.9);
    }
    face(upper,roof);rim(upper,'#293b45',1.15);
  }
  function box(x,y,z,b,d,h,roof,front,side=front){
    prism([[x-b/2,y-d/2],[x+b/2,y-d/2],[x+b/2,y+d/2],[x-b/2,y+d/2]],h,z,roof,front,side);
  }
  function band(x,y,z,b,h,color){face([[x-b/2,y,z],[x+b/2,y,z],[x+b/2,y,z+h],[x-b/2,y,z+h]],color);}
  function pole(x,y,z,h,rad=1.2){
    box(x,y,z,rad*2,rad*2,h,'#b5c4bf','#b7b5a3','#617782');
  }
  function ellipseRing(x,y,z,rx,ry,n=36){
    return Array.from({length:n},(_,i)=>[x+rx*Math.cos(2*Math.PI*i/n),y+ry*Math.sin(2*Math.PI*i/n),z]);
  }
  function tire(x,y,z,rx){
    const pts=ellipseRing(x,y,z,rx,rx*.8,16);
    prism(pts.map(v=>v.slice(0,2)),3,z,'#47505a','#273744','#2c3640');
    face(ellipseRing(x,y,z+3.1,rx*.38,rx*.31,14),'#859398');
  }
  const type=item.name;
  if(type==='tents'){
    const b=w*.313,d=b*.95;
    for(let i=-1;i<=1;i++){
      const x=i*b*1.01,post=b*.56;
      for(const sx of [-1,1])for(const sy of [-1,1])pole(x+sx*b*.45,sy*d*.45,0,post,.7);
      box(x,-d*.08,1,b*.74,d*.39,post*.41,'#cbb291','#95765e','#756655');
      const corner=[[x-b*.50,-d*.50,post],[x+b*.50,-d*.50,post],[x+b*.50,d*.50,post],[x-b*.50,d*.50,post]];
      const peak=[x,-d*.08,post+b*.48];
      // Seams and ties are attached to each frame; the aisle remains open.
      for(const sx of [-1,1]){
        const px=x+sx*b*.45;
        face([[px,-d*.43,post*.95],[px,d*.15,post*.91],[px,-d*.36,post*.23]],'#d8c19c');
        line([[px,-d*.43,post*.96],[px,-d*.36,post*.23]],'#9c816d',.75);
      }
      for(let q=0;q<5;q++){
        const xx=x-b*.43+q*b*.17;
        face([[xx,d*.49,post],[xx+b*.12,d*.49,post],[xx+b*.06,d*.49,post-3.3]],q%2?'#bd9262':'#548783');
      }
      for(let j=0;j<4;j++){
        const l=corner[j],r=corner[(j+1)%4],mid=[(l[0]+r[0])/2,(l[1]+r[1])/2,post-2];
        face([l,mid,peak],['#bbad97','#bca68b','#f1d9ae','#d6c5aa'][j]);
        face([mid,r,peak],['#d3c2a8','#c8b293','#e1c6a1','#e4d3b6'][j]);
        line([l,peak],'#968977',.62);line([l,mid,r],'#674f50',1);
        face([l,r,[r[0],r[1],r[2]-2],[l[0],l[1],l[2]-2]],'#a58c71');
      }
      pole(x,-d*.08,post+b*.48,1.6,.5);
    }
  }else if(type==='coffee'||type==='tickets'||type==='marshal'){
    const cart=type==='coffee',marshal=type==='marshal',b=w*.83,d=w*.47,h=w*(cart?.35:.49);
    const awning=cart?'#955271':marshal?'#d39561':'#468a8d';
    const trim=cart?'#ebcfaa':marshal?'#775046':'#a2c9c4';
    const foot=cart?3:0;
    box(0,0,foot,b,d,h,'#92989c',cart?'#803f57':'#5c716e','#53636b');
    if(cart)for(const xx of [-b*.34,b*.34])box(xx,0,.3,5,d+1,4,'#52555a','#253541');
    band(0,d/2+.03,h*.46+foot,b*.81,h*.48,'#3b4c50');
    band(0,d/2+.06,h*.52+foot,b*.67,h*.32,'#d7ad79');
    for(let k=-1;k<=1;k++)band(k*b*.26,d/2+.09,h*.51+foot,1.1,h*.40,'#37464c');
    box(0,d*.54,foot+h*.43,b*.95,d*.18,1.7,'#d4b69b','#826957');
    wallSkin(0,0,foot+.25,b+.24,d+.25,h-.35,cart?2:0,cart?3:1,cart?3:1);
    for(const side of [-1,1])pole(side*b*.45,d*.51,h*.45+foot,h*.59,.72);
    const top=h+foot+2;
    for(let j=0;j<6;j++){
      const l=-w/2+w*j/6,r=l+w/6,z=top+w*.14;
      face([[l,-d*.62,z],[r,-d*.62,z],[r,d*.70,top],[l,d*.70,top]],cart&&j%2===0?trim:awning);
      band((l+r)/2,d*.70,top-2.6,r-l,2.6,cart&&j%2===0?'#d6b799':awning);
      if(!cart)line([[l,-d*.62,z+.1],[l,d*.70,top+.1]],'#9dbeb3',.7);
    }
    line([[-w/2,-d*.62,top+w*.14],[w/2,-d*.62,top+w*.14],[w/2,d*.70,top],[-w/2,d*.70,top],[-w/2,-d*.62,top+w*.14]],'#293e44',1.25);
    if(marshal){band(-b*.23,d/2+.12,3,7,3,'#e6a15f');box(b*.29,-d*.28,top+3,3,3,3,'#f6c275','#b6814d');}
    if(cart){for(let i=0;i<3;i++)box(-b*.27+i*2.4,d*.56,h*.43+foot+1.7,1.5,1.4,2,'#f1e1bd','#ddc8a6');}
  }else if(type==='power'||type==='tools'){
    for(const i of [-1,1]){
      const x=i*w*.23;
      if(type==='tools'&&i===-1){
        for(const dx of [-1,1])for(let j=0;j<3;j++)tire(x+dx*w*.12,0,j*3,w*.12);
      }else{
        const h=w*.30,b=w*.43,d=w*.32;
        box(x,0,1,b,d,h,'#a2aaac',type==='tools'?'#a96052':'#798b91','#526570');
        for(let k=1;k<5;k++)band(x,d/2+.02,1+h*k/6,b*.72,1,'#41555e');
        box(x,0,h+1,b*.68,d*.59,1,'#51676e','#78888c');
      }
    }
  }else if(type==='media'||type==='radio'){
    const b=w*.95,d=w*.35,h=w*.23,front=b*.33;
    for(const x of [-b*.30,b*.29])box(x,0,0,w*.14,d*1.08,6,'#535963','#263744');
    box(-b*.11,0,4,b*.72,d,h,'#a7b0b2',type==='radio'?'#8999a0':'#b7b9b2','#788892');
    box(front,0,4,b*.23,d*.96,h*.79,'#72939b','#587781','#6d8991');
    wallSkin(-b*.11,0,4.4,b*.72+.2,d+.2,h-.7,5,5,1);
    band(front,d*.48+.05,5+h*.42,b*.17,h*.31,'#293f4e');
    band(-b*.10,d/2+.05,6,b*.69,2.5,type==='media'?'#d18d57':'#e4c787');
    for(let j=0;j<3;j++)band((-b*.31+j*b*.16),d/2+.09,h*.49+4,b*.12,h*.32,'#465f6f');
    box(-b*.2,0,4+h,w*.18,d*.55,2.5,'#92a1a3','#526c79');
    pole(0,-2,4+h,5,.85);face(ellipseRing(0,-2,h+10,w*.101,w*.07,18),'#c6c4b4');
  }else if(type==='club'){
    const rx=w*.50,ry=w*.27,n=48;
    const ring=(layer)=>Array.from({length:n},(_,j)=>{
      const a=j*2*Math.PI/n;return layer(Math.cos(a),Math.sin(a));
    });
    const lower=ring((x,y)=>[rx*.90*x,ry*.88*y,2]);
    const eave=ring((x,y)=>[rx*.90*x,ry*.88*y,25+2*x]);
    for(let i=0;i<n;i++){
      const j=(i+1)%n,q=lower[i],v=lower[j];
      face([q,v,eave[j],eave[i]],['#355967','#486a70','#b49370','#697b76','#ba9b74','#4d696c'][Math.floor(i/2)%6]);
      const t=i%8/8,t1=t+1/8;
      face([q,v,eave[j],eave[i]],'#849190',4,[[t,1],[t1,1],[t1,0],[t,0]]);
      if(i%3===0)line([q,eave[i]],'#c1a27b',1.35);
      line([q,v],'#8b7c69',1.3);
    }
    box(0,ry*.85,1,30,9,2,'#c2b19b','#877f78');
    line([[-13,ry*.87,3],[-13,ry*.89,18],[13,ry*.89,18],[13,ry*.87,3]],'#e9c18c',2.3);
    // Two overlapping curved shells sweep down the long axis of the ellipse.
    for(const side of [-1,1]){
      for(let i=0;i<34;i++){
        const section=(u,f)=>{
          const bulge=Math.sin(Math.PI*u)**.73,x=(u*2-1)*rx;
          const seam=ry*.19*Math.sin((u-.5)*2)*bulge;
          return [x,seam+side*ry*bulge*f,28+13*bulge*(1-f*.76)+(side<0?2.4:0)];
        };
        const u=i/34,v=(i+1)/34;
        for(let k=0;k<3;k++){
          const a=section(u,k/3),b=section(v,k/3),d=section(u,(k+1)/3),e=section(v,(k+1)/3);
          face([a,b,e,d],(side<0?['#529197','#4a858b','#42777f']:['#cec6a8','#c3bda4','#b4ad95'])[k]);
          if(i%4===0)line([a,d],'#829694',.83);
        }
        line([section(u,1),section(v,1)],'#4a535a',1.5);
        line([section(u,0),section(v,0)],'#c5cfbd',1.35);
      }
    }
  }else if(type==='timing'){
    const b=w*.74,d=w*.48;
    box(0,0,0,b,d,9,'#8c9698','#7a898f','#596e79');
    for(let k=0;k<3;k++){
      const z=9+k*18;
      box(0,0,z,b*.76,d*.73,16,'#7e9299','#486d76','#3f5766');
      for(let j=-1;j<=1;j++)band(j*b*.23,d*.365+.03,z+4,b*.17,7,'#96a596');
      wallSkin(0,0,z+1,b*.76+.35,d*.73+.35,14,4,5,4);
      box(0,0,z+16,b*.83,d*.81,2,'#b3b7ad','#bea98b','#758992');
    }
    box(0,0,63,b,d,16,'#617c87','#6e9087','#506f79');
    wallSkin(0,0,63.5,b+.24,d+.24,15.3,4,4,4);
    for(let j=-2;j<=2;j++)pole(j*b*.22,d*.50,63,16,.78);
    box(0,0,79,b*1.13,d*1.15,3.5,'#a1a9a8','#d0b897','#758594');
    box(0,0,82.5,b*.67,d*.67,2.4,'#68808b','#869199');
    pole(-b*.36,-d*.23,82.5,9,.67);
  }
  return {faces,lines};
}
