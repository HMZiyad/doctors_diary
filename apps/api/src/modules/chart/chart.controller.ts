import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import {
  chartQuerySchema,
  createChartEntrySchema,
  voidChartEntrySchema,
  type ChartQueryInput,
  type CreateChartEntryInput,
  type VoidChartEntryInput,
} from '@dental-crm/shared';
import type { Request } from 'express';
import { CurrentUser, Permissions } from '../../common/auth/decorators';
import type { AuthContext } from '../../common/auth/types';
import { extractRequestMetadata } from '../../common/http/request-meta';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ChartService } from './chart.service';

@Controller('v1/patients/:patientId')
export class ChartController {
  constructor(private readonly chartService: ChartService) {}

  @Get('chart')
  @Permissions('chart:read')
  getPatientChart(
    @CurrentUser() user: AuthContext,
    @Param('patientId', ParseUUIDPipe) patientId: string,
    @Query(new ZodValidationPipe(chartQuerySchema)) query: ChartQueryInput,
  ) {
    return this.chartService.getPatientChart(user.clinicId, patientId, query);
  }

  @Post('chart-entries')
  @Permissions('chart:write')
  createEntries(
    @CurrentUser() user: AuthContext,
    @Param('patientId', ParseUUIDPipe) patientId: string,
    @Body(new ZodValidationPipe(createChartEntrySchema)) body: CreateChartEntryInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.chartService.createEntries(
      user.clinicId,
      user.userId,
      patientId,
      body,
      extractRequestMetadata(req),
    );
  }

  @Post('chart-entries/:entryId/void')
  @Permissions('chart:write')
  voidEntry(
    @CurrentUser() user: AuthContext,
    @Param('patientId', ParseUUIDPipe) patientId: string,
    @Param('entryId', ParseUUIDPipe) entryId: string,
    @Body(new ZodValidationPipe(voidChartEntrySchema)) body: VoidChartEntryInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.chartService.voidEntry(
      user.clinicId,
      user.userId,
      patientId,
      entryId,
      body,
      extractRequestMetadata(req),
    );
  }
}
