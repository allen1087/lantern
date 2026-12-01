import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Beaker,
  Download,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { Callout, InlineSpinner, Section } from '../ui';
import { ApiError, api } from '../../lib/api';
import { formatDateTime } from '../../lib/utils';

type MatchType = 'exact' | 'contains' | 'wildcard';
type Severity = 'low' | 'medium' | 'high';
type Action = 'block' | 'flag' | 'mask';
type FilterAction = Action | 'none';

interface Rule {
  id: string;
  phrase: string;
  matchType: MatchType;
  severity: Severity;
  action: Action;
  enabled: boolean;
  createdAt: string;
}

interface ExceptionRow {
  id: string;
  phrase: string;
  note: string;
  createdAt: string;
}

interface Hit {
  id: string;
  userName: string | null;
  contentType: string;
  snippet: string;
  ruleId: string | null;
  rulePhrase: string;
  action: Action;
  createdAt: string;
}

interface TestResult {
  action: FilterAction;
  maskedText: string;
  matches: {
    phrase: string;
    matchType: MatchType;
    severity: Severity;
    action: Action;
    matched: string;
  }[];
}

const ACTION_LABEL: Record<FilterAction, string> = {
  none: 'No match',
  block: 'Block',
  flag: 'Flag for review',
  mask: 'Mask',
};

const emptyForm = {
  phrase: '',
  matchType: 'exact' as MatchType,
  severity: 'medium' as Severity,
  action: 'flag' as Action,
  enabled: true,
};

