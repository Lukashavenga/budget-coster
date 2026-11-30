import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { haptic } from './haptics';

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

/**
 * Tweens from the last shown value to `target` (ease-out, ~450ms), so totals count up or down
 * when they change instead of jumping. Returns the in-between value and the direction moved.
 */
export function useTween(target: number, ms = 450): { value: number; dir: 'up' | 'down' | null } {
  const [value, setValue] = useState(target);
  const [dir, setDir] = useState<'up' | 'down' | null>(null);
  const shown = useRef(target);

  useEffect(() => {
    const from = shown.current;
    if (Math.abs(from - target) < 0.005) return;
    setDir(target > from ? 'up' : 'down');
    if (prefersReducedMotion()) {
      shown.current = target;
      setValue(target);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / ms);
      const v = from + (target - from) * easeOutCubic(p);
      shown.current = v;
      setValue(v);
      if (p < 1) raf = requestAnimationFrame(step);
      else shown.current = target;
    };
    raf = requestAnimationFrame(step);
    const clear = setTimeout(() => setDir(null), ms + 250);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(clear);
    };
  }, [target, ms]);

  return { value, dir };
}

interface SwipeOptions {
  onPrev: () => void;
  onNext: () => void;
  /** Distance in px that commits the swipe. */
  threshold?: number;
}

/**
 * Horizontal swipe on touch screens with the content following the finger (rubber-banded),
 * a haptic tick when the swipe will commit, and a spring back when it won't.
 * Vertical scrolling stays native (`touch-action: pan-y` on the element).
 * Ignores gestures that start on inputs or inside a horizontally scrollable area (the table).
 */
export function useSwipe(ref: RefObject<HTMLElement>, { onPrev, onNext, threshold = 72 }: SwipeOptions) {
  const handlers = useRef({ onPrev, onNext });
  handlers.current = { onPrev, onNext };

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let startX = 0;
    let startY = 0;
    let dx = 0;
    let mode: 'idle' | 'pending' | 'drag' = 'idle';
    let armed = false;

    const reset = (animate: boolean) => {
      el.style.transition = animate ? 'transform .32s cubic-bezier(.2,.9,.3,1.2), opacity .32s ease' : '';
      el.style.transform = '';
      el.style.opacity = '';
    };

    const blocked = (t: EventTarget | null) => {
      if (!(t instanceof Element)) return true;
      if (t.closest('input, textarea, select, [data-no-swipe]')) return true;
      const scroller = t.closest('.table-wrap');
      return !!scroller && scroller.scrollWidth > scroller.clientWidth + 1;
    };

    const down = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' || blocked(e.target)) return;
      startX = e.clientX;
      startY = e.clientY;
      dx = 0;
      armed = false;
      mode = 'pending';
    };

    const move = (e: PointerEvent) => {
      if (mode === 'idle') return;
      const x = e.clientX - startX;
      const y = e.clientY - startY;
      if (mode === 'pending') {
        if (Math.hypot(x, y) < 10) return;
        if (Math.abs(x) < Math.abs(y) * 1.3) { mode = 'idle'; return; }
        mode = 'drag';
        el.style.transition = '';
      }
      dx = x;
      // Rubber band: follows the finger at 45%, eased further past the threshold.
      const pull = Math.sign(dx) * Math.min(Math.abs(dx), threshold) * 0.45 + Math.sign(dx) * Math.max(0, Math.abs(dx) - threshold) * 0.15;
      el.style.transform = `translateX(${pull}px)`;
      el.style.opacity = String(1 - Math.min(0.35, Math.abs(dx) / 700));
      const nowArmed = Math.abs(dx) >= threshold;
      if (nowArmed !== armed) {
        armed = nowArmed;
        if (armed) haptic('tick');
      }
    };

    const up = () => {
      if (mode === 'drag' && armed) {
        reset(false);
        if (dx < 0) handlers.current.onNext();
        else handlers.current.onPrev();
      } else if (mode === 'drag') {
        reset(true);
      }
      mode = 'idle';
    };

    const cancel = () => {
      if (mode === 'drag') reset(true);
      mode = 'idle';
    };

    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', cancel);
    };
  }, [ref, threshold]);
}

/**
 * A replayable shake for rejected input, without remounting the element (keeps focus and text).
 * Spread `bind` onto the element and call `shake()`.
 */
export function useShake() {
  const [on, setOn] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const shake = useCallback(() => {
    setOn(false);
    clearTimeout(timer.current);
    requestAnimationFrame(() => setOn(true));
    // Fallback in case animationend never fires (background tab, animations disabled).
    timer.current = setTimeout(() => setOn(false), 600);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return { shake, shaking: on, bind: { onAnimationEnd: () => setOn(false) } };
}
