import { messageOf } from './errorModel.ts';

it('reads a message from whatever was thrown', () => {
  const message = messageOf('plain');

  expect(message).toBe('plain');
});
