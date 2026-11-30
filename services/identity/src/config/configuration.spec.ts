import { mailConfig } from './configuration';

// NT.IDENTITY Component_Class_Design §2.1: MAIL_PROVIDER chọn SMTP (mặc định, như be/) hoặc Brevo (HTTP API)
describe('mailConfig', () => {
  const brevo = {
    MAIL_PROVIDER: 'brevo',
    BREVO_API_KEY: 'xkeysib-test',
    MAIL_FROM: 'sender@nextech.local',
  };

  it('mặc định smtp, cổng 587, requireTLS bật (như be/); Mailpit tắt TLS', () => {
    expect(mailConfig({})).toMatchObject({
      provider: 'smtp',
      port: 587,
      requireTLS: true,
    });
    expect(
      mailConfig({ MAIL_REQUIRE_TLS: 'false', MAIL_PORT: '1025' }),
    ).toMatchObject({ port: 1025, requireTLS: false });
  });

  it('brevo đủ biến → đọc key, người gửi, URL mặc định https://api.brevo.com', () => {
    expect(mailConfig(brevo)).toMatchObject({
      provider: 'brevo',
      from: 'sender@nextech.local',
      brevo: { apiKey: 'xkeysib-test', baseUrl: 'https://api.brevo.com' },
    });
    expect(
      mailConfig({ ...brevo, BREVO_API_URL: 'http://brevo-mock:8080' }).brevo
        .baseUrl,
    ).toBe('http://brevo-mock:8080');
  });

  it('brevo thiếu BREVO_API_KEY hoặc MAIL_FROM → lỗi khởi động, nêu tên biến', () => {
    expect(() =>
      mailConfig({ ...brevo, BREVO_API_KEY: '', MAIL_FROM: undefined }),
    ).toThrow('Thiếu biến môi trường bắt buộc: BREVO_API_KEY, MAIL_FROM');
  });

  it('MAIL_PROVIDER lạ → lỗi khởi động', () => {
    expect(() => mailConfig({ MAIL_PROVIDER: 'mailgun' })).toThrow(
      'MAIL_PROVIDER',
    );
  });
});
