import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  describe,
  expect,
  it,
} from 'vitest';

import { CancelledError } from './errors.ts';
import {
  commit,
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

describe('the source', () => {
  it('is checked against its own remote', async () => {
    const space = workspace();
    const origin = join(space.root, 'origin.git');

    git(space.root, 'clone', '--quiet', '--bare', space.work, origin);
    git(space.work, 'remote', 'add', 'origin', origin);
    git(space.work, 'fetch', '--quiet');
    git(space.work, 'branch', '--quiet', '--set-upstream-to=origin/main');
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

    expect(offline.output).not.toContain('behind');
    expect(online.output).toContain('work is 1 commit behind its own remote.');
    expect(declined.code).toBe(130);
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
  });

  it('asks before dropping commits, and does nothing on no', async () => {
    const space = workspace();
    const local = commit(space.home, 'h.txt', 'h\n');
    const { code, questions } = await invoke(space, [
      '--from',
      'work',
      '--branch',
      'main',
    ], [false]);
    const home = look(space.home);

    expect(code).toBe(130);
    expect(questions).toStrictEqual(['Drop 1 commit? A backup is kept.']);
    expect(home.head).toBe(local);
  });

  it('exits with 130 when a prompt is cancelled', async () => {
    const { code, output } = await invoke(workspace(), [], [new CancelledError()]);

    expect(code).toBe(130);
    expect(output).toContain('Nothing was changed.');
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
