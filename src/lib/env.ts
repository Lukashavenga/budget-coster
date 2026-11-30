/**
 * Build flavour. `npm run build:demo` sets VITE_DEMO=1 (see `.env.demo`): a static, local-only build
 * with a made-up household budget, no sign-in and no API calls. It is what the public demo runs.
 */
export const IS_DEMO = import.meta.env.VITE_DEMO === '1';

export const REPO_URL = 'https://github.com/lukashavenga/budget-coster';

/** The demo keeps its own copy in the browser, apart from a real budget on the same origin. */
export const storageKey = (key: string) => (IS_DEMO ? key.replace(/^coster-budget/, 'coster-budget-demo') : key);
