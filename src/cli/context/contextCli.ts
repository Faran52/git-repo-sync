import type { Ui } from '../terminal/terminalCli.ts';

export interface Context {
  readonly ui: Ui;
  readonly env: NodeJS.ProcessEnv;
  readonly cwd: string;
  // Whether someone is there to answer a prompt.
  readonly interactive: boolean;
}

export const COMMON_OPTIONS = {
  config: {
    type: 'string',
    short: 'c',
  },
} as const;
