/**
 * Haptic feedback with one vocabulary across devices.
 *
 * - Android / Chrome: Vibration API with short, distinct patterns.
 * - iOS Safari 18+: no Vibration API, but toggling a native `<input switch>` plays the
 *   system selection tick, so heavier patterns become a quick series of ticks.
 * - Desktop: no-op.
 *
 * Must be called from a user gesture (click, key, pointerup) or browsers ignore it.
 */

export type Haptic =
  | 'tap' // keypad digit, minor toggle
  | 'select' // picking a chip, changing month
  | 'success' // something saved
  | 'warning' // saved, but it put a line over plan; destructive confirm
  | 'error' // rejected input
  | 'tick'; // drag crossed a threshold

const PATTERNS: Record<Haptic, number | number[]> = {
  tap: 6,
  tick: 4,
  select: 12,
  success: [10, 60, 16],
  warning: [22, 70, 22],
  error: [32, 50, 32, 50, 32],
};

/** How many iOS switch ticks each kind becomes (iOS has only one strength). */
const IOS_TICKS: Record<Haptic, number> = { tap: 1, tick: 1, select: 1, success: 2, warning: 2, error: 3 };

let enabled = true;
export function setHapticsEnabled(on: boolean) {
  enabled = on;
}

const canVibrate = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
const isIOS =
  typeof navigator !== 'undefined' &&
  (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

let iosLabel: HTMLLabelElement | null = null;
function iosTick() {
  if (!iosLabel) {
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    input.id = 'haptic-switch';
    input.tabIndex = -1;
    input.setAttribute('aria-hidden', 'true');
    iosLabel = document.createElement('label');
    iosLabel.htmlFor = input.id;
    iosLabel.setAttribute('aria-hidden', 'true');
    for (const el of [input, iosLabel]) {
      Object.assign(el.style, { position: 'fixed', left: '-9999px', width: '1px', height: '1px', opacity: '0', pointerEvents: 'none' });
      document.body.appendChild(el);
    }
  }
  iosLabel.click();
}

export function haptic(kind: Haptic) {
  if (!enabled) return;
  try {
    if (canVibrate) {
      navigator.vibrate(PATTERNS[kind]);
    } else if (isIOS) {
      const n = IOS_TICKS[kind];
      iosTick();
      for (let i = 1; i < n; i++) setTimeout(iosTick, i * 70);
    }
  } catch {
    // Haptics are a nicety; never let them break an action.
  }
}

export const hapticsSupported = canVibrate || isIOS;