export function WordFilterAdmin() {
  const [rules, setRules] = useState<Rule[]>([]);
  const [exceptions, setExceptions] = useState<ExceptionRow[]>([]);
  const [scanSharedJournal, setScanSharedJournal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [testText, setTestText] = useState('This class analysis is fucking brilliant, but that take is shit.');
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [testing, setTesting] = useState(false);

  const [newException, setNewException] = useState({ phrase: '', note: '' });
  const [csv, setCsv] = useState('');

  const [hits, setHits] = useState<Hit[]>([]);
  const [hitFilters, setHitFilters] = useState({ from: '', to: '', rule: '', action: '' });
  const [hitsLoading, setHitsLoading] = useState(true);

  const loadHits = useCallback(async (filters = hitFilters) => {
    setHitsLoading(true);
    const params = new URLSearchParams();
    if (filters.from) params.set('from', filters.from);
    if (filters.to) params.set('to', filters.to);
    if (filters.rule) params.set('rule', filters.rule);
    if (filters.action) params.set('action', filters.action);
    try {
      const result = await api<{ hits: Hit[] }>(`/api/admin/filter-hits?${params.toString()}`);
      setHits(result.hits);
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : 'The hit report could not be loaded.');
    } finally {
      setHitsLoading(false);
    }
  }, [hitFilters]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api<{
        rules: Rule[];
        exceptions: ExceptionRow[];
        settings: { scanSharedJournal: boolean };
      }>('/api/admin/filters');
      setRules(result.rules);
      setExceptions(result.exceptions);
      setScanSharedJournal(result.settings.scanSharedJournal);
      setError(null);
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : 'The word filter could not be loaded.');
    } finally {
      setLoading(false);
    }
    void loadHits();
  }, [loadHits]);

  useEffect(() => {
    void load();
    // loadHits is stable for the initial filters; later refreshes use the button.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
  };

  const saveRule = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setMessage(null);
    if (!form.phrase.trim()) {
      setError('Enter a word or phrase to filter.');
      return;
    }
    if (form.matchType === 'wildcard' && !/[*?]/.test(form.phrase)) {
      setError('Wildcard rules need at least one * or ?.');
      return;
    }
    setBusy(true);
    try {
      if (editingId) {
        await api(`/api/admin/filters/${editingId}`, { method: 'PATCH', body: form });
        setMessage('Rule updated.');
      } else {
        await api('/api/admin/filters', { method: 'POST', body: form });
        setMessage('Rule added.');
      }
      resetForm();
      await load();
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : 'The rule could not be saved.');
    } finally {
      setBusy(false);
    }
  };

  const editRule = (rule: Rule) => {
    setEditingId(rule.id);
    setForm({
      phrase: rule.phrase,
      matchType: rule.matchType,
      severity: rule.severity,
      action: rule.action,
      enabled: rule.enabled,
    });
    setMessage(null);
    setError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleRule = async (rule: Rule) => {
    setBusy(true);
    try {
      const result = await api<{ rule: Rule }>(`/api/admin/filters/${rule.id}`, {
        method: 'PATCH',
        body: { enabled: !rule.enabled },
      });
      setRules((current) => current.map((item) => (item.id === rule.id ? result.rule : item)));
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : 'The rule could not be updated.');
    } finally {
      setBusy(false);
    }
  };

  const removeRule = async (rule: Rule) => {
    if (!window.confirm(`Delete the rule “${rule.phrase}”? Existing hit records are kept.`)) return;
    setBusy(true);
    try {
      await api(`/api/admin/filters/${rule.id}`, { method: 'DELETE' });
      setRules((current) => current.filter((item) => item.id !== rule.id));
      if (editingId === rule.id) resetForm();
      setMessage('Rule removed.');
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : 'The rule could not be removed.');
    } finally {
      setBusy(false);
    }
  };

  const runTest = async (event: React.FormEvent) => {
    event.preventDefault();
    setTesting(true);
    setError(null);
    try {
      const result = await api<TestResult>('/api/admin/filters/test', {
        method: 'POST',
        body: { text: testText },
      });
      setTestResult(result);
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : 'The test could not be run.');
    } finally {
      setTesting(false);
    }
  };

  const addException = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ exception: ExceptionRow }>('/api/admin/filters/exceptions', {
        method: 'POST',
        body: newException,
      });
      setExceptions((current) => [...current, result.exception]);
      setNewException({ phrase: '', note: '' });
      setMessage('Exception added.');
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : 'The exception could not be added.');
    } finally {
      setBusy(false);
    }
  };

  const removeException = async (row: ExceptionRow) => {
    setBusy(true);
    try {
      await api(`/api/admin/filters/exceptions/${row.id}`, { method: 'DELETE' });
      setExceptions((current) => current.filter((item) => item.id !== row.id));
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : 'The exception could not be removed.');
    } finally {
      setBusy(false);
    }
  };

  const saveSetting = async (value: boolean) => {
    setBusy(true);
    try {
      await api('/api/admin/settings', { method: 'PATCH', body: { scanSharedJournal: value } });
      setScanSharedJournal(value);
      setMessage(value ? 'Shared journal entries will be scanned.' : 'Shared journal entries are not scanned.');
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : 'The setting could not be saved.');
    } finally {
      setBusy(false);
    }
  };

  const importCsv = async () => {
    if (!csv.trim()) {
      setError('Paste CSV content or choose a file first.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ imported: number; skipped: number; total: number }>(
        '/api/admin/filters/import',
        { method: 'POST', body: { csv } },
      );
      setMessage(`Imported ${result.imported} rule${result.imported === 1 ? '' : 's'} (${result.skipped} skipped).`);
      setCsv('');
      await load();
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : 'The CSV could not be imported.');
    } finally {
      setBusy(false);
    }
  };

  const activeRules = useMemo(() => rules.filter((rule) => rule.enabled).length, [rules]);

  return (
    <div className="space-y-5">
      <Section
        title="Word filter"
        description="Applies to discussion posts, replies and quote reposts, thesis comments, display names and bios. Matching ignores case, accents and common substitutions, and respects word boundaries."
        action={
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        }
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border)' }}>
            <p className="text-[10px] uppercase tracking-wide muted">Rules</p>
            <p className="font-display text-2xl">{rules.length}</p>
            <p className="text-[10px] muted">{activeRules} enabled</p>
          </div>
          <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border)' }}>
            <p className="text-[10px] uppercase tracking-wide muted">Exceptions</p>
            <p className="font-display text-2xl">{exceptions.length}</p>
            <p className="text-[10px] muted">Approved academic phrases</p>
          </div>
          <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border)' }}>
            <p className="text-[10px] uppercase tracking-wide muted">Shared journal</p>
            <p className="font-display text-2xl">{scanSharedJournal ? 'On' : 'Off'}</p>
            <label className="mt-1 flex cursor-pointer items-center gap-2 text-[10px] muted">
              <input
                type="checkbox"
                className="h-3.5 w-3.5 accent-[var(--lantern)]"
                checked={scanSharedJournal}
                disabled={busy}
                onChange={(event) => void saveSetting(event.target.checked)}
              />
              Scan shared entries only
            </label>
          </div>
        </div>
        <p className="mt-3 text-[10px] leading-relaxed muted">
          Private journal entries are never scanned. Turning this on checks an entry only when its owner chooses
          to share it.
        </p>
        <Callout tone="info" title="How actions apply">
          <strong>Block</strong> rejects the content with a friendly explanation, <strong>Flag</strong> hides it
          in the moderation queue, and <strong>Mask</strong> replaces the matched words with asterisks. Block
          takes precedence over flag, and flag over mask.
        </Callout>
      </Section>

      {message && (
        <p className="rounded-lg border p-3 text-xs" style={{ borderColor: 'var(--border-strong)' }} role="status">
          <ShieldCheck size={13} className="mr-1 inline" style={{ color: 'var(--gold-soft)' }} />
          {message}
        </p>
      )}
      {error && (
        <p className="rounded-lg border p-3 text-xs" style={{ borderColor: '#7c3b2b', color: '#e5a488' }} role="alert">
          {error}
        </p>
      )}

      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Section title="Filtered words and phrases" description="Toggle a rule without deleting it; edit to change its match type, severity, or action.">
          {loading ? (
            <InlineSpinner label="Loading rules" />
          ) : rules.length === 0 ? (
            <Callout tone="info">No rules yet. Add one on the right, or import a CSV starter list.</Callout>
          ) : (
            <div className="card overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-xs">
                <caption className="sr-only">Word filter rules</caption>
                <thead>
                  <tr className="border-b" style={{ borderColor: 'var(--border)' }}>
                    {['Phrase', 'Match', 'Severity', 'Action', 'On', ''].map((heading) => (
                      <th key={heading} scope="col" className="px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wide muted">
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rules.map((rule) => (
                    <tr key={rule.id} className="border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                      <td className="max-w-[190px] px-3 py-2.5">
                        <p className="break-words font-medium">{rule.phrase}</p>
                        <p className="text-[10px] muted">{formatDateTime(rule.createdAt)}</p>
                      </td>
                      <td className="px-3 py-2.5 capitalize">{rule.matchType}</td>
                      <td className="px-3 py-2.5 capitalize">{rule.severity}</td>
                      <td className="px-3 py-2.5">
                        <span className={`badge ${rule.action === 'block' ? 'badge-gold' : ''}`}>
                          {ACTION_LABEL[rule.action]}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <label className="flex cursor-pointer items-center gap-2">
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-[var(--lantern)]"
                            checked={rule.enabled}
                            disabled={busy}
                            onChange={() => void toggleRule(rule)}
                          />
                          <span className="sr-only">Enable {rule.phrase}</span>
                        </label>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            className="btn btn-quiet btn-sm"
                            onClick={() => editRule(rule)}
                            aria-label={`Edit ${rule.phrase}`}
                          >
                            <Pencil size={12} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-quiet btn-sm"
                            onClick={() => void removeRule(rule)}
                            aria-label={`Delete ${rule.phrase}`}
                            disabled={busy}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>

        <Section title={editingId ? 'Edit rule' : 'Add a rule'} description="Regex-lite supports * (any run) and ? (one character).">
          <form className="space-y-3" onSubmit={(event) => void saveRule(event)}>
            <div>
              <label className="label" htmlFor="filter-phrase">
                Word or phrase
              </label>
              <input
                id="filter-phrase"
                className="input"
                value={form.phrase}
                onChange={(event) => setForm({ ...form, phrase: event.target.value })}
                placeholder="e.g. putang ina, f*ck, slur"
                maxLength={120}
                required
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="filter-type">
                  Match type
                </label>
                <select
                  id="filter-type"
                  className="select"
                  value={form.matchType}
                  onChange={(event) => setForm({ ...form, matchType: event.target.value as MatchType })}
                >
                  <option value="exact">Exact word / phrase</option>
                  <option value="contains">Contains (at boundaries)</option>
                  <option value="wildcard">Wildcard (regex-lite)</option>
                </select>
              </div>
              <div>
                <label className="label" htmlFor="filter-severity">
                  Severity
                </label>
                <select
                  id="filter-severity"
                  className="select"
                  value={form.severity}
                  onChange={(event) => setForm({ ...form, severity: event.target.value as Severity })}
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>
            </div>
            <div>
              <label className="label" htmlFor="filter-action">
                Action
              </label>
              <select
                id="filter-action"
                className="select"
                value={form.action}
                onChange={(event) => setForm({ ...form, action: event.target.value as Action })}
              >
                <option value="block">Block</option>
                <option value="flag">Flag for review</option>
                <option value="mask">Mask with ****</option>
              </select>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs">
              <input
                type="checkbox"
                className="h-4 w-4 accent-[var(--lantern)]"
                checked={form.enabled}
                onChange={(event) => setForm({ ...form, enabled: event.target.checked })}
              />
              Rule is enabled
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
                {busy ? <InlineSpinner label="Saving" /> : editingId ? <Pencil size={13} /> : <Plus size={13} />}
                {editingId ? 'Save changes' : 'Add rule'}
              </button>
              {editingId && (
                <button type="button" className="btn btn-quiet btn-sm" onClick={resetForm}>
                  Cancel
                </button>
              )}
            </div>
          </form>
        </Section>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <Section title="Test box" description="Dry run against enabled rules. Nothing is saved or logged.">
          <form className="space-y-3" onSubmit={(event) => void runTest(event)}>
            <div>
              <label className="label" htmlFor="filter-test">
                Sample text
              </label>
              <textarea
                id="filter-test"
                className="textarea"
                rows={4}
                value={testText}
                onChange={(event) => setTestText(event.target.value)}
                maxLength={4000}
              />
            </div>
            <button type="submit" className="btn btn-primary btn-sm" disabled={testing}>
              {testing ? <InlineSpinner label="Testing" /> : <Beaker size={13} />}
              Test text
            </button>
          </form>

          {testResult && (
            <div className="mt-4 space-y-3" aria-live="polite">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] uppercase tracking-wide muted">Result</span>
                <span className={`badge ${testResult.action === 'block' ? 'badge-gold' : testResult.action === 'none' ? 'badge-safe' : ''}`}>
                  {ACTION_LABEL[testResult.action]}
                </span>
              </div>
              {testResult.matches.length === 0 ? (
                <p className="text-xs muted">No enabled rule matched this text.</p>
              ) : (
                <ul className="space-y-1 text-xs">
                  {testResult.matches.map((match, index) => (
                    <li key={`${match.phrase}-${index}`} className="rounded-lg border p-2" style={{ borderColor: 'var(--border)' }}>
                      “{match.phrase}” matched “{match.matched}” · {match.matchType} / {match.severity} ·{' '}
                      <strong>{ACTION_LABEL[match.action]}</strong>
                    </li>
                  ))}
                </ul>
              )}
              {testResult.action === 'mask' && (
                <div>
                  <p className="text-[10px] uppercase tracking-wide muted">Masked preview</p>
                  <p className="mt-1 whitespace-pre-wrap rounded-lg border p-2 text-xs" style={{ borderColor: 'var(--border)' }}>
                    {testResult.maskedText}
                  </p>
                </div>
              )}
            </div>
          )}
        </Section>

        <Section title="Approved exceptions" description="Phrases that should never trigger a rule, such as academic terms.">
          <form className="space-y-2" onSubmit={(event) => void addException(event)}>
            <div>
              <label className="label" htmlFor="exception-phrase">
                Exception phrase
              </label>
              <input
                id="exception-phrase"
                className="input"
                value={newException.phrase}
                onChange={(event) => setNewException({ ...newException, phrase: event.target.value })}
                maxLength={120}
                required
              />
            </div>
            <div>
              <label className="label" htmlFor="exception-note">
                Note (optional)
              </label>
              <input
                id="exception-note"
                className="input"
                value={newException.note}
                onChange={(event) => setNewException({ ...newException, note: event.target.value })}
                maxLength={240}
              />
            </div>
            <button type="submit" className="btn btn-quiet btn-sm" disabled={busy}>
              <Plus size={13} />
              Add exception
            </button>
          </form>
          <ul className="mt-3 divide-y" style={{ borderColor: 'var(--border)' }}>
            {exceptions.map((row) => (
              <li key={row.id} className="flex items-start justify-between gap-2 py-2">
                <div>
                  <p className="text-xs font-medium">{row.phrase}</p>
                  {row.note && <p className="text-[10px] muted">{row.note}</p>}
                </div>
                <button
                  type="button"
                  className="btn btn-quiet btn-sm"
                  onClick={() => void removeException(row)}
                  aria-label={`Remove exception ${row.phrase}`}
                  disabled={busy}
                >
                  <Trash2 size={12} />
                </button>
              </li>
            ))}
          </ul>
        </Section>
      </div>

      <Section title="Bulk import / export" description="CSV columns: phrase, match_type, severity, action, enabled. A header row is optional.">
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-2">
            <label className="label" htmlFor="csv-file">
              Import from file
            </label>
            <input
              id="csv-file"
              type="file"
              accept=".csv,text/csv"
              className="input"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void file.text().then(setCsv);
              }}
            />
            <label className="label" htmlFor="csv-text">
              Or paste CSV
            </label>
            <textarea
              id="csv-text"
              className="textarea font-mono text-[11px]"
              rows={5}
              value={csv}
              onChange={(event) => setCsv(event.target.value)}
              placeholder={'phrase,match_type,severity,action,enabled\nputang ina,contains,high,block,true'}
            />
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => void importCsv()} disabled={busy}>
                {busy ? <InlineSpinner label="Importing" /> : <Upload size={13} />}
                Import rules
              </button>
              <a className="btn btn-outline btn-sm" href="/api/admin/filters/export" download>
                <Download size={13} />
                Export CSV
              </a>
            </div>
          </div>
          <div>
            <p className="text-[11px] leading-relaxed muted">
              The starter list includes common English and Filipino/Bisaya profanity. It is ordinary data: edit,
              disable or remove any rule as the department’s guidelines evolve. Existing hits are retained for
              audit even after a rule is deleted.
            </p>
            <div className="mt-3 flex items-start gap-2 rounded-lg border p-3" style={{ borderColor: 'var(--border)' }}>
              <AlertTriangle size={15} className="mt-0.5 shrink-0" style={{ color: 'var(--gold-soft)' }} />
              <p className="text-[10px] leading-relaxed muted">
                Matching is accent- and case-insensitive and understands @/0/1/3/4/5/7 substitutions. Short
                contains-rules are whole-word only, and exceptions are checked before a rule fires.
              </p>
            </div>
          </div>
        </div>
      </Section>

      <Section title="Filter hit report" description="Every block, flag and mask is logged with the author, rule and snippet.">
        <form
          className="mb-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5"
          onSubmit={(event) => {
            event.preventDefault();
            void loadHits();
          }}
        >
          <div>
            <label className="label" htmlFor="hit-from">
              From
            </label>
            <input
              id="hit-from"
              type="date"
              className="input"
              value={hitFilters.from}
              onChange={(event) => setHitFilters({ ...hitFilters, from: event.target.value })}
            />
          </div>
          <div>
            <label className="label" htmlFor="hit-to">
              To
            </label>
            <input
              id="hit-to"
              type="date"
              className="input"
              value={hitFilters.to}
              onChange={(event) => setHitFilters({ ...hitFilters, to: event.target.value })}
            />
          </div>
          <div>
            <label className="label" htmlFor="hit-rule">
              Rule
            </label>
            <select
              id="hit-rule"
              className="select"
              value={hitFilters.rule}
              onChange={(event) => setHitFilters({ ...hitFilters, rule: event.target.value })}
            >
              <option value="">All rules</option>
              {rules.map((rule) => (
                <option key={rule.id} value={rule.id}>
                  {rule.phrase}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="hit-action">
              Action
            </label>
            <select
              id="hit-action"
              className="select"
              value={hitFilters.action}
              onChange={(event) => setHitFilters({ ...hitFilters, action: event.target.value })}
            >
              <option value="">All actions</option>
              <option value="block">Block</option>
              <option value="flag">Flag</option>
              <option value="mask">Mask</option>
            </select>
          </div>
          <div className="flex items-end">
            <button type="submit" className="btn btn-quiet btn-sm w-full" disabled={hitsLoading}>
              <RefreshCw size={13} className={hitsLoading ? 'animate-spin' : ''} />
              Apply
            </button>
          </div>
        </form>

        {hitsLoading ? (
          <InlineSpinner label="Loading hit report" />
        ) : hits.length === 0 ? (
          <Callout tone="info">No filter hits match these filters.</Callout>
        ) : (
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <caption className="sr-only">Word filter hit report</caption>
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--border)' }}>
                  {['When', 'Member', 'Where', 'Snippet', 'Rule', 'Action'].map((heading) => (
                    <th key={heading} scope="col" className="px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wide muted">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {hits.map((hit) => (
                  <tr key={hit.id} className="border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                    <td className="whitespace-nowrap px-3 py-2.5 muted">{formatDateTime(hit.createdAt)}</td>
                    <td className="px-3 py-2.5">{hit.userName ?? 'Unknown'}</td>
                    <td className="px-3 py-2.5 capitalize muted">{hit.contentType.replace('_', ' ')}</td>
                    <td className="max-w-[260px] px-3 py-2.5">
                      <p className="line-clamp-2 leading-relaxed">{hit.snippet}</p>
                    </td>
                    <td className="px-3 py-2.5 font-medium">{hit.rulePhrase}</td>
                    <td className="px-3 py-2.5">
                      <span className="badge">{ACTION_LABEL[hit.action]}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </div>
  );
}
