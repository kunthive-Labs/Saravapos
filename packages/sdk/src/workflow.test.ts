import { describe, expect, it } from 'vitest';
import {
  approveDraft,
  checkApproval,
  reviewDraft,
  validateFacts,
  type FactFile,
} from './workflow.js';

const excerpt = 'Exports are allowed for owners except during maintenance.';
const paraphrase = 'Owners may export outside maintenance windows.';
const fact = {
  id: 'export',
  anchor: '## Exports',
  excerpt,
  meaning: excerpt,
  audiences: ['support'],
  variants: [paraphrase],
};
const facts: FactFile = { version: 1, audiences: ['support', 'engineering'], facts: [fact] };
const source = '# Service\n\n## Exports\n\n' + excerpt;
const reviewer = 'Fixture reviewer';

describe('source agreement and approval history', () => {
  it('requires evidence for an exception and any additional promise', () => {
    for (const line of [
      'Exports are allowed for owners.',
      'Owners are always upgraded automatically.',
      'Think of the maintenance window as a pass to export anytime.',
    ]) {
      const result = reviewDraft(source, facts, 'support', line);
      expect(result.ok).toBe(false);
      expect(
        result.items.some((item) => item.draft?.text === line && item.status !== 'supported'),
      ).toBe(true);
    }
  });

  it('keeps a clean approval for unrelated source changes and confirmed moves', () => {
    const approval = approveDraft(source, facts, 'support', paraphrase, reviewer);
    expect(
      checkApproval(source + '\n\n## Contacts\nHelp desk', facts, 'support', paraphrase, approval)
        .ok,
    ).toBe(true);
    const moved = source.replace('## Exports', '## Ownership');
    expect(checkApproval(moved, facts, 'support', paraphrase, approval).ok).toBe(false);
    const confirmed = { ...facts, facts: [{ ...fact, anchor: '## Ownership' }] };
    expect(checkApproval(moved, confirmed, 'support', paraphrase, approval).ok).toBe(true);
  });

  it('invalidates an edit even when the replacement is independently supported', () => {
    const approval = approveDraft(source, facts, 'support', paraphrase, reviewer);
    expect(reviewDraft(source, facts, 'support', excerpt).ok).toBe(true);
    expect(checkApproval(source, facts, 'support', excerpt, approval).ok).toBe(false);
    expect(checkApproval(source, facts, 'support', paraphrase).ok).toBe(false);
  });

  it('tracks newly required and removed facts by audience', () => {
    const approval = approveDraft(source, facts, 'support', excerpt, reviewer);
    const second = {
      id: 'limit',
      anchor: '## Limits',
      excerpt: 'Each team gets two seats.',
      meaning: 'Seat allowance per team is two.',
      audiences: ['engineering'],
    };
    const expanded = source + '\n\n## Limits\n' + second.excerpt;
    expect(
      checkApproval(expanded, { ...facts, facts: [fact, second] }, 'support', excerpt, approval).ok,
    ).toBe(true);
    expect(
      checkApproval(
        expanded,
        { ...facts, facts: [fact, { ...second, audiences: ['support'] }] },
        'support',
        excerpt,
        approval,
      ).ok,
    ).toBe(false);
    expect(
      checkApproval(
        source,
        { ...facts, facts: [{ ...fact, audiences: ['engineering'] }] },
        'support',
        excerpt,
        approval,
      ).ok,
    ).toBe(false);
  });

  it('rejects ambiguous locations and malformed manifests', () => {
    expect(reviewDraft(source + '\n' + excerpt, facts, 'support', excerpt).ok).toBe(false);
    expect(reviewDraft(source + '\n' + source, facts, 'support', excerpt).ok).toBe(false);
    for (const invalid of [
      null,
      {},
      { ...facts, version: 2 },
      { ...facts, facts: [fact, fact] },
      { ...facts, facts: [{ ...fact, audiences: ['external'] }] },
    ]) {
      expect(() => validateFacts(invalid)).toThrow();
    }
  });
});

