import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  commit,
  git,
  invoke,
  look,
  type Workspace,
  workspace,
} from '@mocks/workspace.ts';

import { CancelledError } from '../../model/error/errorModel.ts';

const TO_HOME = [
  'site',
  '--from',
  'work',
  '--yes',
];

const MATCHES = '"main" in home now matches work. Nothing was pushed.';

const summary = ({ work, home }: Workspace, branch = 'main'): string[] => {
  const said = [
    'site',
    `Branch  ${branch}`,
    `From    work  ${work}`,
    `To      home  ${home}`,
  ];

  return said;
};

// The line that a commit gets in a list.
const line = (repo: string, rev: string): string => {
  const shown = git(repo, 'log', '-1', '--format=%h %s', rev);

  return `  ${shown}`;
};

// Gives the source a remote that has everything it has.
const publish = (space: Workspace): void => {
  const origin = join(space.root, 'origin.git');

  git(space.root, 'clone', '--quiet', '--bare', space.work, origin);
  git(space.work, 'remote', 'add', 'origin', origin);
  git(space.work, 'fetch', '--quiet');
  git(space.work, 'branch', '--quiet', '--set-upstream-to=origin/main');
};

describe('what a sync says', () => {
  it('lists the commits gained', async () => {
    const space = workspace();

    commit(space.work, 'a.txt', 'two\n');
    commit(space.work, 'b.txt', 'b\n');

    const { output } = await invoke(space, TO_HOME);

    const expected = [
      ...summary(space),
      'home gains 2 commits:',
      line(space.work, 'HEAD'),
      line(space.work, 'HEAD~1'),
      MATCHES,
    ].join('\n');

    expect(output).toBe(expected);
  });

  it('lists the commits dropped beside the ones gained', async () => {
    const space = workspace();

    commit(space.work, 'a.txt', 'two\n');
    commit(space.home, 'h.txt', 'h\n');

    const dropped = line(space.home, 'HEAD');
    const { output } = await invoke(space, [
      ...TO_HOME,
      '--overwrite',
      '--dry-run',
    ]);

    const expected = [
      ...summary(space),
      'home gains 1 commit:',
      line(space.work, 'HEAD'),
      'home drops 1 commit that work does not have:',
      dropped,
      'Dry run: nothing was changed.',
    ].join('\n');

    expect(output).toBe(expected);
  });

  it('asks about the direction when the source has nothing new', async () => {
    const space = workspace();

    commit(space.home, 'h.txt', 'h\n');

    const { output } = await invoke(space, [...TO_HOME, '--dry-run']);

    const expected = [
      ...summary(space),
      'home drops 1 commit that work does not have:',
      line(space.home, 'HEAD'),
      'work has nothing new. Did you mean to sync from home?',
      'Dry run: nothing was changed.',
    ].join('\n');

    expect(output).toBe(expected);
  });

  it('names a new branch, also one that is not checked out', async () => {
    const space = workspace();

    git(space.work, 'checkout', '--quiet', '-b', 'feature');

    const latest = commit(space.work, 'b.txt', 'b\n');

    git(space.work, 'checkout', '--quiet', 'main');
    writeFileSync(join(space.work, 'a.txt'), 'draft\n');

    const { output } = await invoke(space, [
      ...TO_HOME,
      '--branch',
      'feature',
    ]);
    const created = git(space.home, 'rev-parse', 'feature');

    expect(created).toBe(latest);

    const expected = [
      ...summary(space, 'feature'),
      '"feature" is new in home.',
      '"feature" in home now matches work. Nothing was pushed.',
    ].join('\n');

    expect(output).toBe(expected);
  });
});

describe('the source', () => {
  it('has nothing to say when it matches its remote, or tracks a local branch', async () => {
    const space = workspace();

    publish(space);
    git(space.work, 'branch', '--quiet', '--track', 'local', 'main');

    const published = await invoke(space, TO_HOME);

    git(space.home, 'branch', 'local');
    commit(space.work, 'a.txt', 'two\n');

    const local = await invoke(space, [
      ...TO_HOME,
      '--branch',
      'local',
    ]);

    const expectedPublished = [...summary(space), 'Already in sync.'].join('\n');
    const expectedLocal = [...summary(space, 'local'), 'Already in sync.'].join('\n');

    expect(published.output).toBe(expectedPublished);
    expect(local.output).toBe(expectedLocal);
  });

  it('is checked against its own remote', async () => {
    const space = workspace();

    publish(space);
    commit(space.work, 'a.txt', 'two\n');
    git(space.work, 'push', '--quiet', 'origin', 'main');
    git(space.work, 'reset', '--quiet', '--hard', 'HEAD~1');
    git(space.work, 'update-ref', 'refs/remotes/origin/main', 'HEAD');

    const offline = await invoke(space, [...TO_HOME, '--offline']);
    const online = await invoke(space, TO_HOME);
    const declined = await invoke(space, [
      '--from',
      'work',
      '--branch',
      'main',
    ], [false]);
    const accepted = await invoke(space, [
      '--from',
      'work',
      '--branch',
      'main',
    ], [true]);

    const quiet = [...summary(space), 'Already in sync.'].join('\n');

    expect(offline.output).toBe(quiet);
    expect(online.output).toContain('work is 1 commit behind its own remote.');
    expect(declined.code).toBe(130);

    expect(declined.prompts).toStrictEqual([
      {
        message: 'Sync without them?',
        initial: false,
      },
    ]);

    expect(accepted.code).toBe(0);
  });

  it('is used as it is when its remote cannot be reached', async () => {
    const space = workspace();

    git(space.work, 'remote', 'add', 'origin', join(space.root, 'gone.git'));
    git(space.work, 'config', 'branch.main.remote', 'origin');
    git(space.work, 'config', 'branch.main.merge', 'refs/heads/main');

    const { code, output } = await invoke(space, TO_HOME);

    expect(code).toBe(0);
    expect(output).toContain('Could not fetch "origin"');
  });

  it('warns about changes that are not committed', async () => {
    const space = workspace();

    writeFileSync(join(space.work, 'a.txt'), 'draft\n');

    const { output } = await invoke(space, TO_HOME);

    expect(output).toContain('Only commits are copied.');
  });
});

