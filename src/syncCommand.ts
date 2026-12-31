import { parseArgs } from 'node:util';

import packageJson from '../package.json' with { type: 'json' };

import {
  configPath,
  type Pair,
  readPairs,
  type Side,
} from './config.ts';
import { COMMON_OPTIONS, type Context } from './context.ts';
import { CancelledError } from './errors.ts';
import {
  branchCommit,
  commitsBehindUpstream,
  currentBranch,
  fetchRemote,
  hasChanges,
  isBranchName,
  upstreamRemote,
} from './git.ts';
import { HELP } from './help.ts';
import { askPair, savePair } from './pairCommands.ts';
import {
  applyPlan,
  checkRepositories,
  type Plan,
  planSync,
} from './sync.ts';

import type { Ui } from './ui.ts';

interface SyncFlags {
  readonly from?: string | undefined;
  readonly branch?: string | undefined;
  readonly yes: boolean;
  readonly overwrite: boolean;
  readonly dryRun: boolean;
  readonly offline: boolean;
}

interface Route {
  readonly source: Side;
  readonly target: Side;
}

const SHOWN_COMMITS = 10;

const count = (amount: number): string => {
  return `${String(amount)} commit${amount === 1 ? '' : 's'}`;
};

const listed = (commits: readonly string[]): string => {
  const shown = commits
    .slice(0, SHOWN_COMMITS)
    .map((commit) => {
      return `  ${commit}`;
    });
  const hidden = commits.length - shown.length;

  const rest = hidden > 0 ? [`  and ${String(hidden)} more`] : [];
  const all = [...shown, ...rest];

  return all.join('\n');
};

const pickPair = async (
  wanted: string | undefined,
  pairs: readonly Pair[],
  asks: boolean,
  ui: Ui,
): Promise<Pair> => {
  const names = pairs
    .map(({ name }) => {
      return name;
    });
  let chosen = wanted ?? (pairs.length === 1 ? names[0] : undefined);

  if (chosen === undefined) {
    if (!asks) {
      throw new Error(`Name a pair: ${names.join(', ')}`);
    }

    const choices = names
      .map((name) => {
        const choice = {
          value: name,
          label: name,
        };

        return choice;
      });

    chosen = await ui.choose('Which pair?', choices);
  }

  const pair = pairs
    .find(({ name }) => {
      return name === chosen;
    });

  if (!pair) {
    throw new Error(`No pair is named "${chosen}". Saved pairs: ${names.join(', ')}`);
  }

  return pair;
};

const pickRoute = async (
  wanted: string | undefined,
  { name, sides: [first, second] }: Pair,
  asks: boolean,
  ui: Ui,
): Promise<Route> => {
  if (wanted === undefined && !asks) {
    throw new Error(`Say which side to copy from: --from ${first.name} or --from ${second.name}`);
  }

  const from = wanted ?? await ui.choose(`Sync "${name}" in which direction?`, [
    {
      value: first.name,
      label: `${first.name} → ${second.name}`,
    },
    {
      value: second.name,
      label: `${second.name} → ${first.name}`,
    },
  ]);

  const forward: Route = {
    source: first,
    target: second,
  };
  const reverse: Route = {
    source: second,
    target: first,
  };
  const route = [forward, reverse]
    .find(({ source }) => {
      return source.name === from;
    });

  if (!route) {
    throw new Error(`"${name}" has no side "${from}". Its sides are ${first.name} and ${second.name}.`);
  }

  return route;
};

const branchProblem = (source: Side, branch: string): string | undefined => {
  if (!isBranchName(source.path, branch)) {
    return `"${branch}" is not a branch name.`;
  }

  return branchCommit(source.path, branch) ? undefined : `${source.name} has no branch "${branch}".`;
};

const pickBranch = async (
  wanted: string | undefined,
  source: Side,
  asks: boolean,
  ui: Ui,
): Promise<string> => {
  const checkedOut = currentBranch(source.path);

  const problem = (value: string): string | undefined => {
    return branchProblem(source, value);
  };

  if (wanted === undefined && asks) {
    return ui.ask('Which branch?', checkedOut, problem);
  }

  const branch = wanted ?? checkedOut;

  if (!branch) {
    throw new Error(`${source.name} has no branch checked out. Name one with --branch.`);
  }

  const found = problem(branch);

  if (found) {
    throw new Error(found);
  }

  return branch;
};

const checkSource = async (
  source: Side,
  branch: string,
  offline: boolean,
  asks: boolean,
  ui: Ui,
): Promise<void> => {
  if (currentBranch(source.path) === branch && hasChanges(source.path)) {
    ui.warn(`${source.name} has uncommitted changes. Only commits are copied.`);
  }

  const remote = offline ? '' : upstreamRemote(source.path, branch);

  // `.` is a branch that tracks another local branch.
  if (!remote || remote === '.') {
    return;
  }

  if (!fetchRemote(source.path, remote)) {
    ui.warn(`Could not fetch "${remote}" in ${source.name}, so it may be out of date.`);
  }

  const behind = commitsBehindUpstream(source.path, branch);

  if (behind === 0) {
    return;
  }

  ui.warn(`${source.name} is ${count(behind)} behind its own remote. Pull there first to copy those too.`);

  const goesOn = !asks || await ui.confirm('Sync without them?', false);

  if (!goesOn) {
    throw new CancelledError();
  }
};

