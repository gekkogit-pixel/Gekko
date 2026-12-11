import { useId } from "react";
import { carModels } from "../../public/volta-rapida/car-models";
import { CarThumbnail } from "./CarThumbnail";
import styles from "./racer.module.css";

export function CarPicker({title, value, onChange, advance = false}: {
  advance?: boolean;
  title: string;
  value: string;
  onChange: (id: string) => void;
}) {
  const group = useId();
  return <fieldset aria-label={advance ? title : undefined} className={styles.carPicker}>
    {!advance && <legend>{title}</legend>}
    <div className={styles.carChoices}>
      {carModels.map(car => {
        const card = <span className={styles.carCard}>
          <span className={styles.carStage}>
            <CarThumbnail id={car.id}/>
          </span>
          <span>{car.name}</span>
        </span>;
        if (advance) return <button type="button" key={car.id} className={styles.pickButton} data-selected={value === car.id}
          onClick={() => onChange(car.id)}>{card}</button>;
        return <label key={car.id}>
          <input type="radio" name={group} value={car.id} required checked={value === car.id}
            onChange={() => onChange(car.id)}/>
          {card}
        </label>;
      })}
    </div>
  </fieldset>;
}
