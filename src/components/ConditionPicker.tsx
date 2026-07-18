import { CONDITIONS, CONDITION_LABELS, type Condition } from '../types';

interface Props {
  value: Condition;
  onChange: (condition: Condition) => void;
}

/** Three large choices are faster and more repeatable than an arbitrary score. */
export function ConditionPicker({ value, onChange }: Props) {
  return (
    <div className="condition-picker" role="radiogroup" aria-label="Tree condition">
      {CONDITIONS.map((condition) => (
        <button
          className={`condition condition--${condition}`}
          aria-checked={value === condition}
          key={condition}
          onClick={() => onChange(condition)}
          role="radio"
          type="button"
        >
          <span className="condition__dot" aria-hidden="true" />
          {CONDITION_LABELS[condition]}
        </button>
      ))}
    </div>
  );
}
