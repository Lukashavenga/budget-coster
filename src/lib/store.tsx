import { createContext, useCallback, useContext, useEffect, useReducer, useRef, useState, type ReactNode } from 'react';
import type { AppData, BankTxn, GrocerySandbox, Group, Line, MonthKey, MonthPlan, Settings, Txn } from './types';
import { normalizeData } from './migrate';
import { clearMeta, pull, push, readMeta, writeMeta, type SyncMeta, type SyncMode, type SyncState } from './sync';
import type { VaultKey } from './crypto';
import { seedData } from './seed';
import { demoData } from './demoData';
import { IS_DEMO, storageKey } from './env';
import { monthKeyForDate } from './cycle';
import { uid } from './format';
import { setHapticsEnabled } from './haptics';

const STORAGE_KEY = storageKey('coster-budget:v1');

/** What a browser with no budget yet starts from: the sample budget, or the demo household. */
export const sampleData = (): AppData => (IS_DEMO ? demoData() : seedData());

type Action =
  | { type: 'replace'; data: AppData }
  /** Adds months (and their spending) that aren't here yet; months already here are left alone. */
  | { type: 'merge'; data: AppData }
  | { type: 'settings'; patch: Partial<Settings> }
  | { type: 'addIncomeSource'; month: MonthKey; source: Line }
  | { type: 'updateIncomeSource'; month: MonthKey; id: string; patch: Partial<Omit<Line, 'id'>> }
  | { type: 'deleteIncomeSource'; month: MonthKey; id: string }
  | { type: 'createMonth'; month: MonthKey; from?: MonthKey }
  | { type: 'copyMonth'; from: MonthKey; to: MonthKey }
  | { type: 'addGroup'; month: MonthKey; group: Group }
  | { type: 'updateGroup'; month: MonthKey; groupId: string; patch: Partial<Omit<Group, 'id' | 'lines'>> }
  | { type: 'deleteGroup'; month: MonthKey; groupId: string }
  | { type: 'addLine'; month: MonthKey; groupId: string; line: Line }
  | { type: 'updateLine'; month: MonthKey; lineId: string; patch: Partial<Omit<Line, 'id'>> }
  | { type: 'deleteLine'; month: MonthKey; lineId: string }
  /** Group changes made from Settings. `from` = first month affected; earlier months stay as history. */
  | { type: 'renameGroupEverywhere'; groupId: string; name: string }
  /** Add a line (to an existing group) or a whole group to `from` and every later month that has a plan. */
  | { type: 'addLineFrom'; from: MonthKey; groupId: string; line: Line }
  | { type: 'addGroupFrom'; from: MonthKey; group: Group }
  | { type: 'updateGroupFrom'; from: MonthKey; groupId: string; patch: Partial<Pick<Group, 'color' | 'dayToDay' | 'split'>> }
  | { type: 'household'; adults: number; partner?: string }
  | { type: 'moveGroupFrom'; from: MonthKey; groupId: string; dir: -1 | 1 }
  /** Move a line to another group in `from` and every later month that has both. Its spends follow (they point at the line). */
  | { type: 'moveLineFrom'; from: MonthKey; lineId: string; toGroupId: string }
  | { type: 'deleteGroupFrom'; from: MonthKey; groupId: string }
  | { type: 'addTxn'; txn: Txn }
  | { type: 'deleteTxn'; id: string }
  /** Bank import: adds rows not seen before (by id). */
  | { type: 'bankAdd'; txns: BankTxn[] }
  | { type: 'bankStatus'; ids: string[]; status: 'new' | 'transfer' | 'ignored' }
  /** Accept reviewed rows: each either creates a budget transaction or links an existing one (e.g. a quick add). */
  | { type: 'bankAccept'; items: { bankId: string; create?: Txn; linkTxnId?: string; linkAmount?: number; learn?: [string, string] }[] }
  /** Undo an accepted row: removes the transaction it created, or unlinks the one it matched. */
  | { type: 'bankUndo'; bankId: string }
  | { type: 'bankOwnAccounts'; accounts: string[] }
  | { type: 'bankForgetRule'; key: string }
  /** Grocery sandbox edits. Never touches months or transactions. */
  | { type: 'grocerySandbox'; patch: Partial<GrocerySandbox> };

function clonePlan(p: MonthPlan): MonthPlan {
  return {
    incomeSources: p.incomeSources.map((l) => ({ ...l })),
    groups: p.groups.map((g) => ({ ...g, lines: g.lines.map((l) => ({ ...l })) })),
  };
}

