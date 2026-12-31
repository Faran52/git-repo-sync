import { parseArgs } from 'node:util';

import {
  checkPairName,
  configPath,
  type Pair,
  readPairs,
  resolvePath,
  type Side,
  writePairs,
} from './config.ts';
import { COMMON_OPTIONS, type Context } from './context.ts';
import { messageOf } from './errors.ts';
import { gitDirectory } from './git.ts';
import { checkRepositories } from './sync.ts';

import type { Ui } from './ui.ts';

const parseSide = (value: string, cwd: string): Side => {
  const split = value.indexOf('=');
  const end = Math.max(split, 0);
  const name = value
    .slice(0, end)
    .trim();
  const path = value
    .slice(split + 1)
    .trim();

  if (!name || !path) {
    throw new Error(`"${value}" is not a side. Write it as name=path.`);
  }

  const side = {
    name,
    path: resolvePath(path, cwd),
  };

  return side;
};

export const savePair = (pair: Pair, file: string, ui: Ui): void => {
  const pairs = readPairs(file);
  const [first, second] = pair.sides;

  checkPairName(pair.name);

  if (pairs
    .some(({ name }) => {
      return name === pair.name;
    })) {
    throw new Error(`"${pair.name}" already exists. Remove it first.`);
  }

  if (first.name === second.name) {
    throw new Error('The two sides need different names.');
  }

  checkRepositories(first.path, second.path);
  writePairs(file, [...pairs, pair]);
  ui.success(`Saved "${pair.name}" in ${file}`);
};

const askSide = async (which: string, name: string, { ui, cwd }: Context): Promise<Side> => {
  const required = (value: string): string | undefined => {
    return value ? undefined : 'Type a name.';
  };

  const side = await ui.ask(`Name of the ${which} side:`, name, required);
  const path = await ui
    .ask(`Path of "${side}":`, '', (value) => {
      if (!value) {
        return 'Type a path.';
      }

      try {
        gitDirectory(resolvePath(value, cwd));

        return undefined;
      }
      catch (error) {
        return messageOf(error);
      }
    });

  const answer = {
    name: side,
    path: resolvePath(path, cwd),
  };

  return answer;
};

export const askPair = async (context: Context): Promise<Pair> => {
  const name = await context.ui
    .ask('Name of the pair:', '', (value) => {
      try {
        checkPairName(value);

        return undefined;
      }
      catch (error) {
        return messageOf(error);
      }
    });
  const first = await askSide('first', 'work', context);
  const second = await askSide('second', 'personal', context);

  const pair: Pair = {
    name,
    sides: [first, second],
  };

  return pair;
};

export const runAdd = async (args: readonly string[], context: Context): Promise<void> => {
  const { values, positionals } = parseArgs({
    args: [...args],
    allowPositionals: true,
    options: COMMON_OPTIONS,
  });
  const file = configPath(values.config, context.env);
  const [
    name,
    first,
    second,
    ...rest
  ] = positionals;

  if (name === undefined && context.interactive) {
    const asked = await askPair(context);

    savePair(asked, file, context.ui);

    return;
  }

  if (!name || !first || !second || rest.length > 0) {
    throw new Error('Usage: git-repo-sync add <pair> <side>=<path> <side>=<path>');
  }

  const sides: Pair['sides'] = [parseSide(first, context.cwd), parseSide(second, context.cwd)];

  savePair({
    name,
    sides,
  }, file, context.ui);
};

export const runList = (args: readonly string[], { env, ui }: Context): void => {
  const { values } = parseArgs({
    args: [...args],
    options: COMMON_OPTIONS,
  });
  const file = configPath(values.config, env);
  const pairs = readPairs(file);

  if (pairs.length === 0) {
    ui.info(`No pairs in ${file}`);
  }

  for (const { name, sides } of pairs) {
    const paths = sides
      .map((side) => {
        return `  ${side.name}: ${side.path}`;
      });

    const block = [name, ...paths];
    const shown = block.join('\n');

    ui.print(shown);
  }
};

export const runRemove = (args: readonly string[], { env, ui }: Context): void => {
  const { values, positionals } = parseArgs({
    args: [...args],
    allowPositionals: true,
    options: COMMON_OPTIONS,
  });
  const [wanted, ...rest] = positionals;

  if (!wanted || rest.length > 0) {
    throw new Error('Usage: git-repo-sync remove <pair>');
  }

  const file = configPath(values.config, env);
  const pairs = readPairs(file);
  const kept = pairs
    .filter(({ name }) => {
      return name !== wanted;
    });

  if (kept.length === pairs.length) {
    throw new Error(`No pair is named "${wanted}".`);
  }

  writePairs(file, kept);
  ui.success(`Removed "${wanted}". Its clones were not touched.`);
};