const describePlan = ({
  kind,
  branch,
  gained,
  dropped,
}: Plan, { source, target }: Route, ui: Ui): void => {
  if (kind === 'create') {
    ui.info(`"${branch}" is new in ${target.name}.`);
  }

  if (gained.length > 0) {
    ui.info(`${target.name} gains ${count(gained.length)}:\n${listed(gained)}`);
  }

  if (dropped.length > 0) {
    ui.warn(`${target.name} drops ${count(dropped.length)} that ${source.name} does not have:\n${listed(dropped)}`);
  }

  if (dropped.length > 0 && gained.length === 0) {
    ui.warn(`${source.name} has nothing new. Did you mean to sync from ${target.name}?`);
  }
};

const approve = async (plan: Plan, flags: SyncFlags, asks: boolean, ui: Ui): Promise<void> => {
  const drops = plan.kind === 'overwrite' && !flags.overwrite;

  if (!asks) {
    if (drops) {
      throw new Error('Nothing was changed. Pass --overwrite to drop those commits; a backup is kept.');
    }

    return;
  }

  const question = drops
    ? `Drop ${count(plan.dropped.length)}? A backup is kept.`
    : 'Sync now?';

  const agreed = await ui.confirm(question, !drops);

  if (!agreed) {
    throw new CancelledError();
  }
};

const syncPair = async (
  wanted: string | undefined,
  flags: SyncFlags,
  file: string,
  context: Context,
): Promise<void> => {
  const { ui, interactive } = context;
  const asks = interactive && !flags.yes;

  if (readPairs(file).length === 0) {
    if (!asks || wanted !== undefined) {
      throw new Error(`No pairs in ${file}\nAdd one: git-repo-sync add <pair> <side>=<path> <side>=<path>`);
    }

    ui.info('No pairs yet. A pair is two local clones of the same project.');
    const asked = await askPair(context);

    savePair(asked, file, ui);
  }

  const pair = await pickPair(wanted, readPairs(file), asks, ui);
  const route = await pickRoute(flags.from, pair, asks, ui);
  const { source, target } = route;

  checkRepositories(source.path, target.path);

  const branch = await pickBranch(flags.branch, source, asks, ui);

  const summary = [
    `Branch  ${branch}`,
    `From    ${source.name}  ${source.path}`,
    `To      ${target.name}  ${target.path}`,
  ];
  const shown = summary.join('\n');

  ui.note(shown, pair.name);

  await checkSource(source, branch, flags.offline, asks, ui);

  const plan = planSync(source.path, target.path, branch);

  if (plan.kind === 'current') {
    ui.success('Already in sync.');

    return;
  }

  describePlan(plan, route, ui);

  if (flags.dryRun) {
    ui.info('Dry run: nothing was changed.');

    return;
  }

  await approve(plan, flags, asks, ui);

  const kept = applyPlan(plan);

  if (kept) {
    ui.info(`Backup: ${kept.backup}\nTo undo: ${kept.undo}`);
  }

  ui.success(`"${branch}" in ${target.name} now matches ${source.name}. Nothing was pushed.`);
};

export const runSync = async (args: readonly string[], context: Context): Promise<void> => {
  const { values, positionals } = parseArgs({
    args: [...args],
    allowPositionals: true,
    options: {
      ...COMMON_OPTIONS,
      'from': {
        type: 'string',
        short: 'f',
      },
      'branch': {
        type: 'string',
        short: 'b',
      },
      'dry-run': {
        type: 'boolean',
        short: 'n',
        default: false,
      },
      'yes': {
        type: 'boolean',
        short: 'y',
        default: false,
      },
      'overwrite': {
        type: 'boolean',
        default: false,
      },
      'offline': {
        type: 'boolean',
        default: false,
      },
      'help': {
        type: 'boolean',
        short: 'h',
      },
      'version': {
        type: 'boolean',
        short: 'v',
      },
    },
  });

  if (values.help) {
    context.ui.print(HELP);

    return;
  }

  if (values.version) {
    context.ui.print(packageJson.version);

    return;
  }

  if (positionals.length > 1) {
    throw new Error(`Name one pair, not ${String(positionals.length)}. See git-repo-sync --help.`);
  }

  const flags = {
    from: values.from,
    branch: values.branch,
    yes: values.yes,
    overwrite: values.overwrite,
    dryRun: values['dry-run'],
    offline: values.offline,
  };

  await syncPair(positionals[0], flags, configPath(values.config, context.env), context);
};
