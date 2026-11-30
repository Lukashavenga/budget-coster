import { useEffect, useState } from 'react';

export type Route = 'budget' | 'add' | 'review' | 'groceries' | 'settings';

function read(): Route {
  const h = window.location.hash.replace(/^#\/?/, '');
  if (h === 'add' || h === 'settings' || h === 'budget' || h === 'review' || h === 'groceries') return h;
  // No route yet: phones land on quick add, bigger screens on the full budget.
  return window.matchMedia('(max-width: 760px)').matches ? 'add' : 'budget';
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(read);
  useEffect(() => {
    const on = () => setRoute(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export const href = (r: Route) => `#/${r}`;
