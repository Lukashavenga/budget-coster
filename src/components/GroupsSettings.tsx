import { useState } from 'react';
import { previousPlanKey, useStore } from '../lib/store';
import { monthKeyForDate, monthLabel } from '../lib/cycle';
import { eur, uid } from '../lib/format';
import { SWATCHES } from '../lib/seed';
import { haptic } from '../lib/haptics';
import { InlineText } from './InlineEdit';

/**
 * Manage the top-level groups in one quiet list: rename, colour, order, day-to-day, remove, add.
 * Names change in every month so history reads the same; everything else applies from the
 * current period onwards and leaves earlier months untouched.
 */
export function GroupsSettings() {
  const { data, dispatch } = useStore();
  const current = monthKeyForDate(new Date(), data.settings.paydayDay);
  const base = data.months[current] ? current : previousPlanKey(data, current);
  const plan = base ? data.months[base] : undefined;
  const [palette, setPalette] = useState<string | null>(null);
  const adults = data.settings.household?.adults ?? 1;
  const partner = data.settings.household?.partner || 'your partner';
  const [newName, setNewName] = useState('');

  if (!base || !plan) {
    return <p>There is no plan yet. Open the budget and start one first.</p>;
  }
  const from = base;
  const fromLabel = `${monthLabel(from).month} ${monthLabel(from).year}`;

  const remove = (id: string, name: string, lines: number) => {
    haptic('warning');
    const later = Object.keys(data.months).filter((k) => k > from).length;
    const ok = window.confirm(
      `Remove “${name}” (${lines} ${lines === 1 ? 'line' : 'lines'}) from ${fromLabel}${later ? ' onwards' : ''}?\n\n` +
      `Earlier months keep it as history. Spending recorded on it from ${fromLabel} on is removed too.`,
    );
    if (ok) dispatch({ type: 'deleteGroupFrom', from, groupId: id });
  };

  const add = () => {
    const name = newName.trim();
    if (!name) return;
    dispatch({
      type: 'addGroup', month: from,
      group: { id: uid(), name, color: SWATCHES[plan.groups.length % SWATCHES.length], dayToDay: false, lines: [] },
    });
    haptic('success');
    setNewName('');
  };

  return (
    <>
      <ul className="groups-list">
        {plan.groups.map((g, i) => {
          const total = g.lines.reduce((a, l) => a + l.plan, 0);
          return (
            <li key={g.id} className="gs-row">
              <div className="gs-main">
                <button
                  type="button"
                  className="gs-swatch"
                  style={{ background: g.color, boxShadow: `0 0 10px ${g.color}55` }}
                  aria-label={`Colour for ${g.name}`}
                  aria-expanded={palette === g.id}
                  onClick={() => { haptic('tap'); setPalette(palette === g.id ? null : g.id); }}
                />
                <span className="gs-name">
                  <InlineText value={g.name} label={`Name of ${g.name}`} onSave={(v) => dispatch({ type: 'renameGroupEverywhere', groupId: g.id, name: v })} />
                  <span className="gs-meta">{g.lines.length} {g.lines.length === 1 ? 'line' : 'lines'} · <span className="amt-out">{eur(total)}</span></span>
                </span>
                {adults > 1 ? (
                  <label className="gs-d2d" title={`Your share; ${partner} covers the rest`}>
                    <select
                      className="field gs-split"
                      value={String(g.split ?? 1)}
                      aria-label={`Your share of ${g.name}`}
                      onChange={(e) => { haptic('select'); dispatch({ type: 'updateGroupFrom', from, groupId: g.id, patch: { split: Number(e.target.value) === 1 ? undefined : Number(e.target.value) } }); }}
                    >
                      <option value="1">Just me</option>
                      <option value="0.75">Shared · mine 75%</option>
                      <option value="0.6">Shared · mine 60%</option>
                      <option value="0.5">Shared 50/50</option>
                      <option value="0.4">Shared · mine 40%</option>
                      <option value="0.25">Shared · mine 25%</option>
                    </select>
                  </label>
                ) : <span />}
                <label className="gs-d2d" title="Counts toward day-to-day left and shows first in Quick add">
                  <input
                    type="checkbox"
                    className="toggle sm"
                    role="switch"
                    checked={g.dayToDay}
                    onChange={(e) => { haptic('select'); dispatch({ type: 'updateGroupFrom', from, groupId: g.id, patch: { dayToDay: e.target.checked } }); }}
                  />
                  <span>Day-to-day</span>
                </label>
                <span className="gs-actions">
                  <button type="button" className="gs-icon" aria-label={`Move ${g.name} up`} disabled={i === 0}
                    onClick={() => { haptic('tap'); dispatch({ type: 'moveGroupFrom', from, groupId: g.id, dir: -1 }); }}>↑</button>
                  <button type="button" className="gs-icon" aria-label={`Move ${g.name} down`} disabled={i === plan.groups.length - 1}
                    onClick={() => { haptic('tap'); dispatch({ type: 'moveGroupFrom', from, groupId: g.id, dir: 1 }); }}>↓</button>
                  <button type="button" className="gs-icon danger" aria-label={`Remove ${g.name}`} onClick={() => remove(g.id, g.name, g.lines.length)}>×</button>
                </span>
              </div>
              {palette === g.id && (
                <div className="gs-palette" role="group" aria-label={`Colours for ${g.name}`}>
                  {SWATCHES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className="gs-color"
                      style={{ background: c }}
                      aria-label={c}
                      aria-pressed={c.toLowerCase() === g.color.toLowerCase()}
                      onClick={() => {
                        haptic('select');
                        dispatch({ type: 'updateGroupFrom', from, groupId: g.id, patch: { color: c } });
                        setPalette(null);
                      }}
                    />
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <form className="row-inline" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <input className="field" aria-label="New group name" placeholder="New group, e.g. Kids" value={newName} onChange={(e) => setNewName(e.target.value)} />
        <button className="btn btn-sm" type="submit" disabled={!newName.trim()}>Add group</button>
      </form>

      <p className="ip-muted">
        Renaming changes the name in every month, so your history reads the same. Colour, order, day-to-day and removing apply
        from {fromLabel} onwards. Earlier months stay as they were.
      </p>
    </>
  );
}
