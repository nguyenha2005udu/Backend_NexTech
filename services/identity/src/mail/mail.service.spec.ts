import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BusinessException, UpstreamError } from '@nextech/service-kit';
import * as nodemailer from 'nodemailer';
import type { BrevoClient } from '../clients/brevo.client';
import { MailService } from './mail.service';

jest.mock('nodemailer', () => ({ createTransport: jest.fn() }));

const createTransport = nodemailer.createTransport as unknown as jest.Mock;

function config(mail: Record<string, unknown>): ConfigService {
  return new ConfigService({
    mail: {
      provider: 'smtp',
      host: 'mailpit',
      port: 1025,
      user: 'u@x',
      pass: 'p',
      ...mail,
    },
  });
}

async function errorOf(p: Promise<unknown>) {
  return (await p.catch((e: unknown) => e)) as BusinessException | undefined;
}

function expectMailFailed(err: BusinessException | undefined) {
  expect(err).toBeInstanceOf(BusinessException);
  expect(err?.getStatus()).toBe(503);
  expect(err?.code).toBe('NT-IDN-1012');
  expect(err?.getResponse()).toMatchObject({
    message: 'Không gửi được email, vui lòng thử lại',
  });
}

describe('MailService', () => {
  let sendMail: jest.Mock;
  let brevo: { send: jest.Mock };
  const create = (mail: Record<string, unknown>) =>
    new MailService(config(mail), brevo as unknown as BrevoClient);

  beforeEach(() => {
    sendMail = jest.fn().mockResolvedValue({});
    createTransport.mockReset().mockReturnValue({ sendMail });
    brevo = { send: jest.fn().mockResolvedValue(undefined) };
  });

  afterEach(() => jest.restoreAllMocks());

  it('transporter có timeout 5 giây và requireTLS theo cấu hình', () => {
    create({ requireTLS: false });
    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: 'mailpit',
        port: 1025,
        secure: false,
        requireTLS: false,
        connectionTimeout: 5000,
        greetingTimeout: 5000,
        socketTimeout: 5000,
      }),
    );
  });

  it('requireTLS true khi cấu hình bật (như be/)', () => {
    create({ requireTLS: true });
    expect((createTransport.mock.calls as unknown[][])[0][0]).toMatchObject({
      requireTLS: true,
    });
  });

  it('gửi OTP: đúng người nhận, nội dung có mã', async () => {
    await create({}).sendOtp('a@b.c', '123456');
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: '"NexTech" <u@x>',
        to: 'a@b.c',
        subject: 'Mã xác thực tài khoản',
        html: expect.stringContaining('123456') as string,
      }),
    );
    expect(brevo.send).not.toHaveBeenCalled();
  });

  it('SMTP lỗi → 503 NT-IDN-1012', async () => {
    sendMail.mockRejectedValue(
      Object.assign(new Error('connect ECONNREFUSED'), { code: 'ESOCKET' }),
    );
    expectMailFailed(await errorOf(create({}).sendOtp('a@b.c', '123456')));
  });

  describe('MAIL_PROVIDER=brevo (T1.7)', () => {
    const brevoMail = { provider: 'brevo', from: 'sender@nextech.local' };

    it('gửi qua BrevoClient, người gửi MAIL_FROM, không tạo kết nối SMTP', async () => {
      await create(brevoMail).sendOtp('a@b.c', '123456');
      expect(createTransport).not.toHaveBeenCalled();
      expect(brevo.send).toHaveBeenCalledWith({
        senderName: 'NexTech',
        senderEmail: 'sender@nextech.local',
        to: 'a@b.c',
        subject: 'Mã xác thực tài khoản',
        html: expect.stringContaining('<h2>123456</h2>') as string,
      });
    });

    it('Brevo lỗi → 503 NT-IDN-1012, log không chứa OTP hay người nhận', async () => {
      const log = jest
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined);
      brevo.send.mockRejectedValue(
        new UpstreamError('brevo', 'http_401', 'unknown', 503),
      );
      expectMailFailed(
        await errorOf(create(brevoMail).sendOtp('a@b.c', '123456')),
      );
      const logged = JSON.stringify(log.mock.calls);
      expect(logged).toContain('http_401');
      expect(logged).not.toContain('123456');
      expect(logged).not.toContain('a@b.c');
    });
  });
});
