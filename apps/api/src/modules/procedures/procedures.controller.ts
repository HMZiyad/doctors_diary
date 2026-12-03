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
  createProcedureSchema,
  procedureQuerySchema,
  updateProcedureSchema,
  type CreateProcedureInput,
  type ProcedureQueryInput,
  type UpdateProcedureInput,
} from '@dental-crm/shared';
import type { Request } from 'express';
import { CurrentUser, Permissions } from '../../common/auth/decorators';
import type { AuthContext } from '../../common/auth/types';
import { extractRequestMetadata } from '../../common/http/request-meta';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ProceduresService } from './procedures.service';

@Controller('v1/procedures')
export class ProceduresController {
  constructor(private readonly proceduresService: ProceduresService) {}

  @Get()
  list(
    @CurrentUser() user: AuthContext,
    @Query(new ZodValidationPipe(procedureQuerySchema)) query: ProcedureQueryInput,
  ) {
    return this.proceduresService.list(user.clinicId, query);
  }

  @Post()
  @Permissions('procedures:manage')
  create(
    @CurrentUser() user: AuthContext,
    @Body(new ZodValidationPipe(createProcedureSchema)) body: CreateProcedureInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.proceduresService.create(
      user.clinicId,
      user.userId,
      body,
      extractRequestMetadata(req),
    );
  }

  @Patch(':id')
  @Permissions('procedures:manage')
  update(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateProcedureSchema)) body: UpdateProcedureInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.proceduresService.update(
      user.clinicId,
      user.userId,
      id,
      body,
      extractRequestMetadata(req),
    );
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Permissions('procedures:manage')
  async archive(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request & { id?: string },
  ): Promise<void> {
    await this.proceduresService.archive(
      user.clinicId,
      user.userId,
      id,
      extractRequestMetadata(req),
    );
  }
}
