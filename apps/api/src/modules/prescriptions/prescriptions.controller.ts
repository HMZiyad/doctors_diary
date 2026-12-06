import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from '@nestjs/common';
import { createPrescriptionSchema, type CreatePrescriptionInput } from '@dental-crm/shared';
import type { Request } from 'express';
import { CurrentUser, Permissions } from '../../common/auth/decorators';
import type { AuthContext } from '../../common/auth/types';
import { extractRequestMetadata } from '../../common/http/request-meta';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { PrescriptionsService } from './prescriptions.service';

@Controller('v1')
export class PrescriptionsController {
  constructor(private readonly prescriptionsService: PrescriptionsService) {}

  @Get('prescriptions/templates')
  @Permissions('clinical_notes:read')
  getTemplates() {
    return this.prescriptionsService.getCatalogAndTemplates();
  }

  @Get('patients/:patientId/prescriptions')
  @Permissions('clinical_notes:read')
  listPatientPrescriptions(
    @CurrentUser() user: AuthContext,
    @Param('patientId', ParseUUIDPipe) patientId: string,
  ) {
    return this.prescriptionsService.listPatientPrescriptions(user.clinicId, patientId);
  }

  @Post('patients/:patientId/prescriptions')
  @Permissions('clinical_notes:write')
  createPrescription(
    @CurrentUser() user: AuthContext,
    @Param('patientId', ParseUUIDPipe) patientId: string,
    @Body(new ZodValidationPipe(createPrescriptionSchema)) body: CreatePrescriptionInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.prescriptionsService.createPrescription(
      user.clinicId,
      user.userId,
      patientId,
      body,
      extractRequestMetadata(req),
    );
  }

  @Delete('prescriptions/:id')
  @Permissions('clinical_notes:write')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deletePrescription(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request & { id?: string },
  ): Promise<void> {
    await this.prescriptionsService.deletePrescription(
      user.clinicId,
      user.userId,
      id,
      extractRequestMetadata(req),
    );
  }
}
