import { Body, Controller, Get, Patch, Req } from '@nestjs/common';
import { updateClinicSchema, type UpdateClinicInput } from '@dental-crm/shared';
import type { Request } from 'express';
import { CurrentUser, Permissions } from '../../common/auth/decorators';
import type { AuthContext } from '../../common/auth/types';
import { extractRequestMetadata } from '../../common/http/request-meta';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ClinicsService } from './clinics.service';

@Controller('v1/clinic')
export class ClinicsController {
  constructor(private readonly clinicsService: ClinicsService) {}

  @Get()
  getClinic(@CurrentUser() user: AuthContext) {
    return this.clinicsService.getClinic(user.clinicId);
  }

  @Patch()
  @Permissions('clinic:manage')
  updateClinic(
    @CurrentUser() user: AuthContext,
    @Body(new ZodValidationPipe(updateClinicSchema)) body: UpdateClinicInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.clinicsService.updateClinic(
      user.clinicId,
      user.userId,
      body,
      extractRequestMetadata(req),
    );
  }
}
