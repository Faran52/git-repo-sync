import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';

interface GitResult {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

// A git hook exports these, and they would point every command at the hook's repository.
const REPO_VARIABLES = new Set([
  'GIT_ALTERNATE_OBJECT_DIRECTORIES',
  'GIT_COMMON_DIR',
  'GIT_DIR',
  'GIT_INDEX_FILE',
  'GIT_NAMESPACE',
  'GIT_OBJECT_DIRECTORY',
  'GIT_PREFIX',
  'GIT_WORK_TREE',
]);

// A long history lists more than the 1 MB node allows by default.
const MAX_OUTPUT_BYTES = 268_435_456;

const gitEnv = (): NodeJS.ProcessEnv => {
  const kept = Object.entries(process.env)
    .filter(([key]) => {
      return !REPO_VARIABLES.has(key);
    });

  const env = {
    ...Object.fromEntries(kept),
    GIT_TERMINAL_PROMPT: '0',
    LC_ALL: 'C',
  };

  return env;
};

const run = (repo: string, args: readonly string[]): GitResult => {
  const result = spawnSync('git', [
    '-C',
    repo,
    ...args,
  ], {
    encoding: 'utf8',
    env: gitEnv(),
    maxBuffer: MAX_OUTPUT_BYTES,
    windowsHide: true,
  });

  if (result.error) {
    throw new Error(`Could not run git: ${result.error.message}`);
  }

  return result;
};

const git = (repo: string, ...args: readonly string[]): string => {
  const {
    status,
    stdout,
    stderr,
  } = run(repo, args);

  if (status !== 0) {
    throw new Error(`git ${args.join(' ')} failed in ${repo}\n${stderr.trim()}`);
  }

  return stdout.trim();
};

// The directory that holds the objects and refs: worktrees of one repository share it.
export const gitDirectory = (repo: string): string => {
  const { status, stdout } = run(repo, ['rev-parse', '--git-common-dir']);

  if (status !== 0) {
    throw new Error(`Not a git repository: ${repo}`);
  }

  const directory = resolve(repo, stdout.trim());

  // Only the native call sees that a Windows short name, or another letter case, is the same folder.
  return realpathSync.native(directory);
};

export const isBranchName = (repo: string, branch: string): boolean => {
  return !branch.startsWith('-') && run(repo, ['check-ref-format', `refs/heads/${branch}`]).status === 0;
};

// Empty on a detached HEAD.
export const currentBranch = (repo: string): string => {
  return git(repo, 'branch', '--show-current');
};

export const branchCommit = (repo: string, branch: string): string | undefined => {
  const { status, stdout } = run(repo, [
    'rev-parse',
    '--verify',
    '--quiet',
    `refs/heads/${branch}^{commit}`,
  ]);

  return status === 0 ? stdout.trim() : undefined;
};

export const hasChanges = (repo: string): boolean => {
  return git(repo, 'status', '--porcelain') !== '';
};

// Subjects of the commits that `tip` has and `base` does not, newest first.
export const commitsBetween = (repo: string, base: string, tip: string): string[] => {
  const log = git(repo, 'log', '--no-color', '--no-show-signature', '--format=%h %s', `${base}..${tip}`);

  return log
    .split('\n')
    .filter(Boolean);
};

// Copies the branch's objects into `repo`. No ref, remote or file there changes.
export const fetchObjects = (repo: string, source: string, branch: string): void => {
  git(repo, 'fetch', '--quiet', '--no-tags', '--no-write-fetch-head', source, `refs/heads/${branch}`);
};

export const upstreamRemote = (repo: string, branch: string): string => {
  return git(repo, 'for-each-ref', '--format=%(upstream:remotename)', `refs/heads/${branch}`);
};

export const fetchRemote = (repo: string, remote: string): boolean => {
  return run(repo, [
    'fetch',
    '--quiet',
    remote,
  ]).status === 0;
};

// How many commits the upstream has that the branch does not. Git prints nothing when the upstream is gone.
export const commitsBehindUpstream = (repo: string, branch: string): number => {
  const { stdout } = run(repo, [
    'rev-list',
    '--count',
    `refs/heads/${branch}..${branch}@{upstream}`,
  ]);

  return Number(stdout);
};

export const writeBackup = (repo: string, ref: string, commit: string): void => {
  git(repo, 'update-ref', ref, commit, '');
};

// Moves the checked-out branch forward. Git refuses if that would touch a changed file.
export const fastForwardCheckout = (repo: string, commit: string): void => {
  git(repo, 'merge', '--ff-only', '--quiet', commit);
};

// Moves the checked-out branch anywhere. Git refuses if that would touch a changed file.
export const resetCheckout = (repo: string, commit: string): void => {
  git(repo, 'reset', '--keep', '--quiet', commit);
};

// Git refuses if another worktree has the branch checked out.
export const setBranch = (repo: string, branch: string, commit: string): void => {
  git(repo, 'branch', '--force', '--no-track', branch, commit);
};
