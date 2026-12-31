import { parseArgs } from 'node:util';

import {
  checkPairName,
  configPath,
  type Pair,
  readPairs,
  resolvePath,
  type Side,
  writePairs,
} from '../../config/pairs/pairsConfig.ts';
import { checkRepositories } from '../../git/plan/planGit.ts';
import { gitDirectory } from '../../git/repository/repositoryGit.ts';
import { messageOf } from '../../model/error/errorModel.ts';
import { COMMON_OPTIONS, type Context } from '../context/contextCli.ts';

import type { Choice, Ui } from '../terminal/terminalCli.ts';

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

const problemOf = (check: () => void): string | undefined => {
  try {
    check();

    return undefined;
  }
  catch (error) {
    return messageOf(error);
  }
};

const checkNameIsFree = (name: string, pairs: readonly Pair[]): void => {
  checkPairName(name);

  const isTaken = pairs
    .some((pair) => {
      return pair.name === name;
    });

  if (isTaken) {
    throw new Error(`"${name}" already exists. Change it with git-repo-sync edit ${name}`);
  }
};

export const findPair = (name: string, pairs: readonly Pair[]): Pair => {
  const pair = pairs
    .find((candidate) => {
      return candidate.name === name;
    });

  if (!pair) {
    const names = pairs
      .map((candidate) => {
        return candidate.name;
      });

    throw new Error(`No pair is named "${name}". Saved pairs: ${names.join(', ')}`);
  }

  return pair;
};

export const pairChoices = (pairs: readonly Pair[]): Choice[] => {
  return pairs
    .map(({ name, sides: [first, second] }) => {
      const choice = {
        value: name,
        label: name,
        hint: `${first.name}: ${first.path}, ${second.name}: ${second.path}`,
      };

      return choice;
    });
};

// `replaces` is the pair being edited, which keeps its place in the list.
const savePair = (pair: Pair, file: string, ui: Ui, replaces?: Pair): void => {
  const pairs = readPairs(file);
  const [first, second] = pair.sides;
  const others = pairs
    .filter(({ name }) => {
      return name !== replaces?.name;
    });

  checkNameIsFree(pair.name, others);

  if (first.name === second.name) {
    throw new Error('The two sides need different names.');
  }

  checkRepositories(first.path, second.path);

  const edited = pairs
    .map((saved) => {
      return saved.name === replaces?.name ? pair : saved;
    });

  const saved = replaces ? edited : [...pairs, pair];

  writePairs(file, saved);
  ui.success(`Saved "${pair.name}" in ${file}`);
};

const askSide = async (which: string, initial: Side, other: Side | undefined, context: Context): Promise<Side> => {
  const { ui, cwd } = context;
  const name = await ui
    .ask(`Name of the ${which} side:`, initial.name, (value) => {
      if (!value) {
        return 'Type a name.';
      }

      return value === other?.name ? 'The two sides need different names.' : undefined;
    });
  const path = await ui
    .ask(`Path of "${name}":`, initial.path, (value) => {
      if (!value) {
        return 'Type a path.';
      }

      return problemOf(() => {
        const resolved = resolvePath(value, cwd);

        if (other) {
          checkRepositories(other.path, resolved);
        }
        else {
          gitDirectory(resolved);
        }
      });
    });

  const side = {
    name,
    path: resolvePath(path, cwd),
  };

  return side;
};

// Asks for every name and path, starting from the saved ones when a pair is edited.
export const askAndSavePair = async (file: string, context: Context, current?: Pair): Promise<void> => {
  const { ui } = context;
  const others = readPairs(file)
    .filter(({ name }) => {
      return name !== current?.name;
    });
  const [work, personal] = current?.sides ?? [
    {
      name: 'work',
      path: '',
    },
    {
      name: 'personal',
      path: '',
    },
  ];
  const name = await ui
    .ask('Name of the pair:', current?.name ?? '', (value) => {
      return problemOf(() => {
        checkNameIsFree(value, others);
      });
    });
  const first = await askSide('first', work, undefined, context);
  const second = await askSide('second', personal, first, context);
  const pair: Pair = {
    name,
    sides: [first, second],
  };

  savePair(pair, file, ui, current);
};

export const removePair = (name: string, file: string, ui: Ui): void => {
  const pairs = readPairs(file);
  const removed = findPair(name, pairs);
  const kept = pairs
    .filter((pair) => {
      return pair !== removed;
    });

  writePairs(file, kept);
  ui.success(`Removed "${name}". Its clones were not touched.`);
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
    await askAndSavePair(file, context);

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

export const runEdit = async (args: readonly string[], context: Context): Promise<void> => {
  const { values, positionals } = parseArgs({
    args: [...args],
    allowPositionals: true,
    options: COMMON_OPTIONS,
  });
  const file = configPath(values.config, context.env);
  const [name, ...changes] = positionals;
  const asks = changes.length === 0 && context.interactive;

  if (!name || (changes.length === 0 && !asks)) {
    throw new Error('Usage: git-repo-sync edit <pair> <side>=<path> [<side>=<path>]');
  }

  const pair = findPair(name, readPairs(file));

  if (asks) {
    await askAndSavePair(file, context, pair);

    return;
  }

  let [first, second] = pair.sides;

  for (const change of changes) {
    const side = parseSide(change, context.cwd);

    if (side.name === first.name) {
      first = side;
    }
    else if (side.name === second.name) {
      second = side;
    }
    else {
      throw new Error(`"${name}" has no side "${side.name}". Its sides are ${first.name} and ${second.name}.`);
    }
  }

  const edited: Pair = {
    name,
    sides: [first, second],
  };

  savePair(edited, file, context.ui, pair);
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

  removePair(wanted, configPath(values.config, env), ui);
};
