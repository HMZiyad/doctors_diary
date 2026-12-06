'use client';

import {
  INVOICE_STATUS_LABELS,
  type InstallmentStatus,
  type InvoiceStatus,
} from '@dental-crm/shared';
import { Badge } from '@dental-crm/ui';
import { AlertCircle, Ban, CheckCircle2, Clock, FileEdit, Receipt } from 'lucide-react';

export function InvoiceStatusBadge({
  status,
  isOverdue,
}: {
  status: InvoiceStatus;
  isOverdue?: boolean;
}) {
  if (isOverdue && (status === 'issued' || status === 'partially_paid')) {
    return (
      <Badge tone="danger" icon={<AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />}>
        Overdue
      </Badge>
    );
  }
  switch (status) {
    case 'paid':
      return (
        <Badge tone="success" icon={<CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}>
          {INVOICE_STATUS_LABELS[status]}
        </Badge>
      );
    case 'partially_paid':
      return (
        <Badge tone="warning" icon={<Clock className="h-3.5 w-3.5" aria-hidden="true" />}>
          Partial
        </Badge>
      );
    case 'issued':
      return (
        <Badge tone="info" icon={<Receipt className="h-3.5 w-3.5" aria-hidden="true" />}>
          Due
        </Badge>
      );
    case 'void':
      return (
        <Badge tone="neutral" icon={<Ban className="h-3.5 w-3.5" aria-hidden="true" />}>
          {INVOICE_STATUS_LABELS[status]}
        </Badge>
      );
    default:
      return (
        <Badge tone="neutral" icon={<FileEdit className="h-3.5 w-3.5" aria-hidden="true" />}>
          {INVOICE_STATUS_LABELS[status]}
        </Badge>
      );
  }
}

export function InstallmentStatusBadge({ status }: { status: InstallmentStatus }) {
  switch (status) {
    case 'paid':
      return (
        <Badge tone="success" icon={<CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}>
          Paid
        </Badge>
      );
    case 'partial':
      return (
        <Badge tone="warning" icon={<Clock className="h-3.5 w-3.5" aria-hidden="true" />}>
          Partial
        </Badge>
      );
    case 'overdue':
      return (
        <Badge tone="danger" icon={<AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />}>
          Overdue
        </Badge>
      );
    default:
      return (
        <Badge tone="neutral" icon={<Clock className="h-3.5 w-3.5" aria-hidden="true" />}>
          Pending
        </Badge>
      );
  }
}
