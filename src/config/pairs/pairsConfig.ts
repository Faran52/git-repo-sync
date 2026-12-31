import {
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import {
  dirname,
  isAbsolute,
  join,
  resolve,
} from 'node:path';

import { z } from 'zod';

import { messageOf } from '../../model/error/errorModel.ts';

export interface Side {
  readonly name: string;
  readonly path: string;
}

export interface Pair {
  readonly name: string;
  readonly sides: readonly [Side, Side];
}

export const COMMANDS = [
  'add',
  'edit',
  'list',
  'remove',
];

export const configPath = (flag: string | undefined, env: NodeJS.ProcessEnv): string => {
  const chosen = flag ?? env.GIT_REPO_SYNC_CONFIG;

  if (chosen) {
    return resolve(chosen);
  }

  // The XDG spec says a relative value is to be ignored.
  const xdg = env.XDG_CONFIG_HOME;
  const root = xdg && isAbsolute(xdg) ? xdg : join(homedir(), '.config');

  return join(root, 'git-repo-sync', 'config.json');
};

export const resolvePath = (path: string, from: string): string => {
  if (!/^~(?=$|[/\\])/.test(path)) {
    return resolve(from, path);
  }

  const home = homedir();

  const rest = path.slice(1);

  return join(home, rest);
};

export const checkPairName = (name: string): void => {
  if (!name.trim() || name.startsWith('-') || COMMANDS.includes(name)) {
    throw new Error(`"${name}" cannot be the name of a pair.`);
  }
};

const filled = z.string()
  .trim()
  .min(1, 'Each side needs a name and a path.');

const sidesSchema = z.record(filled, filled);

const pairsSchema = z.record(z.string(), sidesSchema);

const configSchema = z.object({ pairs: pairsSchema });

const toPair = (name: string, paths: Record<string, string>, from: string): Pair => {
  checkPairName(name);

  const [
    first,
    second,
    ...rest
  ] = Object.entries(paths)
    .map(([side, path]): Side => {
      const parsed = {
        name: side,
        path: resolvePath(path, from),
      };

      return parsed;
    });

  if (!first || !second || rest.length > 0) {
    throw new Error(`Pair "${name}" needs exactly two sides, each a name and a path.`);
  }

  const pair: Pair = {
    name,
    sides: [first, second],
  };

  return pair;
};

const readText = (file: string): string | undefined => {
  try {
    return readFileSync(file, 'utf8');
  }
  catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return undefined;
    }

    throw error;
  }
};

export const readPairs = (file: string): Pair[] => {
  const text = readText(file);

  if (text === undefined) {
    return [];
  }

  try {
    const {
      success,
      data,
      error,
    } = configSchema.safeParse(JSON.parse(text));

    if (!success) {
      const reason = z.prettifyError(error);

      throw new Error(reason);
    }

    const folder = dirname(file);

    return Object.entries(data.pairs)
      .map(([name, value]) => {
        return toPair(name, value, folder);
      });
  }
  catch (error) {
    throw new Error(`Cannot use ${file}: ${messageOf(error)}`, { cause: error });
  }
};

export const writePairs = (file: string, pairs: readonly Pair[]): void => {
  const saved: Record<string, Record<string, string>> = {};

  for (const { name, sides: [first, second] } of pairs) {
    saved[name] = {
      [first.name]: first.path,
      [second.name]: second.path,
    };
  }

  const body = JSON.stringify({ pairs: saved }, null, 2);
  const draft = `${file}.${String(process.pid)}.tmp`;

  mkdirSync(dirname(file), { recursive: true });
  // Renamed into place, so a crash cannot leave half a file.
  writeFileSync(draft, `${body}\n`);
  renameSync(draft, file);
};
