import { useEffect, useId, useState } from 'react';

/**
 * Form controls shared by the wizard and the inspector. The number field
 * keeps a local draft so half-typed values never commit; a valid value
 * commits live, invalid drafts simply wait.
 */

export function NumberField({
  label,
  value,
  onCommit,
  min,
  max,
  step,
  unit,
  help,
}: {
  label: string;
  value: number;
  onCommit: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  help?: string;
}) {
  const id = useId();
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);

  const commit = (raw: string) => {
    setDraft(raw);
    const v = Number(raw);
    if (!Number.isFinite(v) || raw.trim() === '') return;
    if (min !== undefined && v < min) return;
    if (max !== undefined && v > max) return;
    if (v !== value) onCommit(v);
  };

  const showSlider = min !== undefined && max !== undefined;
  return (
    <div className="mb-3">
      <label className="field-label" htmlFor={id}>
        {label}
        {unit ? <span className="mono ml-1">({unit})</span> : null}
      </label>
      <div className="flex items-center gap-3">
        {showSlider ? (
          <input
            type="range"
            aria-label={`${label} slider`}
            min={min}
            max={max}
            step={step ?? 1}
            value={Number.isFinite(Number(draft)) ? Number(draft) : value}
            onChange={(e) => commit(e.target.value)}
            className="flex-1 min-w-0"
          />
        ) : null}
        <input
          id={id}
          type="number"
          className="input mono"
          style={{ width: showSlider ? '6.5rem' : '100%' }}
          min={min}
          max={max}
          step={step ?? 'any'}
          value={draft}
          onChange={(e) => commit(e.target.value)}
          onBlur={() => setDraft(String(value))}
        />
      </div>
      {help ? <p className="text-[11.5px] text-muted mt-1">{help}</p> : null}
      {min !== undefined || max !== undefined ? (
        <p className="text-[11px] text-muted mt-0.5 mono">
          {min ?? '…'} – {max ?? '…'}
        </p>
      ) : null}
    </div>
  );
}

export function SelectField({
  label,
  value,
  options,
  onChange,
  help,
}: {
  label: string;
  value: string;
  options: Array<{ id: string; label: string }>;
  onChange: (id: string) => void;
  help?: string;
}) {
  const id = useId();
  return (
    <div className="mb-3">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
      {help ? <p className="text-[11.5px] text-muted mt-1">{help}</p> : null}
    </div>
  );
}

export function ToggleField({
  label,
  value,
  onChange,
  help,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
  help?: string;
}) {
  const id = useId();
  return (
    <div className="mb-3">
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="checkbox"
          checked={value}
          onChange={(e) => onChange(e.target.checked)}
        />
        <label htmlFor={id} className="text-[13px]">
          {label}
        </label>
      </div>
      {help ? <p className="text-[11.5px] text-muted mt-1 ml-6">{help}</p> : null}
    </div>
  );
}

export function TextField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  const id = useId();
  return (
    <div className="mb-3">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        type="text"
        className="input"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
