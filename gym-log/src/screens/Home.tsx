import { isFromTapSurface, TapSurface } from '../components/TapSurface';
import { play } from '../haptics';
import { Button } from '../components/Button';
import { useState } from 'react';
import type { Run } from '../App';
import { PlusIcon, ReorderIcon, SettingsIcon } from '../components/Icons';
import { MachineSummary } from '../components/MachineSummary';
import { groupByDay } from '../days';
import { formatConfiguration, type GymData, type Machine } from '../domain';
import { isInstalled, isIos } from '../pwa';
import { hrefFor, type Route } from '../router';
import { Organize } from './Organize';

function label({ name, mainWeightKg, additionalPlateCount }: Machine): string {
  return `${name}, ${mainWeightKg === null ? 'no weight yet' : formatConfiguration({ mainWeightKg, additionalPlateCount })}`;
}

interface Props {
  data: GymData;
  run: Run;
  go: (route: Route) => void;
  applyUpdate: (() => void) | null;
}

export function Home({ data, run, go, applyUpdate }: Props) {
  const { machines } = data;
  const groups = groupByDay(machines);
  const byId = new Map(machines.map((m) => [m.id, m]));
  const [organizing, setOrganizing] = useState(false);

  return (
    <>
      <header className="home-header">
        <h1>Gym Log</h1>
        {!organizing && (
          <div className="home-header__tools">
            {machines.length > 0 && (
              <Button className="icon-button" aria-label="Organize" onClick={() => setOrganizing(true)}>
                <ReorderIcon />
              </Button>
            )}
            <Button className="icon-button" aria-label="Settings" onClick={() => go({ name: 'settings' })}>
              <SettingsIcon />
            </Button>
          </div>
        )}
      </header>

      {applyUpdate && (
        <div className="update">
          A new version is ready.
          <Button className="button button--quiet" onClick={applyUpdate}>
            Update
          </Button>
        </div>
      )}

      {machines.length === 0 ? (
        <div className="empty">
          <h2>No machines yet</h2>
          <p>Add a machine and the weight you use on it.</p>
          {isIos() && !isInstalled() && (
            <p>
              First, tap Share, then Add to Home Screen, and use Gym Log from there. Anything you enter in Safari stays
              in Safari.
            </p>
          )}
        </div>
      ) : organizing ? (
        <Organize machines={machines} run={run} onDone={() => setOrganizing(false)} />
      ) : (
        groups.map((group) =>
          group.ids.length === 0 ? null : (
            <section key={group.name ?? ''} className="machines">
              {groups.length > 1 && (
                <div className="day">
                  <h2 className={group.name === null ? 'day__name day__name--none' : 'day__name'}>
                    {group.name ?? 'No day'}
                  </h2>
                  {group.name !== null && (
                    <Button
                      className="icon-button"
                      aria-label={`Add machine to ${group.name}`}
                      onClick={() => go({ name: 'new', ...(group.name && { day: group.name }) })}
                    >
                      <PlusIcon />
                    </Button>
                  )}
                </div>
              )}
              <ul aria-label={group.name ?? (groups.length > 1 ? 'No day' : 'Machines')}>
                {group.ids.map((id) => {
                  const machine = byId.get(id);
                  if (!machine) return null;
                  const route: Route = { name: 'machine', id };
                  return (
                    <li key={id}>
                      <a
                        className="machine"
                        href={hrefFor(route)}
                        aria-label={label(machine)}
                        onClick={(event) => {
                          play('tap');
                          // The switch's click never follows the link, and has to keep its own effect.
                          if (!isFromTapSurface(event.target)) event.preventDefault();
                          go(route);
                        }}
                      >
                        <MachineSummary machine={machine} />
                        <TapSurface />
                      </a>
                    </li>
                  );
                })}
              </ul>
            </section>
          ),
        )
      )}

      {!organizing && (
        <footer className="toolbar">
          <Button className="button" onClick={() => go({ name: 'new' })}>
            <PlusIcon />
            Add machine
          </Button>
        </footer>
      )}
    </>
  );
}
