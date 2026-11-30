import { createContext, useContext } from 'react';
import type { User } from './auth';
import type { VaultKey } from './crypto';

/** The signed-in account and its key, for Settings → Account. Null when running without an account. */
export interface Account {
  user: User;
  vault: VaultKey;
  /** Switch to a new key (changed passphrase); the store re-encrypts and saves with it. */
  replaceKey: (vault: VaultKey, remember: boolean) => Promise<void>;
}

export const AccountCtx = createContext<Account | null>(null);
export const useAccount = () => useContext(AccountCtx);
