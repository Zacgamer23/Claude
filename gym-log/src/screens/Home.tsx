import { useState } from 'react';
import type { Run } from '../App';
import { PlusIcon } from '../components/Icons';
import { ReorderList } from '../components/ReorderList';
import { reorderMachines } from '../db';
import { formatConfiguration, formatPlates, formatDay, type GymData, type Machine } from '../domain';
import { isInstalled, isIos } from '../pwa';
import { hrefFor, type Route } from '../router';

export function MachineSummary({ machine }: { machine: Machine }) {
  const { name, mainWeightKg, additionalPlateCount, updatedAt } = machine;
  return (
    <>
      <span className="machine__text">
        <span className="machine__name">{name}</span>
        <span className="machine__date">{mainWeightKg === null ? 'No weight yet' : formatDay(updatedAt)}</span>
      </span>
      {mainWeightKg !== null && (
        <span className="machine__values">
          <span className="machine__weight">
            {mainWeightKg}
            <small> kg</small>
          </span>
          {additionalPlateCount > 0 && <span className="machine__plates"> + {formatPlates(additionalPlateCount)}</span>}
        </span>
      )}
    </>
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
        <button type="button" className="text-button" onClick={() => go({ name: 'backup' })}>
          Backup
        </button>
      </header>

      {applyUpdate && (
        <p className="update">
          A new version is ready.
          <button type="button" className="text-button" onClick={applyUpdate}>
            Update
          </button>
        </p>
      )}

      {machines.length === 0 ? (
        <div className="empty">
          <h2>No machines yet</h2>
          <p>Add the first machine you use and the weight you have on it.</p>
          {isIos() && !isInstalled() && (
            <p>
              Before you start, tap Share, then Add to Home Screen, and use Gym Log from there. Anything you enter in
              Safari stays in Safari.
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
          <>
            <span className="toolbar__hint">Drag to reorder</span>
            <button type="button" className="text-button text-button--strong" onClick={() => setReordering(false)}>
              Done
            </button>
          </>
        ) : (
          <>
            <button type="button" className="text-button text-button--strong" onClick={() => go({ name: 'new' })}>
              <PlusIcon />
              Add machine
            </button>
            {machines.length > 1 && (
              <button type="button" className="text-button" onClick={() => setReordering(true)}>
                Reorder
              </button>
            )}
          </>
        )}
      </footer>
    </>
  );
}
