import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import type { Group } from '../lib/types';
import { haptic } from '../lib/haptics';

interface Props {
  lineName: string;
  currentGroupId: string;
  groups: Group[];
  onMove: (groupId: string) => void;
}

/** Small ⇄ button on a budget line that opens a styled "Move to" list of the other groups. */
export function MoveLineMenu({ lineName, currentGroupId, groups, onMove }: Props) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ top: number; left: number; up: boolean } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const targets = groups.filter((g) => g.id !== currentGroupId);
  const current = groups.find((g) => g.id === currentGroupId);

  const close = (refocus = false) => { setOpen(false); if (refocus) btn.current?.focus(); };
  const choose = (g: Group) => { onMove(g.id); close(); };

  // Under the button (or above when there's no room), in a portal so the table doesn't clip it.
  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const r = btn.current.getBoundingClientRect();
    const width = 220;
    const height = Math.min(360, 64 + targets.length * 32);
    const left = Math.max(12, Math.min(r.left, window.innerWidth - width - 12));
    const spaceBelow = window.innerHeight - r.bottom;
    const up = spaceBelow < height + 12 && r.top > spaceBelow;
    setPos({ top: up ? r.top - 6 : r.bottom + 6, left, up });
  }, [open, targets.length]);

  useEffect(() => {
    if (!open) return;
    setActive(0);
    pop.current?.focus({ preventScroll: true });
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!pop.current?.contains(t) && !btn.current?.contains(t)) close();
    };
    const onScroll = (e: Event) => { if (!pop.current?.contains(e.target as Node)) close(); };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('scroll', onScroll, true);
    return () => { window.removeEventListener('pointerdown', onDown); window.removeEventListener('scroll', onScroll, true); };
  }, [open]);

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); close(true); }
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(targets.length - 1, a + 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (targets[active]) choose(targets[active]); }
  };

  if (!targets.length) return null;

  return (
    <>
      <button
        ref={btn}
        type="button"
        className={`ghost-x ghost-move${open ? ' is-open' : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Move ${lineName} to another group`}
        title="Move to another group"
        onClick={() => { haptic('tap'); setOpen((o) => !o); }}
      >⇄</button>

      {open && pos && createPortal(
        <div
          ref={pop}
          tabIndex={-1}
          role="menu"
          aria-label={`Move ${lineName} to`}
          className={`lp-pop move-pop${pos.up ? ' up' : ''}`}
          style={{ left: pos.left, ...(pos.up ? { bottom: window.innerHeight - pos.top } : { top: pos.top }) }}
          onKeyDown={onKey}
        >
          <div className="move-head">
            <span className="move-title">Move “{lineName}”</span>
            {current && <span className="move-from"><span className="lp-dot" style={{ background: current.color }} />from {current.name}</span>}
          </div>
          <ul className="lp-list" role="presentation">
            {targets.map((g, i) => (
              <li
                key={g.id}
                role="menuitem"
                data-active={i === active}
                className={`lp-item${i === active ? ' active' : ''}`}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(g)}
              >
                <span className="lp-dot" style={{ background: g.color }} />
                <span className="lp-name">{g.name}</span>
              </li>
            ))}
          </ul>
          <p className="move-foot">Applies from this month on. Spends move with it.</p>
        </div>,
        document.body,
      )}
    </>
  );
}
