import { useCallback, useEffect, useMemo, useState } from 'react';
import { AccountCtx } from './lib/account';
import { StoreProvider, type CloudAccount } from './lib/store';
import { PrivacyProvider } from './lib/privacy';
import { useRoute } from './lib/router';
import { AuthProvider, isLocalOnly, useAuth, type User } from './lib/auth';
import { forgetKeys, recallKey, rememberKey, type VaultKey } from './lib/crypto';
import { Fog, Shell } from './components/Shell';
import { BudgetPage } from './pages/BudgetPage';
import { QuickAddPage } from './pages/QuickAddPage';
import { SettingsPage } from './pages/SettingsPage';
import { ReviewPage } from './pages/ReviewPage';
import { GroceriesPage } from './pages/GroceriesPage';
import { SignInPage } from './pages/SignInPage';
import { UnlockPage } from './pages/UnlockPage';

function Routes() {
  const route = useRoute();
  if (route === 'add') return <QuickAddPage />;
  return (
    <Shell route={route}>
      <div key={route} className="page-stack page-enter">
        {route === 'settings' ? <SettingsPage /> : route === 'review' ? <ReviewPage /> : route === 'groceries' ? <GroceriesPage /> : <BudgetPage />}
      </div>
    </Shell>
  );
}

const onSignInLink = () => /^#\/?signin\?/.test(window.location.hash);

/** Signed in: open the budget with the remembered key, or ask for the passphrase. */
function SignedIn({ user }: { user: User }) {
  const { refresh } = useAuth();
  const [vault, setVault] = useState<VaultKey | null | undefined>(undefined); // undefined = still looking
  const [reason, setReason] = useState<string>();

  useEffect(() => {
    let live = true;
    void recallKey(user.id).then((k) => { if (live) setVault(k ?? null); });
    return () => { live = false; };
  }, [user.id]);

  const onLocked = useCallback(() => {
    void forgetKeys();
    setReason('Your passphrase was changed on another device. Type the new one to keep going.');
    setVault(null);
  }, []);

  const replaceKey = useCallback(async (next: VaultKey, remember: boolean) => {
    await forgetKeys();
    if (remember) await rememberKey(user.id, next);
    setVault(next);
  }, [user.id]);

  const cloud = useMemo<CloudAccount | null>(
    () => (vault ? { userId: user.id, vault, onLocked, onSignedOut: () => void refresh() } : null),
    [vault, user.id, onLocked, refresh],
  );

  if (vault === undefined) return <Fog />;
  if (!vault || !cloud) return <UnlockPage user={user} reason={reason} onUnlocked={(k) => { setReason(undefined); setVault(k); }} />;
  return (
    <AccountCtx.Provider value={{ user, vault, replaceKey }}>
      <StoreProvider key={user.id} cloud={cloud}>
        <Routes />
      </StoreProvider>
    </AccountCtx.Provider>
  );
}

function Gate() {
  const { state } = useAuth();
  if (state.status === 'loading') return <Fog />;
  if (state.status === 'signed-in') return <SignedIn user={state.user} />;
  // No API (plain `vite` dev server) or "try it on this device": local-only, like before accounts.
  if (state.status === 'no-api' || (isLocalOnly() && !onSignInLink())) {
    return <StoreProvider key="local" cloud={null}><Routes /></StoreProvider>;
  }
  return <SignInPage />;
}

export default function App() {
  return (
    <AuthProvider>
      <PrivacyProvider>
        <Gate />
      </PrivacyProvider>
    </AuthProvider>
  );
}
