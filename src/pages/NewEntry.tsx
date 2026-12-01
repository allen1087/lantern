import { useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { db } from '../lib/db';
import { useApp } from '../state/AppContext';
import { LENSES, promptForDate } from '../data/lenses';
import type { Entry, LensId } from '../types/models';
import { isoDate, uid } from '../lib/utils';
import { LoadingBlock } from '../components/ui';

/** Creates a fresh draft entry (with the chosen lens/date) then opens the editor. */
export default function NewEntry() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user, settings } = useApp();
  const started = useRef(false);
  const draftId = useRef(uid('entry'));

  useEffect(() => {
    if (!user || user.role !== 'student' || started.current) return;
    started.current = true;

    const lensParam = params.get('lens');
    const lens: LensId = LENSES.some((item) => item.id === lensParam)
      ? (lensParam as LensId)
      : settings.defaultLens;
    const dateParam = params.get('date');
    const date = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : isoDate();
    const assignmentId = params.get('assignment') ?? undefined;
    const prompt = promptForDate(lens, date);
    const now = new Date().toISOString();

    const entry: Entry = {
      id: draftId.current,
      studentId: user.id,
      date,
      lens,
      title: '',
      body: '',
      mood: 'grounded',
      tags: [],
      prompt: { lens, text: prompt.text },
      morningIntention: '',
      eveningReview: '',
      sharedWithAdviser: Boolean(assignmentId),
      assignmentId,
      reframes: [],
      createdAt: now,
      updatedAt: now,
    };

    void db.entries.put(entry).then(() => navigate(`/journal/${entry.id}`, { replace: true }));
  }, [user, settings.defaultLens, params, navigate]);

  return (
    <div className="mx-auto max-w-xl py-10" role="status" aria-live="polite">
      <p className="eyebrow mb-2">Preparing a fresh page</p>
      <h1 className="font-display text-2xl">Opening your journal…</h1>
      <div className="mt-5">
        <LoadingBlock rows={3} label="Creating entry" />
      </div>
    </div>
  );
}
