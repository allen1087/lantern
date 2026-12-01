import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw, ShieldCheck, UserCheck, UserX } from 'lucide-react';
import { Avatar, Callout, InlineSpinner, Section } from '../ui';
import { ApiError, api, type ServerUser } from '../../lib/api';
import { useApp } from '../../state/AppContext';

type AdminUser = ServerUser;

const STATUS_LABEL: Record<string, string> = {
  pending_verification: 'Email unverified',
  pending_approval: 'Pending approval',
  active: 'Active',
  suspended: 'Suspended',
};

export function AccountsAdmin() {
  const { serverUser } = useApp();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api<{ users: AdminUser[] }>('/api/admin/users');
      setUsers(result.users);
      setError(null);
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : 'Accounts could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const update = async (target: AdminUser, patch: Partial<Pick<AdminUser, 'role' | 'status'>>) => {
    setBusy(target.id);
    setError(null);
    setMessage(null);
    try {
      const result = await api<{ user: AdminUser }>(`/api/admin/users/${target.id}`, {
        method: 'PATCH',
        body: patch,
      });
      setUsers((current) => current.map((user) => (user.id === result.user.id ? result.user : user)));
      setMessage(`${result.user.name} is now ${STATUS_LABEL[result.user.status]?.toLowerCase() ?? result.user.status}.`);
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : 'The account could not be updated.');
    } finally {
      setBusy(null);
    }
  };

  const pending = users.filter((user) => user.status === 'pending_approval');
  const unverified = users.filter((user) => user.status === 'pending_verification');

  return (
    <div className="space-y-5">
      <Section
        title="Access requests"
        description="Faculty requests stay pending until an administrator approves them. Student accounts activate after email verification."
        action={
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        }
      >
        {loading ? (
          <InlineSpinner label="Loading accounts" />
        ) : (
          <>
            {pending.length === 0 ? (
              <Callout tone="info">No faculty or administrator requests are waiting.</Callout>
            ) : (
              <ul className="space-y-3">
                {pending.map((member) => (
                  <li
                    key={member.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3"
                    style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--input)' }}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar name={member.name} size={34} />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold">{member.name}</p>
                        <p className="break-all text-[11px] muted">
                          {member.email} · requests {member.requestedRole ?? member.role}
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={busy === member.id}
                        onClick={() => void update(member, { status: 'active' })}
                      >
                        {busy === member.id ? <InlineSpinner label="Approving" /> : <UserCheck size={13} />}
                        Approve
                      </button>
                      <button
                        type="button"
                        className="btn btn-quiet btn-sm"
                        disabled={busy === member.id}
                        onClick={() => void update(member, { status: 'suspended' })}
                      >
                        <UserX size={13} />
                        Decline
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {unverified.length > 0 && (
              <p className="mt-3 text-[11px] muted">
                {unverified.length} account{unverified.length === 1 ? '' : 's'} still need to verify email
                before they can be approved.
              </p>
            )}
          </>
        )}
      </Section>

      {message && (
        <p className="rounded-lg border p-3 text-xs" style={{ borderColor: 'var(--border-strong)' }} role="status">
          <CheckCircle2 size={13} className="mr-1 inline" style={{ color: 'var(--gold-soft)' }} />
          {message}
        </p>
      )}
      {error && (
        <p className="rounded-lg border p-3 text-xs" style={{ borderColor: '#7c3b2b', color: '#e5a488' }} role="alert">
          {error}
        </p>
      )}

      <Section title="All accounts" description="Roles and status are enforced by the API on every request.">
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-xs">
            <caption className="sr-only">Department accounts</caption>
            <thead>
              <tr className="border-b" style={{ borderColor: 'var(--border)' }}>
                {['Member', 'Email', 'Role', 'Status', 'Verified', ''].map((heading) => (
                  <th key={heading} scope="col" className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wide muted">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {users.map((member) => {
                const self = member.id === serverUser?.id;
                return (
                  <tr key={member.id} className="border-b last:border-0" style={{ borderColor: 'var(--border)' }}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Avatar name={member.name} size={28} />
                        <div>
                          <p className="text-xs font-medium">{member.name}</p>
                          <p className="text-[10px] muted">{member.program ?? member.department}</p>
                        </div>
                      </div>
                    </td>
                    <td className="max-w-[210px] break-all px-4 py-3 muted">{member.email}</td>
                    <td className="px-4 py-3">
                      <label className="sr-only" htmlFor={`role-${member.id}`}>
                        Role for {member.name}
                      </label>
                      <select
                        id={`role-${member.id}`}
                        className="select max-w-[130px] py-1 text-xs"
                        value={member.role}
                        onChange={(event) =>
                          void update(member, { role: event.target.value as AdminUser['role'] })
                        }
                        disabled={self || busy === member.id}
                      >
                        <option value="student">Student</option>
                        <option value="faculty">Faculty</option>
                        <option value="admin">Admin</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`badge ${member.status === 'active' ? 'badge-safe' : ''}`}>
                        {STATUS_LABEL[member.status] ?? member.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 muted">
                      {member.emailVerified ? (
                        <CheckCircle2 size={14} style={{ color: 'var(--gold-soft)' }} aria-label="Verified" />
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {self ? (
                        <span className="badge">You</span>
                      ) : member.status === 'active' ? (
                        <button
                          type="button"
                          className="btn btn-quiet btn-sm"
                          onClick={() => void update(member, { status: 'suspended' })}
                          disabled={busy === member.id}
                        >
                          Suspend
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-quiet btn-sm"
                          onClick={() => void update(member, { status: 'active' })}
                          disabled={busy === member.id || !member.emailVerified}
                          title={!member.emailVerified ? 'Email must be verified first' : 'Reactivate account'}
                        >
                          <ShieldCheck size={13} />
                          Approve
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}
