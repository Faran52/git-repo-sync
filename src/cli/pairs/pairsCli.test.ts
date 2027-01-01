import { readFileSync } from 'node:fs';
import { join } from 'node:path';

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

    const listed = [
      'site',
      `  work: ${space.work}`,
      `  home: ${space.home}`,
      'flipped',
      `  one: ${space.home}`,
      `  two: ${space.work}`,
    ].join('\n');

    expect(list.output).toBe(listed);

    expect(removed.output).toBe('Removed "site". Its clones were not touched.');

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
    const [edited, last] = readPairs(space.config);

    expect(code).toBe(0);
    expect(last?.name).toBe('last');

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
      '',
      'one=home',
      'two=work',
    ], 'Usage: git-repo-sync add'],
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
      ' =home',
      'two=work',
    ], '" =home" is not a side.'],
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
    [[
      'remove',
      'site',
      'more',
    ], 'Usage: git-repo-sync remove'],
    [['remove', 'nope'], 'No pair is named "nope".'],
  ])('refuses %j', async (argv, message) => {
    const { code, output } = await invoke(workspace(), argv);

    expect(code).toBe(1);
    expect(output).toContain(message);
  });

  it('are asked for by name and path when add has no arguments', async () => {
    const space = workspace();
    const {
      code,
      output,
      prompts,
    } = await invoke(space, ['add'], [
      'list',
      'asked',
      '',
      'missing',
      'work',
      '',
      'gone',
      'home',
    ]);

    expect(output).toContain('"list" cannot be the name of a pair.');
    expect(output).toContain(`Not a git repository: ${join(space.root, 'missing')}`);
    expect(output).toContain(`Not a git repository: ${join(space.root, 'gone')}`);
    expect(code).toBe(0);

    expect(prompts).toStrictEqual([
      {
        message: 'Name of the pair:',
        initial: '',
      },
      {
        message: 'Name of the first side:',
        initial: 'work',
      },
      {
        message: 'Path of "work":',
        initial: '',
      },
      {
        message: 'Name of the second side:',
        initial: 'personal',
      },
      {
        message: 'Path of "personal":',
        initial: '',
      },
    ]);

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

  it('start from what was saved when they are edited, and can stay as they are', async () => {
    const space = workspace();
    const before = readPairs(space.config);
    const { code, prompts } = await invoke(space, ['edit', 'site'], [
      '',
      '',
      '',
      '',
      '',
    ]);
    const after = readPairs(space.config);
    const initials = prompts
      .map(({ initial }) => {
        return initial;
      });

    expect(code).toBe(0);
    expect(after).toStrictEqual(before);

    expect(initials).toStrictEqual([
      'site',
      'work',
      space.work,
      'home',
      space.home,
    ]);
  });

  it('are not asked for in a terminal when they are written out', async () => {
    const space = workspace();
    const added = await invoke(space, [
      'add',
      'spaced',
      ' one = home ',
      'two=work',
    ], []);
    const edited = await invoke(space, [
      'edit',
      'site',
      'work=home',
      'home=work',
    ], []);
    const unknown = await invoke(space, ['remove', 'nope']);
    const spaced = readPairs(space.config).at(-1);

    expect(added.code).toBe(0);
    expect(edited.code).toBe(0);
    expect(unknown.output).toBe('No pair is named "nope". Saved pairs: site, spaced');

    expect(spaced?.sides[0]).toStrictEqual({
      name: 'one',
      path: space.home,
    });
  });

  it('are listed from the file that is named', async () => {
    const space = workspace();
    const other = join(space.root, 'other.json');
    const { output } = await invoke(space, [
      'list',
      '--config',
      other,
    ]);

    expect(output).toBe(`No pairs in ${other}`);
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
