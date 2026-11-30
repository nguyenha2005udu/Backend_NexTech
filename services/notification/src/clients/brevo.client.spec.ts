import { UpstreamError } from '@nextech/service-kit';
import { BrevoClient } from './brevo.client';

// NT.NOTIFICATION v1.4 (như identity, NT.IDENTITY Component_Class_Design §2.1): POST /v3/smtp/email, không retry (tránh gửi 2 mail), timeout 5 giây như SMTP
describe('BrevoClient', () => {
  const mail = {
    senderName: 'NexTech',
    senderEmail: 'sender@nextech.local',
    to: 'a@b.c',
    subject: 'Giá đã giảm: Laptop',
    html: '<h3>Laptop</h3>',
  };

  it('gọi POST /v3/smtp/email đúng body, retry false, timeout 5000', async () => {
    const http = { request: jest.fn().mockResolvedValue({ messageId: 'm1' }) };
    await new BrevoClient(http).send(mail);
    expect(http.request).toHaveBeenCalledWith({
      method: 'POST',
      path: '/v3/smtp/email',
      retry: false,
      timeoutMs: 5000,
      body: {
        sender: { name: 'NexTech', email: 'sender@nextech.local' },
        to: [{ email: 'a@b.c' }],
        subject: 'Giá đã giảm: Laptop',
        htmlContent: '<h3>Laptop</h3>',
      },
    });
  });

  it('Brevo lỗi → ném nguyên lỗi để consumer thử lại', async () => {
    const err = new UpstreamError('brevo', 'http_401', 'unknown', 503);
    const http = { request: jest.fn().mockRejectedValue(err) };
    await expect(new BrevoClient(http).send(mail)).rejects.toBe(err);
  });
});