/** Latest month with a plan before `month`, if any. */
export function previousPlanKey(data: AppData, month: MonthKey): MonthKey | undefined {
  return Object.keys(data.months).filter((k) => k < month).sort().pop();
}

function withMonth(data: AppData, month: MonthKey, fn: (p: MonthPlan) => MonthPlan): AppData {
  const p = data.months[month];
  if (!p) return data;
  return { ...data, months: { ...data.months, [month]: fn(p) } };
}

function mapMonths(data: AppData, which: (k: MonthKey) => boolean, fn: (p: MonthPlan, k: MonthKey) => MonthPlan): AppData {
  const months: AppData['months'] = {};
  for (const [k, p] of Object.entries(data.months)) months[k] = which(k) ? fn(p, k) : p;
  return { ...data, months };
}

function mapGroups(p: MonthPlan, fn: (g: Group) => Group): MonthPlan {
  return { ...p, groups: p.groups.map(fn) };
}

function reducer(data: AppData, a: Action): AppData {
  switch (a.type) {
    case 'replace':
      return a.data;
    case 'merge': {
      const added = Object.keys(a.data.months).filter((k) => !data.months[k]);
      const addedSet = new Set(added);
      const months = { ...data.months };
      for (const k of added) months[k] = a.data.months[k];
      const known = new Set(data.txns.map((t) => t.id));
      const txns = a.data.txns.filter((t) => addedSet.has(t.month) && !known.has(t.id));
      return { ...data, months, txns: [...data.txns, ...txns] };
    }
    case 'settings':
      return { ...data, settings: { ...data.settings, ...a.patch } };
    case 'addIncomeSource':
      return withMonth(data, a.month, (p) => ({ ...p, incomeSources: [...p.incomeSources, a.source] }));
    case 'updateIncomeSource':
      return withMonth(data, a.month, (p) => ({ ...p, incomeSources: p.incomeSources.map((s) => (s.id === a.id ? { ...s, ...a.patch } : s)) }));
    case 'deleteIncomeSource': {
      const next = withMonth(data, a.month, (p) => ({ ...p, incomeSources: p.incomeSources.filter((s) => s.id !== a.id) }));
      return unlinkBank({ ...next, txns: next.txns.filter((t) => !(t.month === a.month && t.lineId === a.id)) }, data);
    }
    case 'createMonth': {
      if (data.months[a.month]) return data;
      const src = a.from && data.months[a.from];
      return { ...data, months: { ...data.months, [a.month]: src ? clonePlan(src) : { incomeSources: [], groups: [] } } };
    }
    case 'copyMonth': {
      const src = data.months[a.from];
      if (!src) return data;
      return { ...data, months: { ...data.months, [a.to]: clonePlan(src) } };
    }
    case 'addGroup':
      return withMonth(data, a.month, (p) => ({ ...p, groups: [...p.groups, a.group] }));
    case 'updateGroup':
      return withMonth(data, a.month, (p) => mapGroups(p, (g) => (g.id === a.groupId ? { ...g, ...a.patch } : g)));
    case 'deleteGroup': {
      const g = data.months[a.month]?.groups.find((x) => x.id === a.groupId);
      const lineIds = new Set(g?.lines.map((l) => l.id));
      const next = withMonth(data, a.month, (p) => ({ ...p, groups: p.groups.filter((x) => x.id !== a.groupId) }));
      return unlinkBank({ ...next, txns: next.txns.filter((t) => !(t.month === a.month && lineIds.has(t.lineId))) }, data);
    }
    case 'addLine':
      return withMonth(data, a.month, (p) =>
        mapGroups(p, (g) => (g.id === a.groupId ? { ...g, lines: [...g.lines, a.line] } : g)),
      );
    case 'updateLine':
      return withMonth(data, a.month, (p) =>
        mapGroups(p, (g) => ({ ...g, lines: g.lines.map((l) => (l.id === a.lineId ? { ...l, ...a.patch } : l)) })),
      );
    case 'deleteLine': {
      const next = withMonth(data, a.month, (p) =>
        mapGroups(p, (g) => ({ ...g, lines: g.lines.filter((l) => l.id !== a.lineId) })),
      );
      return unlinkBank({ ...next, txns: next.txns.filter((t) => !(t.month === a.month && t.lineId === a.lineId)) }, data);
    }
    case 'addLineFrom':
      return mapMonths(data, (k) => k >= a.from, (p) =>
        p.groups.some((g) => g.id === a.groupId && !g.lines.some((l) => l.id === a.line.id))
          ? mapGroups(p, (g) => (g.id === a.groupId ? { ...g, lines: [...g.lines, { ...a.line }] } : g))
          : p);
    case 'addGroupFrom':
      return mapMonths(data, (k) => k >= a.from, (p) =>
        p.groups.some((g) => g.id === a.group.id) ? p : { ...p, groups: [...p.groups, { ...a.group, lines: a.group.lines.map((l) => ({ ...l })) }] });
    case 'renameGroupEverywhere':
      return mapMonths(data, () => true, (p) => mapGroups(p, (g) => (g.id === a.groupId ? { ...g, name: a.name } : g)));
    case 'updateGroupFrom': {
      const next = mapMonths(data, (k) => k >= a.from, (p) => mapGroups(p, (g) => (g.id === a.groupId ? { ...g, ...a.patch } : g)));
      return 'split' in a.patch ? syncPartnerSource(next, a.from) : next;
    }
    case 'household': {
      const next = { ...data, settings: { ...data.settings, household: { adults: a.adults, partner: a.partner?.trim() || undefined } } };
      return syncPartnerSource(next, '0000-00');
    }
    case 'moveGroupFrom':
      return mapMonths(data, (k) => k >= a.from, (p) => {
        const i = p.groups.findIndex((g) => g.id === a.groupId);
        const j = i + a.dir;
        if (i < 0 || j < 0 || j >= p.groups.length) return p;
        const groups = [...p.groups];
        [groups[i], groups[j]] = [groups[j], groups[i]];
        return { ...p, groups };
      });
    case 'moveLineFrom':
      return mapMonths(data, (k) => k >= a.from, (p) => {
        const line = p.groups.flatMap((g) => g.lines).find((l) => l.id === a.lineId);
        const target = p.groups.find((g) => g.id === a.toGroupId);
        if (!line || !target || target.lines.some((l) => l.id === a.lineId)) return p;
        return mapGroups(p, (g) =>
          g.id === a.toGroupId ? { ...g, lines: [...g.lines, line] } : { ...g, lines: g.lines.filter((l) => l.id !== a.lineId) });
      });
    case 'deleteGroupFrom': {
      const lineIds = new Set<string>();
      const next = mapMonths(data, (k) => k >= a.from, (p) => {
        p.groups.find((g) => g.id === a.groupId)?.lines.forEach((l) => lineIds.add(l.id));
        return { ...p, groups: p.groups.filter((g) => g.id !== a.groupId) };
      });
      return unlinkBank({ ...next, txns: next.txns.filter((t) => !(t.month >= a.from && lineIds.has(t.lineId))) }, data);
    }
    case 'addTxn':
      return { ...data, txns: [...data.txns, a.txn] };
    case 'deleteTxn':
      return unlinkBank({ ...data, txns: data.txns.filter((t) => t.id !== a.id) }, data);
    case 'bankAdd': {
      const known = new Set(data.bank.txns.map((t) => t.id));
      const fresh = a.txns.filter((t) => !known.has(t.id));
      return fresh.length ? { ...data, bank: { ...data.bank, txns: [...data.bank.txns, ...fresh] } } : data;
    }
    case 'bankStatus': {
      const ids = new Set(a.ids);
      return { ...data, bank: { ...data.bank, txns: data.bank.txns.map((t) => (ids.has(t.id) && t.status !== 'matched' ? { ...t, status: a.status } : t)) } };
    }
    case 'bankAccept': {
      let next = data;
      const rules = { ...data.bank.rules };
      const done = new Map<string, Pick<BankTxn, 'txnId' | 'link' | 'prevAmount'>>();
      const newAmount = new Map<string, number>(); // txnId -> bank amount
      const created: Txn[] = [];
      const linked = new Map<string, string>(); // txnId -> bankId
      for (const it of a.items) {
        if (it.create) {
          // A bank row in a period with no plan yet starts that period from the latest plan.
          if (!next.months[it.create.month]) {
            next = reducer(next, { type: 'createMonth', month: it.create.month, from: previousPlanKey(next, it.create.month) });
          }
          created.push({ ...it.create, bankId: it.bankId });
          done.set(it.bankId, { txnId: it.create.id, link: 'created' });
        } else if (it.linkTxnId) {
          linked.set(it.linkTxnId, it.bankId);
          const prev = next.txns.find((t) => t.id === it.linkTxnId)?.amount;
          if (it.linkAmount !== undefined) newAmount.set(it.linkTxnId, it.linkAmount);
          done.set(it.bankId, { txnId: it.linkTxnId, link: 'linked', ...(it.linkAmount !== undefined ? { prevAmount: prev } : {}) });
        }
        if (it.learn) rules[it.learn[0]] = it.learn[1];
      }
      return {
        ...next,
        txns: [...next.txns.map((t) => (linked.has(t.id) ? { ...t, bankId: linked.get(t.id), ...(newAmount.has(t.id) ? { amount: newAmount.get(t.id)! } : {}) } : t)), ...created],
        bank: {
          ...next.bank,
          rules,
          txns: next.bank.txns.map((b) => (done.has(b.id) ? { ...b, status: 'matched' as const, ...done.get(b.id) } : b)),
        },
      };
    }
    case 'bankUndo': {
      const b = data.bank.txns.find((x) => x.id === a.bankId);
      if (!b) return data;
      const txns = b.link === 'created'
        ? data.txns.filter((t) => t.id !== b.txnId)
        : data.txns.map((t) => (t.id === b.txnId ? { ...t, bankId: undefined, ...(b.prevAmount !== undefined ? { amount: b.prevAmount } : {}) } : t));
      return {
        ...data, txns,
        bank: { ...data.bank, txns: data.bank.txns.map((x) => (x.id === a.bankId ? { ...x, status: 'new' as const, txnId: undefined, link: undefined, prevAmount: undefined } : x)) },
      };
    }
    case 'bankOwnAccounts':
      return { ...data, bank: { ...data.bank, ownAccounts: a.accounts } };
    case 'bankForgetRule': {
      const rules = { ...data.bank.rules };
      delete rules[a.key];
      return { ...data, bank: { ...data.bank, rules } };
    }
    case 'grocerySandbox':
      return { ...data, sandbox: { ...data.sandbox, groceries: { ...data.sandbox.groceries, ...a.patch } } };
  }
}

