import { CancelledError, messageOf } from './errorModel.ts';

it('reads a message from whatever was thrown', () => {
  const message = messageOf('plain');

  expect(message).toBe('plain');
});

it('names a cancelled prompt', () => {
  const { name } = new CancelledError();

  expect(name).toBe('CancelledError');
});
