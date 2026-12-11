/* Index zero in the paint masks protects glass, tyres, lights and cockpit details. */
var OverdrivePaint = (() => {
  const palettes = {
    agulha: ["#176ada","#ebeef2"],
    lotus: ["#8cc7aa"],
    sabia: ["#ffb21a"],
    arraia: ["#413180","#71d0db"],
    bigorna: ["#67204f","#f1dfab"],
    ferrao: ["#e73426"],
    faisca: ["#f78426","#b6b8b8"],
    orca: ["#183656","#ebe0ca"],
    bisao: ["#eeb32b","#d4ccc2"],
    cupim: ["#ed4c24"],
    estalo: ["#263fc9","#dbdedc"],
    fenda: ["#1872be","#eee9da","#f0bc27"],
    coral: ["#f3dfbb","#ee7567","#399d9f","#f7a13c"],
    fresta: ["#e9e4dd","#bbce34"],
    navalha: ["#bac1ce","#365589"],
    brasa: ["#d74623","#323034"],
    pingo: ["#225bb6","#f8e6c9"],
    azimute: ["#e2d7d3","#21589e"]
  };
  const memory = new Map(), masks = new Map();
  function original(id) { return [...(Object.hasOwn(palettes,id) ? palettes[id] : [])]; }
  function normalize(id, values) {
    return original(id).map((base,i) => Array.isArray(values) && typeof values[i]==='string' && /^#[a-f0-9]{6}$/i.test(values[i]) ? values[i].toLowerCase() : base);
  }
  const key = id => 'overdrive.paint.v1.'+id;
  function read(id) {
    try { return normalize(id,JSON.parse(localStorage.getItem(key(id)) ?? 'null') ?? memory.get(id)); }
    catch { return normalize(id,memory.get(id)); }
  }
  function save(id,values) {
    const colors=normalize(id,values);
    memory.set(id,colors);
    try { localStorage.setItem(key(id),JSON.stringify(colors)); } catch {}
    if(typeof window!=="undefined")window.dispatchEvent(new CustomEvent("overdrive-paint",{detail:id}));
    return colors;
  }
  function loadMask(id,compact) {
    const url='/volta-rapida/cars/'+id+(compact?'-race':'')+'-zones.png';
    if(!masks.has(url)) {
      const image=new Image(); image.src=url;
      masks.set(url,image.decode().then(()=>image).catch(error=>{masks.delete(url);throw error;}));
    }
    return masks.get(url);
  }
  function rgb(hex) { return [1,3,5].map(start=>parseInt(hex.slice(start,start+2),16)); }
  function luminance(rgb) { return .299*rgb[0]+.587*rgb[1]+.114*rgb[2]; }
  async function paintImage(id,values,image,compact) {
    const originalColors=original(id), colors=normalize(id,values);
    if(colors.every((color,i)=>color===originalColors[i])) return image;
    const mask=await loadMask(id,compact);
    const canvas=document.createElement('canvas');
    canvas.width=image.naturalWidth; canvas.height=image.naturalHeight;
    if(mask.naturalWidth!==canvas.width || mask.naturalHeight!==canvas.height) throw Error('Paint mask dimensions: '+id);
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(mask,0,0);
    const zones=ctx.getImageData(0,0,canvas.width,canvas.height).data;
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(image,0,0);
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height), d=pixels.data;
    const replacements=colors.map((color,i)=>color===originalColors[i]?null:{base:luminance(rgb(originalColors[i])),target:rgb(color)});
    for(let p=0;p<d.length;p+=4) {
      const group=replacements[zones[p]-1];
      if(!group || !d[p+3]) continue;
      const light=.299*d[p]+.587*d[p+1]+.114*d[p+2];
      const shade=Math.min(1,light/Math.max(1,group.base));
      const shine=Math.max(0,(light-group.base)/Math.max(1,255-group.base));
      for(let c=0;c<3;c++) d[p+c]=group.target[c]*shade+(255-group.target[c])*shine;
    }
    ctx.putImageData(pixels,0,0);
    return canvas;
  }
  return {original,normalize,read,save,paintImage};
})();
if(typeof module!=='undefined') module.exports=OverdrivePaint;
