import { rmSync } from 'node:fs';

import { invoke, workspace } from '@mocks/workspace.ts';

import { readPairs } from '../../config/pairs/pairsConfig.ts';

const namesIn = (file: string): string[] => {
  return readPairs(file)
    .map(({ name }) => {
      return name;
    });
};

const SYNC_SITE = [
  'site',
  'work',
  '',
];

describe('the menu', () => {
  it('lists the pairs and the ways to change them', async () => {
    const space = workspace();
    const {
      code,
      output,
      prompts,
    } = await invoke(space, [], SYNC_SITE);
    const [menu] = prompts;

    expect(code).toBe(0);
    expect(output).toContain('site\n+ Add a pair\nEdit a pair\nRemove a pair');
    expect(output).toContain('Already in sync.');

    expect(menu).toStrictEqual({
      message: 'Sync which pair?',
      choices: [
        {
          value: 'site',
          label: 'site',
          hint: `work: ${space.work}, home: ${space.home}`,
        },
        {
          value: 'add',
          label: '+ Add a pair',
        },
        {
          value: 'edit',
          label: 'Edit a pair',
        },
        {
          value: 'remove',
          label: 'Remove a pair',
        },
      ],
    });
  });

  it('adds a pair, refusing a taken name and a second side like the first, and comes back', async () => {
    const space = workspace();
    const { output } = await invoke(space, [], [
      'add',
      'site',
      'blog',
      '',
      'work',
      'work',
      'personal',
      'work',
      'home',
      ...SYNC_SITE,
    ]);
    const names = namesIn(space.config);

    expect(output).toContain('"site" already exists.');
    expect(output).toContain('The two sides need different names.');
    expect(output).toContain('Both sides are the same repository');
    expect(names).toStrictEqual(['site', 'blog']);
  });

  it('edits a pair', async () => {
    const space = workspace();
    const { questions } = await invoke(space, [], [
      'edit',
      'site',
      'blog',
      '',
      '',
      '',
      '',
      'blog',
      'work',
      '',
    ]);

    const names = namesIn(space.config);

    expect(names).toStrictEqual(['blog']);
    expect(questions[1]).toBe('Edit which pair?');
  });

  it('removes a pair only after a yes', async () => {
    const space = workspace();

    await invoke(space, [
      'add',
      'blog',
      'one=home',
      'two=work',
    ]);

    const { prompts } = await invoke(space, [], [
      'remove',
      'blog',
      false,
      ...SYNC_SITE,
    ]);

    const kept = namesIn(space.config);

    await invoke(space, [], [
      'remove',
      'blog',
      true,
      ...SYNC_SITE,
    ]);

    const left = namesIn(space.config);

    expect(kept).toStrictEqual(['site', 'blog']);
    expect(left).toStrictEqual(['site']);
    expect(prompts[1]?.message).toBe('Remove which pair?');

    expect(prompts[2]).toStrictEqual({
      message: 'Remove "blog" from the list? Its clones stay.',
      initial: false,
    });
  });

  it('starts with adding a pair when there are none', async () => {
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
      'site',
      'work',
      '',
    ]);

    expect(listed.output).toContain('No pairs in');
    expect(unattended.output).toContain('Add one: git-repo-sync add');
    expect(first.output).toContain('No pairs yet. A pair is two local clones of the same project.');
    expect(first.output).toContain('Already in sync.');
  });
});
