import { useCallback, useEffect, useState } from 'react';
import { MessageSquare, Quote, Reply, Send } from 'lucide-react';
import { Lantern } from './Lantern';
import type { User } from '../types/models';
import { relativeTime } from '../lib/utils';
import { Avatar, Callout, InlineSpinner, LoadingBlock } from './ui';
import { ApiError, api } from '../lib/api';

interface DiscussionPost {
  id: string;
  threadId: string;
  parentId: string | null;
  authorId: string | null;
  authorName: string;
  authorRole: string;
  body: string;
  status: 'visible' | 'masked' | 'flagged' | 'removed';
  lightCount: number;
  litByMe: boolean;
  createdAt: string;
}

interface DiscussionResponse {
  thread: { id: string; title: string; createdAt: string } | null;
  posts: DiscussionPost[];
}

export function Discussion({
  scopeType,
  scopeId,
  title,
  currentUser,
  description,
}: {
  scopeType: 'thesis' | 'assignment';
  scopeId: string;
  title: string;
  currentUser: User;
  description?: string;
}) {
  const [posts, setPosts] = useState<DiscussionPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [body, setBody] = useState('');
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api<DiscussionResponse>(`/api/discussions/${scopeType}/${scopeId}`);
      setPosts(result.posts);
      setError(null);
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : 'The discussion could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [scopeType, scopeId]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async (parentId?: string) => {
    const text = (parentId ? replyBody : body).trim();
    if (!text) {
      setError('Write a short comment first.');
      return;
    }
    setError(null);
    setNotice(null);
    setSending(true);
    try {
      const result = await api<{ post: DiscussionPost; moderation: string; message: string | null }>(
        `/api/discussions/${scopeType}/${scopeId}/posts`,
        { method: 'POST', body: { body: text, parentId: parentId ?? null, title } },
      );
      if (parentId) {
        setReplyBody('');
        setReplyTo(null);
      } else {
        setBody('');
      }
      setNotice(result.message);
      await load();
    } catch (problem) {
      if (problem instanceof ApiError) {
        const matches = problem.matches?.length ? ` Matched: ${problem.matches.join(', ')}.` : '';
        setError(`${problem.message}${matches}`);
      } else {
        setError('The comment could not be posted. Check your connection and try again.');
      }
    } finally {
      setSending(false);
    }
  };

  const light = async (postId: string) => {
    setError(null);
    try {
      const result = await api<{ lit: boolean; lightCount: number }>(
        `/api/discussions/posts/${postId}/light`,
        { method: 'POST' },
      );
      setPosts((current) =>
        current.map((post) =>
          post.id === postId
            ? { ...post, litByMe: result.lit, lightCount: result.lightCount }
            : post,
        ),
      );
    } catch (problem) {
      setError(problem instanceof ApiError ? problem.message : 'The light could not be updated.');
    }
  };

  const rootPosts = posts.filter((post) => !post.parentId);
  const repliesFor = (id: string) => posts.filter((post) => post.parentId === id);

  return (
    <section className="card p-5 sm:p-6" aria-labelledby="discussion-heading">
      <div className="mb-4 flex items-start gap-3">
        <MessageSquare size={18} className="mt-1" style={{ color: 'var(--gold-soft)' }} aria-hidden="true" />
        <div>
          <h2 id="discussion-heading" className="font-display text-lg">
            Discussion
          </h2>
          <p className="text-xs leading-relaxed muted">
            {description ??
              'Threaded conversation, moderated by the department. Be generous with reasons; disagree without diminishing anyone.'}
          </p>
        </div>
      </div>

      {notice && (
        <p className="toast mb-4 p-3 text-[11px]" role="status">
          {notice}
        </p>
      )}

      <div className="mb-5 space-y-4">
        {loading ? (
          <LoadingBlock rows={2} label="Loading discussion" />
        ) : (
          <>
            {rootPosts.length === 0 && (
              <Callout tone="info">
                No comments yet. Begin the conversation with a question or a careful observation.
              </Callout>
            )}
            {rootPosts.map((post) => (
              <article key={post.id} className="feed-item flex gap-3">
                <Avatar name={post.authorName} size={32} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <p className="text-sm font-semibold">{post.authorName}</p>
                    <span className="badge">{post.authorRole}</span>
                    <span className="text-[11px] muted">{relativeTime(post.createdAt)}</span>
                    {post.status === 'flagged' && (
                      <span className="badge badge-gold">Awaiting moderation</span>
                    )}
                    {post.status === 'masked' && <span className="badge">Masked</span>}
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">{post.body}</p>
                  {post.status === 'flagged' && (
                    <p className="mt-1 text-[10px] muted">
                      Only you and moderators can see this until it is approved.
                    </p>
                  )}
                  <div className="mt-1.5 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 text-[11px] font-medium"
                      style={{ color: 'var(--gold-soft)' }}
                      onClick={() => {
                        setReplyTo(replyTo === post.id ? null : post.id);
                        setReplyBody('');
                        setError(null);
                      }}
                      aria-expanded={replyTo === post.id}
                    >
                      <Reply size={11} />
                      Reply
                    </button>
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 text-[11px] font-medium"
                      style={{ color: 'var(--gold-soft)' }}
                      onClick={() => {
                        const quoted = post.body
                          .split('\n')
                          .map((line) => `> ${line}`)
                          .join('\n');
                        setBody((current) =>
                          `> ${post.authorName} wrote:\n${quoted}\n\n${current}`.trimStart(),
                        );
                        setError(null);
                        document.getElementById('discussion-body')?.focus();
                      }}
                    >
                      <Quote size={11} />
                      Quote
                    </button>
                    <button
                      type="button"
                      className={`light-button ${post.litByMe ? 'lit' : ''}`}
                      onClick={() => void light(post.id)}
                      aria-pressed={post.litByMe}
                      aria-label={`${post.litByMe ? 'Remove light from' : 'Light'} ${post.authorName}'s comment`}
                    >
                      <Lantern size={14} decorative />
                      <span>{post.litByMe ? 'Lit' : 'Light'}</span>
                      {post.lightCount > 0 && <span className="light-count">{post.lightCount}</span>}
                    </button>
                  </div>

                  {repliesFor(post.id).map((reply) => (
                    <div key={reply.id} className="mt-3 border-l pl-3" style={{ borderColor: 'var(--border)' }}>
                      <div className="flex flex-wrap items-baseline gap-2">
                        <p className="text-xs font-semibold">{reply.authorName}</p>
                        <span className="badge">{reply.authorRole}</span>
                        <span className="text-[10px] muted">{relativeTime(reply.createdAt)}</span>
                        {reply.status === 'flagged' && <span className="badge badge-gold">Awaiting moderation</span>}
                        {reply.status === 'masked' && <span className="badge">Masked</span>}
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed">{reply.body}</p>
                    </div>
                  ))}

                  {replyTo === post.id && (
                    <form
                      className="mt-2 flex flex-col gap-2 sm:flex-row"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void submit(post.id);
                      }}
                    >
                      <label className="sr-only" htmlFor={`reply-${post.id}`}>
                        Reply to {post.authorName}
                      </label>
                      <textarea
                        id={`reply-${post.id}`}
                        className="textarea min-h-[44px] flex-1"
                        rows={2}
                        maxLength={4000}
                        value={replyBody}
                        onChange={(event) => setReplyBody(event.target.value)}
                        placeholder={`Reply to ${post.authorName.split(' ')[0]}…`}
                      />
                      <button type="submit" className="btn btn-primary btn-sm self-end" disabled={sending}>
                        <Send size={13} />
                        Send
                      </button>
                    </form>
                  )}
                </div>
              </article>
            ))}
          </>
        )}
      </div>

      <form
        className="glass-inset space-y-2 p-3 sm:p-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <label className="label" htmlFor="discussion-body">
          Add to the discussion
        </label>
        <textarea
          id="discussion-body"
          className="textarea"
          rows={3}
          maxLength={4000}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          placeholder="Ask a question, offer a reading, or respond to someone’s point…"
        />
        {error && (
          <p className="text-xs" style={{ color: '#E0A97B' }} role="alert">
            {error}
          </p>
        )}
        <div className="flex items-center justify-between gap-2">
          <p className="text-[10px] muted">
            {sending ? (
              <InlineSpinner label="Posting" />
            ) : (
              <>Signed in as {currentUser.name}. Public posts are checked by the department word filter.</>
            )}
          </p>
          <button type="submit" className="btn btn-primary btn-sm" disabled={sending}>
            <Send size={13} />
            Post comment
          </button>
        </div>
      </form>
    </section>
  );
}
