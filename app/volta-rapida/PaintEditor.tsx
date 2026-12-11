import { useEffect, useId, useRef, useState } from "react";
import { carModels, imageForModel, drawingSize } from "../../public/volta-rapida/car-models";
import { original, read, save, paintImage } from "../../public/volta-rapida/car-paint";
import { text, type Language } from "../../public/volta-rapida/i18n";
import styles from "./racer.module.css";

export function PaintEditor({ model, language }: { model:string; language:Language }) {
  const dialog=useRef<HTMLDialogElement>(null);
  const canvas=useRef<HTMLCanvasElement>(null);
  const heading=useId();
  const [opened,setOpened]=useState(false);
  const [colors,setColors]=useState(()=>read(model));
  const [saved,setSaved]=useState(()=>read(model));
  const name=carModels.find(car=>car.id===model)?.name;
  const size=drawingSize(model);
  useEffect(()=>{
    if(!opened)return;
    const image=new Image();
    let current=true;
    image.src=imageForModel(model);
    image.decode().then(()=>paintImage(model,colors,image,false)).then(sprite=>{
      const out=canvas.current;
      if(!current || !out)return;
      out.width=image.naturalWidth; out.height=image.naturalHeight;
      out.getContext("2d")?.drawImage(sprite,0,0);
    }).catch(()=>{if(current && canvas.current && image.naturalWidth)canvas.current.getContext("2d")?.drawImage(image,0,0,canvas.current.width,canvas.current.height);});
    return ()=>{current=false;};
  },[model,colors,opened]);
  return <>
    <button type="button" className={styles.paintButton} onClick={()=>{
      setColors(read(model));setOpened(true);dialog.current?.showModal();
    }}><span>{text(language,"carPaint")} · {name}</span><span aria-hidden="true">{saved.map((color,i)=><i key={i} style={{background:color}}/>)}</span></button>
    <dialog className={styles.paintDialog} ref={dialog} aria-labelledby={heading} onClose={()=>setOpened(false)}>
      <h3 id={heading}>{text(language,"carPaint")} · {name}</h3>
      <div className={styles.paintBody}>
        <div className={styles.paintStage}><canvas ref={canvas} aria-label={name} role="img" style={{aspectRatio:String(size.width/size.length)}}/></div>
        <div>{colors.map((color,i)=><label className={styles.paintRow} key={i}>{text(language,"paintGroup",{n:i+1})}
          <input type="color" value={color} onChange={event=>{const next=event.currentTarget.value;setColors(old=>old.map((v,j)=>i===j?next:v));}}/>
        </label>)}</div>
      </div>
      <div className={styles.paintActions}><button className={styles.secondary} type="button" onClick={()=>setColors(original(model))}>{text(language,"originalPaint")}</button>
        <button className={styles.primary} type="button" onClick={()=>{setSaved(save(model,colors));dialog.current?.close();}}>{text(language,"applyPaint")}</button></div>
    </dialog>
  </>;
}
