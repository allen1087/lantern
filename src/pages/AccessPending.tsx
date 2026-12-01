import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, MailCheck, ShieldAlert } from 'lucide-react';
import { useApp } from '../state/AppContext';
import { sessionApi } from '../lib/api';

export function AccessPending({ kind }: { kind: 'verify' | 'approval' | 'suspended' }) {
  const { user, signOut } = useApp();
  const [resent, setResent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!user) return null;

  const resend = async () => {
    setBusy(true);
    try {
      const result = await sessionApi.resend(user.email);
      setResent(result.message);
    } catch {
      setResent('The request could not be sent. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const content =
    kind === 'verify'
      ? {
          icon: <MailCheck size={22} />,
          eyebrow: 'One step remains',
          title: 'Verify your school email',
          body: (
            <>
              Your account is created, but posting, sharing and discussion stay closed until{' '}
              <strong>{user.email}</strong> is verified. Open the link in the verification email; it expires
              in 24 hours.
            </>
          ),
        }
      : kind === 'approval'
        ? {
            icon: <Clock size={22} />,
            eyebrow: 'Faculty review',
            title: 'Waiting for department approval',
            body: (
              <>
                Your email is verified. A department administrator still needs to approve this faculty
                request. You can sign in, but posting and review tools open only after approval.
              </>
            ),
          }
        : {
            icon: <ShieldAlert size={22} />,
            eyebrow: 'Account unavailable',
            title: 'This account is suspended',
            body: <>Contact the Philosophy Department office if you believe this is a mistake.</>,
          };

  return (
    <div className="mx-auto flex min-h-screen max-w-lg items-center px-5">
      <div className="card w-full p-6 text-center sm:p-8">
        <div
          className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border"
          style={{ borderColor: 'var(--border-strong)', color: 'var(--gold-soft)' }}
          aria-hidden="true"
        >
          {content.icon}
        </div>
        <p className="eyebrow mt-4">{content.eyebrow}</p>
        <h1 className="mt-2 font-display text-2xl">{content.title}</h1>
        <p className="mt-3 text-sm leading-relaxed muted">{content.body}</p>

        {kind === 'verify' && (
          <div className="mt-5 space-y-2">
            <button type="button" className="btn btn-primary w-full" onClick={() => void resend()} disabled={busy}>
              {busy ? 'Sending…' : 'Resend verification email'}
            </button>
            {resent && (
              <p className="text-[11px] muted" role="status">
                {resent}
              </p>
            )}
          </div>
        )}

        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            className="btn btn-quiet w-full"
            onClick={() => {
              void signOut().then(() => window.location.assign('/'));
            }}
          >
            Sign out
          </button>
          <Link to="/" className="text-[11px] muted underline">
            Return to sign in
          </Link>
        </div>

        <p className="mt-5 border-t pt-3 text-[10px] leading-relaxed muted" style={{ borderColor: 'var(--border)' }}>
          Need help? Contact the Philosophy Department office with the email address above.
        </p>
      </div>
    </div>
  );
}
