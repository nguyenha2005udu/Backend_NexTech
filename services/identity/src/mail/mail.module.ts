import { Module } from '@nestjs/common';
import { ClientsModule } from '../clients/clients.module';
import { MailService } from './mail.service';

@Module({
  imports: [ClientsModule],
  providers: [MailService],
  exports: [MailService],
})
export class MailModule {}
