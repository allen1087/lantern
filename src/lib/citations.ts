import type { Thesis } from '../types/models';

const INSTITUTION = 'Mindanao State University–Iligan Institute of Technology';

function surnameFirst(name: string): string {
  const cleaned = name.replace(/^(Prof\.|Dr\.|Atty\.)\s+/i, '').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return cleaned;
  const last = parts[parts.length - 1];
  const initials = parts
    .slice(0, -1)
    .map((part) => {
      if (/^[A-Z]\.?$/.test(part)) return part.endsWith('.') ? part : `${part}.`;
      return `${part[0].toUpperCase()}.`;
    })
    .join(' ');
  return `${last}, ${initials}`;
}

function naturalOrder(name: string): string {
  return name.replace(/^(Prof\.|Dr\.|Atty\.)\s+/i, '').trim();
}

export function apaCitation(thesis: Thesis): string {
  const author = surnameFirst(thesis.authorName);
  const type =
    thesis.status === 'published'
      ? `${INSTITUTION}, Philosophy Department.`
      : `Unpublished undergraduate thesis, ${INSTITUTION}.`;
  const status = thesis.status === 'published' ? '' : ' [Unpublished undergraduate thesis]';
  return `${author} (${thesis.year}). ${thesis.title}${status}. ${type}`;
}

export function mlaCitation(thesis: Thesis): string {
  const author = naturalOrder(thesis.authorName);
  const type =
    thesis.status === 'published'
      ? `${INSTITUTION}, Philosophy Department`
      : `${INSTITUTION}, unpublished undergraduate thesis`;
  return `${author}. “${thesis.title}.” ${thesis.year}. ${type}.`;
}

export function citationFor(style: 'apa' | 'mla', thesis: Thesis): string {
  return style === 'apa' ? apaCitation(thesis) : mlaCitation(thesis);
}
