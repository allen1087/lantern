import type { Entry, User } from '../types/models';
import { MOOD_MAP, getLens } from '../data/lenses';
import { formatDate, downloadBlob } from './utils';

function sortedChronologically(entries: Entry[]): Entry[] {
  return [...entries].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

export function journalToMarkdown(entries: Entry[], user: User): string {
  const ordered = sortedChronologically(entries);
  const lines: string[] = [
    '# My Philosophical Journal',
    '',
    `**${user.name}** · ${user.program ?? user.title ?? user.role}`,
    `Philosophy Department, MSU-IIT`,
    `Exported ${formatDate(new Date().toISOString().slice(0, 10))} · ${ordered.length} entries`,
    '',
    '---',
    '',
  ];
  for (const entry of ordered) {
    const lens = getLens(entry.lens);
    lines.push(`## ${entry.title || 'Untitled reflection'}`);
    lines.push('');
    lines.push(
      `*${formatDate(entry.date)} · ${lens.name} · Mood: ${MOOD_MAP[entry.mood]?.label ?? entry.mood}*`,
    );
    if (entry.tags.length) lines.push(`Tags: ${entry.tags.map((tag) => `\`${tag}\``).join(' ')}`);
    lines.push('');
    if (entry.prompt) lines.push(`> ${entry.prompt.text}`, '');
    if (entry.morningIntention) lines.push(`**Morning intention.** ${entry.morningIntention}`, '');
    lines.push(entry.body, '');
    if (entry.eveningReview) lines.push(`**Evening review.** ${entry.eveningReview}`, '');
    if (entry.aiNote) lines.push(`**Reflection note (${entry.aiNote.provider}).** ${entry.aiNote.text}`, '');
    for (const reframe of entry.reframes) {
      lines.push(`**Through ${getLens(reframe.lens).name}.** ${reframe.text}`, '');
    }
    lines.push('---', '');
  }
  lines.push(
    '*Private by default. Exported from LANTERN, Philosophy Department, MSU-IIT. LANTERN is a reflection tool and does not provide medical or mental-health advice.*',
  );
  return lines.join('\n');
}

export function downloadJournalMarkdown(entries: Entry[], user: User): void {
  const markdown = journalToMarkdown(entries, user);
  downloadBlob(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }), 'my-philosophical-journal.md');
}

export async function downloadJournalPdf(entries: Entry[], user: User): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const ordered = sortedChronologically(entries);
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 18;
  const contentWidth = pageWidth - margin * 2;
  let cursor = 24;

  const newPageIfNeeded = (needed: number) => {
    if (cursor + needed > pageHeight - 18) {
      doc.addPage();
      cursor = 22;
    }
  };

  doc.setFillColor(11, 27, 58);
  doc.rect(0, 0, pageWidth, 42, 'F');
  doc.setTextColor(245, 185, 66);
  doc.setFont('times', 'bold');
  doc.setFontSize(22);
  doc.text('My Philosophical Journal', margin, 20);
  doc.setTextColor(247, 245, 240);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`${user.name}  ·  ${user.program ?? user.title ?? user.role}`, margin, 28);
  doc.text(
    `Philosophy Department, MSU-IIT  ·  ${ordered.length} entries  ·  exported ${formatDate(
      new Date().toISOString().slice(0, 10),
    )}`,
    margin,
    34,
  );
  cursor = 54;
  doc.setTextColor(30, 30, 30);

  for (const entry of ordered) {
    const lens = getLens(entry.lens);
    newPageIfNeeded(40);
    doc.setFont('times', 'bold');
    doc.setFontSize(14);
    const titleLines = doc.splitTextToSize(entry.title || 'Untitled reflection', contentWidth);
    doc.text(titleLines, margin, cursor);
    cursor += titleLines.length * 6;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(110, 100, 70);
    doc.text(
      `${formatDate(entry.date)}  ·  ${lens.name}  ·  ${MOOD_MAP[entry.mood]?.label ?? entry.mood}${
        entry.tags.length ? `  ·  ${entry.tags.join(', ')}` : ''
      }`,
      margin,
      cursor,
    );
    doc.setTextColor(30, 30, 30);
    cursor += 6;

    if (entry.prompt) {
      doc.setFont('times', 'italic');
      const promptLines = doc.splitTextToSize(entry.prompt.text, contentWidth - 4);
      newPageIfNeeded(promptLines.length * 5 + 4);
      doc.text(promptLines, margin + 2, cursor);
      cursor += promptLines.length * 5 + 2;
      doc.setFont('helvetica', 'normal');
    }

    if (entry.morningIntention) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      const intent = doc.splitTextToSize(`Morning intention — ${entry.morningIntention}`, contentWidth);
      newPageIfNeeded(intent.length * 5 + 3);
      doc.text(intent, margin, cursor);
      cursor += intent.length * 5 + 2;
      doc.setFont('helvetica', 'normal');
    }

    doc.setFontSize(10);
    const bodyLines = doc.splitTextToSize(entry.body, contentWidth);
    for (const line of bodyLines) {
      newPageIfNeeded(6);
      doc.text(line, margin, cursor);
      cursor += 5;
    }
    cursor += 1;

    if (entry.eveningReview) {
      doc.setFontSize(9);
      doc.setTextColor(80, 80, 80);
      const reviewLines = doc.splitTextToSize(`Evening review. ${entry.eveningReview}`, contentWidth);
      for (const line of reviewLines) {
        newPageIfNeeded(5);
        doc.text(line, margin, cursor);
        cursor += 4.6;
      }
      cursor += 2;
    }

    if (entry.aiNote) {
      doc.setFontSize(8.5);
      doc.setTextColor(120, 100, 60);
      const noteLines = doc.splitTextToSize(
        `Reflection note (${entry.aiNote.provider}): ${entry.aiNote.text}`,
        contentWidth,
      );
      for (const line of noteLines) {
        newPageIfNeeded(5);
        doc.text(line, margin, cursor);
        cursor += 4.2;
      }
      cursor += 2;
    }

    for (const reframe of entry.reframes) {
      doc.setFontSize(8.5);
      doc.setTextColor(110, 90, 40);
      const lines = doc.splitTextToSize(
        `Through ${getLens(reframe.lens).name}: ${reframe.text}`,
        contentWidth,
      );
      for (const line of lines) {
        newPageIfNeeded(5);
        doc.text(line, margin, cursor);
        cursor += 4.2;
      }
      cursor += 2;
    }

    doc.setDrawColor(201, 162, 39);
    doc.setLineWidth(0.3);
    newPageIfNeeded(10);
    doc.line(margin, cursor, pageWidth - margin, cursor);
    cursor += 8;
    doc.setTextColor(30, 30, 30);
  }

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setFontSize(8);
    doc.setTextColor(130, 130, 130);
    doc.text(`LANTERN · Philosophy Department, MSU-IIT  ·  private journal`, margin, pageHeight - 10);
    doc.text(`${page} / ${pages}`, pageWidth - margin, pageHeight - 10, { align: 'right' });
  }

  doc.save('my-philosophical-journal.pdf');
}
