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
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ERROR_CODES,
  MAX_FILE_UPLOAD_BYTES,
  createEquipmentSchema,
  createExpenseSchema,
  createInventoryItemSchema,
  createLabCaseSchema,
  createMaintenanceLogSchema,
  expenseQuerySchema,
  recordStockMovementSchema,
  updateEquipmentSchema,
  updateInventoryItemSchema,
  updateLabCaseSchema,
  type CreateEquipmentInput,
  type CreateExpenseInput,
  type CreateInventoryItemInput,
  type CreateLabCaseInput,
  type CreateMaintenanceLogInput,
  type ExpenseQueryInput,
  type RecordStockMovementInput,
  type UpdateEquipmentInput,
  type UpdateInventoryItemInput,
  type UpdateLabCaseInput,
} from '@dental-crm/shared';
import type { Request, Response } from 'express';
import { CurrentUser, Permissions } from '../../common/auth/decorators';
import type { AuthContext } from '../../common/auth/types';
import { AppException } from '../../common/filters/http-exception.filter';
import { extractRequestMetadata } from '../../common/http/request-meta';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { FilesService } from '../files/files.service';
import { OperationsService } from './operations.service';

interface MultipartFilePayload {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

@Controller('v1')
export class OperationsController {
  constructor(
    private readonly operationsService: OperationsService,
    private readonly filesService: FilesService,
  ) {}

  @Get('operations/alerts')
  @Permissions('inventory:read')
  getAlerts(@CurrentUser() user: AuthContext) {
    return this.operationsService.getAlertsSummary(user.clinicId);
  }

  // ---- Expenses ----

  @Get('expenses/summary')
  @Permissions('expenses:read')
  getExpenseSummary(@CurrentUser() user: AuthContext) {
    return this.operationsService.getExpenseSummary(user.clinicId);
  }

  @Get('expenses')
  @Permissions('expenses:read')
  listExpenses(
    @CurrentUser() user: AuthContext,
    @Query(new ZodValidationPipe(expenseQuerySchema)) query: ExpenseQueryInput,
  ) {
    return this.operationsService.listExpenses(user.clinicId, query);
  }

  @Post('expenses')
  @Permissions('expenses:write')
  createExpense(
    @CurrentUser() user: AuthContext,
    @Body(new ZodValidationPipe(createExpenseSchema)) body: CreateExpenseInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.operationsService.createExpense(
      user.clinicId,
      user.userId,
      body,
      extractRequestMetadata(req),
    );
  }

