import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface Props {
  /** Accessible name of the trigger, e.g. "How guidelines work". */
  label: string;
  children: ReactNode;
  width?: number;
}

/**
 * A small ⓘ button that explains something. Opens on hover or keyboard focus (desktop) and on
 * tap (touch). Escape, tapping elsewhere or scrolling closes it. Rendered in a portal with fixed
 * positioning so scrolling panels and the table don't clip it.
 */
export function InfoTip({ label, children, width = 300 }: Props) {
  const id = useId();
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false); // opened by click/tap: stays until dismissed
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout>>();

  const close = useCallback(() => {
    setOpen(false);
    setPinned(false);
  }, []);

  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const r = btn.current.getBoundingClientRect();
    const w = Math.min(width, window.innerWidth - 24);
    const left = Math.min(Math.max(12, r.right - w), window.innerWidth - w - 12);
    const h = pop.current?.offsetHeight ?? 0;
    const below = r.bottom + 8;
    const top = below + h > window.innerHeight - 12 && r.top - 8 - h > 12 ? r.top - 8 - h : below;
    setPos({ top, left });
  }, [open, width]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { close(); btn.current?.focus(); }
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!btn.current?.contains(t) && !pop.current?.contains(t)) close();
    };
    const onScroll = (e: Event) => {
      if (!pop.current?.contains(e.target as Node)) close();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', close);
    };
  }, [open, close]);

  useEffect(() => () => clearTimeout(hoverTimer.current), []);

  const hoverOpen = () => { clearTimeout(hoverTimer.current); hoverTimer.current = setTimeout(() => setOpen(true), 120); };
  const hoverClose = () => { clearTimeout(hoverTimer.current); if (!pinned) hoverTimer.current = setTimeout(() => setOpen(false), 150); };

  return (
    <>
      <button
        ref={btn}
        type="button"
        className={`info-btn${open ? ' on' : ''}`}
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        onClick={(e) => {
          e.stopPropagation();
          if (open && pinned) close();
          else { setOpen(true); setPinned(true); }
        }}
        onMouseEnter={hoverOpen}
        onMouseLeave={hoverClose}
        onFocus={() => setOpen(true)}
        onBlur={(e) => { if (!pinned && !pop.current?.contains(e.relatedTarget as Node)) setOpen(false); }}
      >
        i
      </button>
      {open && createPortal(
        <div
          ref={pop}
          id={id}
          role="tooltip"
          className="info-pop"
          style={{ width: Math.min(width, window.innerWidth - 24), top: pos?.top ?? -9999, left: pos?.left ?? -9999 }}
          onMouseEnter={() => clearTimeout(hoverTimer.current)}
          onMouseLeave={hoverClose}
        >
          {children}
        </div>,
        document.body,
      )}
    </>
  );
}
