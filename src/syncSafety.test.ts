import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { planSync, shellQuote } from './sync.ts';
import {
  commit,
  contents,
  git,
  invoke,
  look,
  workspace,
} from './testing.ts';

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

    vi.stubEnv('GIT_DIR', join(space.root, 'elsewhere'));

    const { code } = await invoke(space, TO_HOME);

    vi.unstubAllEnvs();

    const home = look(space.home);

    expect(code).toBe(0);
    expect(home.head).toBe(latest);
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

it('reports a source branch that went away before the copy', () => {
  const space = workspace();

  expect(() => {
    return planSync(space.work, space.home, 'gone');
  }).toThrow('Branch "gone" does not exist');
});

it.each([
  ['refs/a-b/1.2_c', 'refs/a-b/1.2_c'],
  ['/a folder/b', '"/a folder/b"'],
  ['a$(b)', "'a$(b)'"],
  ["it's $1", String.raw`'it'\''s $1'`],
])('quotes %s for a shell', (value, quoted) => {
  const actual = shellQuote(value);

  expect(actual).toBe(quoted);
});
