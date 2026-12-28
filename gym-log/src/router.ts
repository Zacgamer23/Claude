import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

export type Route = { name: 'home' } | { name: 'new'; day?: string } | { name: 'settings' } | { name: 'machine'; id: string };
type Motion = 'forward' | 'back' | 'none';

/** Hash routes never reach the server, so refreshing works on GitHub Pages. */
export function hrefFor(route: Route): string {
  switch (route.name) {
    case 'home':
      return '#/';
    case 'machine':
      return `#/machine/${route.id}`;
    case 'new':
      return route.day ? `#/new/${encodeURIComponent(route.day)}` : '#/new';
    default:
      return `#/${route.name}`;
  }
}

export function parseHash(hash: string): Route {
  const machine = /^#\/machine\/([\w-]+)$/.exec(hash);
  if (machine?.[1]) return { name: 'machine', id: machine[1] };
  if (hash === '#/new') return { name: 'new' };
  const day = /^#\/new\/(.+)$/.exec(hash)?.[1];
  if (day) {
    try {
      return { name: 'new', day: decodeURIComponent(day) };
    } catch {
      return { name: 'new' };
    }
  }
  if (hash === '#/settings') return { name: 'settings' };
  return { name: 'home' };
}

/** How many in-app steps lie behind the current one. */
function depth(): number {
  const state: unknown = history.state;
  return typeof state === 'object' && state !== null && 'depth' in state && typeof state.depth === 'number'
    ? state.depth
    : 0;
}

export interface Router {
  route: Route;
  motion: Motion;
  go: (route: Route) => void;
  back: () => void;
  /** While set, leaving the screen calls this instead. */
  setGuard: (guard: (() => void) | null) => void;
}

export function useRouter(): Router {
  const [{ route, motion }, setLocation] = useState<{ route: Route; motion: Motion }>(() => ({
    route: parseHash(location.hash),
    motion: 'none',
  }));
  const current = useRef(route);
  const guard = useRef<(() => void) | null>(null);
  const pressedBack = useRef(false);
  const homeScroll = useRef(0);

  const show = useCallback((next: Route, how: Motion) => {
    if (current.current.name === 'home') homeScroll.current = window.scrollY;
    current.current = next;
    // Rendering inside the tap lets a focused field open the keyboard on iOS.
    flushSync(() => setLocation({ route: next, motion: how }));
    window.scrollTo(0, next.name === 'home' ? homeScroll.current : 0);
  }, []);

  useEffect(() => {
    history.scrollRestoration = 'manual';
    const onPop = () => {
      const next = parseHash(location.hash);
      if (hrefFor(next) === hrefFor(current.current)) return;
      if (guard.current) {
        // The browser has already moved, for example after a back swipe. Return, then ask.
        history.pushState({ depth: depth() + 1 }, '', hrefFor(current.current));
        pressedBack.current = false;
        guard.current();
        return;
      }
      // A swipe has its own animation; only our own back button needs one.
      show(next, pressedBack.current ? 'back' : 'none');
      pressedBack.current = false;
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [show]);

  const go = useCallback(
    (next: Route) => {
      history.pushState({ depth: depth() + 1 }, '', hrefFor(next));
      show(next, 'forward');
    },
    [show],
  );

  const back = useCallback(() => {
    if (guard.current) {
      guard.current();
    } else if (depth() > 0) {
      pressedBack.current = true;
      history.back();
    } else {
      history.replaceState(null, '', hrefFor({ name: 'home' }));
      show({ name: 'home' }, 'back');
    }
  }, [show]);

  const setGuard = useCallback((next: (() => void) | null) => {
    guard.current = next;
  }, []);

  return { route, motion, go, back, setGuard };
}
