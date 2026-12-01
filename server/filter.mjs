import { db, newId, nowIso } from './db.mjs';

/**
 * Moderation text engine.
 *
 * Matching is word-boundary aware and tolerant of case, accents and common
 * character substitutions. "contains" intentionally ignores separators so
 * spaced-out evasions are caught, but short rules (under four characters) are
 * only matched as whole tokens to avoid the Scunthorpe problem.
 */

const LEET = new Map([
  ['@', 'a'],
  ['$', 's'],
  ['!', 'i'],
  ['|', 'l'],
  ['0', 'o'],
  ['1', 'i'],
  ['3', 'e'],
  ['4', 'a'],
  ['5', 's'],
  ['7', 't'],
  ['8', 'b'],
  ['9', 'g'],
  ['€', 'e'],
]);

const TOKEN_RE = /[\p{L}\p{N}]+(?:[@$!|]+[\p{L}\p{N}]+)*/gu;

function normalizeToken(value) {
  let text = String(value)
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase();
  text = text.replace(/[@$!|0-9€]/g, (char) => LEET.get(char) ?? char);
  text = text.replace(/[^\p{L}\p{N}]+/gu, '');
  return text.replace(/(.)\1+/gu, '$1');
}

function normalizeWildcardPhrase(value) {
  return String(value)
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[@$!|0-9€]/g, (char) => LEET.get(char) ?? char)
    .replace(/[^\p{L}\p{N}*?]+/gu, ' ')
    .trim();
}

function tokenize(text) {
  const tokens = [];
  const input = String(text ?? '');
  for (const match of input.matchAll(TOKEN_RE)) {
    const raw = match[0];
    tokens.push({
      raw,
      norm: normalizeToken(raw),
      start: match.index ?? 0,
      end: (match.index ?? 0) + raw.length,
    });
  }
  return tokens;
}

function phraseTokens(phrase) {
  return tokenize(phrase).map((token) => token.norm).filter(Boolean);
}

function wildcardRegex(pattern) {
  const escaped = pattern
    .split(/\s+/)
    .filter(Boolean)
    .map((part) =>
      part
        .replace(/[.+^${}()|[\]\\]/g, '\\$&')
        .replace(/\*/g, '.*')
        .replace(/\?/g, '.'),
    )
    .join(' ');
  return new RegExp(`(?:^| )(${escaped})(?= |$)`, 'gu');
}

function findSequence(tokens, sequence) {
  const spans = [];
  if (!sequence.length) return spans;
  for (let index = 0; index <= tokens.length - sequence.length; index += 1) {
    let match = true;
    for (let offset = 0; offset < sequence.length; offset += 1) {
      if (tokens[index + offset].norm !== sequence[offset]) {
        match = false;
        break;
      }
    }
    if (match) spans.push({ start: index, end: index + sequence.length - 1 });
  }
  return spans;
}

function exceptionSpans(tokens, exceptions) {
  const spans = [];
  for (const exception of exceptions) {
    const exact = phraseTokens(exception.phrase);
    if (exact.length) spans.push(...findSequence(tokens, exact));
    const squashed = exact.join('');
    if (squashed.length >= 4) {
      const joined = tokens.map((token) => token.norm).join('');
      let cursor = 0;
      while (cursor < joined.length) {
        const at = joined.indexOf(squashed, cursor);
        if (at < 0) break;
        let seen = 0;
        let start = -1;
        let end = -1;
        for (let index = 0; index < tokens.length; index += 1) {
          const next = seen + tokens[index].norm.length;
          if (start < 0 && at >= seen && at < next) start = index;
          if (at + squashed.length > seen && at + squashed.length <= next) {
            end = index;
            break;
          }
          seen = next;
        }
        if (start >= 0 && end >= start) spans.push({ start, end });
        cursor = at + Math.max(1, squashed.length);
      }
    }
  }
  return spans;
}

function overlaps(span, exceptions) {
  return exceptions.some((item) => span.start <= item.end && span.end >= item.start);
}

