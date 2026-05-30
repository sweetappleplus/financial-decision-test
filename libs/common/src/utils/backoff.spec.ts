import { retry } from './backoff';

describe('retry', () => {
  it('returns the result on first success without retrying', async () => {
    const fn = jest.fn().mockResolvedValue('ok');
    const result = await retry(fn, { retries: 3, delayMs: 1 });
    expect(result).toBe('ok');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('retries until it succeeds', async () => {
    const fn = jest
      .fn()
      .mockRejectedValueOnce(new Error('transient'))
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValue('ok');
    const onRetry = jest.fn();

    const result = await retry(fn, { retries: 5, delayMs: 1, onRetry });

    expect(result).toBe('ok');
    expect(fn).toHaveBeenCalledTimes(3);
    expect(onRetry).toHaveBeenCalledTimes(2);
  });

  it('re-throws the last error after exhausting retries', async () => {
    const fn = jest.fn().mockRejectedValue(new Error('permanent'));
    await expect(retry(fn, { retries: 2, delayMs: 1 })).rejects.toThrow('permanent');
    expect(fn).toHaveBeenCalledTimes(3); // initial + 2 retries
  });
});
