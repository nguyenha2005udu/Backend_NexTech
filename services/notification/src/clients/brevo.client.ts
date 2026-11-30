import type { ResilientHttpClient } from '@nextech/service-kit';

export interface BrevoMail {
  senderName: string;
  /** Sender đã xác minh trên Brevo (MAIL_FROM) */
  senderEmail: string;
  to: string;
  subject: string;
  html: string;
}

// Gửi mail qua HTTP API Brevo (NT.NOTIFICATION v1.4, bản như identity — NT.IDENTITY Component_Class_Design §2.1, T1.7): Render gói free chặn SMTP
// 25/465/587, HTTPS 443 thì không. `http` là ResilientHttpClient chế độ `external` (không gửi X-Internal-Token,
// 4xx của Brevo tính là lỗi hạ tầng). Không retry ở đây: consumer đã thử lại theo NT.MESSAGING.
const SEND_TIMEOUT_MS = 5000; // bằng timeout SMTP của MailService

export class BrevoClient {
  constructor(private readonly http: Pick<ResilientHttpClient, 'request'>) {}

  async send(mail: BrevoMail): Promise<void> {
    await this.http.request({
      method: 'POST',
      path: '/v3/smtp/email',
      retry: false,
      timeoutMs: SEND_TIMEOUT_MS,
      body: {
        sender: { name: mail.senderName, email: mail.senderEmail },
        to: [{ email: mail.to }],
        subject: mail.subject,
        htmlContent: mail.html,
      },
    });
  }
}
