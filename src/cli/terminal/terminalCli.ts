import {
  autocomplete,
  cancel,
  type CANCEL_SYMBOL,
  confirm,
  isCancel,
  log,
  note,
  text,
} from '@clack/prompts';

import { CancelledError } from '../../model/error/errorModel.ts';

export interface Choice {
  readonly value: string;
  readonly label: string;
  readonly hint?: string;
}

export interface Ui {
  readonly print: (message: string) => void;
  readonly info: (message: string) => void;
  readonly success: (message: string) => void;
  readonly warn: (message: string) => void;
  readonly error: (message: string) => void;
  readonly cancelled: (message: string) => void;
  readonly note: (message: string, title: string) => void;
  readonly choose: (message: string, choices: readonly Choice[]) => Promise<string>;
  readonly ask: (
    message: string,
    initial: string,
    validate: (value: string) => string | undefined,
  ) => Promise<string>;
  readonly confirm: (message: string, initial: boolean) => Promise<boolean>;
}

const answered = <Value extends string | boolean>(value: Value | typeof CANCEL_SYMBOL): Value => {
  if (isCancel(value)) {
    throw new CancelledError();
  }

  return value;
};

export const terminalUi: Ui = {
  print: (message) => {
    process.stdout.write(`${message}\n`);
  },
  info: (message) => {
    log.info(message);
  },
  success: (message) => {
    log.success(message);
  },
  warn: (message) => {
    log.warn(message, { output: process.stderr });
  },
  error: (message) => {
    log.error(message, { output: process.stderr });
  },
  cancelled: (message) => {
    cancel(message);
  },
  note: (message, title) => {
    note(message, title);
  },
  choose: async (message, choices) => {
    const value = await autocomplete({
      message,
      options: [...choices],
    });

    return answered<string>(value);
  },
  ask: async (message, initial, validate) => {
    const value = await text({
      message,
      initialValue: initial,
      validate: (input = '') => {
        const trimmed = input.trim();

        return validate(trimmed);
      },
    });

    return answered<string>(value).trim();
  },
  confirm: async (message, initial) => {
    const value = await confirm({
      message,
      initialValue: initial,
    });

    return answered<boolean>(value);
  },
};
