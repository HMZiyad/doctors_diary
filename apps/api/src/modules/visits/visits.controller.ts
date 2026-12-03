import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Req } from '@nestjs/common';
import {
  createVisitAddendumSchema,
  createVisitSchema,
  updateVisitSchema,
  type CreateVisitAddendumInput,
  type CreateVisitInput,
  type UpdateVisitInput,
} from '@dental-crm/shared';
import type { Request } from 'express';
import { CurrentUser, Permissions } from '../../common/auth/decorators';
import type { AuthContext } from '../../common/auth/types';
import { extractRequestMetadata } from '../../common/http/request-meta';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { VisitsService } from './visits.service';

@Controller('v1')
export class VisitsController {
  constructor(private readonly visitsService: VisitsService) {}

  @Get('patients/:patientId/visits')
  @Permissions('clinical_notes:read')
  listPatientVisits(
    @CurrentUser() user: AuthContext,
    @Param('patientId', ParseUUIDPipe) patientId: string,
  ) {
    return this.visitsService.listPatientVisits(user.clinicId, patientId);
  }

  @Post('patients/:patientId/visits')
  @Permissions('clinical_notes:write')
  createVisit(
    @CurrentUser() user: AuthContext,
    @Param('patientId', ParseUUIDPipe) patientId: string,
    @Body(new ZodValidationPipe(createVisitSchema)) body: CreateVisitInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.visitsService.createVisit(
      user.clinicId,
      user.userId,
      patientId,
      body,
      extractRequestMetadata(req),
    );
  }

  @Get('visits/:id')
  @Permissions('clinical_notes:read')
  getVisit(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request & { id?: string },
  ) {
    return this.visitsService.getVisit(user.clinicId, user.userId, id, extractRequestMetadata(req));
  }

  @Patch('visits/:id')
  @Permissions('clinical_notes:write')
  updateVisit(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateVisitSchema)) body: UpdateVisitInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.visitsService.updateVisit(
      user.clinicId,
      user.userId,
      id,
      body,
      extractRequestMetadata(req),
    );
  }

  @Post('visits/:id/finalize')
  @Permissions('clinical_notes:finalize')
  finalizeVisit(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request & { id?: string },
  ) {
    return this.visitsService.finalizeVisit(
      user.clinicId,
      user.userId,
      id,
      extractRequestMetadata(req),
    );
  }

  @Post('visits/:id/addendums')
  @Permissions('clinical_notes:write')
  addAddendum(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(createVisitAddendumSchema)) body: CreateVisitAddendumInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.visitsService.addAddendum(
      user.clinicId,
      user.userId,
      id,
      body,
      extractRequestMetadata(req),
    );
  }
}
