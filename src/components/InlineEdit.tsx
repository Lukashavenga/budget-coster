import { useEffect, useRef, useState, type ReactNode } from 'react';
import { amountInput, parseAmount } from '../lib/format';
import { haptic } from '../lib/haptics';

interface BaseProps {
  /** Accessible name of the input; the button reads "<buttonLabel>. Edit". */
  label: string;
  buttonLabel: string;
  /** Text the input starts with. */
  initial: string;
  /** Called with the draft on Enter or blur; returns true if it saved a change. */
  onCommit: (draft: string) => boolean;
  children: ReactNode;
  className?: string;
  inputClassName?: string;
  inputMode?: 'decimal' | 'text';
}

/** A button that turns into an input on click. Enter or blur saves; Escape cancels. */
function InlineEdit({ label, buttonLabel, initial, onCommit, children, className = 'cell-btn', inputClassName = 'field', inputMode }: BaseProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const [flash, setFlash] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const editing = draft !== null;

  useEffect(() => {
    if (editing) ref.current?.select();
  }, [editing]);

  if (!editing) {
    return (
      <button
        type="button"
        className={`${className}${flash ? ' saved-flash' : ''}`}
        aria-label={`${buttonLabel}. Edit`}
        onClick={() => { haptic('tap'); setDraft(initial); }}
        onAnimationEnd={() => setFlash(false)}
      >
        {children}
      </button>
    );
  }
  const commit = () => {
    if (onCommit(draft)) {
      haptic('success');
      setFlash(true);
    }
    setDraft(null);
  };
  return (
    <input
      ref={ref}
      className={inputClassName}
      aria-label={label}
      inputMode={inputMode}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
        if (e.key === 'Escape') setDraft(null);
      }}
    />
  );
}

interface TextProps {
  value: string;
  label: string;
  onSave: (v: string) => void;
  children?: ReactNode;
  className?: string;
}

export function InlineText({ value, label, onSave, children, className }: TextProps) {
  return (
    <InlineEdit
      label={label}
      buttonLabel={`${label}: ${value}`}
      initial={value}
      className={className}
      onCommit={(d) => {
        const v = d.trim();
        if (!v || v === value) return false;
        onSave(v);
        return true;
      }}
    >
      {children ?? value}
    </InlineEdit>
  );
}

interface AmountProps {
  value: number;
  label: string;
  onSave: (v: number) => void;
  children: ReactNode;
  className?: string;
}

/** Empty input saves 0; anything that isn't a non-negative number is ignored. */
export function InlineAmount({ value, label, onSave, children, className }: AmountProps) {
  return (
    <InlineEdit
      label={label}
      buttonLabel={label}
      initial={amountInput(value)}
      className={className}
      inputClassName="field num"
      inputMode="decimal"
      onCommit={(d) => {
        const n = d.trim() === '' ? 0 : parseAmount(d);
        if (!Number.isFinite(n) || n < 0) {
          haptic('error');
          return false;
        }
        const rounded = Math.round(n * 100) / 100;
        if (rounded === value) return false;
        onSave(rounded);
        return true;
      }}
    >
      {children}
    </InlineEdit>
  );
}
