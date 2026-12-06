import { Controller, Get, Query, Req, Res } from '@nestjs/common';
import {
  reportExportQuerySchema,
  reportsFilterSchema,
  type ReportExportQueryInput,
  type ReportsFilterInput,
} from '@dental-crm/shared';
import type { Request, Response } from 'express';
import { CurrentUser, Permissions } from '../../common/auth/decorators';
import type { AuthContext } from '../../common/auth/types';
import { extractRequestMetadata } from '../../common/http/request-meta';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ReportsService } from './reports.service';

@Controller('v1/reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('dashboard')
  getDashboardSnapshot(@CurrentUser() user: AuthContext) {
    return this.reportsService.getDashboardSnapshot(user.clinicId, user.role);
  }

  @Get('notifications')
  getNotifications(@CurrentUser() user: AuthContext) {
    return this.reportsService.getNotifications(user.clinicId, user.role);
  }

  @Get('financial')
  @Permissions('reports:financial')
  getFinancialReport(
    @CurrentUser() user: AuthContext,
    @Query(new ZodValidationPipe(reportsFilterSchema))
    query: ReportsFilterInput,
  ) {
    return this.reportsService.getFinancialReport(user.clinicId, query);
  }

  @Get('clinical')
  @Permissions('reports:clinical')
  getClinicalReport(
    @CurrentUser() user: AuthContext,
    @Query(new ZodValidationPipe(reportsFilterSchema))
    query: ReportsFilterInput,
  ) {
    return this.reportsService.getClinicalReport(user.clinicId, query);
  }

  @Get('export')
  @Permissions('reports:export')
  async exportCsv(
    @CurrentUser() user: AuthContext,
    @Query(new ZodValidationPipe(reportExportQuerySchema))
    query: ReportExportQueryInput,
    @Req() req: Request & { id?: string },
    @Res() res: Response,
  ) {
    const { filename, csv } = await this.reportsService.exportCsv(
      user.clinicId,
      user.userId,
      query,
      extractRequestMetadata(req),
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(csv);
  }
}
