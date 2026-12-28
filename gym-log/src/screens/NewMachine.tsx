import { useLayoutEffect, useRef, useState } from 'react';
import type { Run } from '../App';
import { CloseIcon } from '../components/Icons';
import { DayPicker } from '../components/DayPicker';
import { createMachine } from '../db';
import { MAX_NAME_LENGTH } from '../domain';
import { requestPersistentStorage } from '../pwa';

interface Props {
  days: string[];
  initialDay: string;
  run: Run;
  onClose: () => void;
}

export function NewMachineScreen({ days, initialDay, run, onClose }: Props) {
  const [name, setName] = useState('');
  const [day, setDay] = useState(days.includes(initialDay) ? initialDay : '');
  const [saving, setSaving] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  useLayoutEffect(() => nameRef.current?.focus(), []);

  const save = async () => {
    if (saving || name.trim() === '') return;
    setSaving(true);
    const saved = await run(() => createMachine(name, day));
    setSaving(false);
    if (saved) {
      requestPersistentStorage();
      onClose();
    }
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <nav className="navbar navbar--modal">
        <h1>New machine</h1>
        <button type="button" className="icon-button" aria-label="Cancel" onClick={onClose}>
          <CloseIcon />
        </button>
      </nav>
      <input
        ref={nameRef}
        className="name-input"
        type="text"
        aria-label="Name"
        placeholder="Machine name"
        autoComplete="off"
        autoCapitalize="words"
        enterKeyHint="done"
        maxLength={MAX_NAME_LENGTH}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <DayPicker days={days} value={day} onChange={setDay} />
      <button type="submit" className="button button--wide" disabled={name.trim() === '' || saving}>
        Add
      </button>
    </form>
  );
}
