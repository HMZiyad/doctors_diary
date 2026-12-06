import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UseGuards,
  createParamDecorator,
  ExecutionContext,
} from '@nestjs/common';
import {
  portalApprovePlanSchema,
  portalBookAppointmentSchema,
  portalCancelAppointmentSchema,
  portalRequestOtpSchema,
  portalSendMessageSchema,
  portalSignConsentSchema,
  portalVerifyOtpSchema,
  upsertMedicalHistorySchema,
  type PortalApprovePlanInput,
  type PortalBookAppointmentInput,
  type PortalCancelAppointmentInput,
  type PortalIntakeInput,
  type PortalRequestOtpInput,
  type PortalSendMessageInput,
  type PortalSignConsentInput,
  type PortalVerifyOtpInput,
} from '@dental-crm/shared';
import type { Request, Response } from 'express';
import { Public } from '../../common/auth/decorators';
import type { PortalAuthContext } from '../../common/auth/types';
import { extractRequestMetadata } from '../../common/http/request-meta';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { PortalAuthGuard } from './portal-auth.guard';
import { PortalService } from './portal.service';

const CurrentPortalPatient = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): PortalAuthContext => {
    const req = ctx.switchToHttp().getRequest<{ portalUser?: PortalAuthContext }>();
    if (!req.portalUser) {
      throw new Error('CurrentPortalPatient accessed outside PortalAuthGuard');
    }
    return req.portalUser;
  },
);

@Controller('v1/portal')
@Public()
export class PortalController {
  constructor(private readonly portalService: PortalService) {}

  @Post('auth/request-otp')
  @HttpCode(HttpStatus.OK)
  requestOtp(@Body(new ZodValidationPipe(portalRequestOtpSchema)) body: PortalRequestOtpInput) {
    return this.portalService.requestOtp(body);
  }

  @Post('auth/verify-otp')
  @HttpCode(HttpStatus.OK)
  verifyOtp(
    @Body(new ZodValidationPipe(portalVerifyOtpSchema)) body: PortalVerifyOtpInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.portalService.verifyOtp(body, extractRequestMetadata(req));
  }

  @Post('auth/logout')
  @UseGuards(PortalAuthGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@CurrentPortalPatient() portal: PortalAuthContext): Promise<void> {
    await this.portalService.logout(portal);
  }

  @Get('me')
  @UseGuards(PortalAuthGuard)
  getSummary(@CurrentPortalPatient() portal: PortalAuthContext) {
    return this.portalService.getSummary(portal);
  }

  @Post('appointments/request')
  @UseGuards(PortalAuthGuard)
  bookAppointment(
    @CurrentPortalPatient() portal: PortalAuthContext,
    @Body(new ZodValidationPipe(portalBookAppointmentSchema)) body: PortalBookAppointmentInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.portalService.bookAppointment(portal, body, extractRequestMetadata(req));
  }

  @Post('appointments/:id/confirm')
  @UseGuards(PortalAuthGuard)
  @HttpCode(HttpStatus.OK)
  confirmAppointment(
    @CurrentPortalPatient() portal: PortalAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request & { id?: string },
  ) {
    return this.portalService.transitionOwnAppointment(
      portal,
      id,
      'confirmed',
      undefined,
      extractRequestMetadata(req),
    );
  }

  @Post('appointments/:id/cancel')
  @UseGuards(PortalAuthGuard)
  @HttpCode(HttpStatus.OK)
  cancelAppointment(
    @CurrentPortalPatient() portal: PortalAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(portalCancelAppointmentSchema)) body: PortalCancelAppointmentInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.portalService.transitionOwnAppointment(
      portal,
      id,
      'cancelled',
      body,
      extractRequestMetadata(req),
    );
  }

  @Post('treatment-plans/:id/approve')
  @UseGuards(PortalAuthGuard)
  @HttpCode(HttpStatus.OK)
  approveTreatmentPlan(
    @CurrentPortalPatient() portal: PortalAuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(portalApprovePlanSchema)) body: PortalApprovePlanInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.portalService.approveTreatmentPlan(portal, id, body, extractRequestMetadata(req));
  }

  @Post('consents')
  @UseGuards(PortalAuthGuard)
  signConsent(
    @CurrentPortalPatient() portal: PortalAuthContext,
    @Body(new ZodValidationPipe(portalSignConsentSchema)) body: PortalSignConsentInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.portalService.signConsent(portal, body, extractRequestMetadata(req));
  }

  @Post('intake')
  @UseGuards(PortalAuthGuard)
  @HttpCode(HttpStatus.OK)
  submitIntake(
    @CurrentPortalPatient() portal: PortalAuthContext,
    @Body(new ZodValidationPipe(upsertMedicalHistorySchema)) body: PortalIntakeInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.portalService.submitIntake(portal, body, extractRequestMetadata(req));
  }

  @Post('messages')
  @UseGuards(PortalAuthGuard)
  sendMessageToClinic(
    @CurrentPortalPatient() portal: PortalAuthContext,
    @Body(new ZodValidationPipe(portalSendMessageSchema)) body: PortalSendMessageInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.portalService.sendMessageToClinic(portal, body, extractRequestMetadata(req));
  }

  @Get('files/:fileId/content')
  @UseGuards(PortalAuthGuard)
  async streamFile(
    @CurrentPortalPatient() portal: PortalAuthContext,
    @Param('fileId', ParseUUIDPipe) fileId: string,
    @Req() req: Request & { id?: string },
    @Res() res: Response,
  ): Promise<void> {
    const file = await this.portalService.getSharedFileContent(
      portal,
      fileId,
      extractRequestMetadata(req),
    );
    res.setHeader('Content-Type', file.mime);
    res.setHeader('Content-Length', String(file.size));
    res.setHeader('Content-Disposition', `inline; filename="${file.filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    file.object.stream.pipe(res);
  }
}
