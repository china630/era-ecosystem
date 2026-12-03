import { type ChangeEvent, type InputHTMLAttributes, useCallback } from 'react';
import './ui.css';

export type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange'> & {
  label?: string;
  onChange?: (checked: boolean) => void | Promise<void>;
  onCheckedChange?: (checked: boolean) => void | Promise<void>;
};

export function Checkbox({
  label,
  checked,
  disabled,
  className = '',
  onChange,
  onCheckedChange,
  id,
  ...rest
}: CheckboxProps) {
  const inputId = id || (label ? `chk-${label.replace(/\s+/g, '-').slice(0, 24)}` : undefined);

  const handle = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      const fn = onCheckedChange ?? onChange;
      if (!fn) return;
      void fn(e.target.checked);
    },
    [onChange, onCheckedChange],
  );

  const box = (
    <input
      type="checkbox"
      id={inputId}
      className={`era-checkbox ${className}`.trim()}
      checked={!!checked}
      disabled={disabled}
      aria-checked={!!checked}
      onChange={handle}
      {...rest}
    />
  );

  if (!label) return box;

  return (
    <label className="era-checkbox-label chk" htmlFor={inputId}>
      {box}
      <span>{label}</span>
    </label>
  );
}