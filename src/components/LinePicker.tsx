import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import type { MonthPlan } from '../lib/types';
import { haptic } from '../lib/haptics';

export interface NewTarget {
  /** existing group to add the line to, or null to make a new group */
  groupId: string | null;
  groupName: string;
  name: string;
}

interface Props {
  plan: MonthPlan | undefined;
  value: string;
  /** Money in: income sources are listed first. */
  incoming: boolean;
  suggestion?: { id: string; hint: string };
  label: string;
  onPick: (id: string) => void;
  /** Creates the line (and group) and returns the new line id. */
  onCreate: (t: NewTarget) => string | null;
}

interface Item { id: string; name: string; group: string; color: string }
interface Section { id: string; name: string; color: string; items: Item[]; canAdd: boolean }

const INCOME_COLOR = 'var(--accent-strong)';

/**
 * Searchable line picker: a button that opens a popover listing lines by group, with the suggestion
 * on top, type-to-filter, keyboard control, and creating a new line or group in place.
 */
export function LinePicker({ plan, value, incoming, suggestion, label, onPick, onCreate }: Props) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const [adding, setAdding] = useState<{ groupId: string | null; groupName: string; name: string } | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number; width: number; up: boolean } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const listId = useId();

  const sections: Section[] = useMemo(() => {
    if (!plan) return [];
    const income: Section = {
      id: '__income', name: 'Income', color: INCOME_COLOR, canAdd: false,
      items: plan.incomeSources.map((s) => ({ id: s.id, name: s.name, group: 'Income', color: INCOME_COLOR })),
    };
    const groups: Section[] = plan.groups.map((g) => ({
      id: g.id, name: g.name, color: g.color, canAdd: true,
      items: g.lines.map((l) => ({ id: l.id, name: l.name, group: g.name, color: g.color })),
    }));
    return incoming ? [income, ...groups] : [...groups, income];
  }, [plan, incoming]);

  const all = useMemo(() => sections.flatMap((s) => s.items), [sections]);
  const selected = all.find((i) => i.id === value);
  const needle = q.trim().toLowerCase();
  const filtered = sections
    .map((s) => ({ ...s, items: s.items.filter((i) => !needle || i.name.toLowerCase().includes(needle) || s.name.toLowerCase().includes(needle)) }))
    .filter((s) => s.items.length || (!needle && s.canAdd));
  const sug = suggestion && !needle ? all.find((i) => i.id === suggestion.id) : undefined;
  const flat: Item[] = [...(sug ? [sug] : []), ...filtered.flatMap((s) => s.items)];
  const exact = needle && all.some((i) => i.name.toLowerCase() === needle);

  const close = () => { setOpen(false); setQ(''); setAdding(null); btn.current?.focus(); };
  const choose = (id: string) => { haptic('select'); onPick(id); close(); };

  // Position under the button (or above when there's no room), in a portal so lists don't clip it.
  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const r = btn.current.getBoundingClientRect();
    const width = Math.max(280, r.width);
    const left = Math.min(r.left, window.innerWidth - width - 12);
    const spaceBelow = window.innerHeight - r.bottom;
    const up = spaceBelow < 320 && r.top > spaceBelow;
    setPos({ top: up ? r.top - 6 : r.bottom + 6, left, width, up });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    search.current?.focus({ preventScroll: true });
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!pop.current?.contains(t) && !btn.current?.contains(t)) { setOpen(false); setQ(''); setAdding(null); }
    };
    const onScroll = (e: Event) => { if (!pop.current?.contains(e.target as Node)) { setOpen(false); setAdding(null); } };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('scroll', onScroll, true);
    return () => { window.removeEventListener('pointerdown', onDown); window.removeEventListener('scroll', onScroll, true); };
  }, [open]);

  useEffect(() => { setActive(0); }, [q]);
  // Keep the highlighted row visible by scrolling the list only (scrollIntoView would also scroll
  // the page, which closes the popover).
  useEffect(() => {
    const list = pop.current?.querySelector<HTMLElement>('.lp-list');
    const el = list?.querySelector<HTMLElement>('[data-active="true"]');
    if (!list || !el) return;
    const top = el.offsetTop - list.offsetTop;
    if (top < list.scrollTop) list.scrollTop = top - 28;
    else if (top + el.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = top + el.offsetHeight - list.clientHeight + 4;
  }, [active]);

  const startAdd = (groupId: string | null, groupName: string, name = '') => { haptic('tap'); setAdding({ groupId, groupName, name }); };
  const submitAdd = () => {
    if (!adding) return;
    const id = onCreate({ groupId: adding.groupId, groupName: adding.groupName, name: adding.name });
    if (id) { onPick(id); close(); }
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); if (adding) setAdding(null); else close(); return; }
    if (adding) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(flat.length - 1, a + 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    if (e.key === 'Enter') { e.preventDefault(); if (flat[active]) choose(flat[active].id); }
  };

  let idx = -1;
  const row = (i: Item, key: string, hint?: string) => {
    idx += 1;
    const n = idx;
    return (
      <li key={key} role="option" aria-selected={i.id === value} data-active={n === active}
        className={`lp-item${n === active ? ' active' : ''}${i.id === value ? ' chosen' : ''}`}
        onMouseEnter={() => setActive(n)} onClick={() => choose(i.id)}>
        <span className="lp-dot" style={{ background: i.color }} />
        <span className="lp-name">{i.name}</span>
        {hint ? <span className="lp-hint">{hint}</span> : i.id === value ? <span className="lp-hint">✓</span> : null}
      </li>
    );
  };

  return (
    <>
      <button
        ref={btn}
        type="button"
        className={`lp-trigger${selected ? '' : ' is-unset'}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label}
        onClick={() => { haptic('tap'); setOpen((o) => !o); }}
      >
        {selected && <span className="lp-dot" style={{ background: selected.color }} />}
        <span className="lp-trigger-text">
          {selected ? <>{selected.name}<span className="lp-trigger-group">{selected.group}</span></> : 'Choose a line…'}
        </span>
        <span className="lp-chev" aria-hidden="true">▾</span>
      </button>

      {open && pos && createPortal(
        <div
          ref={pop}
          className={`lp-pop${pos.up ? ' up' : ''}`}
          style={{ left: pos.left, width: pos.width, ...(pos.up ? { bottom: window.innerHeight - pos.top } : { top: pos.top }) }}
          onKeyDown={onKey}
        >
          <div className="lp-search">
            <input ref={search} className="field" placeholder="Search, or type a new line…" value={q}
              onChange={(e) => setQ(e.target.value)} aria-label="Search lines" aria-controls={listId} />
          </div>

          <ul id={listId} role="listbox" className="lp-list" aria-label={label}>
            {sug && (
              <>
                <li className="lp-head" role="presentation">Suggested</li>
                {row(sug, 'sug-' + sug.id, suggestion?.hint)}
              </>
            )}
            {filtered.map((s) => (
              <li key={s.id} role="presentation" className="lp-section">
                <div className="lp-head"><span className="lp-dot" style={{ background: s.color }} />{s.name}</div>
                <ul role="group" aria-label={s.name}>
                  {s.items.map((i) => row(i, i.id))}
                  {s.canAdd && !needle && (
                    adding && adding.groupId === s.id ? (
                      <li className="lp-add-form">
                        <input className="field" autoFocus placeholder={`New line in ${s.name}`} value={adding.name}
                          onChange={(e) => setAdding({ ...adding, name: e.target.value })}
                          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); submitAdd(); } }} />
                        <button type="button" className="btn btn-sm" onClick={submitAdd}>Add</button>
                      </li>
                    ) : (
                      <li className="lp-add" onClick={() => startAdd(s.id, s.name)}>+ New line</li>
                    )
                  )}
                </ul>
              </li>
            ))}
            {!flat.length && !needle && <li className="lp-empty">No lines yet.</li>}
          </ul>

          {needle && !exact && !adding && (
            <div className="lp-create">
              <span className="lp-create-label">Create “{q.trim()}” in</span>
              <div className="lp-chips">
                {sections.filter((s) => s.canAdd).map((s) => (
                  <button key={s.id} type="button" className="lp-chip"
                    onClick={() => { const id = onCreate({ groupId: s.id, groupName: s.name, name: q.trim() }); if (id) { onPick(id); close(); } }}>
                    <span className="lp-dot" style={{ background: s.color }} />{s.name}
                  </button>
                ))}
                <button type="button" className="lp-chip ghost" onClick={() => startAdd(null, '', q.trim())}>New group…</button>
              </div>
            </div>
          )}

          {adding && adding.groupId === null && (
            <div className="lp-create">
              <span className="lp-create-label">New group</span>
              <input className="field" autoFocus placeholder="Group, e.g. House purchase" value={adding.groupName}
                onChange={(e) => setAdding({ ...adding, groupName: e.target.value })} />
              <input className="field" placeholder="Line, e.g. Valuation report" value={adding.name}
                onChange={(e) => setAdding({ ...adding, name: e.target.value })}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); submitAdd(); } }} />
              <div className="lp-create-actions">
                <button type="button" className="btn btn-sm" onClick={submitAdd}>Create</button>
                <button type="button" className="link-btn" onClick={() => setAdding(null)}>Cancel</button>
              </div>
            </div>
          )}

          {!needle && !adding && (
            <button type="button" className="lp-newgroup" onClick={() => startAdd(null, '')}>+ New group…</button>
          )}
        </div>,
        document.body,
      )}
    </>
  );
}
