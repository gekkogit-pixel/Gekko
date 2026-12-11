import { useId } from "react";
import { text, type Language } from "../../public/volta-rapida/i18n";
import { playableCircuits, type Circuit } from "./circuits";
import styles from "./racer.module.css";

export function CircuitPreview({ circuit }: { circuit: Circuit }) {
  return <img className={styles.circuitPreview} src={circuit.preview.image} alt="" width={540} height={204} decoding="async"/>;
}

export function CircuitPicker({ title, language, value, disabled, onChange, advance = false }: {
  advance?: boolean;
  title: string;
  language: Language;
  value: string;
  disabled: boolean;
  onChange: (id: string) => void;
}) {
  const group = useId();
  return <fieldset aria-label={advance ? title : undefined} className={styles.circuitPicker} disabled={disabled}>
    {!advance && <legend>{title}</legend>}
    <div className={styles.circuitChoices}>
      {playableCircuits.map(circuit => {
        const card = <span className={styles.circuitCard}>
          <CircuitPreview circuit={circuit}/>
          <span className={styles.circuitCaption}>{text(language,circuit.nameKey)}</span>
        </span>;
        if (advance) return <button type="button" key={circuit.id} className={styles.pickButton} data-selected={value === circuit.id}
          onClick={() => onChange(circuit.id)}>{card}</button>;
        return <label key={circuit.id} className={styles.circuitOption}>
          <input type="radio" name={group} value={circuit.id} checked={value === circuit.id}
            onChange={() => onChange(circuit.id)}/>
          {card}
        </label>;
      })}
    </div>
  </fieldset>;
}
