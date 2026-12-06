import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import {
  closeCashRegisterSchema,
  createInstallmentPlanSchema,
  createInvoiceSchema,
  invoiceQuerySchema,
  recordPaymentSchema,
  reversePaymentSchema,
  updateInvoiceSchema,
  voidInvoiceSchema,
  type CloseCashRegisterInput,
  type CreateInstallmentPlanInput,
  type CreateInvoiceInput,
  type InvoiceQueryInput,
  type RecordPaymentInput,
  type ReversePaymentInput,
  type UpdateInvoiceInput,
  type VoidInvoiceInput,
} from '@dental-crm/shared';
import type { Request } from 'express';
import { CurrentUser, Permissions } from '../../common/auth/decorators';
import type { AuthContext } from '../../common/auth/types';
import { extractRequestMetadata } from '../../common/http/request-meta';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { BillingService } from './billing.service';

@Controller('v1')
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Get('billing/summary')
  @Permissions('billing:read')
  getSummary(@CurrentUser() user: AuthContext) {
    return this.billingService.getSummary(user.clinicId);
  }

  @Get('billing/cash-closing')
  @Permissions('billing:read')
  getDailyCashSummary(@CurrentUser() user: AuthContext, @Query('date') date?: string) {
    return this.billingService.getDailyCashSummary(user.clinicId, date);
  }

  @Post('billing/cash-closing')
  @Permissions('billing:write')
  closeDailyCashRegister(
    @CurrentUser() user: AuthContext,
    @Body(new ZodValidationPipe(closeCashRegisterSchema)) body: CloseCashRegisterInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.billingService.closeDailyCashRegister(
      user.clinicId,
      user.userId,
      body,
      extractRequestMetadata(req),
    );
  }

  @Get('invoices')
  @Permissions('billing:read')
  listInvoices(
    @CurrentUser() user: AuthContext,
    @Query(new ZodValidationPipe(invoiceQuerySchema)) query: InvoiceQueryInput,
  ) {
    return this.billingService.listInvoices(user.clinicId, query);
  }

  @Get('patients/:patientId/invoices')
  @Permissions('billing:read')
  listPatientInvoices(
    @CurrentUser() user: AuthContext,
    @Param('patientId', ParseUUIDPipe) patientId: string,
  ) {
    return this.billingService.listPatientInvoices(user.clinicId, patientId);
  }

  @Post('invoices')
  @Permissions('billing:write')
  createInvoice(
    @CurrentUser() user: AuthContext,
    @Body(new ZodValidationPipe(createInvoiceSchema)) body: CreateInvoiceInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.billingService.createInvoice(
      user.clinicId,
      user.userId,
      user.role,
      body,
      extractRequestMetadata(req),
    );
  }

  @Get('invoices/:id')
  @Permissions('billing:read')
  getInvoice(@CurrentUser() user: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.billingService.getInvoice(user.clinicId, id);
  }

  @Patch('invoices/:id')
  @Permissions('billing:write')
  updateDraftInvoice(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateInvoiceSchema)) body: UpdateInvoiceInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.billingService.updateDraftInvoice(
      user.clinicId,
      user.userId,
      user.role,
      id,
      body,
      extractRequestMetadata(req),
    );
  }

  @Post('invoices/:id/issue')
  @Permissions('billing:write')
  issueInvoice(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request & { id?: string },
  ) {
    return this.billingService.issueInvoice(
      user.clinicId,
      user.userId,
      id,
      extractRequestMetadata(req),
    );
  }

  @Post('invoices/:id/void')
  @Permissions('billing:void')
  voidInvoice(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(voidInvoiceSchema)) body: VoidInvoiceInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.billingService.voidInvoice(
      user.clinicId,
      user.userId,
      id,
      body,
      extractRequestMetadata(req),
    );
  }

  @Post('invoices/:id/payments')
  @Permissions('billing:write')
  recordPayment(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('idempotency-key') headerKey: string | undefined,
    @Body() rawBody: Record<string, unknown>,
    @Req() req: Request & { id?: string },
  ) {
    const merged: Record<string, unknown> = {
      ...rawBody,
      ...(headerKey && !rawBody['idempotencyKey'] ? { idempotencyKey: headerKey } : {}),
    };
    const parsed = new ZodValidationPipe(recordPaymentSchema).transform(
      merged,
    ) as RecordPaymentInput;
    return this.billingService.recordPayment(
      user.clinicId,
      user.userId,
      id,
      parsed,
      extractRequestMetadata(req),
    );
  }

  @Post('payments/:paymentId/reverse')
  @Permissions('billing:void')
  reversePayment(
    @CurrentUser() user: AuthContext,
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @Headers('idempotency-key') headerKey: string | undefined,
    @Body() rawBody: Record<string, unknown>,
    @Req() req: Request & { id?: string },
  ) {
    const merged: Record<string, unknown> = {
      ...rawBody,
      ...(headerKey && !rawBody['idempotencyKey'] ? { idempotencyKey: headerKey } : {}),
    };
    const parsed = new ZodValidationPipe(reversePaymentSchema).transform(
      merged,
    ) as ReversePaymentInput;
    return this.billingService.reversePayment(
      user.clinicId,
      user.userId,
      paymentId,
      parsed,
      extractRequestMetadata(req),
    );
  }

  @Post('invoices/:id/installments')
  @Permissions('billing:write')
  createInstallmentPlan(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(createInstallmentPlanSchema)) body: CreateInstallmentPlanInput,
    @Req() req: Request & { id?: string },
  ) {
    return this.billingService.createInstallmentPlan(
      user.clinicId,
      user.userId,
      id,
      body,
      extractRequestMetadata(req),
    );
  }
}
