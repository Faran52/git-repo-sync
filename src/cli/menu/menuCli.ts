import { type Pair, readPairs } from '../../config/pairs/pairsConfig.ts';
import {
  askAndSavePair,
  findPair,
  pairChoices,
  removePair,
} from '../pairs/pairsCli.ts';

import type { Context } from '../context/contextCli.ts';
import type { Choice } from '../terminal/terminalCli.ts';

// A pair cannot have a command's name, so these never clash with one.
const ACTIONS: Choice[] = [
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
];

// Shows the saved pairs and the ways to change them, until one is picked to sync.
export const pickFromMenu = async (file: string, context: Context): Promise<Pair> => {
  const { ui } = context;
  const pairs = readPairs(file);

  if (pairs.length === 0) {
    ui.info('No pairs yet. A pair is two local clones of the same project.');
    await askAndSavePair(file, context);

    return pickFromMenu(file, context);
  }

  const choices = pairChoices(pairs);
  const picked = await ui.choose('Sync which pair?', [...choices, ...ACTIONS]);

  if (picked === 'add') {
    await askAndSavePair(file, context);
  }
  else if (picked === 'edit') {
    const name = await ui.choose('Edit which pair?', choices);
    const pair = findPair(name, pairs);

    await askAndSavePair(file, context, pair);
  }
  else if (picked === 'remove') {
    const name = await ui.choose('Remove which pair?', choices);
    const agreed = await ui.confirm(`Remove "${name}" from the list? Its clones stay.`, false);

    if (agreed) {
      removePair(name, file, ui);
    }
  }
  else {
    return findPair(picked, pairs);
  }

  return pickFromMenu(file, context);
};
