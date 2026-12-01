import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  Download,
  FileText,
  KeyRound,
  Laptop,
  LogOut,
  ShieldCheck,
  Sparkles,
  Sun,
  Moon,
  Trash2,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { db } from '../lib/db';
import { Avatar, Callout, InlineSpinner, Modal, PageHeader, Section, Segmented } from '../components/ui';
import { LENSES, getLens } from '../data/lenses';
import { localModelProvider, ruleBasedProvider } from '../lib/ai';
import { hashPin, pinStrength, verifyPin } from '../lib/pin';
import { downloadJournalMarkdown, downloadJournalPdf } from '../lib/export';
import { resetSampleData } from '../data/seed';
import type { Entry } from '../types/models';
import { formatDate, pluralize } from '../lib/utils';

export default function SettingsPage() {
  const { user, users, settings, updateSettings, signOut } = useApp();
  const navigate = useNavigate();

  const entries = useLiveQuery(
    async () => {
      if (!user) return [] as Entry[];
      const rows = await db.entries.where('studentId').equals(user.id).toArray();
      return rows.sort((a, b) => a.date.localeCompare(b.date));
    },
    [user?.id],
    [] as Entry[],
  );

  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinMessage, setPinMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const [download, setDownload] = useState<{ active: boolean; progress: number; message: string }>({
    active: false,
    progress: 0,
    message: '',
  });
  const [modelError, setModelError] = useState<string | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  if (!user) return null;

  const adviser = user.adviserId ? (users ?? []).find((candidate) => candidate.id === user.adviserId) : undefined;
  const localReady = localModelProvider.isReady();
  const provider = settings.aiProvider === 'local' ? localModelProvider : ruleBasedProvider;

  const savePin = async () => {
    setPinMessage(null);
    if (settings.pinHash) {
      const ok = await verifyPin(currentPin, settings.pinHash);
      if (!ok) {
        setPinMessage({ tone: 'error', text: 'Your current PIN did not match.' });
        return;
      }
    }
    const strength = pinStrength(newPin);
    if (!strength.ok) {
      setPinMessage({ tone: 'error', text: strength.message });
      return;
    }
    if (newPin !== confirmPin) {
      setPinMessage({ tone: 'error', text: 'The two PIN entries do not match.' });
      return;
    }
    await updateSettings({ pinHash: await hashPin(newPin) });
    setCurrentPin('');
    setNewPin('');
    setConfirmPin('');
    setPinMessage({
      tone: 'ok',
      text: 'PIN saved. The journal will ask for it when you return.',
    });
  };

  const removePin = async () => {
    setPinMessage(null);
    const ok = await verifyPin(currentPin, settings.pinHash);
    if (!ok) {
      setPinMessage({ tone: 'error', text: 'Enter your current PIN to remove the lock.' });
      return;
    }
    await updateSettings({ pinHash: null });
    setCurrentPin('');
    setPinMessage({ tone: 'ok', text: 'Journal lock removed.' });
  };

  const startDownload = async () => {
    setModelError(null);
    setDownload({ active: true, progress: 0, message: 'Contacting the model host…' });
    try {
      await localModelProvider.initialize((message, progress) => {
        setDownload({ active: true, progress, message });
      });
      await updateSettings({ aiProvider: 'local', aiEnabled: true });
      setDownload({ active: false, progress: 1, message: 'Model ready on this device.' });
    } catch (error) {
      console.error(error);
      setDownload({ active: false, progress: 0, message: '' });
      setModelError(
        'The on-device model could not be downloaded. Check your connection and try again — LANTERN will keep using offline templates in the meantime.',
      );
    }
  };

  const exportEntries = async (format: 'md' | 'pdf') => {
    if (!user || entries.length === 0) return;
    if (format === 'md') downloadJournalMarkdown(entries, user);
    else await downloadJournalPdf(entries, user);
  };

  const doReset = async () => {
    setResetting(true);
    await resetSampleData();
    window.location.assign('/');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Settings"
        title="Your pace, your privacy"
        description="Your journal stays in this browser; your account and public discussion posts live on the department server. These controls decide what opens, what is generated, and what leaves."
      />

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <Section title="Account">
            <div className="flex items-center gap-3">
              <Avatar name={user.name} size={44} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{user.name}</p>
                <p className="text-[11px] muted">{user.email}</p>
                <p className="mt-0.5 text-[10px] uppercase tracking-wide" style={{ color: 'var(--gold-soft)' }}>
                  {user.role === 'faculty' ? 'Faculty / Adviser' : user.role === 'admin' ? 'Department Admin' : 'Student'}
                  {user.program ? ` · ${user.program}` : user.title ? ` · ${user.title}` : ''}
                </p>
              </div>
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => navigate('/account')}>
                <ShieldCheck size={13} />
                Account
              </button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-quiet btn-sm"
                onClick={() => {
                  void signOut().then(() => navigate('/'));
                }}
              >
                <LogOut size={13} />
                Sign out
              </button>
            </div>
            <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-2">
              <div className="rounded-lg border p-3" style={{ borderColor: 'var(--border)' }}>
                <dt className="text-[10px] uppercase tracking-wide muted">Department</dt>
                <dd className="mt-0.5">{user.department}, MSU-IIT</dd>
              </div>
              {user.role === 'student' && (
                <div className="rounded-lg border p-3" style={{ borderColor: 'var(--border)' }}>
                  <dt className="text-[10px] uppercase tracking-wide muted">Adviser</dt>
                  <dd className="mt-0.5">{adviser?.name ?? 'Not assigned'}</dd>
                </div>
              )}
            </dl>
          </Section>

          <Section title="Appearance" description="Navy is the default; the light mode uses the same palette on paper.">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium">Theme</p>
                <p className="text-[11px] muted">Applies across the whole repository.</p>
              </div>
              <Segmented
                label="Theme"
                value={settings.theme}
                onChange={(theme) => void updateSettings({ theme })}
                options={[
                  { value: 'dark', label: 'Dark navy' },
                  { value: 'light', label: 'Light paper' },
                ]}
              />
            </div>
            <div className="mt-4 flex items-center justify-between gap-3 border-t pt-4" style={{ borderColor: 'var(--border)' }}>
              <div>
                <p className="text-sm font-medium">Calm lantern</p>
                <p className="text-[11px] muted">Reduce the halo animation and glow intensity.</p>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[var(--lantern)]"
                  checked={settings.reduceGlow}
                  onChange={(event) => void updateSettings({ reduceGlow: event.target.checked })}
                />
                <span>{settings.reduceGlow ? 'Calm' : 'Full glow'}</span>
              </label>
            </div>
            <div className="mt-3 flex items-center gap-2 text-[10px] muted">
              {settings.theme === 'dark' ? <Moon size={12} /> : <Sun size={12} />}
              Respects <code>prefers-reduced-motion</code> as well.
            </div>
          </Section>

          {user.role === 'student' && (
            <Section title="Journal lens" description="The default philosophical frame for new entries. You can switch it inside any entry.">
              <label className="label" htmlFor="default-lens">Default lens</label>
              <select
                id="default-lens"
                className="select max-w-sm"
                value={settings.defaultLens}
                onChange={(event) => void updateSettings({ defaultLens: event.target.value as typeof settings.defaultLens })}
              >
                {LENSES.map((lens) => (
                  <option key={lens.id} value={lens.id}>{lens.name}</option>
                ))}
              </select>
              <p className="mt-2 text-[11px] leading-relaxed muted">{getLens(settings.defaultLens).summary}</p>
              <p className="mt-1 text-[10px] muted">{getLens(settings.defaultLens).practice}</p>
            </Section>
          )}

          <Section
            title="Privacy lock"
            description="A PIN gate for the journal on this device. It does not encrypt your entries."
          >
            <div className="flex items-start gap-2 rounded-lg border p-3" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--input)' }}>
              <ShieldCheck size={16} className="mt-0.5 shrink-0" style={{ color: 'var(--gold-soft)' }} aria-hidden="true" />
              <p className="text-[11px] leading-relaxed muted">
                The PIN is stored as a SHA-256 hash in this browser. It keeps a passer-by out of the journal, but
                anyone with full access to this device’s storage could still read the database. Treat it as a
                curtain, not a vault.
              </p>
            </div>

            <form
              className="mt-4 space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                void savePin();
              }}
            >
              {settings.pinHash && (
                <div>
                  <label className="label" htmlFor="current-pin">Current PIN</label>
                  <input
                    id="current-pin"
                    type="password"
                    inputMode="numeric"
                    className="input max-w-[200px] tracking-[0.3em]"
                    value={currentPin}
                    onChange={(event) => setCurrentPin(event.target.value.replace(/\D/g, '').slice(0, 8))}
                    autoComplete="off"
                  />
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="new-pin">{settings.pinHash ? 'New PIN' : 'Set a PIN'}</label>
                  <input
                    id="new-pin"
                    type="password"
                    inputMode="numeric"
                    className="input tracking-[0.3em]"
                    value={newPin}
                    onChange={(event) => setNewPin(event.target.value.replace(/\D/g, '').slice(0, 8))}
                    placeholder="4–8 digits"
                    autoComplete="new-password"
                  />
                </div>
                <div>
                  <label className="label" htmlFor="confirm-pin">Confirm PIN</label>
                  <input
                    id="confirm-pin"
                    type="password"
                    inputMode="numeric"
                    className="input tracking-[0.3em]"
                    value={confirmPin}
                    onChange={(event) => setConfirmPin(event.target.value.replace(/\D/g, '').slice(0, 8))}
                    autoComplete="new-password"
                  />
                </div>
              </div>
              {newPin && (
                <p className="text-[10px]" style={{ color: pinStrength(newPin).ok ? 'var(--gold-soft)' : '#E0A97B' }}>
                  {pinStrength(newPin).message}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <button type="submit" className="btn btn-primary btn-sm">
                  <KeyRound size={13} />
                  {settings.pinHash ? 'Change PIN' : 'Set PIN'}
                </button>
                {settings.pinHash && (
                  <button type="button" className="btn btn-quiet btn-sm" onClick={() => void removePin()}>
                    Remove lock
                  </button>
                )}
              </div>
            </form>
              {pinMessage && (
                <p className="text-[11px]" style={{ color: pinMessage.tone === 'ok' ? 'var(--gold-soft)' : '#E0A97B' }} role="status">
                  {pinMessage.text}
                </p>
              )}
              <p className="text-[10px] leading-relaxed muted">
                There is no recovery: the PIN hash cannot be reversed. If it is lost, the journal stays locked
                until browser data is cleared or the sample content is reset.
              </p>
          </Section>

          {user.role === 'student' && (
            <Section title="Export my journal" description="A readable copy of every entry, reframe, and reflection note.">
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className="btn btn-outline btn-sm" onClick={() => void exportEntries('pdf')} disabled={entries.length === 0}>
                  <FileText size={13} />
                  Export PDF
                </button>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => void exportEntries('md')} disabled={entries.length === 0}>
                  <Download size={13} />
                  Export Markdown
                </button>
                <span className="text-[10px] muted">
                  {entries.length} {pluralize(entries.length, 'entry', 'entries')} · updated through{' '}
                  {entries.length ? formatDate(entries[entries.length - 1].date) : '—'}
                </span>
              </div>
              <p className="mt-2 text-[10px] leading-relaxed muted">
                Exports are generated in this browser. They contain private reflections — store them with care.
              </p>
            </Section>
          )}
        </div>

        <div className="space-y-6">
          <Section
            title="AI reflections"
            description="A short, kind note on an entry, and on-device theme detection. Never a diagnosis."
            action={<span className={`badge ${settings.aiEnabled ? 'badge-safe' : ''}`}>{settings.aiEnabled ? 'On' : 'Off'}</span>}
          >
            <label className="flex cursor-pointer items-start justify-between gap-3">
              <span>
                <span className="block text-sm font-medium">Enable reflection notes</span>
                <span className="mt-0.5 block text-[11px] leading-relaxed muted">
                  If a note is off, the journal, prompts, and reframes all still work.
                </span>
              </span>
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 accent-[var(--lantern)]"
                checked={settings.aiEnabled}
                onChange={(event) => void updateSettings({ aiEnabled: event.target.checked })}
              />
            </label>

            <fieldset className="mt-4 space-y-2">
              <legend className="label">Provider</legend>
              <label
                className="flex cursor-pointer items-start gap-2.5 rounded-lg border p-3"
                style={{ borderColor: settings.aiProvider === 'rule' ? 'var(--border-strong)' : 'var(--border)' }}
              >
                <input
                  type="radio"
                  name="ai-provider"
                  className="mt-0.5 accent-[var(--lantern)]"
                  checked={settings.aiProvider === 'rule'}
                  onChange={() => void updateSettings({ aiProvider: 'rule' })}
                />
                <span>
                  <span className="flex items-center gap-1.5 text-xs font-semibold">
                    <Sparkles size={12} /> Offline templates
                  </span>
                  <span className="mt-0.5 block text-[10px] leading-relaxed muted">
                    Instant, no download, no network. Composes a note from your lens, mood, and themes.
                  </span>
                </span>
              </label>
              <label
                className="flex cursor-pointer items-start gap-2.5 rounded-lg border p-3"
                style={{ borderColor: settings.aiProvider === 'local' ? 'var(--border-strong)' : 'var(--border)' }}
              >
                <input
                  type="radio"
                  name="ai-provider"
                  className="mt-0.5 accent-[var(--lantern)]"
                  checked={settings.aiProvider === 'local'}
                  onChange={() => void updateSettings({ aiProvider: 'local' })}
                />
                <span>
                  <span className="flex items-center gap-1.5 text-xs font-semibold">
                    <Laptop size={12} /> On-device model
                    <span className="badge">~80 MB</span>
                  </span>
                  <span className="mt-0.5 block text-[10px] leading-relaxed muted">
                    LaMini-Flan-T5-77M via Transformers.js in WebAssembly. The weights download once and stay in
                    the browser cache; all generation happens on this device.
                  </span>
                </span>
              </label>
            </fieldset>

            {settings.aiProvider === 'local' && (
              <div className="mt-3 rounded-lg border p-3" style={{ borderColor: 'var(--border)' }}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-medium">
                    {localReady ? 'Model cached and ready' : 'Model not downloaded'}
                  </p>
                  {localReady && <CheckCircle2 size={14} style={{ color: 'var(--gold-soft)' }} aria-hidden="true" />}
                </div>
                {!localReady && (
                  <>
                    <p className="mt-1 text-[10px] leading-relaxed muted">
                      Downloads about 80 MB on first use. A network connection is required for that download;
                      reflection generation afterwards works offline. Nothing you write is uploaded.
                    </p>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm mt-2"
                      onClick={() => void startDownload()}
                      disabled={download.active}
                    >
                      {download.active ? <InlineSpinner label="Downloading model" /> : <Download size={13} />}
                      {download.active ? 'Downloading…' : 'Download and enable'}
                    </button>
                  </>
                )}
                {download.active && (
                  <div className="mt-3">
                    <div
                      className="h-1.5 w-full overflow-hidden rounded-full"
                      style={{ backgroundColor: 'var(--surface-2)' }}
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(download.progress * 100)}
                      aria-label="Model download progress"
                    >
                      <div
                        className="h-full rounded-full transition-[width]"
                        style={{ width: `${Math.round(download.progress * 100)}%`, backgroundColor: 'var(--lantern)' }}
                      />
                    </div>
                    <p className="mt-1 text-[10px] leading-relaxed muted">{download.message}</p>
                  </div>
                )}
                {!download.active && download.message && (
                  <p className="mt-1 text-[10px]" style={{ color: 'var(--gold-soft)' }}>{download.message}</p>
                )}
                {modelError && (
                  <p className="mt-2 text-[10px] leading-relaxed" style={{ color: '#E0A97B' }} role="alert">
                    {modelError}
                  </p>
                )}
                {!localReady && settings.aiEnabled && (
                  <p className="mt-2 text-[10px] leading-relaxed muted">
                    Until the model is ready, notes fall back to offline templates rather than failing silently.
                  </p>
                )}
              </div>
            )}

            <div className="mt-3 flex items-start gap-2 rounded-lg border p-3" style={{ borderColor: 'var(--border)' }}>
              <Brain size={15} className="mt-0.5 shrink-0" style={{ color: 'var(--gold-soft)' }} aria-hidden="true" />
              <p className="text-[10px] leading-relaxed muted">
                LANTERN never gives medical or mental-health advice. If an entry suggests distress, the app shows
                campus support information and declines to analyse the entry.
              </p>
            </div>
            <p className="mt-2 text-[10px] muted">Active provider: {provider.label}</p>
          </Section>

          <Section title="Journal data" description="Journal entries, thesis PDFs, annotations, and preferences stay in this browser.">
            <p className="text-[11px] leading-relaxed muted">
              Journal entries, uploaded thesis PDFs, annotations, and display settings live in IndexedDB in this
              browser. Your account and public discussion posts are stored separately on the department server.
              Opening LANTERN in another browser does not carry the journal over.
            </p>
            <button type="button" className="btn btn-outline btn-sm mt-3" onClick={() => setResetOpen(true)}>
              <Trash2 size={13} />
              Reset sample content
            </button>
          </Section>

          <Section title="Account security">
            <p className="text-[11px] leading-relaxed muted">
              Change your name or bio, update your password, sign out of every device, or delete your account in
              account settings. Sessions expire after seven days of inactivity.
            </p>
            <button type="button" className="btn btn-outline btn-sm mt-3" onClick={() => navigate('/account')}>
              <ShieldCheck size={13} />
              Account &amp; security
            </button>
          </Section>
        </div>
      </div>

      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Reset sample content?"
        description="This clears journal entries, thesis uploads, annotations, local comments, and display settings stored in this browser, then restores the sample department content."
        footer={
          <>
            <button type="button" className="btn btn-quiet" onClick={() => setResetOpen(false)}>Cancel</button>
            <button type="button" className="btn btn-primary" onClick={() => void doReset()} disabled={resetting}>
              {resetting ? <InlineSpinner label="Resetting" /> : <AlertTriangle size={14} />}
              Reset everything
            </button>
          </>
        }
      >
        <Callout tone="warning" title="This cannot be undone">
          Export your journal first if you want to keep it. The reset also removes any PIN you set. It does not
          delete your server account; sign out and sign in again afterwards.
        </Callout>
      </Modal>
    </div>
  );
}