  @Delete('expenses/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Permissions('expenses:write')
  async deleteExpense(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request & { id?: string },
  ): Promise<void> {
    await this.operationsService.deleteExpense(
      user.clinicId,
      user.userId,
      id,
      extractRequestMetadata(req),
    );
  }

  @Post('expenses/receipt')
  @Permissions('expenses:write')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_FILE_UPLOAD_BYTES },
    }),
  )
  uploadExpenseReceipt(
    @CurrentUser() user: AuthContext,
    @UploadedFile() file: MultipartFilePayload | undefined,
    @Req() req: Request & { id?: string },
  ) {
    if (!file || !file.buffer) {
      throw new AppException(
        ERROR_CODES.VALIDATION_ERROR,
        'Please attach a receipt image or PDF.',
        HttpStatus.BAD_REQUEST,
      );
    }

    return this.filesService.uploadClinicDocument({
      clinicId: user.clinicId,
      actorUserId: user.userId,
      filename: file.originalname,
      mime: file.mimetype,
      buffer: file.buffer,
      notes: 'Expense receipt',
      meta: extractRequestMetadata(req),
    });
  }

  @Get('expenses/receipts/:fileId/content')
  @Permissions('expenses:read')
  async downloadExpenseReceipt(
    @CurrentUser() user: AuthContext,
    @Param('fileId', ParseUUIDPipe) fileId: string,
    @Req() req: Request & { id?: string },
    @Res() res: Response,
  ): Promise<void> {
    const file = await this.filesService.getFileContent(
      user.clinicId,
      user.userId,
      fileId,
      extractRequestMetadata(req),
    );
    res.setHeader('Content-Type', file.mime);
    res.setHeader('Content-Disposition', `inline; filename="${file.filename}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    file.object.stream.pipe(res);
  }

  // ---- Equipment ----

  @Get('equipment')
  @Permissions('inventory:read')
  listEquipment(@CurrentUser() user: AuthContext) {
    return this.operationsService.listEquipment(user.clinicId);
  }

  @Post('equipment')
  @Permissions('inventory:write')
  createEquipment(
    @CurrentUser() user: AuthContext,
    @Body(new ZodValidationPipe(createEquipmentSchema)) body: CreateEquipmentInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.operationsService.createEquipment(
      user.clinicId,
      user.userId,
      body,
      extractRequestMetadata(req),
    );
  }

  @Patch('equipment/:id')
  @Permissions('inventory:write')
  updateEquipment(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateEquipmentSchema)) body: UpdateEquipmentInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.operationsService.updateEquipment(
      user.clinicId,
      user.userId,
      id,
      body,
      extractRequestMetadata(req),
    );
  }

  @Get('equipment/:id/logs')
  @Permissions('inventory:read')
  listMaintenanceLogs(@CurrentUser() user: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.operationsService.listMaintenanceLogs(user.clinicId, id);
  }

  @Post('equipment/:id/maintenance')
  @Permissions('inventory:write')
  recordMaintenance(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(createMaintenanceLogSchema)) body: CreateMaintenanceLogInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.operationsService.recordMaintenance(
      user.clinicId,
      user.userId,
      id,
      body,
      extractRequestMetadata(req),
    );
  }

  // ---- Inventory ----

  @Get('inventory')
  @Permissions('inventory:read')
  listInventory(@CurrentUser() user: AuthContext) {
    return this.operationsService.listInventory(user.clinicId);
  }

  @Post('inventory')
  @Permissions('inventory:write')
  createInventoryItem(
    @CurrentUser() user: AuthContext,
    @Body(new ZodValidationPipe(createInventoryItemSchema)) body: CreateInventoryItemInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.operationsService.createInventoryItem(
      user.clinicId,
      user.userId,
      body,
      extractRequestMetadata(req),
    );
  }

  @Patch('inventory/:id')
  @Permissions('inventory:write')
  updateInventoryItem(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateInventoryItemSchema)) body: UpdateInventoryItemInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.operationsService.updateInventoryItem(
      user.clinicId,
      user.userId,
      id,
      body,
      extractRequestMetadata(req),
    );
  }

  @Get('inventory/:id/movements')
  @Permissions('inventory:read')
  listStockMovements(@CurrentUser() user: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.operationsService.listStockMovements(user.clinicId, id);
  }

  @Post('inventory/:id/movements')
  @Permissions('inventory:write')
  recordStockMovement(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(recordStockMovementSchema)) body: RecordStockMovementInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.operationsService.recordStockMovement(
      user.clinicId,
      user.userId,
      id,
      body,
      extractRequestMetadata(req),
    );
  }

  // ---- Dental Lab Cases ----

  @Get('lab-cases')
  @Permissions('inventory:read')
  listLabCases(@CurrentUser() user: AuthContext) {
    return this.operationsService.listLabCases(user.clinicId);
  }

  @Post('lab-cases')
  @Permissions('inventory:write')
  createLabCase(
    @CurrentUser() user: AuthContext,
    @Body(new ZodValidationPipe(createLabCaseSchema)) body: CreateLabCaseInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.operationsService.createLabCase(
      user.clinicId,
      user.userId,
      body,
      extractRequestMetadata(req),
    );
  }

  @Patch('lab-cases/:id')
  @Permissions('inventory:write')
  updateLabCase(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateLabCaseSchema)) body: UpdateLabCaseInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.operationsService.updateLabCase(
      user.clinicId,
      user.userId,
      id,
      body,
      extractRequestMetadata(req),
    );
  }
}
