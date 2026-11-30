import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { BrevoClient } from '../clients/brevo.client';
import type { MailConfig } from '../config/configuration';
import { formatVnd } from '../modules/events/message-templates';

// SMTP chết thì lỗi trong khoảng 5 giây, consumer thử lại (NT.MESSAGING Processing_Flow §2)
const SMTP_TIMEOUT_MS = 5000;

// Chép mẫu sendPriceAlertTriggered từ config/mail.ts của source cũ (như identity/src/mail). Đổi: requireTLS đọc từ
// env, thêm timeout, tên người gửi NexTech. Lỗi gửi ném nguyên để consumer rollback và thử lại.
// T1.7: MAIL_PROVIDER=brevo gửi qua HTTP API Brevo (Render free chặn SMTP), nội dung giữ nguyên (NT.NOTIFICATION v1.4).
@Injectable()
export class MailService {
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

  async sendPriceAlertTriggered(
    to: string,
    productName: string,
    currentPrice: number,
    targetPrice: number,
  ): Promise<void> {
    const subject = `Giá đã giảm: ${productName}`;
    const html = `
        <p>Sản phẩm bạn đang theo dõi đã giảm đến mức giá mong muốn:</p>
        <h3>${escapeHtml(productName)}</h3>
        <p>Giá hiện tại: <strong>${formatVnd(currentPrice)}đ</strong></p>
        <p>Giá mong muốn của bạn: ${formatVnd(targetPrice)}đ</p>
        <p>Nhanh tay đặt hàng trước khi giá thay đổi!</p>
      `;
    if (this.transporter) {
      await this.transporter.sendMail({
        from: `"NexTech" <${this.mail.user}>`,
        to,
        subject,
        html,
      });
      return;
    }
    await this.brevo.send({
      senderName: 'NexTech',
      senderEmail: this.mail.from!,
      to,
      subject,
      html,
    });
  }
}

// Tên sản phẩm do admin nhập: không để chèn HTML vào email
function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
