import { formatDay, formatPlates, type Machine } from '../domain';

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
