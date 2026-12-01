import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { AuthLayout } from '../components/AuthLayout';
import { ApiError, sessionApi } from '../lib/api';
import { passwordProblem, passwordStrength } from '../lib/password';

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const strength = useMemo(() => passwordStrength(password), [password]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    const problem = passwordProblem(password, confirmPassword);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    try {
      await sessionApi.reset(token, password, confirmPassword);
      // A full reload picks up the new session cookie without waiting on a second
      // session request; the reset response has already established it.
      window.location.assign('/dashboard');
    } catch (problemError) {
      setError(
        problemError instanceof ApiError
          ? problemError.message
          : 'The password could not be reset. Try again.',
      );
    } finally {
      setBusy(false);
    }
  };

  if (!token) {
    return (
      <AuthLayout title="Reset link incomplete" description="This address is missing its one-time token.">
        <p className="mt-4 text-sm leading-relaxed muted">
          Request a fresh link from the sign-in page. Reset links expire after 30 minutes and work once.
        </p>
        <Link to="/forgot-password" className="btn btn-primary mt-4 w-full">
          Request a new link
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Choose a new password"
      description="This link works once. All other signed-in devices will be signed out."
      footer={
        <p>
          <Link to="/" className="font-semibold" style={{ color: 'var(--gold-soft)' }}>
            Return to sign in
          </Link>
        </p>
      }
    >
      <form className="mt-5 space-y-4" onSubmit={(event) => void submit(event)} noValidate>
        <div>
          <label className="label" htmlFor="reset-password">
            New password
          </label>
          <div className="relative">
            <input
              id="reset-password"
              type={showPassword ? 'text' : 'password'}
              className="input pr-11"
              autoComplete="new-password"
              required
              minLength={10}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            <button
              type="button"
              className="absolute inset-y-0 right-0 flex w-11 items-center justify-center muted"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          <div className="mt-2 flex gap-1" aria-hidden="true">
            {[0, 1, 2, 3].map((index) => (
              <span
                key={index}
                className="h-1.5 flex-1 rounded-full"
                style={{
                  backgroundColor:
                    index < strength.score
                      ? strength.score >= 3
                        ? 'var(--gold)'
                        : 'var(--lantern)'
                      : 'var(--border)',
                }}
              />
            ))}
          </div>
          <p className="mt-1 text-[10px] muted">
            Strength: {password ? strength.label : '—'}
            {password && strength.hints[0] ? ` · ${strength.hints[0]}` : ''}
          </p>
        </div>

        <div>
          <label className="label" htmlFor="reset-confirm">
            Confirm new password
          </label>
          <input
            id="reset-confirm"
            type={showPassword ? 'text' : 'password'}
            className="input"
            autoComplete="new-password"
            required
            minLength={10}
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
          />
        </div>

        {error && (
          <p className="rounded-lg border p-3 text-xs" style={{ borderColor: '#7c3b2b', color: '#e5a488' }} role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="btn btn-primary w-full" disabled={busy}>
          {busy ? 'Saving…' : 'Save new password'}
        </button>
      </form>
    </AuthLayout>
  );
}
