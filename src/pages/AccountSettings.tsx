import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound, LogOut, Save, ShieldCheck, Trash2, UserRound } from 'lucide-react';
import { PageHeader, Section, Avatar, Callout, InlineSpinner } from '../components/ui';
import { useApp } from '../state/AppContext';
import { api, ApiError, sessionApi } from '../lib/api';
import { formatDateTime } from '../lib/utils';
import { passwordProblem, passwordStrength } from '../lib/password';

export default function AccountSettings() {
  const { user, serverUser, pendingProfile, refresh, signOutAll } = useApp();
  const navigate = useNavigate();
  const [name, setName] = useState(user?.name ?? '');
  const [bio, setBio] = useState(serverUser?.bio ?? '');
  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);

  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [showDelete, setShowDelete] = useState(false);

  const strength = useMemo(() => passwordStrength(newPassword), [newPassword]);

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setBio(serverUser?.bio ?? '');
  }, [user, serverUser?.bio]);

  if (!user) return null;

  const mustChange = Boolean(serverUser?.mustChangePassword);

  const saveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    setProfileMessage(null);
    setProfileError(null);
    setSavingProfile(true);
    try {
      const result = await api<{ pendingReview?: boolean; message?: string }>('/api/account', {
        method: 'PATCH',
        body: { name: name.trim(), bio: bio.trim() },
      });
      await refresh();
      setProfileMessage(result.pendingReview ? (result.message ?? 'Your profile change is waiting for review.') : 'Your account details were saved.');
    } catch (error) {
      setProfileError(error instanceof ApiError ? error.message : 'The changes could not be saved.');
    } finally {
      setSavingProfile(false);
    }
  };

  const changePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setPasswordMessage(null);
    setPasswordError(null);
    const problem = passwordProblem(newPassword, confirmPassword);
    if (problem) {
      setPasswordError(problem);
      return;
    }
    setSavingPassword(true);
    try {
      const result = await api<{ message: string }>('/api/account/password', {
        method: 'POST',
        body: { currentPassword, newPassword, confirmPassword },
      });
      await refresh();
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordMessage(result.message);
    } catch (error) {
      setPasswordError(error instanceof ApiError ? error.message : 'The password could not be changed.');
    } finally {
      setSavingPassword(false);
    }
  };

  const deleteAccount = async (event: React.FormEvent) => {
    event.preventDefault();
    setDeleteError(null);
    if (deleteConfirm !== 'DELETE') {
      setDeleteError('Type DELETE exactly to confirm permanent deletion.');
      return;
    }
    setDeleting(true);
    try {
      await api('/api/account', {
        method: 'DELETE',
        body: { password: deletePassword, confirm: true },
      });
      await refresh();
      navigate('/', { replace: true });
    } catch (error) {
      setDeleteError(error instanceof ApiError ? error.message : 'The account could not be deleted.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Account & security"
        title="Your account"
        description={
          mustChange
            ? 'Your seeded administrator account needs a private password before you can use the rest of LANTERN.'
            : 'Your name and bio are public to signed-in members. Journal entries stay in this browser and are never part of your account profile.'
        }
        actions={
          !mustChange && (
            <Link to="/settings" className="btn btn-quiet btn-sm">
              Back to settings
            </Link>
          )
        }
      />

      {mustChange && (
        <Callout tone="warning" title="Set a new password to continue">
          This administrator account was created with a temporary password from the server environment. Choose
          a new password below; the rest of the app unlocks as soon as it is saved.
        </Callout>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          {!mustChange && (
          <Section title="Profile" description="Names and bios pass through the department word filter.">
            {pendingProfile && (
              <Callout tone="warning" title="Profile change awaiting review">
                A moderator is reviewing the name or bio you submitted on{' '}
                {formatDateTime(pendingProfile.submittedAt)}. Your current name and bio stay visible to everyone
                until the change is approved.
                <dl className="mt-2 space-y-1 text-xs">
                  <div>
                    <dt className="text-[10px] uppercase tracking-wide muted">Submitted name</dt>
                    <dd className="whitespace-pre-wrap">{pendingProfile.name}</dd>
                  </div>
                  <div>
                    <dt className="text-[10px] uppercase tracking-wide muted">Submitted bio</dt>
                    <dd className="whitespace-pre-wrap">{pendingProfile.bio || '(empty)'}</dd>
                  </div>
                </dl>
              </Callout>
            )}
            <form className="space-y-4" onSubmit={(event) => void saveProfile(event)}>
              <div className="flex items-center gap-3">
                <Avatar name={user.name} size={48} />
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{serverUser?.name ?? user.name}</p>
                  <p className="text-[11px] muted">{user.email}</p>
                  <p className="mt-0.5 text-[10px] uppercase tracking-wide" style={{ color: 'var(--gold-soft)' }}>
                    {user.role === 'faculty' ? 'Faculty / Adviser' : user.role === 'admin' ? 'Department Admin' : 'Student'}
                    {user.program ? ` · ${user.program}` : ''}
                  </p>
                </div>
              </div>
              <div>
                <label className="label" htmlFor="account-name">
                  Full name
                </label>
                <input
                  id="account-name"
                  className="input"
                  value={name}
                  maxLength={80}
                  minLength={2}
                  required
                  onChange={(event) => setName(event.target.value)}
                />
              </div>
              <div>
                <label className="label" htmlFor="account-bio">
                  Bio <span className="font-normal muted">(optional)</span>
                </label>
                <textarea
                  id="account-bio"
                  className="textarea"
                  rows={3}
                  maxLength={600}
                  value={bio}
                  onChange={(event) => setBio(event.target.value)}
                  placeholder="A line about your philosophical interests or thesis."
                />
                <p className="mt-1 text-right text-[10px] muted">{bio.length}/600</p>
              </div>
              {profileError && (
                <p className="rounded-lg border p-3 text-xs" style={{ borderColor: '#7c3b2b', color: '#e5a488' }} role="alert">
                  {profileError}
                </p>
              )}
              {profileMessage && (
                <p className="text-xs" style={{ color: 'var(--gold-soft)' }} role="status">
                  {profileMessage}
                </p>
              )}
              <button type="submit" className="btn btn-primary btn-sm" disabled={savingProfile}>
                {savingProfile ? <InlineSpinner label="Saving" /> : <Save size={14} />}
                Save profile
              </button>
            </form>
          </Section>
          )}

          <Section title="Password" description="At least 10 characters. Changing it signs out every other device.">
            <form className="space-y-3" onSubmit={(event) => void changePassword(event)}>
              <div>
                <label className="label" htmlFor="current-password">
                  Current password
                </label>
                <input
                  id="current-password"
                  type="password"
                  className="input max-w-sm"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  required
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="new-password">
                    New password
                  </label>
                  <input
                    id="new-password"
                    type="password"
                    className="input"
                    autoComplete="new-password"
                    minLength={10}
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="label" htmlFor="confirm-new-password">
                    Confirm new password
                  </label>
                  <input
                    id="confirm-new-password"
                    type="password"
                    className="input"
                    autoComplete="new-password"
                    minLength={10}
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    required
                  />
                </div>
              </div>
              {newPassword && (
                <p className="text-[10px] muted">
                  Strength: <strong>{strength.label}</strong>
                  {strength.hints[0] ? ` · ${strength.hints[0]}` : ''}
                </p>
              )}
              {passwordError && (
                <p className="rounded-lg border p-3 text-xs" style={{ borderColor: '#7c3b2b', color: '#e5a488' }} role="alert">
                  {passwordError}
                </p>
              )}
              {passwordMessage && (
                <p className="text-xs" style={{ color: 'var(--gold-soft)' }} role="status">
                  {passwordMessage}{' '}
                  {!serverUser?.mustChangePassword && (
                    <Link to="/dashboard" className="link font-semibold">
                      Continue to the dashboard
                    </Link>
                  )}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <button type="submit" className="btn btn-primary btn-sm" disabled={savingPassword}>
                  {savingPassword ? <InlineSpinner label="Updating" /> : <KeyRound size={14} />}
                  Change password
                </button>
                <button
                  type="button"
                  className="btn btn-quiet btn-sm"
                  onClick={() => {
                    void signOutAll().then(() => navigate('/', { replace: true }));
                  }}
                >
                  <LogOut size={14} />
                  Sign out of all devices
                </button>
              </div>
            </form>
          </Section>
        </div>

        <div className="space-y-6">
          <Section title="Session" description="Sessions expire after seven days of inactivity.">
            <dl className="space-y-3 text-xs">
              <div className="rounded-lg border p-3" style={{ borderColor: 'var(--border)' }}>
                <dt className="text-[10px] uppercase tracking-wide muted">Signed in as</dt>
                <dd className="mt-0.5 break-all">{user.email}</dd>
              </div>
              <div className="rounded-lg border p-3" style={{ borderColor: 'var(--border)' }}>
                <dt className="text-[10px] uppercase tracking-wide muted">Status</dt>
                <dd className="mt-0.5 flex items-center gap-1.5">
                  <ShieldCheck size={13} style={{ color: 'var(--gold-soft)' }} />
                  {user.status === 'active' ? 'Active' : user.status ?? 'Active'}
                </dd>
              </div>
              <div className="rounded-lg border p-3" style={{ borderColor: 'var(--border)' }}>
                <dt className="text-[10px] uppercase tracking-wide muted">Department</dt>
                <dd className="mt-0.5">{user.department}, MSU-IIT</dd>
              </div>
            </dl>
            <p className="mt-3 text-[10px] leading-relaxed muted">
              Signing out removes the server session. The journal PIN, if set, remains a device-level lock on
              this browser.
            </p>
          </Section>

          {!mustChange && (
          <Section title="Delete account" description="This cannot be undone.">
            <Callout tone="warning" title="What is removed">
              Your profile, sessions, verification and reset tokens are deleted. Comments you posted stay in
              discussions, attributed to “Former member”. Journal entries in this browser are not touched.
            </Callout>
            {!showDelete ? (
              <button type="button" className="btn btn-quiet btn-sm mt-3" onClick={() => setShowDelete(true)}>
                <Trash2 size={14} />
                Delete my account
              </button>
            ) : (
              <form className="mt-3 space-y-3" onSubmit={(event) => void deleteAccount(event)}>
                <div>
                  <label className="label" htmlFor="delete-password">
                    Password
                  </label>
                  <input
                    id="delete-password"
                    type="password"
                    className="input"
                    autoComplete="current-password"
                    value={deletePassword}
                    onChange={(event) => setDeletePassword(event.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="label" htmlFor="delete-confirm">
                    Type DELETE to confirm
                  </label>
                  <input
                    id="delete-confirm"
                    className="input"
                    value={deleteConfirm}
                    onChange={(event) => setDeleteConfirm(event.target.value)}
                    required
                  />
                </div>
                {deleteError && (
                  <p className="text-xs" style={{ color: '#e5a488' }} role="alert">
                    {deleteError}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <button type="submit" className="btn btn-quiet btn-sm" disabled={deleting}>
                    {deleting ? <InlineSpinner label="Deleting" /> : <Trash2 size={14} />}
                    Permanently delete
                  </button>
                  <button type="button" className="btn btn-quiet btn-sm" onClick={() => setShowDelete(false)}>
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </Section>
          )}
        </div>
      </div>
    </div>
  );
}
