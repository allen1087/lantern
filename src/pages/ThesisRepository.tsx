import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BookMarked,
  Bookmark,
  BookmarkCheck,
  Filter,
  Library,
  Lock,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { db } from '../lib/db';
import { EmptyState, PageHeader, Pager } from '../components/ui';
import { LENSES, getLens } from '../data/lenses';
import type { Area, Bookmark as BookmarkRow, Thesis } from '../types/models';
import { canViewThesis, isEmbargoActive } from '../lib/permissions';
import { formatDate, pluralize, truncate } from '../lib/utils';

type Tab = 'repository' | 'mine' | 'reading';
type SortKey = 'recent' | 'year' | 'title' | 'relevance';

const PAGE_SIZE = 8;

function searchScore(thesis: Thesis, query: string): number {
  if (!query.trim()) return 0;
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const title = thesis.title.toLowerCase();
  const abstract = thesis.abstract.toLowerCase();
  const keywords = thesis.keywords.join(' ').toLowerCase();
  const author = thesis.authorName.toLowerCase();
  return terms.reduce((score, term) => {
    if (title.includes(term)) return score + 5;
    if (keywords.includes(term)) return score + 3;
    if (abstract.includes(term)) return score + 2;
    if (author.includes(term)) return score + 2;
    return score;
  }, 0);
}

function AccessBadge({ thesis }: { thesis: Thesis }) {
  if (thesis.status !== 'published') {
    return <span className="badge">{thesis.status === 'draft' ? 'Draft' : thesis.status.replace('_', ' ')}</span>;
  }
  if (thesis.access === 'public') return <span className="badge badge-safe">Public</span>;
  if (isEmbargoActive(thesis)) {
    return (
      <span className="badge">
        <Lock size={10} /> Embargoed
      </span>
    );
  }
  if (thesis.access === 'department') return <span className="badge badge-gold">Department</span>;
  return <span className="badge">Embargo ended</span>;
}

