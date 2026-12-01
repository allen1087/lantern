import { useState } from 'react';
import { KeyRound, Lock } from 'lucide-react';
import { useApp } from '../state/AppContext';
import { Lantern } from './Lantern';

export function LockGate({ children }: { children: React.ReactNode }) {
  const { journalUnlocked, unlockJournal, settings } = useApp();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  if (journalUnlocked) return <>{children}</>;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!pin.trim()) {
      setError('Enter your journal PIN.');
      return;
    }
    setChecking(true);
    const ok = await unlockJournal(pin.trim());
    setChecking(false);
    if (!ok) {
      setError('That PIN did not match. Nothing is lost — try again.');
      setPin('');
    }
  };

  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-12 text-center">
      <Lantern streak={0} size={110} reduceGlow={settings.reduceGlow} label="A lantern behind a closed door" />
      <h1 className="mt-4 font-display text-2xl">Your journal is locked</h1>
      <p className="mt-2 max-w-sm text-sm leading-relaxed muted">
        Your reflections are private by default. Enter your PIN to open the journal on this device.
      </p>
      <form onSubmit={submit} className="mt-6 w-full space-y-3 text-left">
        <label className="label" htmlFor="journal-pin">
          Journal PIN
        </label>
        <div className="flex gap-2">
          <input
            id="journal-pin"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            className="input flex-1 tracking-[0.4em]"
            value={pin}
            onChange={(event) => {
              setPin(event.target.value.replace(/\D/g, '').slice(0, 8));
              setError(null);
            }}
            aria-describedby={error ? 'pin-error' : undefined}
            autoFocus
          />
          <button type="submit" className="btn btn-primary" disabled={checking}>
            <Lock size={15} />
            {checking ? 'Checking…' : 'Unlock'}
          </button>
        </div>
        {error && (
          <p id="pin-error" role="alert" className="text-xs" style={{ color: '#E0A97B' }}>
            {error}
          </p>
        )}
        <p className="flex items-start gap-2 text-[11px] leading-relaxed muted">
          <KeyRound size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
          The PIN is stored as a hash in this browser only. It cannot be recovered, so keep a note somewhere safe.
        </p>
      </form>
    </div>
  );
}
