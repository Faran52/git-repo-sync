import {
  branchCommit,
  commitsBetween,
  currentBranch,
  fastForwardCheckout,
  fetchObjects,
  gitDirectory,
  resetCheckout,
  setBranch,
  writeBackup,
} from '../repository/repositoryGit.ts';

export type PlanKind = 'create' | 'current' | 'fast-forward' | 'overwrite';

interface PlanBase {
  readonly target: string;
  readonly branch: string;
  readonly to: string;
  // Commits the target gains. Empty for a new branch, which gains all of them.
  readonly gained: readonly string[];
  // Commits only the target has, which leave its branch.
  readonly dropped: readonly string[];
}

interface OverwritePlan extends PlanBase {
  readonly kind: 'overwrite';
  readonly from: string;
}

interface KeepingPlan extends PlanBase {
  readonly kind: Exclude<PlanKind, 'overwrite'>;
  readonly from: string | undefined;
}

export type Plan = OverwritePlan | KeepingPlan;

// Where the dropped commits went, and the command that brings them back.
export interface Backup {
  readonly backup: string;
  readonly undo: string;
}

export const checkRepositories = (source: string, target: string): void => {
  if (gitDirectory(source) === gitDirectory(target)) {
    throw new Error(`Both sides are the same repository: ${source} and ${target}`);
  }
};

const kindOf = (from: string, to: string, dropped: readonly string[]): PlanKind => {
  if (from === to) {
    return 'current';
  }

  return dropped.length > 0 ? 'overwrite' : 'fast-forward';
};

export const planSync = (source: string, target: string, branch: string): Plan => {
  const to = branchCommit(source, branch);

  if (to === undefined) {
    throw new Error(`Branch "${branch}" does not exist in ${source}`);
  }

  fetchObjects(target, source, branch);

  const from = branchCommit(target, branch);

  if (from === undefined) {
    const created: Plan = {
      kind: 'create',
      target,
      branch,
      from,
      to,
      gained: [],
      dropped: [],
    };

    return created;
  }

  const gained = commitsBetween(target, from, to);
  const dropped = commitsBetween(target, to, from);

  const plan = {
    kind: kindOf(from, to, dropped),
    target,
    branch,
    from,
    to,
    gained,
    dropped,
  };

  return plan;
};

// Git allows `$` and quotes in a branch name, and the undo command is there to be pasted.
export const shellQuote = (value: string): string => {
  if (/^[\w./-]+$/.test(value)) {
    return value;
  }

  const escaped = value.replaceAll("'", String.raw`'\''`);

  return /[$`"!]/.test(value) ? `'${escaped}'` : `"${value}"`;
};

const overwrite = (plan: OverwritePlan, checkedOut: boolean): Backup => {
  const {
    target,
    branch,
    from,
    to,
  } = plan;
  const stamp = String(Date.now());
  const backup = `refs/git-repo-sync/backups/${stamp}/${branch}`;

  writeBackup(target, backup, from);

  if (checkedOut) {
    resetCheckout(target, to);
  }
  else {
    setBranch(target, branch, to);
  }

  const ref = shellQuote(backup);
  const undo = checkedOut ? `reset --keep ${ref}` : `branch --force ${shellQuote(branch)} ${ref}`;

  const kept = {
    backup,
    undo: `git -C ${shellQuote(target)} ${undo}`,
  };

  return kept;
};

export const applyPlan = (plan: Plan): Backup | undefined => {
  const {
    target,
    branch,
    from,
    to,
  } = plan;

  // The plan may have waited at a prompt while someone committed.
  if (branchCommit(target, branch) !== from) {
    throw new Error(`"${branch}" moved in ${target} after it was checked. Run the sync again.`);
  }

  const checkedOut = currentBranch(target) === branch;

  if (plan.kind === 'overwrite') {
    return overwrite(plan, checkedOut);
  }

  if (checkedOut) {
    fastForwardCheckout(target, to);
  }
  else {
    setBranch(target, branch, to);
  }

  return undefined;
};
