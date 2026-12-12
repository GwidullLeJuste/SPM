import { describe, expect, it } from '@jest/globals';
import { smtpTransportOptions } from './mailer';

describe('smtpTransportOptions', () => {
  it('465 = TLS direct', () => {
    const o = smtpTransportOptions({ host: 'smtp.gmail.com', port: 465, user: 'u', password: 'p' });
    expect(o).toMatchObject({ secure: true, requireTLS: false, auth: { user: 'u', pass: 'p' } });
  });
  it('587 = STARTTLS', () => {
    expect(smtpTransportOptions({ host: 'h', port: 587, user: 'u', password: 'p' })).toMatchObject({
      secure: false,
      requireTLS: true,
    });
  });
});
