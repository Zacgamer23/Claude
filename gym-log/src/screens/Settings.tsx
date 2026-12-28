import { play } from '../haptics';
import { Button } from '../components/Button';
import { useRef, useState } from 'react';
import type { Run } from '../App';
import { BackupError, readBackupFile, saveBackupFile, type Backup } from '../backup';
import { Confirm } from '../components/Dialog';
import { BackIcon } from '../components/Icons';
import { replaceAll } from '../db';
import { formatFull, type GymData } from '../domain';
import { isInstalled, isIos } from '../pwa';

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const machineCount = (n: number) => count(n, 'machine', 'machines');

type Message = { kind: 'done' | 'error'; text: string };

export function SettingsScreen({ data, run, onBack }: { data: GymData; run: Run; onBack: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Backup | null>(null);
  const [message, setMessage] = useState<Message | null>(null);

  const exportBackup = async () => {
    setMessage(null);
    try {
      if (await saveBackupFile(data)) setMessage({ kind: 'done', text: 'Backup file created.' });
    } catch {
      setMessage({ kind: 'error', text: 'The backup file couldn’t be created. Try again.' });
    }
  };

  const chooseFile = async (file: File) => {
    setMessage(null);
    try {
      setPending(await readBackupFile(file));
    } catch (error) {
      const reason = error instanceof BackupError ? error.message : 'This file couldn’t be read.';
      setMessage({ kind: 'error', text: `${reason} Your data hasn’t changed.` });
    }
  };

  const restore = async (backup: Backup) => {
    setPending(null);
    if (await run(() => replaceAll(backup.data))) {
      play('success');
      setMessage({ kind: 'done', text: `Restored ${machineCount(backup.data.machines.length)}.` });
    }
  };

  return (
    <>
      <nav className="navbar">
        <Button className="icon-button icon-button--start" aria-label="Machines" onClick={onBack}>
          <BackIcon />
        </Button>
      </nav>
      <h1 className="title">Settings</h1>
      <h2 className="section-title">Backup</h2>
      <p>
        Your machines are stored only on this device. Deleting the app or clearing the browser’s data erases them, so
        export a backup now and then and keep the file somewhere safe.
      </p>
      <div className="actions">
        <Button
          className="button button--quiet"
          disabled={data.machines.length === 0}
          onClick={() => void exportBackup()}
        >
          Export backup
        </Button>
        <Button className="button button--quiet" onClick={() => fileRef.current?.click()}>
          Import backup
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          aria-label="Backup file"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = ''; // Lets the same file be chosen again.
            if (file) void chooseFile(file);
          }}
        />
      </div>
      <p className={message?.kind === 'error' ? 'error' : 'muted'} role="status">
        {message?.text}
      </p>
      {isIos() && !isInstalled() && (
        <p className="muted">
          You’re using Gym Log in the browser, which may erase its data after a period without visits. To install it,
          tap Share, then Add to Home Screen. The installed app starts empty: export here, then import there.
        </p>
      )}

      {pending && (
        <Confirm
          title={data.machines.length > 0 ? 'Replace everything?' : 'Import this backup?'}
          action={data.machines.length > 0 ? 'Replace' : 'Import'}
          destructive={data.machines.length > 0}
          onClose={() => setPending(null)}
          onConfirm={() => void restore(pending)}
        >
          {`This backup from ${formatFull(pending.exportedAt)} has ${machineCount(pending.data.machines.length)} and ${count(pending.data.records.length, 'history entry', 'history entries')}.`}
          {data.machines.length > 0 &&
            ` It will replace the ${machineCount(data.machines.length)} on this device, including all history.`}
        </Confirm>
      )}
    </>
  );
}
