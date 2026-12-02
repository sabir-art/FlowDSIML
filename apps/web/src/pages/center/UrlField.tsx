import { useState } from 'react';

/** Lien https facultatif, enregistré en quittant le champ (vide accepté). */
export function UrlField(props: {
  id: string;
  label: string;
  optional: string;
  placeholder: string;
  value: string;
  invalid: string;
  onSave: (v: string) => void;
}) {
  const [err, setErr] = useState(false);
  return (
    <div className="fd-field">
      <label className="fd-label" htmlFor={props.id}>
        {props.label} <span className="fd-help">{props.optional}</span>
      </label>
      <input
        id={props.id}
        className="fd-input"
        type="url"
        maxLength={300}
        placeholder={props.placeholder}
        defaultValue={props.value}
        aria-invalid={err || undefined}
        aria-describedby={err ? `${props.id}-e` : undefined}
        onBlur={(e) => {
          const v = e.target.value.trim();
          const ok = v === '' || /^https:\/\/\S+$/.test(v);
          setErr(!ok);
          if (ok && v !== props.value) props.onSave(v);
        }}
      />
      {err && (
        <span className="err-line" id={`${props.id}-e`} role="alert">
          {props.invalid}
        </span>
      )}
    </div>
  );
}
