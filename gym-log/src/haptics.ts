import { isIos } from './pwa';

/**
 * Haptics on the web, as far as each platform allows.
 *
 * iPhone  There is no vibration API. The one way to reach the Taptic Engine is a native
 *         switch (<input type="checkbox" switch>), which ticks when it changes. Since iOS 26.5
 *         only a real tap counts, so <TapSurface> lays a label for one over every control.
 *         That tick needs nothing from this file. iOS 18 to 26.4 also ticks for switches
 *         flipped from code, which adds the extra beats below; newer versions ignore them.
 * Android navigator.vibrate plays the full pattern.
 */
/** Where the switch is missing (before iOS 17.4) it is a plain hidden checkbox and does no harm. */
export const hasTapticSwitch = isIos();

type Feel = 'tap' | 'more' | 'less' | 'success' | 'remove' | 'lift' | 'slot' | 'drop';

/** Vibrate and pause lengths in ms. */
const VIBRATION: Record<Feel, number[]> = {
  tap: [10],
  more: [16],
  less: [9],
  success: [12, 60, 24],
  remove: [28, 50, 28, 50, 36],
  lift: [18],
  slot: [8],
  drop: [22],
};

/** When to add beats on iPhone, in ms. Feels that follow a tap already have their first one. */
const BEATS: Record<Feel, number[]> = {
  tap: [],
  more: [],
  less: [],
  success: [90],
  remove: [80, 160],
  lift: [0],
  slot: [0],
  drop: [0, 80],
};

let spare: HTMLLabelElement | null = null;

function flipSpareSwitch(): void {
  if (!spare) {
    spare = document.createElement('label');
    spare.className = 'spare-switch';
    spare.ariaHidden = 'true';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    spare.append(input);
    document.body.append(spare);
  }
  spare.click();
}

export function play(feel: Feel): void {
  if ('vibrate' in navigator) {
    navigator.vibrate(VIBRATION[feel]);
    return;
  }
  if (!hasTapticSwitch) return;
  for (const delay of BEATS[feel]) {
    if (delay === 0) flipSpareSwitch();
    else setTimeout(flipSpareSwitch, delay);
  }
}
