import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ResilientHttpClient } from '@nextech/service-kit';
import type { MailConfig } from '../config/configuration';
import { BrevoClient } from './brevo.client';
import { IdentityClient } from './identity.client';

// Client tới service khác và Brevo, mỗi client một ResilientHttpClient (mạch riêng theo đích). Khuôn: order/src/clients,
// assistant/src/clients (FPT AI, chế độ external).
@Module({
  providers: [
    {
      provide: IdentityClient,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new IdentityClient(
          new ResilientHttpClient({
            target: 'identity',
            baseUrl: config.getOrThrow<string>('services.identityUrl'),
          }),
        ),
    },
    {
      provide: BrevoClient,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const mail = config.getOrThrow<MailConfig>('mail');
        // Chế độ external (ADR-0013): không lộ X-Internal-Token ra ngoài. Key rỗng khi MAIL_PROVIDER=smtp,
        // client vẫn tạo nhưng không được gọi.
        return new BrevoClient(
          new ResilientHttpClient({
            target: 'brevo',
            baseUrl: mail.brevo.baseUrl,
            external: true,
            headers: { 'api-key': mail.brevo.apiKey ?? '' },
          }),
        );
      },
    },
  ],
  exports: [IdentityClient, BrevoClient],
})
export class ClientsModule {}