export const PARTNER_SOURCE = 'inc-partner';
const partnerLabel = (data: AppData) => `${data.settings.household?.partner || 'Partner'}'s share`;

/**
 * Months (from `from` on) with a shared group get an automatic income source for the partner's share,
 * so their transfers have somewhere to land and the plan balances. It is removed again when nothing
 * is shared and no payment was recorded on it; its name follows the partner's name.
 */
function syncPartnerSource(data: AppData, from: MonthKey): AppData {
  const used = new Set(data.txns.filter((t) => t.lineId === PARTNER_SOURCE).map((t) => t.month));
  const name = partnerLabel(data);
  return mapMonths(data, (k) => k >= from, (p, k) => {
    const shared = p.groups.some((g) => (g.split ?? 1) < 1);
    const has = p.incomeSources.find((s) => s.id === PARTNER_SOURCE);
    if (shared && !has) return { ...p, incomeSources: [...p.incomeSources, { id: PARTNER_SOURCE, name, plan: 0, auto: 'partner' as const }] };
    if (!shared && has && !used.has(k)) {
      return { ...p, incomeSources: p.incomeSources.filter((s) => s.id !== PARTNER_SOURCE) };
    }
    if (has && has.name !== name) return { ...p, incomeSources: p.incomeSources.map((s) => (s.id === PARTNER_SOURCE ? { ...s, name } : s)) };
    return p;
  });
}

