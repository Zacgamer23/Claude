import { useState } from 'react';
import type { Run } from '../App';
import { PlusIcon, ReorderIcon, SettingsIcon } from '../components/Icons';
import { ReorderList } from '../components/ReorderList';
import { reorderMachines } from '../db';
import { formatConfiguration, formatDay, formatPlates, type GymData, type Machine } from '../domain';
import { isInstalled, isIos } from '../pwa';
import { hrefFor, type Route } from '../router';

export function MachineSummary({ machine }: { machine: Machine }) {
  const { name, mainWeightKg, additionalPlateCount, updatedAt } = machine;
  return (
    <span className="machine__text">
      <span className="machine__top">
        <span className="machine__name">{name}</span>
        {mainWeightKg !== null && <span className="machine__date">{formatDay(updatedAt)}</span>}
      </span>
      {mainWeightKg === null ? (
        <span className="machine__unset">No weight yet</span>
      ) : (
        <span className="machine__value">
          <b>{mainWeightKg}</b> kg
          {additionalPlateCount > 0 && <span> + {formatPlates(additionalPlateCount)}</span>}
        </span>
      )}
    </span>
  );
}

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
  const [reordering, setReordering] = useState(false);

  return (
    <>
      <header className="home-header">
        <h1>Gym Log</h1>
        {!reordering && (
          <div className="home-header__tools">
            {machines.length > 1 && (
              <button type="button" className="icon-button" aria-label="Reorder" onClick={() => setReordering(true)}>
                <ReorderIcon />
              </button>
            )}
            <button
              type="button"
              className="icon-button"
              aria-label="Settings"
              onClick={() => go({ name: 'settings' })}
            >
              <SettingsIcon />
            </button>
          </div>
        )}
      </header>

      {applyUpdate && (
        <div className="update">
          A new version is ready.
          <button type="button" className="button button--quiet" onClick={applyUpdate}>
            Update
          </button>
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
      ) : reordering ? (
        <ReorderList machines={machines} onReorder={(ids) => run(() => reorderMachines(ids))} />
      ) : (
        <ul className="machines" aria-label="Machines">
          {machines.map((machine) => {
            const route: Route = { name: 'machine', id: machine.id };
            return (
              <li key={machine.id}>
                <a
                  className="machine"
                  href={hrefFor(route)}
                  aria-label={label(machine)}
                  onClick={(event) => {
                    event.preventDefault();
                    go(route);
                  }}
                >
                  <MachineSummary machine={machine} />
                </a>
              </li>
            );
          })}
        </ul>
      )}

      <footer className="toolbar">
        {reordering ? (
          <button type="button" className="button button--quiet" onClick={() => setReordering(false)}>
            Done
          </button>
        ) : (
          <button type="button" className="button" onClick={() => go({ name: 'new' })}>
            <PlusIcon />
            Add machine
          </button>
        )}
      </footer>
    </>
  );
}
