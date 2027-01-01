import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  commit,
  contents,
  git,
  invoke,
  look,
  workspace,
} from '@mocks/workspace.ts';

import { setBranch } from './repositoryGit.ts';

vi.mock('node:child_process', { spy: true });

const HOOK_VARIABLES = [
  'GIT_ALTERNATE_OBJECT_DIRECTORIES',
  'GIT_COMMON_DIR',
  'GIT_DIR',
  'GIT_INDEX_FILE',
  'GIT_NAMESPACE',
  'GIT_OBJECT_DIRECTORY',
  'GIT_PREFIX',
  'GIT_WORK_TREE',
];

const TO_HOME = [
  'site',
  '--from',
  'work',
  '--yes',
];

describe('uncommitted changes in the target', () => {
  it('survive when the sync does not touch those files', async () => {
    const space = workspace();

    commit(space.home, 'h.txt', 'h\n');
    writeFileSync(join(space.home, 'a.txt'), 'edited\n');
    writeFileSync(join(space.home, 'staged.txt'), 'staged\n');
    git(space.home, 'add', 'staged.txt');
    commit(space.work, 'b.txt', 'b\n');

    const { code } = await invoke(space, [...TO_HOME, '--overwrite']);
    const text = contents(space.home, 'a.txt');

    expect(code).toBe(0);
    expect(text).toBe('edited\n');
    const staged = contents(space.home, 'staged.txt');

    expect(staged).toBe('staged\n');
  });

  it.each([
    [
      'an edited file',
      'a.txt',
      false,
    ],
    [
      'an edited file, when overwriting',
      'a.txt',
      true,
    ],
    [
      'an untracked file',
      'b.txt',
      false,
    ],
    [
      'an untracked file, when overwriting',
      'b.txt',
      true,
    ],
  ])('stop a sync that would replace %s', async (_, file, diverged) => {
    const space = workspace();

    if (diverged) {
      commit(space.home, 'h.txt', 'h\n');
    }

    const before = look(space.home).head;

    writeFileSync(join(space.home, file), 'mine\n');
    commit(space.work, file, 'theirs\n');

    const { code, output } = await invoke(space, [...TO_HOME, '--overwrite']);
    const home = look(space.home);
    const text = contents(space.home, file);

    expect(code).toBe(1);
    expect(output).toContain(file);
    expect(home.head).toBe(before);
    expect(text).toBe('mine\n');
  });
});

describe('a sync that must not run', () => {
  it('changes nothing on a dry run', async () => {
    const space = workspace();
    const before = look(space.home).head;

    commit(space.work, 'a.txt', 'two\n');

    const { code, output } = await invoke(space, [...TO_HOME, '--dry-run']);
    const home = look(space.home);

    expect(code).toBe(0);
    expect(output).toContain('Dry run');
    expect(home.head).toBe(before);
  });

  it('refuses a branch that another worktree has open', async () => {
    const space = workspace();

    git(space.home, 'checkout', '--quiet', '-b', 'other');
    git(space.home, 'worktree', 'add', '--quiet', join(space.root, 'tree'), 'main');
    commit(space.work, 'a.txt', 'two\n');

    const { code, output } = await invoke(space, TO_HOME);

    expect(code).toBe(1);
    expect(output).toContain('worktree');
  });

  it('refuses two worktrees of one repository', async () => {
    const space = workspace();

    git(space.home, 'worktree', 'add', '--quiet', '-b', 'other', join(space.root, 'tree'));

    const { code, output } = await invoke(space, [
      'add',
      'same',
      'one=home',
      'two=tree',
    ]);

    expect(code).toBe(1);
    expect(output).toContain('the same repository');
  });

  it('stops if the target moved while the question was open', async () => {
    const space = workspace();

    commit(space.work, 'a.txt', 'two\n');

    const { code, output } = await invoke(space, [
      '--from',
      'work',
      '--branch',
      'main',
    ], [true], () => {
      commit(space.home, 'h.txt', 'h\n', 'late');
    });

    expect(code).toBe(1);
    expect(output).toContain('moved in');
    const subject = git(space.home, 'log', '-1', '--format=%s');

    expect(subject).toBe('late');
  });
});

describe('the environment', () => {
  it('of a git hook does not redirect the sync', async () => {
    const space = workspace();
    const latest = commit(space.work, 'a.txt', 'two\n');

    for (const name of HOOK_VARIABLES) {
      vi.stubEnv(name, join(space.root, 'elsewhere'));
    }

    vi.mocked(spawnSync).mockClear();

    const { code } = await invoke(space, TO_HOME);

    vi.unstubAllEnvs();

    const home = look(space.home);
    const passedOn = vi.mocked(spawnSync)
      .mock.calls
      .flatMap(([
        ,
        ,
        options,
      ]) => {
        return Object.keys(options?.env ?? {});
      })
      .filter((name) => {
        return HOOK_VARIABLES.includes(name);
      });

    expect(code).toBe(0);
    expect(home.head).toBe(latest);
    expect(passedOn).toStrictEqual([]);
  });

  it('keeps git in English, without a password prompt or a window', async () => {
    await invoke(workspace(), TO_HOME);

    expect(spawnSync).toHaveBeenLastCalledWith('git', expect.any(Array), expect.objectContaining({
      env: expect.objectContaining({
        GIT_TERMINAL_PROMPT: '0',
        LC_ALL: 'C',
      }) as NodeJS.ProcessEnv,
      windowsHide: true,
    }));
  });

  it('without git is reported as such', async () => {
    const space = workspace();

    vi.stubEnv('PATH', space.root);

    const { code, output } = await invoke(space, TO_HOME);

    vi.unstubAllEnvs();

    expect(code).toBe(1);
    expect(output).toContain('Could not run git');
  });
});

it('a git command that fails is named with its reason', () => {
  const { home } = workspace();

  expect(() => {
    setBranch(home, 'other', 'nope');
  }).toThrow(/^git branch --force --no-track other nope failed in .+\nfatal: .*\S$/u);
});
