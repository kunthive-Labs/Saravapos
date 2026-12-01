import { isDeepStrictEqual } from 'node:util';

import { Ajv } from 'ajv';

export interface SourceFact {
  id: string;
  anchor: string;
  excerpt: string;
  meaning: string;
  audiences: string[];
  variants?: string[];
  conflicts?: { text: string; reason: string; status: 'changed' | 'unsupported' }[];
}

export interface FactFile {
  version: 1;
  audiences: string[];
  facts: SourceFact[];
}

export interface EvidenceSpan {
  line: number;
  text: string;
}

export interface ReviewItem {
  status: 'supported' | 'changed' | 'missing' | 'unsupported' | 'needs review';
  factId?: string;
  source?: EvidenceSpan;
  draft?: EvidenceSpan;
  reason: string;
}

export interface DraftReview {
  ok: boolean;
  items: ReviewItem[];
}

export interface Approval {
  version: 1;
  reviewer: string;
  timestamp: string;
  audience: string;
  source: string;
  facts: FactFile;
  draft: string;
  review: DraftReview;
}

const nonblank = { type: 'string', pattern: '\\S' };
const oneLine = { ...nonblank, not: { pattern: '[\\r\\n]' } };
const identifier = { type: 'string', pattern: '^[a-z0-9][a-z0-9_-]*$' };
const idList = { type: 'array', minItems: 1, uniqueItems: true, items: identifier };
const ajv = new Ajv();
const isFactFile = ajv.compile<FactFile>({
  type: 'object',
  additionalProperties: false,
  required: ['version', 'audiences', 'facts'],
  properties: {
    version: { const: 1 },
    audiences: idList,
    facts: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'anchor', 'excerpt', 'meaning', 'audiences'],
        properties: {
          id: identifier,
          anchor: { ...oneLine, pattern: '^#{1,6} +\\S' },
          excerpt: oneLine,
          meaning: nonblank,
          audiences: idList,
          variants: { type: 'array', uniqueItems: true, items: oneLine },
          conflicts: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['text', 'reason', 'status'],
              properties: {
                text: oneLine,
                reason: nonblank,
                status: { enum: ['changed', 'unsupported'] },
              },
            },
          },
        },
      },
    },
  },
});

export function validateFacts(value: unknown): FactFile {
  if (!isFactFile(value))
    throw new Error('Invalid fact file: ' + ajv.errorsText(isFactFile.errors));
  const ids = new Set<string>();
  for (const fact of value.facts) {
    if (ids.has(fact.id)) throw new Error('Duplicate fact ID: ' + fact.id);
    ids.add(fact.id);
    for (const audience of fact.audiences) {
      if (!value.audiences.includes(audience)) throw new Error('Unknown audience: ' + audience);
    }
  }
  return value;
}

function lines(document: string): EvidenceSpan[] {
  return document.split(/\r?\n/).map((text, index) => ({ line: index + 1, text }));
}

