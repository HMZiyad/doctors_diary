'use client';

import * as React from 'react';
import {
  DEFAULT_CHAIRS,
  DEFAULT_WORKING_HOURS,
  WEEKDAYS,
  type ClinicChair,
  type ClinicProfile,
  type PractitionerSummary,
  type WorkingHours,
} from '@dental-crm/shared';
import {
  AlertBanner,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  useToast,
} from '@dental-crm/ui';
import { Plus, Trash2 } from 'lucide-react';
import { clinicApi, usersApi } from '@/lib/api';

const WEEKDAY_LABELS: Record<(typeof WEEKDAYS)[number], string> = {
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday',
  sun: 'Sunday',
};

export function ChairsHoursTab({
  clinic,
  onUpdated,
}: {
  clinic: ClinicProfile;
  onUpdated: (next: ClinicProfile) => void;
}) {
  const { toast } = useToast();
  const [saving, setSaving] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [practitioners, setPractitioners] = React.useState<PractitionerSummary[]>([]);

  const [chairs, setChairs] = React.useState<ClinicChair[]>(
    clinic.settings.chairs?.length ? clinic.settings.chairs : DEFAULT_CHAIRS,
  );
  const [workingHours, setWorkingHours] = React.useState<WorkingHours>(
    clinic.settings.workingHours ?? DEFAULT_WORKING_HOURS,
  );

  React.useEffect(() => {
    setChairs(clinic.settings.chairs?.length ? clinic.settings.chairs : DEFAULT_CHAIRS);
    setWorkingHours(clinic.settings.workingHours ?? DEFAULT_WORKING_HOURS);
  }, [clinic]);

  React.useEffect(() => {
    usersApi
      .listPractitioners()
      .then((list) =>
        setPractitioners(list.filter((p) => p.role === 'dentist' || p.role === 'owner')),
      )
      .catch(() => {
        // Non-blocking: chair names still editable without practitioner dropdown.
      });
  }, []);

  const addChair = () => {
    setChairs((prev) => [
      ...prev,
      { id: `chair-${Date.now().toString(36)}`, name: `Chair ${prev.length + 1}` },
    ]);
  };

  const removeChair = (idx: number) => {
    if (chairs.length <= 1) return;
    setChairs((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSaving(true);
    try {
      const updated = await clinicApi.updateClinic({
        settings: {
          ...clinic.settings,
          chairs: chairs.map((c) => ({
            id: c.id,
            name: c.name.trim() || 'Chair',
            ...(c.defaultDentistId ? { defaultDentistId: c.defaultDentistId } : {}),
          })),
          workingHours,
        },
      });
      onUpdated(updated);
      toast({ title: 'Chairs and working hours saved', tone: 'success' });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save schedule settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6" noValidate>
      {errorMsg ? <AlertBanner tone="danger">{errorMsg}</AlertBanner> : null}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle>Chairs &amp; Treatment Rooms</CardTitle>
            <CardDescription>
              Configure dental chairs and optionally assign a default dentist.
            </CardDescription>
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={addChair}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add chair
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {chairs.map((chair, idx) => (
            <div
              key={chair.id}
              className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 items-center rounded-[var(--radius-control)] border border-[var(--color-border)] p-3"
            >
              <Input
                aria-label={`Chair ${idx + 1} name`}
                value={chair.name}
                onChange={(e) =>
                  setChairs((prev) =>
                    prev.map((c, i) => (i === idx ? { ...c, name: e.target.value } : c)),
                  )
                }
              />
              <select
                aria-label={`Default dentist for ${chair.name}`}
                value={chair.defaultDentistId ?? ''}
                onChange={(e) =>
                  setChairs((prev) =>
                    prev.map((c, i) =>
                      i === idx ? { ...c, defaultDentistId: e.target.value || undefined } : c,
                    ),
                  )
                }
                className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text-primary)] border border-[var(--color-border)]"
              >
                <option value="">Any dentist</option>
                {practitioners.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.name}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={chairs.length <= 1}
                aria-label={`Remove ${chair.name}`}
                onClick={() => removeChair(idx)}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Weekly Working Hours</CardTitle>
          <CardDescription>
            Set clinic opening hours and closed days used by the appointment calendar.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {WEEKDAYS.map((day) => {
            const info = workingHours[day];
            return (
              <div
                key={day}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--color-border)] px-3.5 py-2.5"
              >
                <span className="text-sm font-medium w-24">{WEEKDAY_LABELS[day]}</span>
                <label className="inline-flex items-center gap-2 text-sm min-h-[44px]">
                  <input
                    type="checkbox"
                    checked={!info.closed}
                    onChange={(e) =>
                      setWorkingHours((prev) => ({
                        ...prev,
                        [day]: { ...prev[day], closed: !e.target.checked },
                      }))
                    }
                    className="h-4 w-4"
                  />
                  <span>{info.closed ? 'Closed' : 'Open'}</span>
                </label>
                {!info.closed ? (
                  <div className="flex items-center gap-2">
                    <Input
                      type="time"
                      aria-label={`${WEEKDAY_LABELS[day]} open time`}
                      value={info.open}
                      onChange={(e) =>
                        setWorkingHours((prev) => ({
                          ...prev,
                          [day]: { ...prev[day], open: e.target.value },
                        }))
                      }
                      className="w-36 sm:w-40"
                    />
                    <span className="text-xs text-[var(--color-text-secondary)]">to</span>
                    <Input
                      type="time"
                      aria-label={`${WEEKDAY_LABELS[day]} close time`}
                      value={info.close}
                      onChange={(e) =>
                        setWorkingHours((prev) => ({
                          ...prev,
                          [day]: { ...prev[day], close: e.target.value },
                        }))
                      }
                      className="w-36 sm:w-40"
                    />
                  </div>
                ) : (
                  <span className="text-xs text-[var(--color-text-secondary)]">Closed all day</span>
                )}
              </div>
            );
          })}

          <div className="flex justify-end pt-3">
            <Button type="submit" loading={saving}>
              Save chairs &amp; hours
            </Button>
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
