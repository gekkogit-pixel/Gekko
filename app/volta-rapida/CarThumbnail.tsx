import { useEffect, useState } from "react";
import { imageForModel } from "../../public/volta-rapida/car-models";
import { original, read, paintImage } from "../../public/volta-rapida/car-paint";

export function CarThumbnail({id}:{id:string}){
  const [painted,setPainted]=useState("");
  useEffect(()=>{
    let version=0;
    const refresh=async()=>{
      const request=++version, colors=read(id);
      const defaults=original(id);
      if(colors.every((value,i)=>value===defaults[i])){setPainted("");return;}
      const image=new Image();image.src=imageForModel(id,true);
      try{
        await image.decode();
        const sprite=await paintImage(id,colors,image,true);
        if(request===version && sprite instanceof HTMLCanvasElement)setPainted(sprite.toDataURL());
      }catch{if(request===version)setPainted("");}
    };
    const onPaint=(event:Event)=>{if((event as CustomEvent).detail===id)void refresh();};
    void refresh();window.addEventListener("overdrive-paint",onPaint);
    return ()=>{version++;window.removeEventListener("overdrive-paint",onPaint);};
  },[id]);
  return <img src={painted||imageForModel(id,true)} srcSet={painted?undefined:`${imageForModel(id,true)} 1x, ${imageForModel(id)} 3x`} alt="" decoding="async"/>;
}
