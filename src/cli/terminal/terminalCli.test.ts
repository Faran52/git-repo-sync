import * as clack from '@clack/prompts';

import { CancelledError } from '../../model/error/errorModel.ts';

import { terminalUi } from './terminalCli.ts';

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

    const choices = [
      {
        value: 'site',
        label: 'Site',
      },
    ];
    const chosen = terminalUi.choose('Which?', choices);
    const confirmed = terminalUi.confirm('Sure?', true);

    await expect(chosen).resolves.toBe('site');
    await expect(confirmed).resolves.toBe(false);

    expect(clack.autocomplete).toHaveBeenCalledWith({
      message: 'Which?',
      options: choices,
    });

    expect(clack.confirm).toHaveBeenCalledWith({
      message: 'Sure?',
      initialValue: true,
    });
  });

  it('trims text, before checking it too', async () => {
    const validate = vi.fn<(value: string) => string | undefined>();

    vi.mocked(clack.text)
      .mockImplementation(async ({ validate: check }) => {
        if (typeof check === 'function') {
          await Promise.resolve(check(' main '));
          await Promise.resolve(check(undefined));
        }

        return ' main ';
      });

    const answer = terminalUi.ask('?', '', validate);

    await expect(answer).resolves.toBe('main');
    expect(validate.mock.calls).toStrictEqual([['main'], ['']]);
  });

  it('turns a cancelled prompt into an error the command catches', async () => {
    vi.mocked(clack.confirm).mockResolvedValue(clack.CANCEL_SYMBOL);

    const answer = terminalUi.confirm('?', true);

    await expect(answer).rejects.toThrow(CancelledError);
  });
});
