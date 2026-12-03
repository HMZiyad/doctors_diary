import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import {
  appointmentQuerySchema,
  createAppointmentSchema,
  transitionAppointmentStatusSchema,
  updateAppointmentSchema,
  type AppointmentQueryInput,
  type CreateAppointmentInput,
  type TransitionAppointmentStatusInput,
  type UpdateAppointmentInput,
} from '@dental-crm/shared';
import type { Request } from 'express';
import { CurrentUser, Permissions } from '../../common/auth/decorators';
import type { AuthContext } from '../../common/auth/types';
import { extractRequestMetadata } from '../../common/http/request-meta';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { AppointmentsService } from './appointments.service';

@Controller('v1/appointments')
export class AppointmentsController {
  constructor(private readonly appointmentsService: AppointmentsService) {}

  @Get()
  @Permissions('appointments:read')
  list(
    @CurrentUser() user: AuthContext,
    @Query(new ZodValidationPipe(appointmentQuerySchema)) query: AppointmentQueryInput,
  ) {
    return this.appointmentsService.listAppointments(user.clinicId, query);
  }

  @Get('queue')
  @Permissions('appointments:read')
  queue(@CurrentUser() user: AuthContext, @Query('date') date?: string) {
    return this.appointmentsService.getDayQueue(user.clinicId, date);
  }

  @Get(':id')
  @Permissions('appointments:read')
  getOne(@CurrentUser() user: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.appointmentsService.getAppointment(user.clinicId, id);
  }

  @Post()
  @Permissions('appointments:write')
  create(
    @CurrentUser() user: AuthContext,
    @Body(new ZodValidationPipe(createAppointmentSchema)) body: CreateAppointmentInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.appointmentsService.createAppointment(
      user.clinicId,
      user.userId,
      body,
      extractRequestMetadata(req),
    );
  }

  @Patch(':id')
  @Permissions('appointments:write')
  update(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateAppointmentSchema)) body: UpdateAppointmentInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.appointmentsService.updateAppointment(
      user.clinicId,
      user.userId,
      id,
      body,
      extractRequestMetadata(req),
    );
  }

  @Post(':id/status')
  @Permissions('appointments:write')
  transitionStatus(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(transitionAppointmentStatusSchema))
    body: TransitionAppointmentStatusInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.appointmentsService.transitionStatus(
      user.clinicId,
      user.userId,
      id,
      body,
      extractRequestMetadata(req),
    );
  }
}
