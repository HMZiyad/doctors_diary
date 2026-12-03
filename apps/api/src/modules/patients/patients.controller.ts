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
  Put,
  Query,
  Req,
} from '@nestjs/common';
import {
  createConsentSchema,
  createPatientSchema,
  duplicateCheckQuerySchema,
  patientQuerySchema,
  updatePatientSchema,
  upsertMedicalHistorySchema,
  type CreateConsentInput,
  type CreatePatientInput,
  type DuplicateCheckQuery,
  type PatientQueryInput,
  type UpdatePatientInput,
  type UpsertMedicalHistoryInput,
} from '@dental-crm/shared';
import type { Request } from 'express';
import { CurrentUser, Permissions } from '../../common/auth/decorators';
import type { AuthContext } from '../../common/auth/types';
import { extractRequestMetadata } from '../../common/http/request-meta';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { PatientsService } from './patients.service';

@Controller('v1/patients')
export class PatientsController {
  constructor(private readonly patientsService: PatientsService) {}

  @Get()
  @Permissions('patients:read')
  listPatients(
    @CurrentUser() user: AuthContext,
    @Query(new ZodValidationPipe(patientQuerySchema)) query: PatientQueryInput,
  ) {
    return this.patientsService.listPatients(user.clinicId, query);
  }

  @Get('check-duplicates')
  @Permissions('patients:read')
  checkDuplicates(
    @CurrentUser() user: AuthContext,
    @Query(new ZodValidationPipe(duplicateCheckQuerySchema)) query: DuplicateCheckQuery,
  ) {
    return this.patientsService.checkDuplicates(user.clinicId, query);
  }

  @Post()
  @Permissions('patients:write')
  createPatient(
    @CurrentUser() user: AuthContext,
    @Body(new ZodValidationPipe(createPatientSchema)) body: CreatePatientInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.patientsService.createPatient(
      user.clinicId,
      user.userId,
      body,
      extractRequestMetadata(req),
    );
  }

  @Get(':id')
  @Permissions('patients:read')
  getPatient(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request & { id?: string },
  ) {
    return this.patientsService.getPatient(
      user.clinicId,
      user.userId,
      id,
      extractRequestMetadata(req),
    );
  }

  @Patch(':id')
  @Permissions('patients:write')
  updatePatient(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updatePatientSchema)) body: UpdatePatientInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.patientsService.updatePatient(
      user.clinicId,
      user.userId,
      id,
      body,
      extractRequestMetadata(req),
    );
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @Permissions('patients:archive')
  archivePatient(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request & { id?: string },
  ) {
    return this.patientsService.archivePatient(
      user.clinicId,
      user.userId,
      id,
      extractRequestMetadata(req),
    );
  }

  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  @Permissions('patients:archive')
  restorePatient(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request & { id?: string },
  ) {
    return this.patientsService.restorePatient(
      user.clinicId,
      user.userId,
      id,
      extractRequestMetadata(req),
    );
  }

  @Get(':id/medical-history')
  @Permissions('patients:read')
  getMedicalHistory(@CurrentUser() user: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.patientsService.getMedicalHistory(user.clinicId, id);
  }

  @Put(':id/medical-history')
  @Permissions('patients:write')
  upsertMedicalHistory(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(upsertMedicalHistorySchema)) body: UpsertMedicalHistoryInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.patientsService.upsertMedicalHistory(
      user.clinicId,
      user.userId,
      id,
      body,
      extractRequestMetadata(req),
    );
  }

  @Get(':id/medical-history/revisions')
  @Permissions('patients:read')
  listMedicalHistoryRevisions(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.patientsService.listMedicalHistoryRevisions(user.clinicId, id);
  }

  @Get(':id/consents')
  @Permissions('patients:read')
  listConsents(@CurrentUser() user: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.patientsService.listConsents(user.clinicId, id);
  }

  @Post(':id/consents')
  @Permissions('patients:write')
  createConsent(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(createConsentSchema)) body: CreateConsentInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.patientsService.createConsent(
      user.clinicId,
      user.userId,
      id,
      body,
      extractRequestMetadata(req),
    );
  }

  @Get(':id/export')
  @Permissions('patients:read')
  exportPatient(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request & { id?: string },
  ) {
    return this.patientsService.exportPatientData(
      user.clinicId,
      user.userId,
      id,
      extractRequestMetadata(req),
    );
  }
}