/** Bank rows whose budget transaction disappeared go back to the review inbox. */
function unlinkBank(next: AppData, prev: AppData): AppData {
  if (!prev.bank.txns.some((b) => b.txnId)) return next;
  const alive = new Set(next.txns.map((t) => t.id));
  let changed = false;
  const txns = next.bank.txns.map((b) => {
    if (b.status === 'matched' && b.txnId && !alive.has(b.txnId)) {
      changed = true;
      return { ...b, status: 'new' as const, txnId: undefined, link: undefined };
    }
    return b;
  });
  return changed ? { ...next, bank: { ...next.bank, txns } } : next;
}


/* ---------- The copy kept in this browser, and whose it is ---------- */

/** Owner of local-only data ("try it on this device"). */
export const LOCAL_OWNER = 'local';

/** Does this browser's copy belong to `owner`? Copies from before accounts (no owner) count as local-only. */
export function localBelongsTo(owner: string): boolean {
  const o = readMeta().owner ?? LOCAL_OWNER;
  return o === owner;
}

/** This browser's budget when it was made without an account, else null. */
export function readLocalOnlyBudget(): AppData | null {
  if (!localBelongsTo(LOCAL_OWNER)) return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? normalizeData(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

/** Puts a budget in this browser for `owner` before the store opens (after unlocking, or the one-time move). */
export function primeLocal(owner: string, data: AppData | null, version: number, dirty: boolean) {
  try {
    if (data) localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    else localStorage.removeItem(STORAGE_KEY);
  } catch { /* storage blocked: the store starts from the cloud copy */ }
  writeMeta({ version, dirty, owner });
}

/** Forget the budget in this browser (sign out, delete account, another person signing in). */
export function wipeLocal() {
  try { localStorage.removeItem(STORAGE_KEY); } catch { /* blocked */ }
  clearMeta();
}

function load(owner: string): AppData {
  if (!localBelongsTo(owner)) return sampleData();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = normalizeData(JSON.parse(raw));
      // A demo copy from an earlier visit has no plan for today's period: start the demo afresh.
      if (parsed && IS_DEMO && !parsed.months[monthKeyForDate(new Date(), parsed.settings.paydayDay)]) return demoData();
      if (parsed) return parsed;
    }
  } catch (e) {
    console.error('Could not read saved budget, starting fresh', e);
  }
  return sampleData();
}

