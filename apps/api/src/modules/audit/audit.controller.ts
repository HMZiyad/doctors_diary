import { Controller, Get, Query } from '@nestjs/common';
import { auditLogQuerySchema, type AuditLogQueryInput } from '@dental-crm/shared';
import { CurrentUser, Permissions } from '../../common/auth/decorators';
import type { AuthContext } from '../../common/auth/types';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { AuditService } from './audit.service';

@Controller('v1/audit-logs')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @Permissions('audit:read')
  list(
    @CurrentUser() user: AuthContext,
    @Query(new ZodValidationPipe(auditLogQuerySchema)) query: AuditLogQueryInput,
  ) {
    return this.auditService.list(user.clinicId, query);
  }
}
