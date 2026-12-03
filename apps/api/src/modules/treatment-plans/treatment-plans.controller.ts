import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import {
  acceptTreatmentPlanSchema,
  createTreatmentPlanSchema,
  updateTreatmentPlanItemStatusSchema,
  updateTreatmentPlanSchema,
  type AcceptTreatmentPlanInput,
  type CreateTreatmentPlanInput,
  type UpdateTreatmentPlanInput,
  type UpdateTreatmentPlanItemStatusInput,
} from '@dental-crm/shared';
import type { Request } from 'express';
import { CurrentUser, Permissions } from '../../common/auth/decorators';
import type { AuthContext } from '../../common/auth/types';
import { extractRequestMetadata } from '../../common/http/request-meta';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { TreatmentPlansService } from './treatment-plans.service';

@Controller('v1')
export class TreatmentPlansController {
  constructor(private readonly treatmentPlansService: TreatmentPlansService) {}

  @Get('patients/:patientId/treatment-plans')
  @Permissions('treatment_plans:read')
  listPatientPlans(
    @CurrentUser() user: AuthContext,
    @Param('patientId', ParseUUIDPipe) patientId: string,
  ) {
    return this.treatmentPlansService.listPatientPlans(user.clinicId, patientId);
  }

  @Get('patients/:patientId/treatment-plans/suggestions')
  @Permissions('treatment_plans:read')
  getSuggestions(
    @CurrentUser() user: AuthContext,
    @Param('patientId', ParseUUIDPipe) patientId: string,
  ) {
    return this.treatmentPlansService.getSuggestionsFromChart(user.clinicId, patientId);
  }

  @Post('patients/:patientId/treatment-plans')
  @Permissions('treatment_plans:write')
  createPlan(
    @CurrentUser() user: AuthContext,
    @Param('patientId', ParseUUIDPipe) patientId: string,
    @Body(new ZodValidationPipe(createTreatmentPlanSchema)) body: CreateTreatmentPlanInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.treatmentPlansService.createPlan(
      user.clinicId,
      user.userId,
      patientId,
      body,
      extractRequestMetadata(req),
    );
  }

  @Get('treatment-plans/:id')
  @Permissions('treatment_plans:read')
  getPlan(@CurrentUser() user: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.treatmentPlansService.getPlan(user.clinicId, id);
  }

  @Patch('treatment-plans/:id')
  @Permissions('treatment_plans:write')
  updatePlan(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateTreatmentPlanSchema)) body: UpdateTreatmentPlanInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.treatmentPlansService.updatePlan(
      user.clinicId,
      user.userId,
      id,
      body,
      extractRequestMetadata(req),
    );
  }

  @Post('treatment-plans/:id/accept')
  @HttpCode(HttpStatus.OK)
  @Permissions('treatment_plans:write')
  acceptPlan(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(acceptTreatmentPlanSchema)) body: AcceptTreatmentPlanInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.treatmentPlansService.acceptPlan(
      user.clinicId,
      user.userId,
      id,
      body,
      extractRequestMetadata(req),
    );
  }

  @Patch('treatment-plans/:id/items/:itemId')
  @Permissions('treatment_plans:write')
  updateItemStatus(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body(new ZodValidationPipe(updateTreatmentPlanItemStatusSchema))
    body: UpdateTreatmentPlanItemStatusInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.treatmentPlansService.updateItemStatus(
      user.clinicId,
      user.userId,
      id,
      itemId,
      body.status,
      extractRequestMetadata(req),
    );
  }
}
