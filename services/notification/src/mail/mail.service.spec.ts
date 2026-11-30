import { ConfigService } from '@nestjs/config';
import { UpstreamError } from '@nextech/service-kit';
import * as nodemailer from 'nodemailer';
import type { BrevoClient } from '../clients/brevo.client';
import { MailService } from './mail.service';

jest.mock('nodemailer', () => ({ createTransport: jest.fn() }));

const createTransport = nodemailer.createTransport as unknown as jest.Mock;

// NT.NOTIFICATION Component_Class_Design §5 (v1.4): SMTP như cũ; MAIL_PROVIDER=brevo gửi qua BrevoClient.
// Lỗi gửi ném nguyên để EventHandlerService đổi thành RetryableError (consumer thử lại).
function config(mail: Record<string, unknown>): ConfigService {
  return new ConfigService({
    mail: {
      provider: 'smtp',
      host: 'mailpit',
      port: 1025,
      user: 'u@x',
      pass: 'p',
      requireTLS: false,
      ...mail,
    },
  });
}

describe('MailService (notification)', () => {
  let sendMail: jest.Mock;
  let brevo: { send: jest.Mock };
  const create = (mail: Record<string, unknown>) =>
    new MailService(config(mail), brevo as unknown as BrevoClient);

  beforeEach(() => {
    sendMail = jest.fn().mockResolvedValue({});
    createTransport.mockReset().mockReturnValue({ sendMail });
    brevo = { send: jest.fn().mockResolvedValue(undefined) };
  });

  it('smtp: transporter timeout 5 giây, gửi đúng người nhận, tiêu đề; tên sản phẩm được escape', async () => {
    await create({}).sendPriceAlertTriggered(
      'a@b.c',
      '<b>Laptop</b>',
      9000000,
      10000000,
    );
    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: 'mailpit',
        port: 1025,
        connectionTimeout: 5000,
      }),
    );
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: '"NexTech" <u@x>',
        to: 'a@b.c',
        subject: 'Giá đã giảm: <b>Laptop</b>',
        html: expect.stringContaining('&lt;b&gt;Laptop&lt;/b&gt;') as string,
      }),
    );
    expect(brevo.send).not.toHaveBeenCalled();
  });

  it('smtp lỗi → ném ra (consumer thử lại)', async () => {
    const err = new Error('connect ETIMEDOUT');
    sendMail.mockRejectedValue(err);
    await expect(
      create({}).sendPriceAlertTriggered('a@b.c', 'Laptop', 1, 2),
    ).rejects.toBe(err);
  });

  describe('MAIL_PROVIDER=brevo (T1.7)', () => {
    const brevoMail = { provider: 'brevo', from: 'sender@nextech.local' };

    it('gửi qua BrevoClient, người gửi NexTech <MAIL_FROM>, cùng tiêu đề và HTML; không tạo SMTP', async () => {
      await create(brevoMail).sendPriceAlertTriggered(
        'a@b.c',
        'Laptop',
        9000000,
        10000000,
      );
      expect(createTransport).not.toHaveBeenCalled();
      expect(brevo.send).toHaveBeenCalledWith({
        senderName: 'NexTech',
        senderEmail: 'sender@nextech.local',
        to: 'a@b.c',
        subject: 'Giá đã giảm: Laptop',
        html: expect.stringContaining('<h3>Laptop</h3>') as string,
      });
    });

    it('Brevo lỗi → ném ra (consumer thử lại)', async () => {
      const err = new UpstreamError('brevo', 'http_503', 'unknown', 503);
      brevo.send.mockRejectedValue(err);
      await expect(
        create(brevoMail).sendPriceAlertTriggered('a@b.c', 'Laptop', 1, 2),
      ).rejects.toBe(err);
    });
  });
});
