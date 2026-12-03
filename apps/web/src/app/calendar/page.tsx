'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  APPOINTMENT_STATUS_LABELS,
  DEFAULT_CHAIRS,
  type AppointmentRecord,
  type AppointmentStatus,
  type PractitionerSummary,
  type ProcedureCatalogItem,
} from '@dental-crm/shared';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  NoPermissionState,
  ResponsiveSheet,
  SkeletonCard,
  useToast,
} from '@dental-crm/ui';
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit,
  ExternalLink,
  ListChecks,
  Lock,
  Plus,
  Stethoscope,
  UserCheck,
} from 'lucide-react';
import {
  AppointmentFormSheet,
  type AppointmentPrefill,
} from '@/components/calendar/appointment-form-sheet';
import { AppointmentStatusBadge } from '@/components/calendar/calendar-status';
import { ApiClientError, appointmentsApi, proceduresApi, usersApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';

type CalendarViewMode = 'day' | 'week' | 'queue';

const START_HOUR = 8;
const END_HOUR = 20;
const SLOT_MINUTES = 30;
const SLOT_HEIGHT_PX = 44;

function toDateInput(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function addDays(dateStr: string, delta: number): string {
  const d = new Date(`${dateStr}T12:00:00`);
  d.setDate(d.getDate() + delta);
  return toDateInput(d);
}

function getWeekDates(anchorDateStr: string): string[] {
  const anchor = new Date(`${anchorDateStr}T12:00:00`);
  const day = anchor.getDay();
  const diffToMon = (day + 6) % 7;
  const monday = new Date(anchor);
  monday.setDate(anchor.getDate() - diffToMon);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return toDateInput(d);
  });
}

