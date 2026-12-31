import * as clack from '@clack/prompts';
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { CancelledError } from './errors.ts';
import { terminalUi } from './ui.ts';

vi.mock('@clack/prompts', async (importOriginal) => {
  const { CANCEL_SYMBOL, isCancel } = await importOriginal<typeof clack>();
  const mocked = {
    CANCEL_SYMBOL,
    isCancel,
    autocomplete: vi.fn(),
    cancel: vi.fn(),
    confirm: vi.fn(),
    log: {
      error: vi.fn(),
      info: vi.fn(),
      success: vi.fn(),
      warn: vi.fn(),
    },
    note: vi.fn(),
    text: vi.fn(),
  };

  return mocked;
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe('the terminal', () => {
  it('sends warnings and errors to stderr', () => {
    terminalUi.info('i');
    terminalUi.success('s');
    terminalUi.warn('w');
    terminalUi.error('e');
    terminalUi.cancelled('c');
    terminalUi.note('n', 'title');

    expect(clack.log.info).toHaveBeenCalledWith('i');
    expect(clack.log.success).toHaveBeenCalledWith('s');
    expect(clack.log.warn).toHaveBeenCalledWith('w', { output: process.stderr });
    expect(clack.log.error).toHaveBeenCalledWith('e', { output: process.stderr });
    expect(clack.cancel).toHaveBeenCalledWith('c');
    expect(clack.note).toHaveBeenCalledWith('n', 'title');
  });

  it('prints plain lines to stdout', () => {
    const write = vi.spyOn(process.stdout, 'write').mockReturnValue(true);

    terminalUi.print('plain');

    expect(write).toHaveBeenCalledWith('plain\n');

    write.mockRestore();
  });

  it('returns what was answered', async () => {
    vi.mocked(clack.autocomplete).mockResolvedValue('site');
    vi.mocked(clack.confirm).mockResolvedValue(false);

    const chosen = terminalUi.choose('?', []);
    const confirmed = terminalUi.confirm('?', true);

    await expect(chosen).resolves.toBe('site');
    await expect(confirmed).resolves.toBe(false);
  });

  it('trims text, before checking it too', async () => {
    const validate = vi.fn<(value: string) => string | undefined>();
    const answers: unknown[] = [];

    vi.mocked(clack.text)
      .mockImplementation(({ validate: check }) => {
        if (typeof check === 'function') {
          answers.push(check(' main '), check(undefined));
        }

        return Promise.resolve(' main ');
      });

    const answer = terminalUi.ask('?', '', validate);

    await expect(answer).resolves.toBe('main');
    expect(validate.mock.calls).toStrictEqual([['main'], ['']]);
    expect(answers).toHaveLength(2);
  });

  it('turns a cancelled prompt into an error the command catches', async () => {
    vi.mocked(clack.confirm).mockResolvedValue(clack.CANCEL_SYMBOL);

    const answer = terminalUi.confirm('?', true);

    await expect(answer).rejects.toThrow(CancelledError);
  });
});
