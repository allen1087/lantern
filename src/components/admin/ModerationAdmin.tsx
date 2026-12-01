import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw, Trash2 } from 'lucide-react';
import { Avatar, Callout, InlineSpinner, Section } from '../ui';
import { ApiError, api } from '../../lib/api';
import { formatDateTime } from '../../lib/utils';

interface FlaggedPost {
  id: string;
  scopeType: string;
  scopeId: string;
  authorName: string;
  authorRole: string;
  body: string;
  createdAt: string;
}

interface PendingProfile {
  id: string;
  userId: string;
  name: string;
  bio: string;
  currentName: string;
  currentBio: string;
  createdAt: string;
}

export function ModerationAdmin() {
  const [posts, setPosts] = useState<FlaggedPost[]>([]);
  const [profiles, setProfiles] = useState<PendingProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api<{ posts: FlaggedPost[]; profiles: PendingProfile[] }>('/api/admin/moderation');
      setPosts(result.posts);
      setProfiles(result.profiles ?? []);
      setError(null);
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : 'The moderation queue could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const decideProfile = async (profile: PendingProfile, decision: 'approve' | 'reject') => {
    setBusy(profile.id);
    setError(null);
    setMessage(null);
    try {
      await api(`/api/admin/moderation/profiles/${profile.id}`, { method: 'POST', body: { decision } });
      setProfiles((current) => current.filter((item) => item.id !== profile.id));
      setMessage(
        decision === 'approve'
          ? `The profile for ${profile.name} is now live.`
          : 'The profile change was rejected. The member keeps their current name and bio.',
      );
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : 'The decision could not be saved.');
    } finally {
      setBusy(null);
    }
  };

  const decide = async (post: FlaggedPost, decision: 'approve' | 'remove') => {
    setBusy(post.id);
    setError(null);
    setMessage(null);
    try {
      await api(`/api/admin/moderation/${post.id}`, { method: 'POST', body: { decision } });
      setPosts((current) => current.filter((item) => item.id !== post.id));
      setMessage(decision === 'approve' ? 'The comment is now visible.' : 'The comment was removed.');
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : 'The decision could not be saved.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      <Section
        title="Profile changes"
        description="Names and bios flagged by the word filter wait here. The member's current profile stays public until you approve the change."
      >
        {loading ? (
          <InlineSpinner label="Loading profile changes" />
        ) : profiles.length === 0 ? (
          <Callout tone="info">No profile changes are waiting for review.</Callout>
        ) : (
          <ul className="space-y-4">
            {profiles.map((profile) => (
              <li key={profile.id} className="rounded-xl border p-4" style={{ borderColor: 'var(--border-strong)' }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Avatar name={profile.currentName} size={28} />
                    <div>
                      <p className="text-xs font-semibold">{profile.currentName}</p>
                      <p className="text-[10px] muted">Profile change · {formatDateTime(profile.createdAt)}</p>
                    </div>
                  </div>
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border p-3 text-xs" style={{ borderColor: 'var(--border)' }}>
                    <p className="text-[10px] uppercase tracking-wide muted">Current</p>
                    <p className="mt-1 font-semibold">{profile.currentName}</p>
                    <p className="mt-1 whitespace-pre-wrap muted">{profile.currentBio || '(empty bio)'}</p>
                  </div>
                  <div className="rounded-lg border p-3 text-xs" style={{ borderColor: 'var(--gold)' }}>
                    <p className="text-[10px] uppercase tracking-wide" style={{ color: 'var(--gold-soft)' }}>
                      Submitted
                    </p>
                    <p className="mt-1 font-semibold">{profile.name}</p>
                    <p className="mt-1 whitespace-pre-wrap muted">{profile.bio || '(empty bio)'}</p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={busy === profile.id}
                    onClick={() => void decideProfile(profile, 'approve')}
                  >
                    {busy === profile.id ? <InlineSpinner label="Saving" /> : <CheckCircle2 size={13} />}
                    Approve and apply
                  </button>
                  <button
                    type="button"
                    className="btn btn-quiet btn-sm"
                    disabled={busy === profile.id}
                    onClick={() => void decideProfile(profile, 'reject')}
                  >
                    <Trash2 size={13} />
                    Keep current
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section
        title="Moderation queue"
        description="Comments flagged by the word filter wait here. They are invisible to everyone except their author until approved."
        action={
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        }
      >
        {message && (
          <p className="mb-3 text-xs" style={{ color: 'var(--gold-soft)' }} role="status">
            {message}
          </p>
        )}
        {error && (
          <p className="mb-3 text-xs" style={{ color: '#e5a488' }} role="alert">
            {error}
          </p>
        )}
        {loading ? (
          <InlineSpinner label="Loading queue" />
        ) : posts.length === 0 ? (
          <Callout tone="info">Nothing is waiting for review.</Callout>
        ) : (
          <ul className="space-y-4">
            {posts.map((post) => (
              <li key={post.id} className="rounded-xl border p-4" style={{ borderColor: 'var(--border-strong)' }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Avatar name={post.authorName} size={28} />
                    <div>
                      <p className="text-xs font-semibold">{post.authorName}</p>
                      <p className="text-[10px] muted">
                        {post.authorRole} · {post.scopeType} discussion · {formatDateTime(post.createdAt)}
                      </p>
                    </div>
                  </div>
                  <a
                    href={`/${post.scopeType === 'thesis' ? 'theses' : 'assignments'}/${post.scopeId}`}
                    className="text-[10px] underline muted"
                  >
                    Open discussion
                  </a>
                </div>
                <p className="mt-3 whitespace-pre-wrap border-l-2 pl-3 text-sm leading-relaxed" style={{ borderColor: 'var(--gold)' }}>
                  {post.body}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={busy === post.id}
                    onClick={() => void decide(post, 'approve')}
                  >
                    {busy === post.id ? <InlineSpinner label="Saving" /> : <CheckCircle2 size={13} />}
                    Approve
                  </button>
                  <button
                    type="button"
                    className="btn btn-quiet btn-sm"
                    disabled={busy === post.id}
                    onClick={() => void decide(post, 'remove')}
                  >
                    <Trash2 size={13} />
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
