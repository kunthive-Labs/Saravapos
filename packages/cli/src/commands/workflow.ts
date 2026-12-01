import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Command } from 'commander';
import { AdapterError, resolveAdapter } from '@saravapos/adapters';
import {
  WorkflowProviderError,
  approveDraft,
  checkApproval,
  generateWorkflowDraft,
  loadProfile,
  reviewDraft,
  validateFacts,
} from '@saravapos/sdk';
import { publishNew, readHistory, saveApproval } from './workflow-history.js';

type Action = 'generate' | 'review' | 'approve' | 'check';
interface Options {
  source: string;
  facts: string;
  audience: string;
  draft: string;
  profile?: string;
  fixture?: string;
  provider?: string;
  model?: string;
  history?: string;
  reviewer?: string;
  reviewId?: string;
}

function required(value: string | undefined, flag: string) {
  if (!value?.trim()) throw new Error(`Provide --${flag}`);
  return value;
}

async function execute(action: Action, opts: Options) {
  const [source, rawFacts] = await Promise.all([
    readFile(required(opts.source, 'source'), 'utf8'),
    readFile(required(opts.facts, 'facts'), 'utf8'),
  ]);
  const audience = required(opts.audience, 'audience');
  const draftPath = required(opts.draft, 'draft');
  const facts = validateFacts(JSON.parse(rawFacts));
  if (!facts.audiences.includes(audience)) throw new Error(`Unknown audience: ${audience}`);
  const reviewId = (draft: string) =>
    createHash('sha256')
      .update(JSON.stringify([source, rawFacts, audience, draft]))
      .digest('hex');

  if (action === 'generate') {
    if (Boolean(opts.fixture) === Boolean(opts.provider)) {
      throw new Error('Choose exactly one of --fixture and --provider');
    }
    const profile = await loadProfile(required(opts.profile, 'profile'));
    const input = opts.fixture
      ? { fixture: await readFile(opts.fixture, 'utf8') }
      : {
          adapter: resolveAdapter(required(opts.provider, 'provider')),
          ...(opts.model === undefined ? {} : { model: opts.model }),
        };
    const { draft, report } = await generateWorkflowDraft({
      source,
      facts,
      audience,
      profile,
      input,
    });
    await publishNew(draftPath, draft);
    return { ...report, draftPath, reviewId: reviewId(draft) };
  }

  const draft = await readFile(draftPath, 'utf8');
  if (action === 'review') {
    return { ...reviewDraft(source, facts, audience, draft), reviewId: reviewId(draft) };
  }

  const history = await readHistory(required(opts.history, 'history'), audience);
  const checked = checkApproval(source, facts, audience, draft, history.approval);
  if (action === 'check') return checked;

  const reviewer = required(opts.reviewer, 'reviewer');
  const inspected = required(opts.reviewId, 'review-id');
  const report = reviewDraft(source, facts, audience, draft);
  if (!report.ok) return report;
  if (reviewId(draft) !== inspected) {
    return {
      ok: false,
      items: [
        {
          status: 'needs review',
          reason: 'Review ID differs from the current source, facts or draft. Run review again.',
        },
      ],
    };
  }
  const approval = approveDraft(source, facts, audience, draft, reviewer);
  const revision = await saveApproval(history, approval);
  return { ...report, revision, reviewer };
}

export async function runWorkflow(action: Action, options: Options): Promise<number> {
  try {
    const report = await execute(action, options);
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    return report.ok ? 0 : 1;
  } catch (error) {
    const providerFailure = error instanceof AdapterError || error instanceof WorkflowProviderError;
    process.stdout.write(
      JSON.stringify({
        ok: false,
        error: providerFailure ? 'provider' : 'input',
        message: error instanceof Error ? error.message : String(error),
      }) + '\n',
    );
    return providerFailure ? 3 : 2;
  }
}

export function createWorkflowCommand() {
  const workflow = new Command('workflow').description(
    'Review local audience drafts against approved source facts',
  );
  const descriptions = {
    generate: 'Generate a candidate Markdown file and evidence report',
    review: 'Inspect draft and source passages and obtain a review ID',
    approve: 'Save a reviewed draft and its approved facts as a new revision',
    check: 'Check the current draft and facts against the latest approval',
  } as const;
  for (const action of Object.keys(descriptions) as Action[]) {
    const command = workflow
      .command(action)
      .description(descriptions[action])
      .option('--source <path>', 'source Markdown')
      .option('--facts <path>', 'approved facts JSON')
      .option('--audience <id>', 'audience identifier in the facts file')
      .option('--draft <path>', 'draft Markdown (generate requires a fresh path)');
    if (action === 'generate') {
      command
        .option('--profile <path>', 'audience profile YAML')
        .option('--fixture <path>', 'replay an offline Markdown candidate')
        .option('--model <name>', 'provider model override');
    }
    if (action === 'approve' || action === 'check') {
      command.option('--history <dir>', 'local approval history directory');
    }
    if (action === 'approve') {
      command
        .option('--reviewer <name>', 'person approving the draft')
        .option('--review-id <hash>', 'ID of the exact report inspected');
    }
    command.action(async (_opts, cmd: Command) => {
      process.exitCode = await runWorkflow(action, cmd.optsWithGlobals<Options>());
    });
  }
  return workflow;
}
