import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail } from 'lucide-react';
import { AuthLayout } from '../components/AuthLayout';
import { ApiError, sessionApi } from '../lib/api';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const result = await sessionApi.forgot(email.trim());
      setMessage(result.message);
    } catch (problem) {
      setError(
        problem instanceof ApiError
          ? problem.message
          : 'The request could not be sent. Check your connection and try again.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      title="Reset your password"
      description="We will email a single-use link that expires in 30 minutes."
      footer={
        <p>
          Remembered it?{' '}
          <Link to="/" className="font-semibold" style={{ color: 'var(--gold-soft)' }}>
            Return to sign in
          </Link>
          .
        </p>
      }
    >
      {message ? (
        <div className="mt-5 space-y-4" role="status" aria-live="polite">
          <div
            className="flex items-start gap-3 rounded-xl border p-4"
            style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--input)' }}
          >
            <Mail size={18} className="mt-0.5 shrink-0" style={{ color: 'var(--gold-soft)' }} />
            <p className="text-sm leading-relaxed">{message}</p>
          </div>
          <p className="text-[11px] leading-relaxed muted">
            If nothing arrives, check the address and try again. For account problems, contact the
            Philosophy Department office.
          </p>
        </div>
      ) : (
        <form className="mt-5 space-y-4" onSubmit={(event) => void submit(event)} noValidate>
          <div>
            <label className="label" htmlFor="forgot-email">
              School email
            </label>
            <input
              id="forgot-email"
              type="email"
              className="input"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="name@msuiit.edu.ph"
            />
          </div>
          {error && (
            <p className="rounded-lg border p-3 text-xs" style={{ borderColor: '#7c3b2b', color: '#e5a488' }} role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="btn btn-primary w-full" disabled={busy}>
            {busy ? 'Sending…' : 'Send reset link'}
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
