import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { AuthLayout } from '../components/AuthLayout';
import { useApp } from '../state/AppContext';
import { ApiError, sessionApi } from '../lib/api';

export default function Login() {
  const { user, ready, refresh } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (ready && user) {
      navigate(user.mustChangePassword ? '/account' : '/dashboard', { replace: true });
    }
  }, [ready, user, navigate]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const result = await sessionApi.login(email.trim(), password, remember);
      await refresh();
      navigate(result.user.mustChangePassword ? '/account' : '/dashboard', { replace: true });
    } catch (problem) {
      if (problem instanceof ApiError) setError(problem.message);
      else setError('Sign-in could not be completed. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      title="Sign in"
      description="Use the school email and password attached to your LANTERN account."
      footer={
        <p>
          New to LANTERN?{' '}
          <Link to="/signup" className="font-semibold" style={{ color: 'var(--gold-soft)' }}>
            Request an account
          </Link>
          . Accounts are reviewed by the Philosophy Department.
        </p>
      }
    >
      <form className="mt-5 space-y-4" onSubmit={(event) => void submit(event)} noValidate>
        <div>
          <label className="label" htmlFor="login-email">
            School email
          </label>
          <input
            id="login-email"
            type="email"
            className="input"
            autoComplete="email"
            inputMode="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="name@msuiit.edu.ph"
          />
        </div>

        <div>
          <div className="flex items-baseline justify-between gap-2">
            <label className="label" htmlFor="login-password">
              Password
            </label>
            <Link
              to="/forgot-password"
              className="text-[11px] font-medium"
              style={{ color: 'var(--gold-soft)' }}
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              className="input pr-11"
              autoComplete="current-password"
              required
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
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs">
          <input
            type="checkbox"
            className="h-4 w-4 accent-[var(--lantern)]"
            checked={remember}
            onChange={(event) => setRemember(event.target.checked)}
          />
          <span>Remember me on this device</span>
        </label>

        {error && (
          <p className="rounded-lg border p-3 text-xs" style={{ borderColor: '#7c3b2b', color: '#e5a488' }} role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="btn btn-primary w-full" disabled={busy || !ready}>
          {busy ? 'Signing in…' : 'Sign in'}
          {!busy && <ArrowRight size={15} />}
        </button>

        <p className="text-[10px] leading-relaxed muted">
          Sign-in is rate limited. After five failed attempts the account is locked for 15 minutes; use the
          reset link if you need to recover it sooner.
        </p>
      </form>
    </AuthLayout>
  );
}