function matchRule(tokens, rule) {
  const sequence = phraseTokens(rule.phrase);
  if (!sequence.length) return [];
  const type = rule.match_type;
  const spans = [];

  if (type === 'exact') {
    spans.push(...findSequence(tokens, sequence));
  } else if (type === 'wildcard') {
    const pattern = normalizeWildcardPhrase(rule.phrase);
    if (!pattern) return [];
    const joined = tokens.map((token) => token.norm).join(' ');
    const offsets = [];
    let cursor = 0;
    tokens.forEach((token) => {
      offsets.push(cursor);
      cursor += token.norm.length + 1;
    });
    const regex = wildcardRegex(pattern);
    for (const match of joined.matchAll(regex)) {
      const startChar = (match.index ?? 0) + (match[0].startsWith(' ') ? 1 : 0);
      const endChar = startChar + (match[1]?.length ?? 0);
      let start = -1;
      let end = -1;
      tokens.forEach((token, index) => {
        const tokenStart = offsets[index];
        const tokenEnd = tokenStart + token.norm.length;
        if (start < 0 && endChar > tokenStart && startChar < tokenEnd) start = index;
        if (startChar < tokenEnd && endChar > tokenStart) end = index;
      });
      if (start >= 0 && end >= start) spans.push({ start, end });
    }
  } else {
    const phrase = sequence.join('');
    if (phrase.length < 3) return [];
    const joined = tokens.map((token) => token.norm).join('');
    if (phrase.length < 4 && tokens.some((token) => token.norm === phrase)) {
      tokens.forEach((token, index) => {
        if (token.norm === phrase) spans.push({ start: index, end: index });
      });
      return spans;
    }
    let cursor = 0;
    while (cursor <= joined.length - phrase.length) {
      const at = joined.indexOf(phrase, cursor);
      if (at < 0) break;
      let seen = 0;
      let start = -1;
      let end = -1;
      for (let index = 0; index < tokens.length; index += 1) {
        const next = seen + tokens[index].norm.length;
        if (start < 0 && at >= seen && at < next) start = index;
        if (at + phrase.length > seen && at + phrase.length <= next) {
          end = index;
          break;
        }
        seen = next;
      }
      if (start >= 0 && end >= start) spans.push({ start, end });
      cursor = at + Math.max(1, phrase.length);
    }
  }
  return spans;
}

const ACTION_RANK = { none: 0, mask: 1, flag: 2, block: 3 };

function activeRules() {
  return db
    .prepare('SELECT * FROM filter_rules WHERE enabled = 1 ORDER BY created_at ASC')
    .all();
}

function activeExceptions() {
  return db.prepare('SELECT phrase FROM filter_exceptions ORDER BY created_at ASC').all();
}

