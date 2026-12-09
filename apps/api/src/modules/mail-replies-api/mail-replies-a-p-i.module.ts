import { Module } from '@nestjs/common';

import { JobMailModule } from '../job-mail/job-mail.module.js';
import { MailRepliesController } from './controllers/mail-replies.controller.js';
import { MailRepliesAPIService } from './services/mail-replies-a-p-i.service.js';

/**
 * REST API of the web UI under `/api/mail-replies`: the replies tied to no single application and the decisions of
 * the owner about them
 */
@Module({
  imports: [JobMailModule],
  controllers: [MailRepliesController],
  providers: [MailRepliesAPIService]
})
export class MailRepliesAPIModule {}
