// Rasterize the small static parallel models at double resolution once. The
// depth buffer also hides the back of a kiosk when its counter faces north.
const helixFacadeTiles=new Map();
function helixFacadeTile(id){
  if(helixFacadeTiles.has(id))return helixFacadeTiles.get(id);
  const sheet=helixImages.facades;if(!sheet?.naturalWidth)return null;
  const sw=sheet.width/2,sh=sheet.height/3,tile=document.createElement('canvas');
  tile.width=256;tile.height=128;const g=tile.getContext('2d',{willReadFrequently:true});
  g.imageSmoothingQuality='high';g.drawImage(sheet,(id%2)*sw+2,Math.floor(id/2)*sh+2,sw-4,sh-4,0,0,256,128);
  const rgba=g.getImageData(0,0,256,128).data,colors=new Uint32Array(256*128);
  for(let i=0;i<colors.length;i++)colors[i]=(rgba[i*4]<<16)|(rgba[i*4+1]<<8)|rgba[i*4+2];
  helixFacadeTiles.set(id,colors);return colors;
}
const helixModelCache=new Map();
function helixModelArt(item){
  const key=[item.name,item.w,item.angle??0].join('/');
  if(helixModelCache.has(key))return helixModelCache.get(key);
  const mesh=helixModel(item),scale=2.5;
  const all=[...mesh.faces,...mesh.lines].flatMap(part=>part.v);
  const left=Math.floor(Math.min(...all.map(p=>p.x)))-2,top=Math.floor(Math.min(...all.map(p=>p.y-p.z)))-2;
  const w=Math.ceil((Math.max(...all.map(p=>p.x))-left+2)*scale),h=Math.ceil((Math.max(...all.map(p=>p.y-p.z))-top+2)*scale);
  const image=document.createElement('canvas');image.width=w;image.height=h;
  const c=image.getContext('2d'),rgba=c.createImageData(w,h),buf=rgba.data,depth=new Float32Array(w*h).fill(-Infinity);
  const project=p=>({x:(p.x-left)*scale,y:(p.y-p.z-top)*scale,z:p.z});
  function ink(i,z,color){
    if(z<depth[i]-.001)return;
    depth[i]=z;i*=4;buf[i]=color>>16;buf[i+1]=(color>>8)&255;buf[i+2]=color&255;buf[i+3]=255;
  }
  function triangle(a,b,d,color,texture){
    const ux=b.x-a.x,uy=b.y-a.y,vx=d.x-a.x,vy=d.y-a.y,det=ux*vy-uy*vx;
    if(Math.abs(det)<.0001)return;
    const x0=Math.max(0,Math.floor(Math.min(a.x,b.x,d.x))),x1=Math.min(w-1,Math.ceil(Math.max(a.x,b.x,d.x)));
    const y0=Math.max(0,Math.floor(Math.min(a.y,b.y,d.y))),y1=Math.min(h-1,Math.ceil(Math.max(a.y,b.y,d.y)));
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const px=x+.5-a.x,py=y+.5-a.y,u=(px*vy-py*vx)/det,v=(ux*py-uy*px)/det;
      if(u<-.0001||v<-.0001||u+v>1.0001)continue;
      let tone=color;
      if(texture){
        const tx=Math.max(0,Math.min(255,Math.round(255*(a.u+u*(b.u-a.u)+v*(d.u-a.u)))));
        const ty=Math.max(0,Math.min(127,Math.round(127*(a.v+u*(b.v-a.v)+v*(d.v-a.v)))));
        tone=texture[ty*256+tx];
      }
      ink(y*w+x,a.z+u*(b.z-a.z)+v*(d.z-a.z),tone);
    }
  }
  for(const part of mesh.faces){
    const p=part.v.map(project),color=parseInt(part.color.slice(1),16);
    const texture=part.texture===undefined?null:helixFacadeTile(part.texture);
    if(texture)for(let i=0;i<p.length;i++)[p[i].u,p[i].v]=part.uv[i];
    for(let j=1;j+1<p.length;j++)triangle(p[0],p[j],p[j+1],color,texture);
  }
  for(const part of mesh.lines){
    const p=part.v.map(project),color=parseInt(part.color.slice(1),16),r=part.width*scale*.5;
    for(let j=1;j<p.length;j++){
      const a=p[j-1],b=p[j],dx=b.x-a.x,dy=b.y-a.y,len=dx*dx+dy*dy||1;
      for(let y=Math.max(0,Math.floor(Math.min(a.y,b.y)-r));y<Math.min(h,Math.ceil(Math.max(a.y,b.y)+r));y++)
        for(let x=Math.max(0,Math.floor(Math.min(a.x,b.x)-r));x<Math.min(w,Math.ceil(Math.max(a.x,b.x)+r));x++){
          const ex=x+.5-a.x,ey=y+.5-a.y,t=Math.max(0,Math.min(1,(ex*dx+ey*dy)/len));
          if((ex-dx*t)**2+(ey-dy*t)**2<=r*r)ink(y*w+x,a.z+t*(b.z-a.z)+.38,color);
        }
    }
  }
  // Same outer ink in world units regardless of building footprint. Leave the
  // underside of a foot or sill uninked where the material meets the paving.
  const edge=[30,49,57];
  for(let y=2;y<h-2;y++)for(let x=2;x<w-2;x++){
    const i=y*w+x;if(depth[i]===-Infinity)continue;
    if(depth[i]<1.9&&depth[i+w]===-Infinity)continue;
    if(depth[i-2]===-Infinity||depth[i+2]===-Infinity||depth[i-2*w]===-Infinity||depth[i+2*w]===-Infinity){
      for(let k=0;k<3;k++)buf[i*4+k]=edge[k];
    }
  }
  c.putImageData(rgba,0,0);
  const art={image,left,top,w:w/scale,h:h/scale,mesh,height:Math.max(...all.map(p=>p.z))};
  helixModelCache.set(key,art);return art;
}
function helixDrawModel(c,item,shadow){
  const art=helixModelArt(item);
  if(!shadow){c.drawImage(art.image,item.x+art.left,item.y+art.top,art.w,art.h);return;}
  helixShadeObject(c,item.x,item.y,art.height,item.w*.70,(m,cast)=>{
    const silhouette=new Path2D();
    for(const face of art.mesh.faces){
      const points=face.v.map(p=>({x:item.x+p.x+p.z*cast.x,y:item.y+p.y+p.z*cast.y}));
      let area=0;
      for(let i=0;i<points.length;i++){
        const a=points[i],b=points[(i+1)%points.length];area+=a.x*b.y-b.x*a.y;
      }
      if(area<0)points.reverse();
      silhouette.moveTo(points[0].x,points[0].y);
      for(let i=1;i<points.length;i++)silhouette.lineTo(points[i].x,points[i].y);
      silhouette.closePath();
    }
    m.fill(silhouette);
  });
}
