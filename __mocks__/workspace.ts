import { execFileSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { run } from '../src/cli/run/runCli.ts';

import type { Choice, Ui } from '../src/cli/terminal/terminalCli.ts';

export interface Workspace {
  readonly root: string;
  readonly work: string;
  readonly home: string;
  readonly config: string;
}

type Answer = string | boolean | Error;

export interface Prompt {
  readonly message: string;
  readonly initial?: string | boolean;
  readonly choices?: readonly Choice[];
}

export interface Outcome {
  readonly code: number;
  readonly output: string;
  readonly questions: readonly string[];
  readonly prompts: readonly Prompt[];
}

export interface Look {
  readonly head: string;
  readonly main: string;
  readonly branch: string;
  readonly status: string;
  readonly backups: string;
}

const created: string[] = [];

afterAll(() => {
  for (const folder of created) {
    rmSync(folder, {
      recursive: true,
      force: true,
      maxRetries: 3,
    });
  }
});

export const git = (repo: string, ...args: readonly string[]): string => {
  return execFileSync('git', [
    '-C',
    repo,
    ...args,
  ], {
    encoding: 'utf8',
    stdio: 'pipe',
  }).trim();
};

export const commit = (repo: string, file: string, body: string, subject = `write ${file}`): string => {
  writeFileSync(join(repo, file), body);
  git(repo, 'add', file);
  git(repo, 'commit', '--quiet', '-m', subject);

  return git(repo, 'rev-parse', 'HEAD');
};

export const repository = (path: string): string => {
  mkdirSync(path, { recursive: true });
  git(path, 'init', '--quiet', '-b', 'main');
  git(path, 'config', 'user.name', 'Test');
  git(path, 'config', 'user.email', 'test@example.com');
  git(path, 'config', 'commit.gpgsign', 'false');
  git(path, 'config', 'core.autocrlf', 'false');

  return path;
};

export const look = (repo: string): Look => {
  const seen = {
    head: git(repo, 'rev-parse', 'HEAD'),
    main: git(repo, 'rev-parse', 'main'),
    branch: git(repo, 'branch', '--show-current'),
    status: git(repo, 'status', '--porcelain'),
    backups: git(repo, 'for-each-ref', '--format=%(objectname)', 'refs/git-repo-sync'),
  };

  return seen;
};

export const contents = (repo: string, file: string): string => {
  const path = join(repo, file);

  return readFileSync(path, 'utf8');
};

const temporary = (): string => {
  const prefix = join(tmpdir(), 'git repo sync-');
  const made = mkdtempSync(prefix);

  created.push(made);

  return realpathSync(made);
};

// Built once per test file and copied, since each git command is a process.
const makeTemplate = (): string => {
  const root = temporary();
  const work = repository(join(root, 'work'));
  const home = repository(join(root, 'home'));

  commit(work, 'a.txt', 'one\n', 'first');
  git(home, 'pull', '--quiet', work, 'main');

  return root;
};

let template: string | undefined;

// Two clones at the same first commit, saved as the pair `site`. A space in the path is on purpose.
export const workspace = (): Workspace => {
  template ??= makeTemplate();

  const root = temporary();
  const home = join(root, 'home');
  const config = join(root, 'config.json');
  const pairs = {
    site: {
      work: './work',
      home,
    },
  };
  const body = JSON.stringify({ pairs });

  cpSync(template, root, { recursive: true });
  writeFileSync(config, body);

  const space = {
    root,
    work: join(root, 'work'),
    home,
    config,
  };

  return space;
};

// Runs the command. Passing answers makes it interactive; each prompt takes the next one.
export const invoke = async (
  { root, config }: Workspace,
  argv: readonly string[],
  answers?: readonly Answer[],
  onQuestion?: (message: string) => void,
): Promise<Outcome> => {
  const said: string[] = [];
  const questions: string[] = [];
  const prompts: Prompt[] = [];
  const queue = [...answers ?? []];

  const say = (message: string): void => {
    said.push(message);
  };

  const next = (message: string): Answer => {
    const answer = queue.shift();

    questions.push(message);
    onQuestion?.(message);

    if (answer === undefined) {
      throw new Error(`No answer for: ${message}`);
    }

    if (answer instanceof Error) {
      throw answer;
    }

    return answer;
  };

  const ui: Ui = {
    print: say,
    info: say,
    success: say,
    warn: say,
    error: say,
    cancelled: say,
    note: (message, title) => {
      say(title);
      say(message);
    },
    choose: (message, choices) => {
      prompts.push({
        message,
        choices,
      });

      for (const { label } of choices) {
        say(label);
      }

      const picked = String(next(message));

      return Promise.resolve(picked);
    },
    ask: (message, initial, validate) => {
      prompts.push({
        message,
        initial,
      });

      let value = String(next(message));

      if (!value) {
        value = initial;
      }

      // As in the terminal, a refused answer is asked again.
      for (let problem = validate(value.trim()); problem !== undefined; problem = validate(value.trim())) {
        say(problem);
        value = String(next(message));
      }

      return Promise.resolve(value);
    },
    confirm: (message, initial) => {
      prompts.push({
        message,
        initial,
      });

      return Promise.resolve(next(message) === true);
    },
  };
  const code = await run(argv, {
    ui,
    env: { GIT_REPO_SYNC_CONFIG: config },
    cwd: root,
    interactive: answers !== undefined,
  });

  const outcome = {
    code,
    output: said.join('\n'),
    questions,
    prompts,
  };

  return outcome;
};