describe('answering prompts', () => {
  it('walks through pair, direction, branch and approval', async () => {
    const space = workspace();

    await invoke(space, [
      'add',
      'flipped',
      'one=home',
      'two=work',
    ]);

    const latest = commit(space.work, 'a.txt', 'two\n');
    const {
      code,
      output,
      questions,
      prompts,
    } = await invoke(space, [], [
      'site',
      'work',
      'nope',
      'main',
      true,
    ]);
    const home = look(space.home);

    expect(code).toBe(0);
    expect(output).toContain('work has no branch "nope".');
    expect(questions).toHaveLength(5);
    expect(home.head).toBe(latest);

    const asked = prompts.slice(1);

    expect(asked).toStrictEqual([
      {
        message: 'Sync "site" in which direction?',
        choices: [
          {
            value: 'work',
            label: 'work → home',
          },
          {
            value: 'home',
            label: 'home → work',
          },
        ],
      },
      {
        message: 'Which branch?',
        initial: 'main',
      },
      {
        message: 'Sync now?',
        initial: true,
      },
    ]);
  });

  it('skips the menu for a named pair, and shows it when a side alone is not enough', async () => {
    const space = workspace();
    const named = await invoke(space, ['site'], ['work', '']);

    await invoke(space, [
      'add',
      'flipped',
      'one=home',
      'two=work',
    ]);

    const several = await invoke(space, ['--from', 'work'], ['site', '']);

    expect(named.questions).toStrictEqual(['Sync "site" in which direction?', 'Which branch?']);
    expect(several.questions).toStrictEqual(['Sync which pair?', 'Which branch?']);
  });

  it('asks before dropping commits, and does nothing on no', async () => {
    const space = workspace();
    const local = commit(space.home, 'h.txt', 'h\n');
    const { code, prompts } = await invoke(space, [
      '--from',
      'work',
      '--branch',
      'main',
    ], [false]);
    const home = look(space.home);

    expect(code).toBe(130);

    expect(prompts).toStrictEqual([
      {
        message: 'Drop 1 commit? A backup is kept.',
        initial: false,
      },
    ]);

    expect(home.head).toBe(local);
  });

  it('exits with 130 when a prompt is cancelled', async () => {
    const { code, output } = await invoke(workspace(), [], [new CancelledError()]);

    expect(code).toBe(130);
    expect(output).toContain('Nothing was synced.');
  });
});

describe('arguments', () => {
  it.each([
    [[
      'nope',
      '--from',
      'work',
    ], 'No pair is named "nope". Saved pairs: site'],
    [['site'], '--from work or --from home'],
    [[
      'site',
      '--from',
      'nope',
    ], 'has no side "nope"'],
    [['site', 'other'], 'Name one pair, not 2'],
    [[
      'site',
      '--from',
      'work',
      '--branch',
      'a..b',
    ], '"a..b" is not a branch name.'],
    [[
      'site',
      '--from',
      'work',
      '--branch=-x',
    ], '"-x" is not a branch name.'],
    [[
      'site',
      '--from',
      'work',
      '--branch',
      'nope',
    ], 'work has no branch "nope".'],
    [['--nope'], '--nope'],
  ])('refuses %j', async (argv, message) => {
    const { code, output } = await invoke(workspace(), argv);

    expect(code).toBe(1);
    expect(output).toContain(message);
  });

  it('refuses a saved pair whose sides are one repository', async () => {
    const space = workspace();
    const pairs = {
      site: {
        work: space.work,
        home: space.work,
      },
    };
    const body = JSON.stringify({ pairs });

    writeFileSync(space.config, body);

    const { code, output } = await invoke(space, TO_HOME);

    expect(code).toBe(1);
    expect(output).toBe(`Both sides are the same repository: ${space.work} and ${space.work}`);
  });

  it('needs a pair when there are several', async () => {
    const space = workspace();

    await invoke(space, [
      'add',
      'flipped',
      'one=home',
      'two=work',
    ]);

    const { output } = await invoke(space, ['--from', 'work']);

    expect(output).toBe('Name a pair: site, flipped');
  });

  it('needs a branch when the source has none checked out', async () => {
    const space = workspace();

    git(space.work, 'checkout', '--quiet', '--detach');

    const { output } = await invoke(space, TO_HOME);

    expect(output).toContain('Name one with --branch.');
  });

  it('prints help and the version', async () => {
    const help = await invoke(workspace(), ['--help']);
    const version = await invoke(workspace(), ['-v']);

    expect(help.output).toContain('Usage');
    expect(version.output).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
