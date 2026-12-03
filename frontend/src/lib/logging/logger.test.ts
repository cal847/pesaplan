import { logger, sanitizeLogFields } from './logger';

describe('local logger', () => {
  it('only keeps the allowlisted, scalar diagnostic fields', () => {
    expect(
      sanitizeLogFields({
        platform: 'android',
        transactionCount: 4,
        amountCents: 5000,
        accountNumber: '123456',
        message: 'private message',
        nested: { token: 'private' },
        reason: 'private phrase',
      })
    ).toEqual({ platform: 'android', transactionCount: 4 });
  });

  it('writes structured events at the requested severity', () => {
    const info = jest.spyOn(console, 'info').mockImplementation(() => {});
    logger.info('app.ready', { platform: 'android' });

    expect(info).toHaveBeenCalledWith(
      expect.stringMatching(/INFO app\.ready$/),
      { platform: 'android' }
    );
    info.mockRestore();
  });

  it('warns only when an operation exceeds its slow threshold', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    logger.slow('sms.scan', 4999);
    expect(warn).not.toHaveBeenCalled();

    logger.slow('sms.scan', 5000);
    expect(warn).toHaveBeenCalledWith(
      expect.stringMatching(/WARN sms\.scan\.slow$/),
      { durationMs: 5000, thresholdMs: 5000 }
    );
    warn.mockRestore();
  });
});
