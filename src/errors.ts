export class CancelledError extends Error {
  override readonly name = 'CancelledError';

  constructor(message = 'Cancelled. Nothing was changed.') {
    super(message);
  }
}

export const messageOf = (error: unknown): string => {
  return error instanceof Error ? error.message : String(error);
};
