import { Button } from './components/Button';
import { useCallback, useEffect, useState } from 'react';
import { Dialog } from './components/Dialog';
import { dayNames, groupByDay } from './days';
import { loadAll } from './db';
import type { GymData } from './domain';
import { registerServiceWorker } from './pwa';
import { useRouter } from './router';
import { Home } from './screens/Home';
import { MachineScreen } from './screens/Machine';
import { NewMachineScreen } from './screens/NewMachine';
import { SettingsScreen } from './screens/Settings';

/** Runs a change, then refreshes what is on screen. Resolves to false if it failed. */
export type Run = (change: () => Promise<unknown>) => Promise<boolean>;

function describe(error: unknown): string {
  if (error instanceof DOMException && error.name === 'QuotaExceededError')
    return 'This device is out of storage space.';
  if (error instanceof DOMException) return 'The browser’s storage didn’t respond.';
  return error instanceof Error ? error.message : 'Something went wrong.';
}

export function App() {
  const router = useRouter();
  const [data, setData] = useState<GymData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [applyUpdate, setApplyUpdate] = useState<(() => void) | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await loadAll());
      setLoadError(null);
    } catch (error) {
      setLoadError(describe(error));
    }
  }, []);

  useEffect(() => {
    void load();
    // Picks up changes made in another tab.
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [load]);

  useEffect(() => registerServiceWorker((apply) => setApplyUpdate(() => apply)), []);

  const run: Run = useCallback(async (change) => {
    try {
      await change();
      setData(await loadAll());
      return true;
    } catch (error) {
      setSaveError(describe(error));
      return false;
    }
  }, []);

  if (!data) {
    // Reading local data takes a few milliseconds, so there is no loading state to show.
    if (!loadError) return null;
    return (
      <main className="screen notice">
        <h1>Gym Log can’t open its storage</h1>
        <p>{loadError}</p>
        <p>
          Your data hasn’t been changed. Private browsing and full storage are the usual causes. Closing the app
          completely and opening it again often helps.
        </p>
        <Button className="button" onClick={() => void load()}>
          Try again
        </Button>
      </main>
    );
  }

  const { route } = router;
  const machine = route.name === 'machine' ? data.machines.find((m) => m.id === route.id) : undefined;

  const days = dayNames(groupByDay(data.machines));

  let screen;
  if (route.name === 'new') {
    screen = <NewMachineScreen days={days} initialDay={route.day ?? ''} run={run} onClose={router.back} />;
  } else if (route.name === 'settings') {
    screen = <SettingsScreen data={data} run={run} onBack={router.back} />;
  } else if (machine) {
    screen = <MachineScreen machine={machine} days={days} records={data.records} run={run} router={router} />;
  } else {
    screen = <Home data={data} run={run} go={router.go} applyUpdate={applyUpdate} />;
  }

  return (
    <>
      <main key={route.name === 'machine' ? route.id : route.name} className={`screen screen--${router.motion}`}>
        {screen}
      </main>
      {saveError && (
        <Dialog title="That didn’t work" placement="center" onClose={() => setSaveError(null)}>
          <p>{saveError} Nothing was changed.</p>
          <div className="dialog__stack">
            <Button className="button" data-autofocus onClick={() => setSaveError(null)}>
              OK
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}
