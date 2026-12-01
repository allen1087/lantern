import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { AuthLayout } from '../components/AuthLayout';
import { ApiError, sessionApi } from '../lib/api';
import { useApp } from '../state/AppContext';

export default function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const { refresh } = useApp();
  const navigate = useNavigate();
  const [state, setState] = useState<'working' | 'done' | 'error'>('working');
  const [message, setMessage] = useState('Verifying your email…');
  const [pendingApproval, setPendingApproval] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!token) {
      setState('error');
      setMessage('This verification link is missing its token. Open the link from your email again.');
      return;
    }
    void (async () => {
      try {
        const result = await sessionApi.verify(token);
        await refresh();
        setState('done');
        setMessage(result.message);
        setPendingApproval(result.user.role === 'faculty' && result.user.status === 'pending_approval');
      } catch (error) {
        setState('error');
        setMessage(
          error instanceof ApiError
            ? error.message
            : 'The verification link could not be checked. Try again from the sign-in page.',
        );
      }
    })();
  }, [token, refresh]);

  return (
    <AuthLayout
      title="Email verification"
      description="Confirming the address attached to your account."
      footer={
        <p>
          Return to{' '}
          <Link to="/" className="font-semibold" style={{ color: 'var(--gold-soft)' }}>
            sign in
          </Link>
          .
        </p>
      }
    >
      <div className="mt-6 space-y-4" role="status" aria-live="polite">
        {state === 'working' && (
          <div className="flex items-center gap-3 rounded-xl border p-4" style={{ borderColor: 'var(--border)' }}>
            <Loader2 size={18} className="animate-spin" style={{ color: 'var(--gold-soft)' }} />
            <p className="text-sm">{message}</p>
          </div>
        )}
        {state === 'done' && (
          <>
            <div
              className="flex items-start gap-3 rounded-xl border p-4"
              style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--input)' }}
            >
              <CheckCircle2 size={18} className="mt-0.5 shrink-0" style={{ color: 'var(--gold-soft)' }} />
              <p className="text-sm leading-relaxed">{message}</p>
            </div>
            <p className="text-[11px] leading-relaxed muted">
              {pendingApproval
                ? 'You can sign in now; posting opens once an administrator approves the faculty request.'
                : 'Your session is already open on this device.'}
            </p>
            <button type="button" className="btn btn-primary w-full" onClick={() => navigate('/dashboard')}>
              Continue to LANTERN
            </button>
          </>
        )}
        {state === 'error' && (
          <>
            <div
              className="flex items-start gap-3 rounded-xl border p-4"
              style={{ borderColor: '#7c3b2b', backgroundColor: 'var(--input)' }}
            >
              <XCircle size={18} className="mt-0.5 shrink-0" style={{ color: '#e5a488' }} />
              <p className="text-sm leading-relaxed">{message}</p>
            </div>
            <Link to="/" className="btn btn-quiet w-full">
              Go to sign in
            </Link>
          </>
        )}
      </div>
    </AuthLayout>
  );
}
