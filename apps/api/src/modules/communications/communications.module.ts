import { Module } from '@nestjs/common';
import { MailerService } from '../../common/security/mailer';
import { CommunicationsController } from './communications.controller';
import { CommunicationsService } from './communications.service';

@Module({
  controllers: [CommunicationsController],
  providers: [CommunicationsService, MailerService],
  exports: [CommunicationsService],
})
export class CommunicationsModule {}