export interface SyncInfo {
  mode: SyncMode;
  state: SyncState;
  user?: string;
  /** Shown once when another device's newer copy replaced unsaved local changes. */
  notice?: string;
}

interface Store {
  data: AppData;
  dispatch: (a: Action) => void;
  savedAt: number | null;
  saveError: string | null;
  sync: SyncInfo;
}

const Ctx = createContext<Store | null>(null);

/**
 * Holds the budget. Every change is saved to this browser at once (works offline) and, when the
 * Cloudflare API is available, to the cloud a moment later. Opening or refocusing the app pulls the
 * latest copy, so the phone and laptop stay in step. A save only lands on the version it was based
 * on; if another device saved first, its copy wins and you're told.
 */
export interface CloudAccount {
  userId: string;
  vault: VaultKey;
  /** The passphrase was changed on another device: this key no longer opens the budget. */
  onLocked: () => void;
  /** The session ended (signed out elsewhere, expired). */
  onSignedOut: () => void;
}

export function StoreProvider({ cloud, children }: { cloud: CloudAccount | null; children: ReactNode }) {
  const owner = cloud?.userId ?? LOCAL_OWNER;
  const [data, dispatch] = useReducer(reducer, owner, load);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [sync, setSync] = useState<SyncInfo>({ mode: cloud ? 'checking' : 'local', state: 'idle' });
  const cloudRef = useRef(cloud);
  cloudRef.current = cloud;
  const first = useRef(true);
  const meta = useRef<SyncMeta>(localBelongsTo(owner) ? { ...readMeta(), owner } : { version: 0, dirty: false, owner });
  /** The data object that came from the server; changes equal to it aren't pushed back. */
  const fromServer = useRef<AppData | null>(null);
  const pushing = useRef(false);
  const latest = useRef(data);
  latest.current = data;

  useEffect(() => {
    setHapticsEnabled(data.settings.haptics !== false);
  }, [data.settings.haptics]);

  const setMeta = (m: Omit<SyncMeta, 'owner'>) => { meta.current = { ...m, owner }; writeMeta(meta.current); };

  const applyServer = useCallback((d: AppData, version: number) => {
    fromServer.current = d;
    setMeta({ version, dirty: false });
    dispatch({ type: 'replace', data: d });
  }, []);

  const save = useCallback(async () => {
    const c = cloudRef.current;
    if (!c || pushing.current || !meta.current.dirty) return;
    pushing.current = true;
    setSync((s) => ({ ...s, state: 'saving' }));
    const sent = latest.current;
    const r = await push(sent, meta.current.version, c.vault);
    pushing.current = false;
    if (r.kind === 'ok') {
      setMeta({ version: r.version, dirty: latest.current !== sent });
      setSync((s) => ({ ...s, state: 'idle' }));
      setSavedAt(Date.now());
      if (latest.current !== sent) void save(); // changed while saving
    } else if (r.kind === 'conflict') {
      if (r.data) applyServer(r.data, r.version);
      setSync((s) => ({ ...s, state: 'idle', notice: 'Newer changes from another device were loaded; your last edit here was not saved.' }));
    } else if (r.kind === 'offline') {
      setSync((s) => ({ ...s, state: 'offline' }));
    } else if (r.kind === 'signed-out') {
      setSync((s) => ({ ...s, mode: 'signed-out', state: 'idle' }));
      c.onSignedOut();
    } else if (r.kind === 'locked') {
      setSync((s) => ({ ...s, state: 'idle' }));
      c.onLocked();
    } else {
      setSync((s) => ({ ...s, state: 'error' }));
      console.error('Cloud save failed:', r.message);
    }
  }, [applyServer]);

  const refresh = useCallback(async () => {
    const c = cloudRef.current;
    if (!c) return;
    const r = await pull(c.vault);
    if (r.kind === 'signed-out') { setSync({ mode: 'signed-out', state: 'idle' }); c.onSignedOut(); return; }
    if (r.kind === 'locked') { c.onLocked(); return; }
    if (r.kind === 'error') { setSync((s) => ({ ...s, mode: 'cloud', state: 'error' })); return; }
    if (r.kind === 'offline') { setSync((s) => ({ ...s, mode: s.mode === 'checking' ? 'cloud' : s.mode, state: 'offline' })); return; }
    setSync((s) => ({ ...s, mode: 'cloud', user: r.user, state: s.state === 'offline' ? 'idle' : s.state }));
    const m = meta.current;
    if (!r.data) {
      // First time in the cloud: upload what this device has.
      setMeta({ version: 0, dirty: true });
      void save();
    } else if (m.dirty && m.version === r.version) {
      void save(); // our offline edits sit on top of the current cloud copy
    } else if (r.version !== m.version || m.dirty) {
      applyServer(r.data, r.version);
    }
  }, [applyServer, save]);

  // Local copy, saved at once.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      if (localStorage.getItem(STORAGE_KEY) && localBelongsTo(owner)) return;
    }
    const t = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
        if (!localBelongsTo(owner)) writeMeta(meta.current);
        if (sync.mode !== 'cloud') setSavedAt(Date.now());
        setSaveError(null);
      } catch (e) {
        setSaveError('Could not save to this browser');
        console.error(e);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [data, sync.mode, owner]);

  // Cloud copy, saved shortly after you stop changing things.
  useEffect(() => {
    if (sync.mode !== 'cloud' || data === fromServer.current) return;
    if (!meta.current.dirty) setMeta({ ...meta.current, dirty: true });
    const t = setTimeout(() => void save(), 800);
    return () => clearTimeout(t);
  }, [data, sync.mode, save]);

  // A new key (passphrase changed in Settings): encrypt again and save with it.
  const lastVault = useRef(cloud?.vault);
  useEffect(() => {
    if (!cloud || lastVault.current === cloud.vault) return;
    lastVault.current = cloud.vault;
    setMeta({ version: meta.current.version, dirty: true });
    void save();
  }, [cloud, save]);

  // Pull on open, when the app comes back into view, and when the connection returns.
  const hasCloud = !!cloud;
  useEffect(() => {
    if (!hasCloud) return; // local-only: nothing to pull
    void refresh();
    const onFocus = () => { if (document.visibilityState === 'visible' && !meta.current.dirty) void refresh(); };
    const onOnline = () => { if (meta.current.dirty) void save(); else void refresh(); };
    document.addEventListener('visibilitychange', onFocus);
    window.addEventListener('online', onOnline);
    const retry = setInterval(() => { if (meta.current.dirty && navigator.onLine) void save(); }, 30_000);
    return () => {
      document.removeEventListener('visibilitychange', onFocus);
      window.removeEventListener('online', onOnline);
      clearInterval(retry);
    };
    // Only on/off matters here: a new key (changed passphrase) must not trigger a pull of the
    // copy still sealed with the old key; the re-save effect above handles it.
  }, [refresh, save, hasCloud]);

  return <Ctx.Provider value={{ data, dispatch, savedAt, saveError, sync }}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore must be used inside StoreProvider');
  return s;
}

export function newTxn(month: MonthKey, lineId: string, amount: number, date: string): Txn {
  return { id: uid(), month, lineId, amount, date, createdAt: Date.now() };
}
