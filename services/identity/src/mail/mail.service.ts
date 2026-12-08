import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BusinessException } from '@nextech/service-kit';
import * as nodemailer from 'nodemailer';
import { BrevoClient } from '../clients/brevo.client';
import type { MailConfig } from '../config/configuration';
import { IDN_ERROR } from '../errors';

// SMTP chết thì trả lỗi trong khoảng 5 giây, không treo request (NT.IDENTITY Component_Class_Design §2)
const SMTP_TIMEOUT_MS = 5000;

// Chép từ be/src/config/mail.ts. Bỏ mẫu mail theo dõi giá (chuyển sang notification-service).
// Đổi: requireTLS đọc từ env, thêm timeout, lỗi gửi → 503 NT-IDN-1012 (trước đây thành 500).
// T1.7: MAIL_PROVIDER=brevo gửi qua HTTP API Brevo (Render free chặn SMTP), nội dung mail giữ nguyên (§2.1).
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly mail: MailConfig;
  private transporter?: nodemailer.Transporter;

  constructor(
    config: ConfigService,
    private readonly brevo: BrevoClient,
  ) {
    this.mail = config.getOrThrow<MailConfig>('mail');
    if (this.mail.provider === 'smtp') {
      this.transporter = nodemailer.createTransport({
        host: this.mail.host,
        port: Number(this.mail.port),
        secure: false,
        requireTLS: this.mail.requireTLS,
        connectionTimeout: SMTP_TIMEOUT_MS,
        greetingTimeout: SMTP_TIMEOUT_MS,
        socketTimeout: SMTP_TIMEOUT_MS,
        auth: {
          user: this.mail.user,
          pass: this.mail.pass,
        },
      });
    }
  }

  async sendOtp(to: string, otp: string) {
    const subject = 'Mã xác thực tài khoản';
    const html = `
        <p>Mã OTP của bạn là:</p>
        <h2>${otp}</h2>
        <p>Mã có hiệu lực trong 5 phút. Vui lòng không chia sẻ mã này cho bất kỳ ai.</p>
      `;
    try {
      if (this.transporter) {
        await this.transporter.sendMail({
          from: `"NexTech" <${this.mail.user}>`,
          to,
          subject,
          html,
        });
      } else {
        await this.brevo.send({
          senderName: 'NexTech',
          senderEmail: this.mail.from!,
          to,
          subject,
          html,
        });
      }
    } catch (err) {
      // Không log OTP, địa chỉ người nhận, API key (security-policy §5). Lỗi Brevo: reason = http_401, timeout…
      const e = err as { code?: string; reason?: string; message?: string };
      this.logger.error(
        `Gửi mail lỗi (${this.mail.provider}): ${e.reason ?? e.code ?? ''} ${e.message ?? ''}`,
      );
      throw new BusinessException(
        HttpStatus.SERVICE_UNAVAILABLE,
        IDN_ERROR.MAIL_FAILED,
        'Không gửi được email, vui lòng thử lại',
      );
    }
  }
}
