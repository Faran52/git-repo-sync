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

import { messageOf } from './errors.ts';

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

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
};

export const checkPairName = (name: string): void => {
  if (!name.trim() || name.startsWith('-') || COMMANDS.includes(name)) {
    throw new Error(`"${name}" cannot be the name of a pair.`);
  }
};

const toPair = (name: string, value: unknown, from: string): Pair => {
  checkPairName(name);

  const sides = Object.entries(isRecord(value) ? value : {})
    .map(([side, path]): Side => {
      if (!side.trim() || typeof path !== 'string' || !path.trim()) {
        throw new Error(`Pair "${name}": each side needs a name and a path.`);
      }

      const parsed = {
        name: side,
        path: resolvePath(path, from),
      };

      return parsed;
    });
  const [first, second] = sides;

  if (!first || !second || sides.length > 2) {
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
    const parsed: unknown = JSON.parse(text);

    if (!isRecord(parsed) || !isRecord(parsed.pairs)) {
      throw new Error('It needs a "pairs" object.');
    }

    const folder = dirname(file);

    return Object.entries(parsed.pairs)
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
