import {
  existsSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import {
  commit,
  contents,
  git,
  invoke,
  look,
  repository,
  workspace,
} from '@mocks/workspace.ts';

import { planSync, shellQuote } from './planGit.ts';

const TO_HOME = [
  'site',
  '--from',
  'work',
  '--yes',
];

describe('a sync that loses nothing', () => {
  it('is planned as a fast-forward', () => {
    const space = workspace();

    commit(space.work, 'a.txt', 'two\n');

    const { kind } = planSync(space.work, space.home, 'main');

    expect(kind).toBe('fast-forward');
  });

  it('moves the checked-out branch and its files forward', async () => {
    const space = workspace();
    const latest = commit(space.work, 'a.txt', 'two\n', 'second');
    const { code, output } = await invoke(space, TO_HOME);
    const home = look(space.home);
    const text = contents(space.home, 'a.txt');

    expect(code).toBe(0);
    expect(output).toContain('home gains 1 commit:');
    expect(home.head).toBe(latest);
    expect(text).toBe('two\n');
    expect(home.status).toBe('');
  });

  it('leaves no remote, backup or fetch record behind', async () => {
    const space = workspace();

    rmSync(join(space.home, '.git', 'FETCH_HEAD'));
    commit(space.work, 'a.txt', 'two\n');
    await invoke(space, TO_HOME);
    const home = look(space.home);

    const remotes = git(space.home, 'remote');
    const fetchRecord = join(space.home, '.git', 'FETCH_HEAD');
    const hasRecord = existsSync(fetchRecord);

    expect(remotes).toBe('');
    expect(home.backups).toBe('');
    expect(hasRecord).toBe(false);
  });

  it('says so when both sides already match', async () => {
    const { code, output } = await invoke(workspace(), TO_HOME);

    expect(code).toBe(0);
    expect(output).toContain('Already in sync.');
  });

  it('creates a missing branch without checking it out', async () => {
    const space = workspace();

    git(space.work, 'checkout', '--quiet', '-b', 'feature/x');

    const latest = commit(space.work, 'b.txt', 'b\n');
    const { output } = await invoke(space, TO_HOME);
    const home = look(space.home);

    expect(output).toContain('"feature/x" is new in home.');
    const created = git(space.home, 'rev-parse', 'feature/x');

    expect(created).toBe(latest);
    expect(home.branch).toBe('main');
  });

  it('fills a repository that has no commits yet', async () => {
    const space = workspace();
    const empty = repository(join(space.root, 'empty'));

    await invoke(space, [
      'add',
      'new',
      'work=work',
      'empty=empty',
    ]);

    const { code } = await invoke(space, [
      'new',
      '--from',
      'work',
      '--yes',
    ]);

    expect(code).toBe(0);
    const filled = look(empty);

    expect(filled.head).toBe(look(space.work).head);
    expect(filled.status).toBe('');
  });

  it('updates a branch that is not checked out and leaves the open one alone', async () => {
    const space = workspace();

    git(space.home, 'checkout', '--quiet', '-b', 'other');
    writeFileSync(join(space.home, 'a.txt'), 'half done\n');

    const latest = commit(space.work, 'a.txt', 'two\n');

    await invoke(space, TO_HOME);
    const home = look(space.home);
    const text = contents(space.home, 'a.txt');

    expect(home.main).toBe(latest);
    expect(home.branch).toBe('other');
    expect(text).toBe('half done\n');
  });
});

describe('commits that only the target has', () => {
  it('are kept unless --overwrite is passed', async () => {
    const space = workspace();
    const local = commit(space.home, 'h.txt', 'h\n', 'only at home');

    commit(space.work, 'a.txt', 'two\n');

    const { code, output } = await invoke(space, TO_HOME);
    const home = look(space.home);

    expect(code).toBe(1);
    expect(output).toContain('only at home');
    expect(output).toContain('--overwrite');
    expect(home.head).toBe(local);
  });

  it('are backed up, and the printed command brings them back', async () => {
    const space = workspace();
    const local = commit(space.home, 'h.txt', 'h\n');
    const latest = commit(space.work, 'a.txt', 'two\n');
    const { code, output } = await invoke(space, [...TO_HOME, '--overwrite']);
    const home = look(space.home);

    expect(code).toBe(0);
    expect(home.head).toBe(latest);
    expect(home.backups).toBe(local);

    const undo = /To undo: git -C "(?<repo>.+)" (?<args>.+)/.exec(output)?.groups;

    git(undo?.repo ?? '', ...(undo?.args ?? '').split(' '));

    const restored = look(space.home);

    expect(restored.head).toBe(local);
  });

  it('are backed up on a branch that is not checked out', async () => {
    const space = workspace();
    const local = commit(space.home, 'h.txt', 'h\n');

    git(space.home, 'checkout', '--quiet', '-b', 'other');

    const latest = commit(space.work, 'a.txt', 'two\n');
    const { output } = await invoke(space, [...TO_HOME, '--overwrite']);
    const home = look(space.home);

    expect(home.main).toBe(latest);
    expect(home.backups).toBe(local);
    expect(output).toContain('branch --force main refs/git-repo-sync/backups/');
  });

  it('hint at the other direction when the source has nothing new', async () => {
    const space = workspace();

    for (let index = 0; index < 11; index += 1) {
      commit(space.home, 'h.txt', `${String(index)}\n`);
    }

    const { output } = await invoke(space, [...TO_HOME, '--dry-run']);

    expect(output).toContain('home drops 11 commits');
    expect(output).toContain('and 1 more');
    expect(output).toContain('Did you mean to sync from home?');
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