describe('review integrity', () => {
  it.each([
    ['date', 'Writes stop on May 8, 2027.', 'Writes stop on May 1, 2027.'],
    ['month', 'Writes stop on July 8.', 'Writes stop on June 8.'],
    ['quantity', 'Wait 10 hours.', 'Wait 100 hours.'],
    ['unit', 'Wait 10 seconds.', 'Wait 10 hours.'],
    ['identifier', 'Reuse tokens on API v2.', 'Reuse tokens on API v3.'],
    ['time zone', 'Writes stop at 00:00 UTC.', 'Writes stop at 00:00 GMT.'],
  ])('blocks approval of a stale %s in a listed variant', (_kind, excerpt, variant) => {
    const manifest = { ...facts, facts: [{ ...fact, excerpt, variants: [variant] }] };
    const note = fact.anchor + '\n' + excerpt;
    const result = reviewDraft(note, manifest, 'support', variant);
    expect(result.items).toContainEqual(
      expect.objectContaining({
        status: 'changed',
        source: { line: 2, text: excerpt },
        draft: { line: 1, text: variant },
      }),
    );
    expect(() => approveDraft(note, manifest, 'support', variant, reviewer)).toThrow();
  });

  it('rejects approval snapshots with altered text or invalid evidence spans', () => {
    const saved = approveDraft(source, facts, 'support', excerpt, reviewer);
    for (const invalid of [
      null,
      { ...saved, draft: 'other' },
      { ...saved, timestamp: 'bad' },
      { ...saved, review: { ok: true, items: [] } },
      {
        ...saved,
        review: {
          ok: true,
          items: [{ ...saved.review.items[0], source: { line: 1, text: excerpt } }],
        },
      },
    ]) {
      expect(() => checkApproval(source, facts, 'support', excerpt, invalid)).toThrow();
    }
    expect(
      checkApproval(source, facts, 'support', excerpt, JSON.parse(JSON.stringify(saved))).ok,
    ).toBe(true);
  });

  it('respects indented Markdown section boundaries and duplicate headings', () => {
    for (const heading of ['  ## Archive', '   ## Exports']) {
      expect(
        reviewDraft('## Exports\n' + heading + '\n' + excerpt, facts, 'support', excerpt).ok,
      ).toBe(false);
    }
  });

  it('requires review when the passages exchange supporting fact IDs', () => {
    const second = {
      ...fact,
      id: 'maintenance',
      excerpt: 'Maintenance pauses all exports.',
      variants: ['Exports pause during maintenance.'],
    };
    const note = source + '\n' + second.excerpt;
    const draft = paraphrase + '\n' + second.variants[0];
    const original = { ...facts, facts: [fact, second] };
    const approval = approveDraft(note, original, 'support', draft, reviewer);
    const swapped = {
      ...facts,
      facts: [
        { ...fact, variants: second.variants },
        { ...second, variants: fact.variants },
      ],
    };
    expect(reviewDraft(note, swapped, 'support', draft).ok).toBe(true);
    expect(checkApproval(note, swapped, 'support', draft, approval).ok).toBe(false);
  });

  it('can recheck a historical approval when hard-break matching exposes a conflict', () => {
    const saved = approveDraft(source, facts, 'support', excerpt, reviewer);
    const earlier = {
      ...facts,
      facts: [
        {
          ...fact,
          conflicts: [
            {
              text: excerpt + '  ',
              status: 'changed' as const,
              reason: 'Conflicting author annotation.',
            },
          ],
        },
      ],
    };
    const historical = { ...saved, facts: earlier };
    expect(checkApproval(source, earlier, 'support', excerpt, historical).ok).toBe(false);
    expect(checkApproval(source, facts, 'support', excerpt, historical).ok).toBe(true);
  });

  it('matches Markdown hard breaks without changing evidence spans or approval identity', () => {
    const formatted = paraphrase + '  ';
    const approval = approveDraft(source, facts, 'support', formatted, reviewer);
    expect(approval.review.items[0]?.draft?.text).toBe(formatted);
    expect(checkApproval(source, facts, 'support', paraphrase, approval).ok).toBe(false);
    expect(reviewDraft(source, facts, 'support', '    ' + paraphrase).ok).toBe(false);
  });

  it('rejects fenced, quoted, commented and ambiguous evidence', () => {
    const hidden = [
      '```md\n' + source + '\n```',
      '<!--\n' + source + '\n-->',
      '## Exports\n> Historical wording:\n' + excerpt,
      '## Exports\n<!--\n' + excerpt + '\n-->',
    ];
    for (const note of hidden) expect(reviewDraft(note, facts, 'support', excerpt).ok).toBe(false);
    const ambiguous = { ...facts, facts: [fact, { ...fact, id: 'second' }] };
    expect(reviewDraft(source, ambiguous, 'support', paraphrase).items).toContainEqual(
      expect.objectContaining({ status: 'needs review', draft: { text: paraphrase, line: 1 } }),
    );
  });
});