// Resolve visible source prose, skipping fenced examples, comments and quoted paragraphs.
function prose(source: string): EvidenceSpan[] {
  let fence: string | undefined;
  let comment = false;
  let quoted = false;
  return lines(source).filter(({ text }) => {
    const delimiter = /^ {0,3}(`{3,}|~{3,})/.exec(text)?.[1];
    if (fence) {
      if (delimiter?.startsWith(fence) && text.trim() === delimiter) fence = undefined;
      return false;
    }
    if (comment || text.includes('<!--')) {
      for (const marker of text.matchAll(/<!--|-->/g)) comment = marker[0] === '<!--';
      return false;
    }
    if (/^ {0,3}>/.test(text)) quoted = true;
    else if (!text.trim() || /^ {0,3}#{1,6} +/.test(text)) quoted = false;
    if (quoted) return false;
    fence = delimiter;
    return !fence;
  });
}

function locate(body: EvidenceSpan[], fact: SourceFact): EvidenceSpan | undefined {
  const anchors = body.filter((line) => line.text.replace(/^ {1,3}(?=#)/, '') === fact.anchor);
  if (anchors.length !== 1) return undefined;
  const start = body.indexOf(anchors[0]!);
  const depth = fact.anchor.indexOf(' ');
  const candidates: EvidenceSpan[] = [];
  for (const line of body.slice(start + 1)) {
    const heading = /^ {0,3}(#{1,6})(?:\s|$)/.exec(line.text)?.[1];
    if (heading && heading.length <= depth) break;
    if (line.text === fact.excerpt) candidates.push(line);
  }
  return candidates.length === 1 ? candidates[0] : undefined;
}

// Markdown hard-break spaces change layout, while evidence and approval retain the exact bytes.
function sameWording(left: string, right: string): boolean {
  return left.replace(/ +$/, '') === right.replace(/ +$/, '');
}

function allows(fact: SourceFact, wording: string, matches = sameWording): boolean {
  return (
    matches(fact.excerpt, wording) || !!fact.variants?.some((variant) => matches(variant, wording))
  );
}

// Compare distinct literals so a paraphrase may repeat a version or timestamp.
// The human-approved whole passage supplies the binding between literals and actions.
const literalPattern =
  /\b(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2}\b|\bv\d+(?:\.\d+)*\b|\b(?:UTC|GMT)(?:[+-]\d{1,2}(?::\d{2})?)?\b|[-+]?\d+(?:[.:/-]\d+)*(?:\s*(?:%|milliseconds?\b|seconds?\b|minutes?\b|hours?\b|days?\b|weeks?\b|bytes?\b|[kmgt]i?b\b|ms\b|kg\b|km\b))?/gi;

function literals(text: string): string[] {
  return [
    ...new Set(
      Array.from(text.matchAll(literalPattern), ([match]) =>
        match.toLowerCase().replace(/\s+/g, ' '),
      ),
    ),
  ].sort();
}

function reviewPassage(
  fact: SourceFact,
  source: EvidenceSpan | undefined,
  draft: EvidenceSpan,
): ReviewItem {
  if (!source)
    return {
      status: 'needs review',
      factId: fact.id,
      draft,
      reason:
        'The approved excerpt cannot be located uniquely at its source anchor. Confirm its location and meaning.',
    };
  if (
    source.text !== draft.text &&
    !isDeepStrictEqual(literals(source.text), literals(draft.text))
  ) {
    return {
      status: 'changed',
      factId: fact.id,
      source,
      draft,
      reason:
        'A date, number, unit, time zone, or version differs from the approved source excerpt.',
    };
  }
  return {
    status: 'supported',
    factId: fact.id,
    source,
    draft,
    reason: 'Matches author-approved wording for the anchored source passage.',
  };
}

function report(items: ReviewItem[]): DraftReview {
  return { ok: items.every(({ status }) => status === 'supported'), items };
}

export function reviewDraft(
  source: string,
  file: FactFile,
  audience: string,
  draft: string,
): DraftReview {
  return reviewWith(source, file, audience, draft, sameWording);
}

function reviewWith(
  source: string,
  file: FactFile,
  audience: string,
  draft: string,
  matchesWording: typeof sameWording,
): DraftReview {
  validateFacts(file);
  if (!file.audiences.includes(audience)) throw new Error('Unknown audience: ' + audience);
  const required = file.facts.filter((fact) => fact.audiences.includes(audience));
  const body = prose(source);
  const sources = new Map(required.map((fact) => [fact.id, locate(body, fact)]));
  const items: ReviewItem[] = [];
  const covered = new Set<string>();
  for (const passage of lines(draft).filter(({ text }) => text.trim())) {
    const matches = required.filter((fact) => allows(fact, passage.text, matchesWording));
    const conflicts = required.flatMap((fact) =>
      (fact.conflicts ?? [])
        .filter((conflict) => matchesWording(conflict.text, passage.text))
        .map((conflict) => ({ fact, conflict })),
    );
    if (matches.length === 1 && !conflicts.length) {
      const fact = matches[0]!;
      items.push(reviewPassage(fact, sources.get(fact.id), passage));
      covered.add(fact.id);
    } else if (!matches.length && conflicts.length) {
      for (const { fact, conflict } of conflicts) {
        const evidence = sources.get(fact.id);
        items.push({
          status: evidence ? conflict.status : 'needs review',
          factId: fact.id,
          ...(evidence && { source: evidence }),
          draft: passage,
          reason: evidence ? conflict.reason : 'The approved source evidence is unresolved.',
        });
      }
    } else {
      items.push({
        status: 'needs review',
        draft: passage,
        reason: matches.length
          ? 'This passage has ambiguous fact mappings.'
          : 'No approved source wording supports this entire passage. Review its scope, conditions, and any added claims.',
      });
    }
  }
  if (!draft.trim()) items.push({ status: 'needs review', reason: 'Draft is empty.' });
  for (const fact of required.filter((fact) => !covered.has(fact.id))) {
    const evidence = sources.get(fact.id);
    items.push({
      status: evidence ? 'missing' : 'needs review',
      factId: fact.id,
      ...(evidence && { source: evidence }),
      reason: evidence
        ? 'Required fact has no supported draft passage.'
        : 'Source anchor or exact excerpt is missing or ambiguous. Confirm whether the fact moved or changed.',
    });
  }
  return report(items);
}

export function approveDraft(
  source: string,
  facts: FactFile,
  audience: string,
  draft: string,
  reviewer: string,
): Approval {
  if (!reviewer.trim()) throw new Error('Approval requires a named reviewer.');
  const review = reviewDraft(source, facts, audience, draft);
  if (!review.ok) throw new Error('Cannot approve a draft with unresolved review items.');
  return {
    version: 1,
    reviewer,
    timestamp: new Date().toISOString(),
    audience,
    draft,
    source,
    facts: structuredClone(facts),
    review,
  };
}

function validateApproval(value: unknown): Approval {
  if (typeof value !== 'object' || value === null) throw new Error('Invalid approval record.');
  const record = value as Partial<Approval>;
  if (
    record.version !== 1 ||
    typeof record.reviewer !== 'string' ||
    !record.reviewer.trim() ||
    typeof record.timestamp !== 'string' ||
    !Number.isFinite(Date.parse(record.timestamp)) ||
    typeof record.source !== 'string' ||
    typeof record.draft !== 'string' ||
    typeof record.audience !== 'string'
  ) {
    throw new Error('Invalid approval record.');
  }
  const facts = validateFacts(record.facts);
  const original = reviewDraft(record.source, facts, record.audience, record.draft);
  if (!original.ok || !isDeepStrictEqual(record.review, original)) {
    // A pre-hard-break approval can become ambiguous under the new matcher.
    // Authenticate its original evidence, then apply current rules to the release check.
    const legacy = reviewWith(
      record.source,
      facts,
      record.audience,
      record.draft,
      (a, b) => a === b,
    );
    if (!legacy.ok || !isDeepStrictEqual(record.review, legacy))
      throw new Error('Invalid approval evidence.');
  }
  return record as Approval;
}

export function checkApproval(
  source: string,
  file: FactFile,
  audience: string,
  draft: string,
  value?: unknown,
): DraftReview {
  const { items } = reviewDraft(source, file, audience, draft);
  if (value === undefined)
    return report([...items, { status: 'needs review', reason: 'This draft has no approval.' }]);
  const approval = validateApproval(value);
  if (approval.audience !== audience) throw new Error('Approval belongs to a different audience.');
  if (approval.draft !== draft)
    items.push({ status: 'needs review', reason: 'Draft text has changed since approval.' });
  if (approval.draft === draft) {
    const approvedByLine = new Map(
      approval.review.items.map((item) => [item.draft?.line, item.factId]),
    );
    for (const item of items) {
      if (
        item.status === 'supported' &&
        item.draft &&
        approvedByLine.get(item.draft.line) !== item.factId
      ) {
        item.status = 'needs review';
        item.reason = 'The passage is now supported by a different fact. Confirm the new evidence.';
      }
    }
  }
  const previous = approval.facts.facts.filter((fact) => fact.audiences.includes(audience));
  const current = file.facts.filter((fact) => fact.audiences.includes(audience));
  const body = prose(source);
  const passages = lines(draft);
  for (const fact of current) {
    const old = previous.find(({ id }) => id === fact.id);
    if (old?.meaning === fact.meaning && old.excerpt === fact.excerpt) continue;
    const evidence = locate(body, fact);
    const oldPassages = old ? passages.filter(({ text }) => allows(old, text)) : [];
    const change: ReviewItem = {
      status: 'changed',
      factId: fact.id,
      ...(evidence && { source: evidence }),
      reason: old
        ? 'Approved fact content changed. Review the earlier wording.'
        : 'This fact is newly required for this audience.',
    };
    if (oldPassages.length) items.push(...oldPassages.map((draft) => ({ ...change, draft })));
    else items.push(change);
  }
  for (const old of previous.filter((old) => !current.some((fact) => fact.id === old.id))) {
    const passage = passages.find(({ text }) => allows(old, text));
    items.push({
      status: 'changed',
      factId: old.id,
      ...(passage && { draft: passage }),
      reason: 'Previously approved fact is no longer required for this audience.',
    });
  }
  return report(items);
}
