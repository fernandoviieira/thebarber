import React from 'react';
import { Loader2 } from 'lucide-react';

/**
 * Peças do design system BarberPro (tema escuro, acento âmbar).
 * Tipografia: Barlow no texto; h1/h2 em Barlow Condensed caixa alta (index.css), h3 em Barlow Condensed; rótulos pequenos podem usar <Overline>.
 */

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

const BUTTON_VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-amber-500 text-zinc-950 hover:bg-amber-400 disabled:bg-amber-500/40 disabled:text-zinc-950/60',
  secondary: 'bg-zinc-800 text-zinc-100 hover:bg-zinc-700 border border-zinc-700/60 disabled:opacity-50',
  ghost: 'bg-transparent text-zinc-300 hover:bg-zinc-800/70 hover:text-white disabled:opacity-50',
  danger: 'bg-red-500/10 text-red-400 border border-red-500/30 hover:bg-red-500/20 disabled:opacity-50',
};

const BUTTON_SIZE: Record<ButtonSize, string> = {
  sm: 'h-9 px-3 text-sm gap-1.5 rounded-lg',
  md: 'h-11 px-4 text-sm gap-2 rounded-xl',
  lg: 'h-12 px-5 text-base gap-2 rounded-xl',
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  block?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary', size = 'md', loading, block, className, children, disabled, type = 'button', ...rest
}) => (
  <button
    type={type}
    disabled={disabled || loading}
    className={cx(
      'inline-flex items-center justify-center font-semibold transition-colors disabled:cursor-not-allowed select-none',
      BUTTON_VARIANT[variant], BUTTON_SIZE[size], block && 'w-full', className,
    )}
    {...rest}
  >
    {loading && <Loader2 size={16} className="animate-spin" />}
    {children}
  </button>
);

export const Card: React.FC<React.HTMLAttributes<HTMLDivElement> & { padded?: boolean }> = ({ padded = true, className, ...rest }) => (
  <div className={cx('bg-zinc-900/60 border border-zinc-800 rounded-2xl', padded && 'p-4 md:p-6', className)} {...rest} />
);

export const Overline: React.FC<React.HTMLAttributes<HTMLParagraphElement>> = ({ className, ...rest }) => (
  <p className={cx('text-xs font-medium uppercase tracking-wide text-zinc-500', className)} {...rest} />
);

type BadgeTone = 'neutral' | 'amber' | 'green' | 'red' | 'blue';
const BADGE_TONE: Record<BadgeTone, string> = {
  neutral: 'bg-zinc-800 text-zinc-300 border-zinc-700',
  amber: 'bg-amber-500/10 text-amber-400 border-amber-500/30',
  green: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
  red: 'bg-red-500/10 text-red-400 border-red-500/30',
  blue: 'bg-sky-500/10 text-sky-400 border-sky-500/30',
};

export const Badge: React.FC<{ tone?: BadgeTone; className?: string; children: React.ReactNode }> = ({ tone = 'neutral', className, children }) => (
  <span className={cx('inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium', BADGE_TONE[tone], className)}>
    {children}
  </span>
);

export const PageHeader: React.FC<{
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}> = ({ title, description, actions, className }) => (
  <div className={cx('flex flex-col gap-3 md:flex-row md:items-end md:justify-between', className)}>
    <div className="min-w-0">
      <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-white">{title}</h1>
      {description && <p className="mt-1 text-sm text-zinc-400">{description}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

export const EmptyState: React.FC<{ icon?: React.ReactNode; title: string; description?: string; action?: React.ReactNode }> = ({ icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center text-center gap-3 py-12 px-6 border border-dashed border-zinc-800 rounded-2xl">
    {icon && <div className="text-zinc-600">{icon}</div>}
    <p className="text-base font-semibold text-zinc-200">{title}</p>
    {description && <p className="text-sm text-zinc-500 max-w-sm">{description}</p>}
    {action}
  </div>
);

export const Field: React.FC<{ label: string; hint?: string; error?: string; children: React.ReactNode; htmlFor?: string }> = ({ label, hint, error, children, htmlFor }) => (
  <div className="space-y-1.5">
    <label htmlFor={htmlFor} className="block text-sm font-medium text-zinc-300">{label}</label>
    {children}
    {error ? <p className="text-xs text-red-400">{error}</p> : hint ? <p className="text-xs text-zinc-500">{hint}</p> : null}
  </div>
);

export const inputClass =
  'w-full h-11 rounded-xl bg-zinc-950 border border-zinc-800 px-3.5 text-sm text-white placeholder:text-zinc-500 ' +
  'focus:border-amber-500/70 focus:outline-none focus:ring-2 focus:ring-amber-500/20 transition-colors';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...rest }, ref) => <input ref={ref} className={cx(inputClass, className)} {...rest} />,
);
Input.displayName = 'Input';

export { cx };
