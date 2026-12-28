import type { ComponentProps } from 'react';
import { play } from '../haptics';
import { isFromTapSurface, TapSurface } from './TapSurface';

interface Props extends Omit<ComponentProps<'button'>, 'type'> {
  type?: 'button' | 'submit';
  feel?: 'tap' | 'more' | 'less';
}

/** Every button in the app, so that every one of them can be felt. */
export function Button({ type = 'button', feel = 'tap', disabled, onClick, children, ...rest }: Props) {
  return (
    <button
      {...rest}
      type={type}
      disabled={disabled}
      onClick={(event) => {
        play(feel);
        onClick?.(event);
        // A click passed on by the switch doesn't submit by itself.
        if (type === 'submit' && isFromTapSurface(event.target)) {
          event.currentTarget.form?.requestSubmit(event.currentTarget);
        }
      }}
    >
      {children}
      {!disabled && <TapSurface />}
    </button>
  );
}
