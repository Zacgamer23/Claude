import { hasTapticSwitch } from '../haptics';

/** True for the click that a TapSurface passes on after the tick. */
export function isFromTapSurface(target: EventTarget): boolean {
  return target instanceof HTMLInputElement && target.type === 'checkbox';
}

/**
 * Goes inside a button or link, which must be positioned. The finger lands on the label, and the
 * browser passes that trusted click on to the switch, which ticks. The label's own click is
 * stopped and the switch's is let through, so the control reacts exactly once and only after the
 * tick. That order matters: reacting first could remove the switch before it has ticked.
 *
 * The switch itself is never touched directly, because it would swallow the start of a scroll.
 */
export function TapSurface() {
  if (!hasTapticSwitch) return null;
  return (
    <label
      className="tap-surface"
      aria-hidden="true"
      onClick={(event) => {
        if (!isFromTapSurface(event.target)) event.stopPropagation();
      }}
    >
      {/* No tabIndex: with one, WebKit would move the focus here and close the keyboard. */}
      <input type="checkbox" {...{ switch: '' }} />
    </label>
  );
}
