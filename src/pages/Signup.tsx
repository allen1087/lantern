import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Eye, EyeOff, GraduationCap, Users } from 'lucide-react';
import { AuthLayout } from '../components/AuthLayout';
import { ApiError, sessionApi } from '../lib/api';
import { passwordStrength, passwordProblem } from '../lib/password';

type RequestedRole = 'student' | 'faculty';

const YEARS = ['I', 'II', 'III', 'IV', 'V', 'Graduate'];

export default function Signup() {
  const [roleRequest, setRoleRequest] = useState<RequestedRole>('student');
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    yearLevel: 'I',
    program: 'BS Philosophy',
    department: 'Philosophy',
    terms: false,
  });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [resent, setResent] = useState(false);

  const strength = useMemo(() => passwordStrength(form.password), [form.password]);

  const update = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    const problem = passwordProblem(form.password, form.confirmPassword);
    if (problem) {
      setError(problem);
      return;
    }
    if (!form.terms) {
      setError('Accept the terms and community guidelines to continue.');
      return;
    }
    setBusy(true);
    try {
      await sessionApi.signup({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        confirmPassword: form.confirmPassword,
        roleRequest,
        yearLevel: roleRequest === 'student' ? form.yearLevel : undefined,
        program: roleRequest === 'student' ? form.program : undefined,
        department: form.department,
        terms: form.terms,
      });
      setSentTo(form.email.trim());
    } catch (problemError) {
      if (problemError instanceof ApiError) setError(problemError.message);
      else setError('The account request could not be sent. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    if (!sentTo) return;
    setResent(false);
    try {
      await sessionApi.resend(sentTo);
      setResent(true);
    } catch {
      setResent(true);
    }
  };

  if (sentTo) {
    return (
      <AuthLayout
        title="Check your school inbox"
        description="One more step before your account opens."
        footer={
          <p>
            Already verified?{' '}
            <Link to="/" className="font-semibold" style={{ color: 'var(--gold-soft)' }}>
              Sign in
            </Link>
            .
          </p>
        }
      >
        <div className="mt-5 space-y-4">
          <div
            className="flex items-start gap-3 rounded-xl border p-4"
            style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--input)' }}
          >
            <CheckCircle2 size={18} className="mt-0.5 shrink-0" style={{ color: 'var(--gold-soft)' }} />
            <p className="text-xs leading-relaxed">
              We sent a verification link to <strong>{sentTo}</strong>. It expires in 24 hours. Open it to
              finish creating your account.
            </p>
          </div>
          <p className="text-[11px] leading-relaxed muted">
            {roleRequest === 'faculty'
              ? 'Once your email is verified, a department administrator will review your faculty request. You will be able to sign in, but posting stays closed until approval.'
              : 'Students become active as soon as the email is verified.'}
          </p>
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => void resend()}>
            Resend verification email
          </button>
          {resent && (
            <p className="text-[11px] muted" role="status">
              If the address still needs verification, a fresh link has been sent.
            </p>
          )}
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Request an account"
      description="Open to MSU-IIT students and Philosophy Department faculty. Use your school email."
      footer={
        <p>
          Already have an account?{' '}
          <Link to="/" className="font-semibold" style={{ color: 'var(--gold-soft)' }}>
            Sign in
          </Link>
          .
        </p>
      }
    >
      <form className="mt-5 space-y-4" onSubmit={(event) => void submit(event)} noValidate>
        <fieldset>
          <legend className="label">I am requesting</legend>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'student', label: 'Student', icon: <GraduationCap size={15} /> },
                { id: 'faculty', label: 'Faculty', icon: <Users size={15} /> },
              ] as const
            ).map((option) => {
              const selected = roleRequest === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setRoleRequest(option.id)}
                  className="flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-semibold"
                  style={{
                    borderColor: selected ? 'var(--border-strong)' : 'var(--border)',
                    backgroundColor: selected
                      ? 'color-mix(in srgb, var(--lantern) 16%, transparent)'
                      : 'transparent',
                  }}
                >
                  {option.icon}
                  {option.label}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-[10px] leading-relaxed muted">
            {roleRequest === 'faculty'
              ? 'Faculty accounts stay pending until a department administrator approves them.'
              : 'Student accounts activate after email verification.'}
          </p>
        </fieldset>

        <div>
          <label className="label" htmlFor="signup-name">
            Full name
          </label>
          <input
            id="signup-name"
            className="input"
            autoComplete="name"
            required
            minLength={2}
            maxLength={80}
            value={form.name}
            onChange={(event) => update({ name: event.target.value })}
          />
        </div>

        <div>
          <label className="label" htmlFor="signup-email">
            School email
          </label>
          <input
            id="signup-email"
            type="email"
            className="input"
            autoComplete="email"
            inputMode="email"
            required
            value={form.email}
            onChange={(event) => update({ email: event.target.value })}
            placeholder="name@msuiit.edu.ph"
          />
          <p className="mt-1 text-[10px] muted">Only the department’s approved email domain is accepted.</p>
        </div>

        {roleRequest === 'student' ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="signup-year">
                Year level
              </label>
              <select
                id="signup-year"
                className="select"
                value={form.yearLevel}
                onChange={(event) => update({ yearLevel: event.target.value })}
              >
                {YEARS.map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="signup-program">
                Program
              </label>
              <input
                id="signup-program"
                className="input"
                value={form.program}
                onChange={(event) => update({ program: event.target.value })}
                maxLength={120}
              />
            </div>
          </div>
        ) : (
          <div>
            <label className="label" htmlFor="signup-department">
              Department / program
            </label>
            <input
              id="signup-department"
              className="input"
              value={form.department}
              onChange={(event) => update({ department: event.target.value })}
              maxLength={120}
            />
          </div>
        )}

        <div>
          <label className="label" htmlFor="signup-password">
            Password
          </label>
          <div className="relative">
            <input
              id="signup-password"
              type={showPassword ? 'text' : 'password'}
              className="input pr-11"
              autoComplete="new-password"
              required
              minLength={10}
              value={form.password}
              onChange={(event) => update({ password: event.target.value })}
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
          <div className="mt-2" aria-live="polite">
            <div className="flex gap-1" aria-hidden="true">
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
              Strength: <span className="font-semibold">{form.password ? strength.label : '—'}</span>
              {form.password && strength.hints.length > 0 ? ` · ${strength.hints[0]}` : ''}
            </p>
          </div>
        </div>

        <div>
          <label className="label" htmlFor="signup-confirm">
            Confirm password
          </label>
          <input
            id="signup-confirm"
            type={showPassword ? 'text' : 'password'}
            className="input"
            autoComplete="new-password"
            required
            minLength={10}
            value={form.confirmPassword}
            onChange={(event) => update({ confirmPassword: event.target.value })}
          />
        </div>

        <label className="flex cursor-pointer items-start gap-2 text-[11px] leading-relaxed">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--lantern)]"
            checked={form.terms}
            onChange={(event) => update({ terms: event.target.checked })}
            required
          />
          <span>
            I accept the department’s terms of use and community guidelines, including the moderation of
            public posts, names and bios.
          </span>
        </label>

        {error && (
          <p className="rounded-lg border p-3 text-xs" style={{ borderColor: '#7c3b2b', color: '#e5a488' }} role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="btn btn-primary w-full" disabled={busy}>
          {busy ? 'Creating your account…' : 'Create account'}
          {!busy && <ArrowRight size={15} />}
        </button>

        <p className="text-[10px] leading-relaxed muted">
          Passwords need at least 10 characters and are stored as Argon2id hashes on the department server.
          Verification links expire in 24 hours.
        </p>
      </form>
    </AuthLayout>
  );
}
