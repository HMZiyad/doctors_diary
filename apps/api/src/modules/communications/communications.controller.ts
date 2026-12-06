import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import {
  communicationLogQuerySchema,
  createMessageTemplateSchema,
  createRecallRuleSchema,
  runAppointmentRemindersSchema,
  sendCampaignSchema,
  sendPatientMessageSchema,
  updateMessageTemplateSchema,
  updateRecallRuleSchema,
  type CommunicationLogQueryInput,
  type CreateMessageTemplateInput,
  type CreateRecallRuleInput,
  type RunAppointmentRemindersInput,
  type SendCampaignInput,
  type SendPatientMessageInput,
  type UpdateMessageTemplateInput,
  type UpdateRecallRuleInput,
} from '@dental-crm/shared';
import type { Request } from 'express';
import { CurrentUser, Permissions } from '../../common/auth/decorators';
import type { AuthContext } from '../../common/auth/types';
import { extractRequestMetadata } from '../../common/http/request-meta';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { CommunicationsService } from './communications.service';

@Controller('v1/communications')
export class CommunicationsController {
  constructor(private readonly communicationsService: CommunicationsService) {}

  @Get('templates')
  @Permissions('patients:read')
  listTemplates(@CurrentUser() user: AuthContext) {
    return this.communicationsService.listTemplates(user.clinicId);
  }

  @Post('templates')
  @Permissions('clinic:manage')
  createTemplate(
    @CurrentUser() user: AuthContext,
    @Body(new ZodValidationPipe(createMessageTemplateSchema)) body: CreateMessageTemplateInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.communicationsService.createTemplate(
      user.clinicId,
      user.userId,
      body,
      extractRequestMetadata(req),
    );
  }

  @Patch('templates/:id')
  @Permissions('clinic:manage')
  updateTemplate(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateMessageTemplateSchema)) body: UpdateMessageTemplateInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.communicationsService.updateTemplate(
      user.clinicId,
      user.userId,
      id,
      body,
      extractRequestMetadata(req),
    );
  }

  @Delete('templates/:id')
  @Permissions('clinic:manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteTemplate(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request & { id?: string },
  ): Promise<void> {
    await this.communicationsService.deleteTemplate(
      user.clinicId,
      user.userId,
      id,
      extractRequestMetadata(req),
    );
  }

  @Get('logs')
  @Permissions('patients:read')
  listLogs(
    @CurrentUser() user: AuthContext,
    @Query(new ZodValidationPipe(communicationLogQuerySchema)) query: CommunicationLogQueryInput,
  ) {
    return this.communicationsService.listLogs(user.clinicId, query);
  }

  @Post('send')
  @Permissions('patients:write')
  sendMessage(
    @CurrentUser() user: AuthContext,
    @Body(new ZodValidationPipe(sendPatientMessageSchema)) body: SendPatientMessageInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.communicationsService.sendMessage(
      user.clinicId,
      user.userId,
      body,
      extractRequestMetadata(req),
    );
  }

  @Post('reminders/run')
  @Permissions('appointments:write')
  runAppointmentReminders(
    @CurrentUser() user: AuthContext,
    @Body(new ZodValidationPipe(runAppointmentRemindersSchema)) body: RunAppointmentRemindersInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.communicationsService.runAppointmentReminders(
      user.clinicId,
      user.userId,
      body,
      extractRequestMetadata(req),
    );
  }

  @Post('campaigns')
  @Permissions('patients:write')
  sendCampaign(
    @CurrentUser() user: AuthContext,
    @Body(new ZodValidationPipe(sendCampaignSchema)) body: SendCampaignInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.communicationsService.sendCampaign(
      user.clinicId,
      user.userId,
      body,
      extractRequestMetadata(req),
    );
  }

  @Get('recalls')
  @Permissions('patients:read')
  listRecalls(@CurrentUser() user: AuthContext) {
    return this.communicationsService.listRecalls(user.clinicId);
  }

  @Post('recalls')
  @Permissions('patients:write')
  createRecall(
    @CurrentUser() user: AuthContext,
    @Body(new ZodValidationPipe(createRecallRuleSchema)) body: CreateRecallRuleInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.communicationsService.createRecall(
      user.clinicId,
      user.userId,
      body,
      extractRequestMetadata(req),
    );
  }

  @Patch('recalls/:id')
  @Permissions('patients:write')
  updateRecall(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateRecallRuleSchema)) body: UpdateRecallRuleInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.communicationsService.updateRecall(
      user.clinicId,
      user.userId,
      id,
      body,
      extractRequestMetadata(req),
    );
  }
}
