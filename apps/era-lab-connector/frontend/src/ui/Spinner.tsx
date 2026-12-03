import './ui.css';

type SpinnerProps = {
  size?: 'sm' | 'md';
  label?: string;
};

export function Spinner({ size = 'sm', label }: SpinnerProps) {
  return (
    <span className={`era-spinner era-spinner--${size}`} role="status" aria-hidden={label ? undefined : true}>
      {label ? <span className="era-sr-only">{label}</span> : null}
    </span>
  );
}