export function evaluate(text, rules = activeRules(), exceptions = activeExceptions()) {
  const tokens = tokenize(text);
  const exempt = exceptionSpans(tokens, exceptions);
  const matches = [];
  const seen = new Set();

  for (const rule of rules) {
    if (!rule.enabled) continue;
    for (const span of matchRule(tokens, rule)) {
      if (overlaps(span, exempt)) continue;
      const key = `${rule.id}:${span.start}:${span.end}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const matchedTokens = tokens.slice(span.start, span.end + 1);
      matches.push({
        ruleId: rule.id,
        phrase: rule.phrase,
        matchType: rule.match_type,
        severity: rule.severity,
        action: rule.action,
        matched: matchedTokens.map((token) => token.raw).join(' '),
        span,
      });
    }
  }

  matches.sort((a, b) => a.span.start - b.span.start);
  const action = matches.reduce(
    (strongest, match) => (ACTION_RANK[match.action] > ACTION_RANK[strongest] ? match.action : strongest),
    'none',
  );

  let maskedText = String(text ?? '');
  if (action === 'mask') {
    const ranges = matches
      .filter((match) => match.action === 'mask')
      .map((match) => ({
        start: tokens[match.span.start].start,
        end: tokens[match.span.end].end,
      }))
      .sort((a, b) => b.start - a.start);
    for (const range of ranges) {
      maskedText =
        maskedText.slice(0, range.start) +
        '*'.repeat(Math.max(3, range.end - range.start)) +
        maskedText.slice(range.end);
    }
  }

  return { tokens, matches, action, maskedText };
}

function snippetAround(text, match) {
  const value = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!match?.span) return value.slice(0, 160);
  const token = tokenize(value)[match.span.start];
  const center = token?.start ?? 0;
  const start = Math.max(0, center - 55);
  return `${start > 0 ? '…' : ''}${value.slice(start, start + 160)}`;
}

export function recordHits({ userId, userName, contentType, text, result }) {
  if (!result.matches.length) return;
  const insert = db.prepare(
    `INSERT INTO filter_hits
      (id, user_id, user_name, content_type, snippet, rule_id, rule_phrase, action, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const match of result.matches) {
    insert.run(
      newId('hit'),
      userId ?? null,
      userName ?? null,
      contentType,
      snippetAround(text, match),
      match.ruleId,
      match.phrase,
      match.action,
      nowIso(),
    );
  }
}

export const STARTER_RULES = [
  { phrase: 'fuck', matchType: 'contains', severity: 'high', action: 'block' },
  { phrase: 'f*ck', matchType: 'wildcard', severity: 'high', action: 'block' },
  { phrase: 'shit', matchType: 'contains', severity: 'high', action: 'block' },
  { phrase: 'sh?t', matchType: 'wildcard', severity: 'high', action: 'block' },
  { phrase: 'bitch', matchType: 'exact', severity: 'high', action: 'block' },
  { phrase: 'asshole', matchType: 'exact', severity: 'high', action: 'block' },
  { phrase: 'bastard', matchType: 'exact', severity: 'high', action: 'block' },
  { phrase: 'cunt', matchType: 'exact', severity: 'high', action: 'block' },
  { phrase: 'putang ina', matchType: 'contains', severity: 'high', action: 'block' },
  { phrase: 'putangina', matchType: 'exact', severity: 'high', action: 'block' },
  { phrase: 'tangina', matchType: 'exact', severity: 'high', action: 'block' },
  { phrase: 'gago', matchType: 'exact', severity: 'high', action: 'block' },
  { phrase: 'gaga', matchType: 'exact', severity: 'high', action: 'block' },
  { phrase: 'tarantado', matchType: 'exact', severity: 'high', action: 'block' },
  { phrase: 'hinampak', matchType: 'exact', severity: 'high', action: 'block' },
  { phrase: 'bilat', matchType: 'exact', severity: 'high', action: 'block' },
  { phrase: 'oten', matchType: 'exact', severity: 'high', action: 'block' },
  { phrase: 'yawa', matchType: 'exact', severity: 'high', action: 'block' },
  { phrase: 'bobo', matchType: 'exact', severity: 'medium', action: 'flag' },
  { phrase: 'tanga', matchType: 'exact', severity: 'medium', action: 'flag' },
  { phrase: 'ulol', matchType: 'exact', severity: 'medium', action: 'flag' },
  { phrase: 'kupal', matchType: 'exact', severity: 'medium', action: 'flag' },
  { phrase: 'buang', matchType: 'exact', severity: 'medium', action: 'flag' },
  { phrase: 'idiot', matchType: 'exact', severity: 'medium', action: 'flag' },
  { phrase: 'stupid', matchType: 'exact', severity: 'medium', action: 'flag' },
  { phrase: 'damn', matchType: 'exact', severity: 'low', action: 'mask' },
  { phrase: 'crap', matchType: 'exact', severity: 'low', action: 'mask' },
];

export const STARTER_EXCEPTIONS = [
  { phrase: 'class', note: 'Avoids the Scunthorpe problem for short substrings.' },
  { phrase: 'classic', note: 'Academic use.' },
  { phrase: 'analysis', note: 'Academic use.' },
  { phrase: 'assassin', note: 'Historical and literary use.' },
  { phrase: 'thesis', note: 'Department term.' },
  { phrase: 'philosophy', note: 'Department term.' },
  { phrase: 'discourse', note: 'Academic term.' },
  { phrase: 'Scunthorpe', note: 'Classic false-positive example.' },
  { phrase: 'cocktail', note: 'Hospitality and social terms.' },
  { phrase: 'shell', note: 'Computing and biology.' },
];
