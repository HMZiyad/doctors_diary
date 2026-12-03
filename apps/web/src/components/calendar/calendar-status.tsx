'use client';

import { APPOINTMENT_STATUS_LABELS, type AppointmentStatus } from '@dental-crm/shared';
import { Badge } from '@dental-crm/ui';
import { Ban, CalendarClock, Check, CheckCheck, CircleDot, UserCheck, XCircle } from 'lucide-react';

export function appointmentStatusTone(
  status: AppointmentStatus,
): 'neutral' | 'info' | 'success' | 'warning' | 'danger' {
  switch (status) {
    case 'confirmed':
      return 'info';
    case 'arrived':
      return 'warning';
    case 'in_treatment':
      return 'info';
    case 'completed':
      return 'success';
    case 'no_show':
    case 'cancelled':
      return 'danger';
    default:
      return 'neutral';
  }
}

export function appointmentStatusIcon(status: AppointmentStatus) {
  switch (status) {
    case 'confirmed':
      return <Check className="h-3.5 w-3.5" aria-hidden="true" />;
    case 'arrived':
      return <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />;
    case 'in_treatment':
      return <CircleDot className="h-3.5 w-3.5" aria-hidden="true" />;
    case 'completed':
      return <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />;
    case 'no_show':
      return <XCircle className="h-3.5 w-3.5" aria-hidden="true" />;
    case 'cancelled':
      return <Ban className="h-3.5 w-3.5" aria-hidden="true" />;
    default:
      return <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />;
  }
}

export function AppointmentStatusBadge({ status }: { status: AppointmentStatus }) {
  return (
    <Badge tone={appointmentStatusTone(status)} icon={appointmentStatusIcon(status)}>
      {APPOINTMENT_STATUS_LABELS[status]}
    </Badge>
  );
}
