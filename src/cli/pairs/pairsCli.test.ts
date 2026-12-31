import {
  readFileSync,
} from 'node:fs';

import { invoke, workspace } from '@mocks/workspace.ts';

import {
  readPairs,
} from '../../config/pairs/pairsConfig.ts';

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

  it('keep their place when a path is changed', async () => {
    const space = workspace();

    await invoke(space, [
      'add',
      'last',
      'one=home',
      'two=work',
    ]);

    const { code } = await invoke(space, [
      'edit',
      'site',
      'home=work',
      'work=home',
    ]);
    const [edited] = readPairs(space.config);

    expect(code).toBe(0);

    expect(edited).toStrictEqual({
      name: 'site',
      sides: [
        {
          name: 'work',
          path: space.home,
        },
        {
          name: 'home',
          path: space.work,
        },
      ],
    });
  });

  it('can be renamed, sides too, when edit is not given a path', async () => {
    const space = workspace();
    const { code } = await invoke(space, ['edit', 'site'], [
      'blog',
      'office',
      '',
      'office',
      'mine',
      '',
    ]);
    const pairs = readPairs(space.config);

    expect(code).toBe(0);

    expect(pairs).toStrictEqual([
      {
        name: 'blog',
        sides: [
          {
            name: 'office',
            path: space.work,
          },
          {
            name: 'mine',
            path: space.home,
          },
        ],
      },
    ]);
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
    [['edit'], 'Usage: git-repo-sync edit'],
    [['edit', 'site'], 'Usage: git-repo-sync edit'],
    [[
      'edit',
      'nope',
      'work=home',
    ], 'No pair is named "nope". Saved pairs: site'],
    [[
      'edit',
      'site',
      'nope=home',
    ], 'has no side "nope"'],
    [[
      'edit',
      'site',
      'work=home',
    ], 'the same repository'],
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
});
