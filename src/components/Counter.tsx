import type { CSSProperties } from 'react';
import { useTween } from '../lib/motion';
import { eur } from '../lib/format';

interface Props {
  value: number;
  format?: (n: number) => string;
  className?: string;
  style?: CSSProperties;
  /** Tint the number briefly when it moves (green up / amber down). Off for neutral figures. */
  tint?: 'up-good' | 'down-good' | 'none';
}

/** A number that counts to its new value instead of jumping. Screen readers get the final value. */
export function Counter({ value, format = eur, className, style, tint = 'none' }: Props) {
  const { value: shown, dir } = useTween(value);
  const good = tint === 'none' || !dir ? null : (dir === 'up') === (tint === 'up-good');
  const cls = [className, 'counter', good === null ? '' : good ? 'moved-good' : 'moved-bad'].filter(Boolean).join(' ');
  return (
    <span className={cls} style={style}>
      <span aria-hidden="true">{format(shown)}</span>
      <span className="sr-only">{format(value)}</span>
    </span>
  );
}
