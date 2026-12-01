import { api } from './api';

export interface SharedEntryScan {
  enabled: boolean;
  action: 'none' | 'block' | 'flag' | 'mask';
  maskedText: string;
  matches: { phrase: string; action: string }[];
}

export async function scanSharedEntry(text: string): Promise<SharedEntryScan> {
  return api<SharedEntryScan>('/api/moderation/scan', {
    method: 'POST',
    body: { text, contentType: 'shared_journal' },
  });
}

export function sharingRefusal(scan: SharedEntryScan): string | null {
  if (!scan.enabled || scan.action === 'none') return null;
  const terms = scan.matches.map((match) => `“${match.phrase}”`).join(', ');
  const verb =
    scan.action === 'block'
      ? 'not allowed'
      : scan.action === 'flag'
        ? 'marked for moderator review'
        : 'automatically masked';
  return `This entry was not shared because some wording is ${verb} by the department filter${
    terms ? ` (${terms})` : ''
  }. Edit the entry and try sharing again. Private journal content is never scanned unless you choose to share it.`;
}