export default function ThesisRepository() {
  const { user, users } = useApp();
  const [tab, setTab] = useState<Tab>('repository');
  const [query, setQuery] = useState('');
  const [area, setArea] = useState('all');
  const [lens, setLens] = useState('all');
  const [year, setYear] = useState('all');
  const [sort, setSort] = useState<SortKey>('recent');
  const [page, setPage] = useState(1);

  const theses = useLiveQuery(() => db.theses.toArray(), [], null as Thesis[] | null);
  const areas = useLiveQuery(() => db.areas.toArray(), [], [] as Area[]);
  const bookmarks = useLiveQuery(
    async () => {
      if (!user) return [] as BookmarkRow[];
      return db.bookmarks.where('userId').equals(user.id).toArray();
    },
    [user?.id],
    [] as BookmarkRow[],
  );

  const allTheses = theses ?? [];
  const areaMap = useMemo(() => {
    const map: Record<string, Area> = {};
    for (const item of areas ?? []) map[item.id] = item;
    return map;
  }, [areas]);

  const years = useMemo(
    () => Array.from(new Set(allTheses.map((thesis) => thesis.year))).sort((a, b) => b - a),
    [allTheses],
  );

  const toggleBookmark = async (thesis: Thesis) => {
    if (!user) return;
    const existing = (bookmarks ?? []).find((row) => row.thesisId === thesis.id);
    if (existing) await db.bookmarks.delete(existing.id);
    else
      await db.bookmarks.put({
        id: `bm_${user.id}_${thesis.id}`,
        userId: user.id,
        thesisId: thesis.id,
        createdAt: new Date().toISOString(),
      });
  };

  const base = useMemo(() => {
    if (tab === 'mine') {
      return allTheses.filter((thesis) => thesis.authorId === user?.id);
    }
    if (tab === 'reading') {
      const ids = new Set((bookmarks ?? []).map((row) => row.thesisId));
      return allTheses.filter((thesis) => ids.has(thesis.id));
    }
    return allTheses.filter((thesis) => thesis.status === 'published');
  }, [allTheses, tab, bookmarks, user?.id]);

  const filtered = useMemo(() => {
    let result = [...base];
    if (query.trim()) {
      result = result.filter((thesis) => searchScore(thesis, query) > 0);
    }
    if (area !== 'all') result = result.filter((thesis) => thesis.areaId === area);
    if (lens !== 'all') result = result.filter((thesis) => thesis.lens === lens);
    if (year !== 'all') result = result.filter((thesis) => thesis.year === Number(year));
    result.sort((a, b) => {
      if (sort === 'relevance' && query.trim()) return searchScore(b, query) - searchScore(a, query);
      if (sort === 'year') return b.year - a.year || a.title.localeCompare(b.title);
      if (sort === 'title') return a.title.localeCompare(b.title);
      return (b.publishedAt ?? b.createdAt).localeCompare(a.publishedAt ?? a.createdAt);
    });
    return result;
  }, [base, query, area, lens, year, sort]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const paged = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const hasFilters = query.trim() !== '' || area !== 'all' || lens !== 'all' || year !== 'all';
  const bookmarkedIds = new Set((bookmarks ?? []).map((row) => row.thesisId));

  const clearFilters = () => {
    setQuery('');
    setArea('all');
    setLens('all');
    setYear('all');
    setSort('recent');
    setPage(1);
  };

  const tabs: { id: Tab; label: string; count: number }[] = [
    { id: 'repository', label: 'Published works', count: allTheses.filter((thesis) => thesis.status === 'published').length },
    ...(user?.role === 'student'
      ? [{ id: 'mine' as Tab, label: 'My submissions', count: allTheses.filter((thesis) => thesis.authorId === user.id).length }]
      : []),
    { id: 'reading', label: 'Reading list', count: bookmarks?.length ?? 0 },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Thesis repository"
        title="The department’s philosophical record"
        description="Search undergraduate theses by title, abstract, keyword, author, area, or tradition. Access levels are set per work."
        actions={
          user?.role === 'student' ? (
            <Link to="/theses/new" className="btn btn-primary">
              <Plus size={15} />
              Submit a thesis
            </Link>
          ) : (
            <Link to="/theses" className="btn btn-outline">
              <Library size={15} />
              Browse
            </Link>
          )
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Repository view" className="flex flex-wrap gap-1.5">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => {
                setTab(item.id);
                setPage(1);
              }}
              className={`chip ${tab === item.id ? 'chip-active' : ''}`}
            >
              {item.label}
              <span className="ml-1 opacity-70">{item.count}</span>
            </button>
          ))}
        </div>
        <p className="text-[11px] muted">
          {filtered.length} {pluralize(filtered.length, 'work')}
          {hasFilters ? ' matching your filters' : ''}
        </p>
      </div>

      <section className="card p-4 sm:p-5" aria-label="Search and filters">
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <label className="sr-only" htmlFor="thesis-search">
              Search theses by title, abstract, keywords or author
            </label>
            <div className="relative">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 muted" aria-hidden="true" />
              <input
                id="thesis-search"
                type="search"
                className="input pl-9"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setPage(1);
                }}
                placeholder="Search title, abstract, keyword, or author…"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div>
              <label className="sr-only" htmlFor="filter-area">Area</label>
              <select
                id="filter-area"
                className="select"
                value={area}
                onChange={(event) => {
                  setArea(event.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All areas</option>
                {(areas ?? []).map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="sr-only" htmlFor="filter-lens">Tradition</label>
              <select
                id="filter-lens"
                className="select"
                value={lens}
                onChange={(event) => {
                  setLens(event.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All lenses</option>
                {LENSES.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="sr-only" htmlFor="filter-year">Year</label>
              <select
                id="filter-year"
                className="select"
                value={year}
                onChange={(event) => {
                  setYear(event.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All years</option>
                {years.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="sr-only" htmlFor="filter-sort">Sort</label>
              <select
                id="filter-sort"
                className="select"
                value={sort}
                onChange={(event) => setSort(event.target.value as SortKey)}
              >
                <option value="recent">Newest</option>
                <option value="year">Year</option>
                <option value="title">Title A–Z</option>
                <option value="relevance">Relevance</option>
              </select>
            </div>
          </div>
        </div>
        {hasFilters && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
            <Filter size={12} className="muted" aria-hidden="true" />
            {query && <span className="badge">“{truncate(query, 28)}”</span>}
            {area !== 'all' && <span className="badge">{areaMap[area]?.name ?? area}</span>}
            {lens !== 'all' && <span className="badge">{getLens(lens as Thesis['lens']).name}</span>}
            {year !== 'all' && <span className="badge">{year}</span>}
            <button type="button" className="btn btn-quiet btn-sm" onClick={clearFilters}>
              <X size={12} /> Clear
            </button>
          </div>
        )}
      </section>

      {theses === null ? (
        <div className="grid gap-4 md:grid-cols-2" role="status" aria-label="Loading theses">
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className="skeleton h-56 w-full" />
          ))}
        </div>
      ) : paged.length === 0 ? (
        <EmptyState
          icon={<Library size={24} />}
          title={
            tab === 'reading'
              ? 'Your reading list is empty'
              : tab === 'mine'
                ? 'No submissions yet'
                : 'No works match these filters'
          }
          description={
            tab === 'reading'
              ? 'Bookmark a thesis and it will be kept here for later reading.'
              : tab === 'mine'
                ? 'Draft your thesis, upload the PDF, and submit it to your adviser for review.'
                : 'Try a broader keyword or clear the filters. New works appear here once the department publishes them.'
          }
          action={
            tab === 'mine' ? (
              <Link to="/theses/new" className="btn btn-primary btn-sm">Start a submission</Link>
            ) : hasFilters ? (
              <button type="button" className="btn btn-outline btn-sm" onClick={clearFilters}>Clear filters</button>
            ) : (
              <Link to="/theses" className="btn btn-outline btn-sm">Browse all works</Link>
            )
          }
        />
      ) : (
        <>
          <ul className="grid gap-4 md:grid-cols-2">
            {paged.map((thesis) => {
              const viewable = canViewThesis(thesis, user);
              const saved = bookmarkedIds.has(thesis.id);
              const adviser = users.find((candidate) => candidate.id === thesis.adviserId);
              return (
                <li key={thesis.id} className="card flex flex-col p-5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <AccessBadge thesis={thesis} />
                    <span className="badge">{areaMap[thesis.areaId]?.name ?? thesis.areaId}</span>
                    <span className="badge">{getLens(thesis.lens).name}</span>
                    <button
                      type="button"
                      className="btn btn-quiet btn-sm ml-auto"
                      onClick={() => void toggleBookmark(thesis)}
                      aria-label={saved ? `Remove ${thesis.title} from reading list` : `Save ${thesis.title} to reading list`}
                      aria-pressed={saved}
                    >
                      {saved ? <BookmarkCheck size={15} style={{ color: 'var(--gold-soft)' }} /> : <Bookmark size={15} />}
                    </button>
                  </div>

                  <Link to={`/theses/${thesis.id}`} className="mt-3 block">
                    <h2 className="font-display text-lg leading-snug">{thesis.title}</h2>
                  </Link>
                  <p className="mt-1.5 text-[11px] muted">
                    {thesis.authorName} · {thesis.year} · advised by {adviser?.name ?? thesis.adviser}
                  </p>
                  <p className="mt-2 flex-1 text-xs leading-relaxed muted">
                    {viewable
                      ? truncate(thesis.abstract, 210)
                      : isEmbargoActive(thesis)
                        ? `Abstract restricted until ${formatDate(thesis.embargoUntil ?? '')} under the embargo set by the author and department.`
                        : 'This record is restricted. Sign in with an authorised department account to read it.'}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    {thesis.keywords.slice(0, 3).map((keyword) => (
                      <span
                        key={keyword}
                        className="rounded-full border px-2 py-0.5 text-[10px]"
                        style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}
                      >
                        {keyword}
                      </span>
                    ))}
                    {!viewable && <Lock size={12} className="ml-auto muted" aria-hidden="true" />}
                  </div>
                  <div className="mt-4 flex items-center justify-between gap-2 border-t pt-3" style={{ borderColor: 'var(--border)' }}>
                    <Link to={`/theses/${thesis.id}`} className="btn btn-outline btn-sm">
                      <BookMarked size={13} />
                      {viewable ? 'Read record' : 'View record'}
                    </Link>
                    {thesis.status !== 'published' && (
                      <span className="text-[10px] muted">
                        {thesis.status === 'draft' ? 'Draft — only you can see this' : 'In the review workflow'}
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <Pager page={currentPage} pageCount={pageCount} onChange={setPage} />
        </>
      )}

      {user?.role === 'student' && tab === 'mine' && (
        <p className="text-[11px] leading-relaxed muted">
          Status flow: Draft → Submitted → Under Review → Approved or Revision Requested → Published by the
          department. You can edit a draft or a returned revision, then submit again.
        </p>
      )}
    </div>
  );
}
