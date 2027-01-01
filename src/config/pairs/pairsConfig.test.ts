import {
  mkdirSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

import { invoke, workspace } from '@mocks/workspace.ts';

import {
  configPath,
  readPairs,
  resolvePath,
} from './pairsConfig.ts';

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
      resolvePath('old~/code', home),
    ];
    const expected = [
      join(home, 'code'),
      join(home),
      join(home, '~code'),
      join(home, 'old~', 'code'),
    ];

    expect(found).toStrictEqual(expected);
  });
});

describe('a config that cannot be used', () => {
  it.each([
    ['{', 'JSON'],
    ['[]', 'expected object'],
    ['{"pairs":[]}', 'at pairs'],
    ['{"pairs":{"site":"x"}}', 'at pairs.site'],
    ['{"pairs":{"site":{"a":"x"}}}', 'exactly two sides'],
    ['{"pairs":{"site":{"a":"x","b":"y","c":"z"}}}', 'exactly two sides'],
    ['{"pairs":{"site":{"a":"x","b":1}}}', 'at pairs.site.b'],
    ['{"pairs":{"site":{"a":"x","b":" "}}}', 'Each side needs a name and a path.'],
    ['{"pairs":{"list":{"a":"x","b":"y"}}}', '"list" cannot be the name of a pair.'],
    ['{"pairs":{"add":{"a":"x","b":"y"}}}', '"add" cannot be the name of a pair.'],
    ['{"pairs":{"remove":{"a":"x","b":"y"}}}', '"remove" cannot be the name of a pair.'],
    ['{"pairs":{" ":{"a":"x","b":"y"}}}', '" " cannot be the name of a pair.'],
    ['{"pairs":{"-x":{"a":"x","b":"y"}}}', '"-x" cannot be the name of a pair.'],
    ['{"pairs":{"edit":{"a":"x","b":"y"}}}', '"edit" cannot be the name of a pair.'],
  ])('is named with the reason: %s', async (body, message) => {
    const space = workspace();

    writeFileSync(space.config, body);

    const { code, output } = await invoke(space, ['list']);

    expect(code).toBe(1);
    expect(output).toContain(space.config);
    expect(output).toContain(message);
  });

  it('keeps the error that caused it', () => {
    const { config } = workspace();

    writeFileSync(config, '{');

    expect(() => {
      return readPairs(config);
    }).toThrow(expect.objectContaining({ cause: expect.any(SyntaxError) as SyntaxError }));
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
