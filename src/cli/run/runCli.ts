import { CancelledError, messageOf } from '../../model/error/errorModel.ts';
import {
  runAdd,
  runEdit,
  runList,
  runRemove,
} from '../pairs/pairsCli.ts';
import { runSync } from '../sync/syncCli.ts';

import type { Context } from '../context/contextCli.ts';

// What a shell reports for a command stopped with Ctrl-C.
const EXIT_CANCELLED = 130;

const dispatch = async (argv: readonly string[], context: Context): Promise<void> => {
  const [command, ...rest] = argv;

  switch (command) {
    case 'add':
      await runAdd(rest, context);
      break;
    case 'edit':
      await runEdit(rest, context);
      break;
    case 'list':
      runList(rest, context);
      break;
    case 'remove':
      runRemove(rest, context);
      break;
    default:
      await runSync(argv, context);
  }
};

// Returns the exit code: 0 done, 1 failed, 130 cancelled.
export const run = async (argv: readonly string[], context: Context): Promise<number> => {
  try {
    await dispatch(argv, context);

    return 0;
  }
  catch (error) {
    if (error instanceof CancelledError) {
      context.ui.cancelled(error.message);

      return EXIT_CANCELLED;
    }

    context.ui.error(messageOf(error));

    return 1;
  }
};
