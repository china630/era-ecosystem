import { useCallback, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Spinner } from './Spinner';
import './ui.css';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';
export type ButtonSize = 'sm' | 'md';

export type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  busy?: boolean;
  onClick?: () => void | Promise<void>;
  children?: ReactNode;
};

export function Button({
  variant = 'secondary',
  size = 'md',
  busy = false,
  disabled,
  className = '',
  onClick,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  const [internalBusy, setInternalBusy] = useState(false);
  const isBusy = busy || internalBusy;
  const isDisabled = disabled || isBusy;

  const handleClick = useCallback(() => {
    if (isDisabled || !onClick) return;
    const out = onClick();
    if (out && typeof (out as Promise<void>).then === 'function') {
      setInternalBusy(true);
      void (out as Promise<void>).finally(() => setInternalBusy(false));
    }
  }, [isDisabled, onClick]);

  const cls = [
    'era-btn',
    `era-btn--${variant}`,
    `era-btn--${size}`,
    className,
  ].filter(Boolean).join(' ');

  return (
    <button
      type={type}
      className={cls}
      disabled={isDisabled}
      aria-disabled={isDisabled || undefined}
      aria-busy={isBusy || undefined}
      onClick={handleClick}
      {...rest}
    >
      {isBusy ? <Spinner size="sm" /> : null}
      <span className="era-btn__label">{children}</span>
    </button>
  );
}