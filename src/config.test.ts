import {
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

import {
  describe,
  expect,
  it,
} from 'vitest';

import {
  configPath,
  readPairs,
  resolvePath,
} from './config.ts';
import { messageOf } from './errors.ts';
import { invoke, workspace } from './testing.ts';

describe('where the config is', () => {
  it('takes the flag, then the variable, then the XDG folder, then the home folder', () => {
    const xdg = resolve('/xdg');
    const tail = join('git-repo-sync', 'config.json');

    const fallback = join(homedir(), '.config', tail);
    const found = [
      configPath('a.json', { GIT_REPO_SYNC_CONFIG: 'b.json' }),
      configPath(undefined, { GIT_REPO_SYNC_CONFIG: 'b.json' }),
      configPath(undefined, { XDG_CONFIG_HOME: xdg }),
      configPath(undefined, { XDG_CONFIG_HOME: 'relative' }),
      configPath(undefined, {}),
    ];
    const expected = [
      resolve('a.json'),
      resolve('b.json'),
      join(xdg, tail),
      fallback,
      fallback,
    ];

    expect(found).toStrictEqual(expected);
  });

  it('expands the home folder and leaves a name that starts with a tilde', () => {
    const home = homedir();
    const found = [
      resolvePath('~/code', '/'),
      resolvePath('~', '/'),
      resolvePath('~code', home),
    ];
    const expected = [
      join(home, 'code'),
      join(home),
      join(home, '~code'),
    ];

    expect(found).toStrictEqual(expected);
  });
});

describe('a config that cannot be used', () => {
  it.each([
    ['{', 'JSON'],
    ['[]', 'It needs a "pairs" object.'],
    ['{"pairs":[]}', 'It needs a "pairs" object.'],
    ['{"pairs":{"site":"x"}}', 'exactly two sides'],
    ['{"pairs":{"site":{"a":"x"}}}', 'exactly two sides'],
    ['{"pairs":{"site":{"a":"x","b":"y","c":"z"}}}', 'exactly two sides'],
    ['{"pairs":{"site":{"a":"x","b":1}}}', 'a name and a path'],
    ['{"pairs":{"list":{"a":"x","b":"y"}}}', '"list" cannot be the name of a pair.'],
  ])('is named with the reason: %s', async (body, message) => {
    const space = workspace();

    writeFileSync(space.config, body);

    const { code, output } = await invoke(space, ['list']);

    expect(code).toBe(1);
    expect(output).toContain(space.config);
    expect(output).toContain(message);
  });

  it('is not taken for a missing one when it cannot be read', () => {
    const { root } = workspace();
    const folder = join(root, 'folder');

    mkdirSync(folder);

    expect(() => {
      return readPairs(folder);
    }).toThrow('EISDIR');
  });
});

describe('saved pairs', () => {
  it('are added, listed and removed', async () => {
    const space = workspace();
    const added = await invoke(space, [
      'add',
      'flipped',
      'one=home',
      'two=work',
    ]);
    const list = await invoke(space, ['list']);
    const removed = await invoke(space, ['remove', 'site']);

    expect([
      added.code,
      list.code,
      removed.code,
    ]).toStrictEqual([
      0,
      0,
      0,
    ]);

    expect(list.output).toContain(`flipped\n  one: ${space.home}\n  two: ${space.work}`);

    const saved = readFileSync(space.config, 'utf8');
    const parsed: unknown = JSON.parse(saved);

    expect(parsed).toStrictEqual({
      pairs: {
        flipped: {
          one: space.home,
          two: space.work,
        },
      },
    });
  });

  it.each([
    [['add', 'x'], 'Usage: git-repo-sync add'],
    [['add'], 'Usage: git-repo-sync add'],
    [[
      'add',
      'x',
      'one=home',
      'two=work',
      'more',
    ], 'Usage: git-repo-sync add'],
    [[
      'add',
      'x',
      'home',
      'two=work',
    ], '"home" is not a side.'],
    [[
      'add',
      'x',
      'one=',
      'two=work',
    ], '"one=" is not a side.'],
    [[
      'add',
      'x',
      'one=home',
      'one=work',
    ], 'different names'],
    [[
      'add',
      'site',
      'one=home',
      'two=work',
    ], '"site" already exists.'],
    [[
      'add',
      'list',
      'one=home',
      'two=work',
    ], '"list" cannot be the name'],
    [[
      'add',
      'x',
      'one=home',
      'two=.',
    ], 'Not a git repository'],
    [[
      'add',
      'x',
      'one=home',
      'two=gone',
    ], 'Not a git repository'],
    [['remove'], 'Usage: git-repo-sync remove'],
    [['remove', 'nope'], 'No pair is named "nope".'],
  ])('refuses %j', async (argv, message) => {
    const { code, output } = await invoke(workspace(), argv);

    expect(code).toBe(1);
    expect(output).toContain(message);
  });

  it('are asked for by name and path when add has no arguments', async () => {
    const space = workspace();
    const { code, output } = await invoke(space, ['add'], [
      'list',
      'asked',
      '',
      'work',
      '',
      'gone',
      'home',
    ]);

    expect(output).toContain('"list" cannot be the name of a pair.');
    expect(output).toContain('Not a git repository');
    expect(code).toBe(0);

    expect(readPairs(space.config).at(-1)?.sides).toStrictEqual([
      {
        name: 'work',
        path: space.work,
      },
      {
        name: 'personal',
        path: space.home,
      },
    ]);
  });

  it('need a name for each side', async () => {
    const { output } = await invoke(workspace(), ['add'], [
      'asked',
      ' ',
      'work',
      ' ',
      'work',
      'home',
      'home',
    ]);

    expect(output).toContain('Type a name.');
    expect(output).toContain('Type a path.');
    expect(output).toContain('Saved "asked"');
  });

  it('are set up on the first run', async () => {
    const space = workspace();

    rmSync(space.config);

    const listed = await invoke(space, ['list']);
    const unattended = await invoke(space, []);
    const first = await invoke(space, [], [
      'site',
      '',
      'work',
      '',
      'home',
      'work',
      '',
    ]);

    expect(listed.output).toContain('No pairs in');
    expect(unattended.output).toContain('Add one: git-repo-sync add');
    expect(first.output).toContain('Already in sync.');
  });
});

it('reads a message from whatever was thrown', () => {
  const message = messageOf('plain');

  expect(message).toBe('plain');
});
