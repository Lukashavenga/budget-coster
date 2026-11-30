import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

/**
 * "Show someone the budget" mode: blur income figures, spending figures, or both.
 *
 * Figures carry one of these classes and CSS does the blurring off attributes on <html>:
 * - amt-in   income (planned, received, to come, incoming bank rows)
 * - amt-out  spending (plans, actuals, left, insights, groceries)
 * - amt-mix  worked out from both (salary not yet planned): hidden when either is
 * - amt-pct  share of income: hidden when exactly one side is, since with the other side
 *            visible a percentage gives the hidden one away. With both hidden it only shows ratios.
 */
export interface Privacy {
  hideIn: boolean;
  hideOut: boolean;
  toggle: (side: 'in' | 'out') => void;
}

const KEY = 'coster.privacy';
const Ctx = createContext<Privacy>({ hideIn: false, hideOut: false, toggle: () => {} });
export const usePrivacy = () => useContext(Ctx);

function load(): { in: boolean; out: boolean } {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { in: v.in === true, out: v.out === true };
  } catch {
    return { in: false, out: false };
  }
}

export function PrivacyProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(load);

  useEffect(() => {
    const root = document.documentElement;
    root.toggleAttribute('data-hide-in', state.in);
    root.toggleAttribute('data-hide-out', state.out);
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode: just don't remember */ }
  }, [state]);

  const toggle = useCallback((side: 'in' | 'out') => setState((s) => ({ ...s, [side]: !s[side] })), []);
  return <Ctx.Provider value={{ hideIn: state.in, hideOut: state.out, toggle }}>{children}</Ctx.Provider>;
}

function EyeIcon({ off }: { off: boolean }) {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8Z" />
      <circle cx="8" cy="8" r="1.9" />
      {off && <path d="M2.5 13.5 13.5 2.5" />}
    </svg>
  );
}

/** Two switches in the sidebar: hide income, hide expenses. */
export function PrivacyToggles() {
  const { hideIn, hideOut, toggle } = usePrivacy();
  return (
    <div className="privacy" role="group" aria-label="Hide figures">
      <span className="privacy-label">Hide</span>
      <button type="button" className="privacy-btn" aria-pressed={hideIn} onClick={() => toggle('in')}
        title={hideIn ? 'Show income figures' : 'Blur income figures'}>
        <EyeIcon off={hideIn} /><span className="pv-long">Income</span><span className="pv-short" aria-hidden="true">In</span>
      </button>
      <button type="button" className="privacy-btn" aria-pressed={hideOut} onClick={() => toggle('out')}
        title={hideOut ? 'Show expense figures' : 'Blur expense figures'}>
        <EyeIcon off={hideOut} /><span className="pv-long">Expenses</span><span className="pv-short" aria-hidden="true">Out</span>
      </button>
    </div>
  );
}
