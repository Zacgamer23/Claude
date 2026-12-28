import type { ReactNode } from 'react';
import { BackIcon } from './Icons';

export function NavBar({ onBack, children }: { onBack: () => void; children?: ReactNode }) {
  return (
    <nav className="navbar">
      <button type="button" className="text-button navbar__back" onClick={onBack}>
        <BackIcon />
        Machines
      </button>
      {children}
    </nav>
  );
}