function formatTimeShort(iso: string): string {
  return new Date(iso).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function formatFriendlyDay(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00`);
  return d.toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function slotTimeString(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function statusCardBorder(appt: AppointmentRecord): string {
  if (appt.appointmentType === 'blocked') {
    return 'border-l-4 border-l-slate-400 bg-[var(--color-surface-subtle)]';
  }
  switch (appt.status) {
    case 'arrived':
      return 'border-l-4 border-l-amber-500 bg-amber-50/70 dark:bg-amber-950/30';
    case 'in_treatment':
      return 'border-l-4 border-l-[var(--color-primary)] bg-[var(--color-primary-soft)]/70';
    case 'completed':
      return 'border-l-4 border-l-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/30';
    case 'cancelled':
    case 'no_show':
      return 'border-l-4 border-l-rose-500 bg-rose-50/50 dark:bg-rose-950/20 opacity-65';
    default:
      return 'border-l-4 border-l-sky-500 bg-[var(--color-surface-elevated)]';
  }
}

function CalendarWorkspace() {
  const searchParams = useSearchParams();
  const { clinic, can } = useAuth();
  const { toast } = useToast();

  const canRead = can('appointments:read');
  const canWrite = can('appointments:write');
  const canReadNotes = can('clinical_notes:read');

  const [selectedDate, setSelectedDate] = React.useState(() => toDateInput(new Date()));
  const [viewMode, setViewMode] = React.useState<CalendarViewMode>('day');
  const [dentistFilter, setDentistFilter] = React.useState('');
  const [chairFilter, setChairFilter] = React.useState('');

  const [appointments, setAppointments] = React.useState<AppointmentRecord[]>([]);
  const [practitioners, setPractitioners] = React.useState<PractitionerSummary[]>([]);
  const [procedures, setProcedures] = React.useState<ProcedureCatalogItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const [formOpen, setFormOpen] = React.useState(false);
  const [formPrefill, setFormPrefill] = React.useState<AppointmentPrefill | undefined>(undefined);
  const [selectedAppt, setSelectedAppt] = React.useState<AppointmentRecord | null>(null);
  const [draggingId, setDraggingId] = React.useState<string | null>(null);

  const chairs = React.useMemo(
    () =>
      clinic?.settings.chairs && clinic.settings.chairs.length > 0
        ? clinic.settings.chairs
        : DEFAULT_CHAIRS,
    [clinic],
  );

  const rangeBounds = React.useMemo(() => {
    if (viewMode === 'week') {
      const days = getWeekDates(selectedDate);
      const start = new Date(`${days[0]}T00:00:00`);
      const end = new Date(`${days[6]}T23:59:59.999`);
      return { from: start.toISOString(), to: end.toISOString() };
    }
    const start = new Date(`${selectedDate}T00:00:00`);
    const end = new Date(`${selectedDate}T23:59:59.999`);
    return { from: start.toISOString(), to: end.toISOString() };
  }, [selectedDate, viewMode]);

  const loadData = React.useCallback(
    async (silent = false) => {
      if (!canRead) return;
      if (!silent) setLoading(true);
      setErrorMsg(null);
      try {
        const [appts, staff, procs] = await Promise.all([
          appointmentsApi.list({
            from: rangeBounds.from,
            to: rangeBounds.to,
            dentistId: dentistFilter || undefined,
            chairId: chairFilter || undefined,
          }),
          usersApi.listPractitioners(),
          proceduresApi.list(),
        ]);
        setAppointments(appts);
        setPractitioners(staff);
        setProcedures(procs);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load calendar.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [canRead, rangeBounds.from, rangeBounds.to, dentistFilter, chairFilter],
  );

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  // Background polling every 15s for near-live day-of chair/queue updates
  React.useEffect(() => {
    if (!canRead) return;
    const timer = setInterval(() => {
      void loadData(true);
    }, 15_000);
    return () => clearInterval(timer);
  }, [canRead, loadData]);

  // Open Quick-Book sheet when launched via `/calendar?new=1`
  React.useEffect(() => {
    if (searchParams.get('new') === '1' && canWrite) {
      setFormPrefill({ date: selectedDate, time: '09:30' });
      setFormOpen(true);
    }
  }, [searchParams, canWrite, selectedDate]);

  const timeSlots = React.useMemo(() => {
    const slots: Array<{ hour: number; minute: number; label: string }> = [];
    for (let h = START_HOUR; h < END_HOUR; h++) {
      for (let m = 0; m < 60; m += SLOT_MINUTES) {
        slots.push({ hour: h, minute: m, label: slotTimeString(h, m) });
      }
    }
    return slots;
  }, []);

  const visibleChairs = React.useMemo(() => {
    if (chairFilter) {
      return chairs.filter((c) => c.id === chairFilter);
    }
    return [...chairs];
  }, [chairs, chairFilter]);

  if (!canRead) {
    return <NoPermissionState area="the clinic calendar" />;
  }

  const handleStatusChange = async (
    appt: AppointmentRecord,
    nextStatus: AppointmentStatus,
    cancelReason?: string,
  ) => {
    const previousStatus = appt.status;
    try {
      const updated = await appointmentsApi.transitionStatus(appt.id, {
        status: nextStatus,
        cancelReason,
      });
      setAppointments((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      setSelectedAppt((prev) => (prev?.id === updated.id ? updated : prev));

      toast({
        title: `${updated.patientName ?? updated.title ?? 'Appointment'} marked ${APPOINTMENT_STATUS_LABELS[nextStatus]}`,
        tone: 'success',
        undoLabel: 'Undo',
        onUndo: () => {
          void appointmentsApi
            .transitionStatus(updated.id, { status: previousStatus })
            .then((restored) => {
              setAppointments((prev) => prev.map((a) => (a.id === restored.id ? restored : a)));
              setSelectedAppt((prev) => (prev?.id === restored.id ? restored : prev));
              toast({ title: 'Status restored' });
            });
        },
      });
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Unable to update status',
        tone: 'danger',
      });
    }
  };

  const handleDropOnSlot = async (targetChairId: string, timeLabel: string) => {
    if (!draggingId || !canWrite) return;
    const appt = appointments.find((a) => a.id === draggingId);
    setDraggingId(null);
    if (!appt) return;

    const targetStart = new Date(`${selectedDate}T${timeLabel}:00`);
    if (Number.isNaN(targetStart.getTime())) return;

    const prevSnapshot = {
      startsAt: appt.startsAt,
      chairId: appt.chairId,
    };

    try {
      const updated = await appointmentsApi.update(appt.id, {
        chairId: targetChairId,
        startsAt: targetStart.toISOString(),
      });
      setAppointments((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      toast({
        title: `Moved to ${timeLabel}`,
        tone: 'success',
        undoLabel: 'Undo',
        onUndo: () => {
          void appointmentsApi
            .update(appt.id, {
              chairId: prevSnapshot.chairId,
              startsAt: prevSnapshot.startsAt,
              allowConflict: true,
            })
            .then((restored) => {
              setAppointments((prev) => prev.map((a) => (a.id === restored.id ? restored : a)));
              toast({ title: 'Reschedule undone' });
            });
        },
      });
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'CONFLICT') {
        toast({
          title: 'Slot conflicts with another booking',
          description: 'Open the appointment to override for an emergency double-book.',
          tone: 'danger',
        });
      } else {
        toast({
          title: err instanceof Error ? err.message : 'Unable to move appointment',
          tone: 'danger',
        });
      }
    }
  };

  const dayPatientAppts = appointments.filter((a) => a.appointmentType !== 'blocked');
  const queueWaiting = dayPatientAppts.filter((a) => a.status === 'arrived');
  const queueInChair = dayPatientAppts.filter((a) => a.status === 'in_treatment');
  const queueUpcoming = dayPatientAppts.filter(
    (a) => a.status === 'booked' || a.status === 'confirmed',
  );
  const queueDone = dayPatientAppts.filter(
    (a) => a.status === 'completed' || a.status === 'no_show' || a.status === 'cancelled',
  );

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-semibold text-[var(--color-text-primary)]">
            Calendar &amp; Chair Queue
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Multi-chair schedule, live patient check-in queue, and drag-or-tap rescheduling.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canWrite ? (
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  setFormPrefill({
                    date: selectedDate,
                    time: '13:00',
                    appointmentType: 'blocked',
                    chairId: visibleChairs[0]?.id,
                  });
                  setFormOpen(true);
                }}
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                Block Time
              </Button>
              <Button
                onClick={() => {
                  setFormPrefill({
                    date: selectedDate,
                    time: '09:30',
                    chairId: visibleChairs[0]?.id,
                  });
                  setFormOpen(true);
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                New Appointment
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {/* Filter & Navigation Bar */}
      <Card>
        <CardContent className="p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="icon"
              aria-label="Previous day or week"
              onClick={() => setSelectedDate((d) => addDays(d, viewMode === 'week' ? -7 : -1))}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setSelectedDate(toDateInput(new Date()))}
            >
              Today
            </Button>
            <Button
              variant="secondary"
              size="icon"
              aria-label="Next day or week"
              onClick={() => setSelectedDate((d) => addDays(d, viewMode === 'week' ? 7 : 1))}
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
            <input
              type="date"
              aria-label="Select calendar date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) setSelectedDate(e.target.value);
              }}
              className="min-h-[40px] rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 text-sm"
            />
            <span className="text-sm font-medium text-[var(--color-text-primary)] px-1 hidden sm:inline">
              {formatFriendlyDay(selectedDate)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by dentist"
              value={dentistFilter}
              onChange={(e) => setDentistFilter(e.target.value)}
              className="min-h-[40px] rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 text-sm"
            >
              <option value="">All dentists</option>
              {practitioners
                .filter((p) => p.role === 'dentist' || p.role === 'owner')
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>

            <select
              aria-label="Filter by chair"
              value={chairFilter}
              onChange={(e) => setChairFilter(e.target.value)}
              className="min-h-[40px] rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 text-sm"
            >
              <option value="">All chairs</option>
              {chairs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <div className="inline-flex rounded-[var(--radius-control)] border border-[var(--color-border)] p-0.5 bg-[var(--color-surface-subtle)]">
              {(
                [
                  { id: 'day', label: 'Day Chairs' },
                  { id: 'week', label: 'Week' },
                  { id: 'queue', label: `Queue (${queueWaiting.length + queueInChair.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setViewMode(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-[var(--radius-control)] transition-colors ${
                    viewMode === tab.id
                      ? 'bg-[var(--color-bg)] text-[var(--color-text-primary)] shadow-sm'
                      : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {errorMsg ? <AlertBanner tone="danger">{errorMsg}</AlertBanner> : null}

      {/* Day Summary KPI Strip */}
      {viewMode !== 'week' ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Card>
            <CardContent className="p-3.5">
              <p className="text-xs text-[var(--color-text-secondary)]">Patients Scheduled</p>
              <p className="text-2xl font-semibold tabular-nums mt-0.5">{dayPatientAppts.length}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <p className="text-xs text-[var(--color-text-secondary)]">Waiting Room (Arrived)</p>
              <p className="text-2xl font-semibold tabular-nums mt-0.5 text-amber-600 dark:text-amber-400">
                {queueWaiting.length}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <p className="text-xs text-[var(--color-text-secondary)]">In Chair Now</p>
              <p className="text-2xl font-semibold tabular-nums mt-0.5 text-[var(--color-primary)]">
                {queueInChair.length}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <p className="text-xs text-[var(--color-text-secondary)]">Completed</p>
              <p className="text-2xl font-semibold tabular-nums mt-0.5 text-emerald-600 dark:text-emerald-400">
                {dayPatientAppts.filter((a) => a.status === 'completed').length}
              </p>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {loading ? (
        <SkeletonCard />
      ) : viewMode === 'day' ? (
        /* Multi-Chair Day Grid */
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarIcon className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
              <span>Multi-Chair Day Schedule · {formatFriendlyDay(selectedDate)}</span>
            </CardTitle>
            <CardDescription>
              Tap an empty time slot to book, or drag/tap any block to reschedule or update check-in
              status.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <div
              className="min-w-[680px] border-t border-[var(--color-border)]"
              style={{
                display: 'grid',
                gridTemplateColumns: `76px repeat(${visibleChairs.length}, minmax(220px, 1fr))`,
              }}
            >
              {/* Column Headers */}
              <div className="p-2.5 text-xs font-medium text-[var(--color-text-secondary)] border-b border-r border-[var(--color-border)] bg-[var(--color-surface-subtle)]">
                Time
              </div>
              {visibleChairs.map((chair) => {
                const defaultDoc = practitioners.find((p) => p.id === chair.defaultDentistId);
                return (
                  <div
                    key={chair.id}
                    className="p-2.5 border-b border-r last:border-r-0 border-[var(--color-border)] bg-[var(--color-surface-subtle)]"
                  >
                    <div className="text-sm font-semibold text-[var(--color-text-primary)]">
                      {chair.name}
                    </div>
                    {defaultDoc ? (
                      <div className="text-xs text-[var(--color-text-secondary)]">
                        {defaultDoc.name}
                      </div>
                    ) : null}
                  </div>
                );
              })}

              {/* Time Label Column */}
              <div className="border-r border-[var(--color-border)]">
                {timeSlots.map((slot) => (
                  <div
                    key={slot.label}
                    style={{ height: `${SLOT_HEIGHT_PX}px` }}
                    className="px-2 pt-1 text-xs tabular-nums text-[var(--color-text-secondary)] border-b border-[var(--color-border)]/60"
                  >
                    {slot.minute === 0 ? slot.label : ''}
                  </div>
                ))}
              </div>

              {/* Chair Columns */}
              {visibleChairs.map((chair, chairIdx) => {
                const chairAppts = appointments.filter(
                  (a) => a.chairId === chair.id || (!a.chairId && chairIdx === 0),
                );
                const totalHeight = timeSlots.length * SLOT_HEIGHT_PX;

                return (
                  <div
                    key={chair.id}
                    className="relative border-r last:border-r-0 border-[var(--color-border)]"
                    style={{ height: `${totalHeight}px` }}
                  >
                    {/* Interactive Slot Targets */}
                    {timeSlots.map((slot) => (
                      <button
                        key={slot.label}
                        type="button"
                        aria-label={`Schedule ${chair.name} at ${slot.label}`}
                        onClick={() => {
                          if (!canWrite) return;
                          setFormPrefill({
                            date: selectedDate,
                            time: slot.label,
                            chairId: chair.id,
                            dentistId: chair.defaultDentistId,
                          });
                          setFormOpen(true);
                        }}
                        onDragOver={(e) => {
                          if (canWrite) e.preventDefault();
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          void handleDropOnSlot(chair.id, slot.label);
                        }}
                        style={{ height: `${SLOT_HEIGHT_PX}px` }}
                        className="block w-full text-left border-b border-[var(--color-border)]/50 hover:bg-[var(--color-primary-soft)]/30 transition-colors focus-visible:outline-2 focus-visible:outline-[var(--color-focus-ring)]"
                      />
                    ))}

                    {/* Positioned Appointment Blocks */}
                    {chairAppts.map((appt) => {
                      const s = new Date(appt.startsAt);
                      const minutesFromStart = (s.getHours() - START_HOUR) * 60 + s.getMinutes();
                      const topPx = Math.max(0, (minutesFromStart / SLOT_MINUTES) * SLOT_HEIGHT_PX);
                      const heightPx = Math.max(
                        38,
                        (appt.durationMin / SLOT_MINUTES) * SLOT_HEIGHT_PX - 2,
                      );

                      return (
                        <div
                          key={appt.id}
                          role="button"
                          tabIndex={0}
                          draggable={canWrite}
                          onDragStart={() => setDraggingId(appt.id)}
                          onDragEnd={() => setDraggingId(null)}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedAppt(appt);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedAppt(appt);
                            }
                          }}
                          style={{ top: `${topPx}px`, height: `${heightPx}px` }}
                          className={`absolute left-1.5 right-1.5 rounded-[var(--radius-control)] border border-[var(--color-border)] px-2.5 py-1.5 shadow-sm cursor-pointer overflow-hidden text-left hover:shadow-md transition-shadow ${statusCardBorder(
                            appt,
                          )}`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-xs font-semibold text-[var(--color-text-primary)] truncate">
                              {appt.appointmentType === 'blocked'
                                ? `Blocked: ${appt.title}`
                                : (appt.patientName ?? 'Patient')}
                            </span>
                            <span className="text-[11px] tabular-nums text-[var(--color-text-secondary)] shrink-0">
                              {formatTimeShort(appt.startsAt)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-1 mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                            <span className="truncate">
                              {appt.title ?? appt.procedureName ?? `${appt.durationMin} min`}
                            </span>
                            {appt.patientAllergies.length > 0 ? (
                              <span
                                className="text-[var(--color-danger)] font-medium inline-flex items-center gap-0.5 shrink-0"
                                title={`Allergies: ${appt.patientAllergies.join(', ')}`}
                              >
                                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                                Allergy
                              </span>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      ) : viewMode === 'week' ? (
        /* Week View */
        <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
          {getWeekDates(selectedDate).map((dayStr) => {
            const dayItems = appointments.filter(
              (a) => toDateInput(new Date(a.startsAt)) === dayStr,
            );
            const isToday = dayStr === toDateInput(new Date());
            return (
              <Card key={dayStr} className={isToday ? 'ring-2 ring-[var(--color-primary)]/40' : ''}>
                <CardHeader className="p-3 pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDate(dayStr);
                        setViewMode('day');
                      }}
                      className="text-left hover:underline"
                    >
                      <CardTitle className="text-sm">
                        {new Date(`${dayStr}T12:00:00`).toLocaleDateString(undefined, {
                          weekday: 'short',
                          day: 'numeric',
                        })}
                      </CardTitle>
                    </button>
                    <Badge tone="neutral">{dayItems.length}</Badge>
                  </div>
                </CardHeader>
                <CardContent className="p-3 pt-0 space-y-2">
                  {dayItems.length === 0 ? (
                    <p className="text-xs text-[var(--color-text-secondary)]">Open day</p>
                  ) : (
                    dayItems.map((appt) => (
                      <button
                        key={appt.id}
                        type="button"
                        onClick={() => setSelectedAppt(appt)}
                        className={`w-full text-left rounded-[var(--radius-control)] border border-[var(--color-border)] p-2 text-xs hover:shadow-sm ${statusCardBorder(
                          appt,
                        )}`}
                      >
                        <div className="font-semibold text-[var(--color-text-primary)] truncate">
                          {formatTimeShort(appt.startsAt)} ·{' '}
                          {appt.appointmentType === 'blocked'
                            ? appt.title
                            : (appt.patientName ?? 'Patient')}
                        </div>
                        <div className="text-[var(--color-text-secondary)] truncate mt-0.5">
                          {appt.title ?? appt.procedureName ?? `${appt.durationMin}m`}
                        </div>
                      </button>
                    ))
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        /* Live Day-of Queue & Check-In View */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {[
            {
              title: 'Waiting Room (Arrived)',
              icon: <UserCheck className="h-4 w-4 text-amber-600" aria-hidden="true" />,
              items: queueWaiting,
              emptyText: 'No patients waiting right now.',
            },
            {
              title: 'In Chair Now',
              icon: (
                <Stethoscope className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
              ),
              items: queueInChair,
              emptyText: 'No active chair sessions at this moment.',
            },
            {
              title: 'Upcoming Today',
              icon: <Clock className="h-4 w-4 text-sky-600" aria-hidden="true" />,
              items: queueUpcoming,
              emptyText: 'All remaining slots are open.',
            },
            {
              title: 'Completed & Closed',
              icon: <ListChecks className="h-4 w-4 text-emerald-600" aria-hidden="true" />,
              items: queueDone,
              emptyText: 'No completed or closed appointments yet today.',
            },
          ].map((section) => (
            <Card key={section.title}>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center justify-between text-base">
                  <span className="inline-flex items-center gap-2">
                    {section.icon}
                    <span>{section.title}</span>
                  </span>
                  <Badge tone="neutral">{section.items.length}</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {section.items.length === 0 ? (
                  <p className="text-sm text-[var(--color-text-secondary)]">{section.emptyText}</p>
                ) : (
                  section.items.map((appt) => (
                    <div
                      key={appt.id}
                      className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm text-[var(--color-text-primary)]">
                            {formatTimeShort(appt.startsAt)} · {appt.patientName}
                          </span>
                          <AppointmentStatusBadge status={appt.status} />
                          {appt.patientAllergies.length > 0 ? (
                            <Badge tone="danger">Allergy</Badge>
                          ) : null}
                        </div>
                        <p className="text-xs text-[var(--color-text-secondary)]">
                          {appt.title ?? appt.procedureName ?? 'Consultation'} ·{' '}
                          {chairs.find((c) => c.id === appt.chairId)?.name ?? 'No chair'} ·{' '}
                          {appt.dentistName ?? 'Unassigned'}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {canWrite && (appt.status === 'booked' || appt.status === 'confirmed') ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => void handleStatusChange(appt, 'arrived')}
                          >
                            Check in
                          </Button>
                        ) : null}
                        {canWrite && appt.status === 'arrived' ? (
                          <Button
                            size="sm"
                            onClick={() => void handleStatusChange(appt, 'in_treatment')}
                          >
                            Seat in chair
                          </Button>
                        ) : null}
                        {canWrite && appt.status === 'in_treatment' ? (
                          <Button
                            size="sm"
                            onClick={() => void handleStatusChange(appt, 'completed')}
                          >
                            Mark done
                          </Button>
                        ) : null}
                        <Button size="sm" variant="ghost" onClick={() => setSelectedAppt(appt)}>
                          Details
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {!loading && appointments.length === 0 ? (
        <EmptyState
          icon={<CalendarIcon className="h-6 w-6" aria-hidden="true" />}
          title="No appointments scheduled"
          description="Enjoy the quiet or book a patient into a chair above."
          action={
            canWrite ? (
              <Button
                onClick={() => {
                  setFormPrefill({ date: selectedDate, time: '09:30' });
                  setFormOpen(true);
                }}
              >
                + New appointment
              </Button>
            ) : undefined
          }
        />
      ) : null}

      {/* Booking / Reschedule Sheet */}
      <AppointmentFormSheet
        open={formOpen}
        onOpenChange={setFormOpen}
        prefill={formPrefill}
        chairs={chairs}
        practitioners={practitioners}
        procedures={procedures}
        onSaved={() => {
          void loadData();
        }}
      />

      {/* Appointment Detail & Day-of Transition Sheet */}
      <ResponsiveSheet
        open={Boolean(selectedAppt)}
        onOpenChange={(open) => {
          if (!open) setSelectedAppt(null);
        }}
        title={
          selectedAppt?.appointmentType === 'blocked'
            ? `Blocked: ${selectedAppt.title}`
            : (selectedAppt?.patientName ?? 'Appointment')
        }
        description={
          selectedAppt
            ? `${formatFriendlyDay(toDateInput(new Date(selectedAppt.startsAt)))} · ${formatTimeShort(
                selectedAppt.startsAt,
              )}–${formatTimeShort(selectedAppt.endsAt)} (${selectedAppt.durationMin} min)`
            : ''
        }
      >
        {selectedAppt ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <AppointmentStatusBadge status={selectedAppt.status} />
              {selectedAppt.chairId ? (
                <Badge tone="neutral">
                  {chairs.find((c) => c.id === selectedAppt.chairId)?.name ?? selectedAppt.chairId}
                </Badge>
              ) : null}
              {selectedAppt.dentistName ? (
                <Badge tone="neutral">{selectedAppt.dentistName}</Badge>
              ) : null}
            </div>

            {selectedAppt.patientAllergies.length > 0 ? (
              <AlertBanner tone="danger" title="Allergy Alert">
                Allergies: <strong>{selectedAppt.patientAllergies.join(', ')}</strong>
              </AlertBanner>
            ) : null}

            {selectedAppt.patientPhysicianConsultRequired ? (
              <AlertBanner tone="warning" title="Physician Consult Required">
                Confirm medical clearance before proceeding.
              </AlertBanner>
            ) : null}

            <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-3 text-sm space-y-1.5">
              <div>
                <span className="text-[var(--color-text-secondary)]">Reason / Procedure: </span>
                <span className="font-medium">
                  {selectedAppt.title ?? selectedAppt.procedureName ?? 'General visit'}
                </span>
              </div>
              {selectedAppt.patientChartNumber ? (
                <div>
                  <span className="text-[var(--color-text-secondary)]">Chart / Phone: </span>
                  <span>
                    {selectedAppt.patientChartNumber} · {selectedAppt.patientPhone}
                  </span>
                </div>
              ) : null}
              {selectedAppt.notes ? (
                <div>
                  <span className="text-[var(--color-text-secondary)]">Notes: </span>
                  <span>{selectedAppt.notes}</span>
                </div>
              ) : null}
            </div>

            {/* Day-of Status Controls */}
            {canWrite && selectedAppt.appointmentType !== 'blocked' ? (
              <div className="space-y-2">
                <p className="text-xs font-medium text-[var(--color-text-secondary)]">
                  Update Day-of Status
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {(
                    [
                      'confirmed',
                      'arrived',
                      'in_treatment',
                      'completed',
                      'no_show',
                      'cancelled',
                    ] as const
                  ).map((status) => (
                    <Button
                      key={status}
                      size="sm"
                      variant={selectedAppt.status === status ? 'primary' : 'secondary'}
                      onClick={() => void handleStatusChange(selectedAppt, status)}
                    >
                      {APPOINTMENT_STATUS_LABELS[status]}
                    </Button>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--color-border)]">
              <div className="flex flex-wrap items-center gap-2">
                {selectedAppt.patientId ? (
                  <Button variant="secondary" size="sm" asChild>
                    <Link
                      href={`/patients/${selectedAppt.patientId}${
                        canReadNotes ? `?tab=visits&appointmentId=${selectedAppt.id}` : ''
                      }`}
                    >
                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                      {canReadNotes ? 'Open Patient & Visits' : 'Open Patient Profile'}
                    </Link>
                  </Button>
                ) : null}
              </div>

              {canWrite ? (
                <Button
                  size="sm"
                  onClick={() => {
                    const target = selectedAppt;
                    setSelectedAppt(null);
                    setFormPrefill({ appointment: target });
                    setFormOpen(true);
                  }}
                >
                  <Edit className="h-4 w-4" aria-hidden="true" />
                  Reschedule / Edit
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </ResponsiveSheet>
    </div>
  );
}

export default function CalendarPage() {
  return (
    <React.Suspense fallback={<SkeletonCard />}>
      <CalendarWorkspace />
    </React.Suspense>
  );
}
