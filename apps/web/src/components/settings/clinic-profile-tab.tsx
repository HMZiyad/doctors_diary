'use client';

import * as React from 'react';
import {
  DATE_FORMATS,
  TOOTH_NUMBERING_SYSTEMS,
  formatToothCode,
  type ClinicProfile,
  type DateFormatOption,
  type ToothNumberingSystem,
} from '@dental-crm/shared';
import {
  AlertBanner,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FormField,
  Input,
  useToast,
} from '@dental-crm/ui';
import { clinicApi } from '@/lib/api';

const COMMON_CURRENCIES = ['BDT', 'USD', 'EUR', 'GBP', 'AED', 'INR', 'CAD', 'AUD'];
const COMMON_TIMEZONES = [
  'UTC',
  'Asia/Dhaka',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Europe/London',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
];

export function ClinicProfileTab({
  clinic,
  onUpdated,
}: {
  clinic: ClinicProfile;
  onUpdated: (next: ClinicProfile) => void;
}) {
  const { toast } = useToast();
  const [saving, setSaving] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const [name, setName] = React.useState(clinic.name);
  const [phone, setPhone] = React.useState(clinic.phone ?? '');
  const [email, setEmail] = React.useState(clinic.email ?? '');
  const [address, setAddress] = React.useState(clinic.address ?? '');
  const [licenseNumber, setLicenseNumber] = React.useState(clinic.licenseNumber ?? '');
  const [toothNumberingSystem, setToothNumberingSystem] = React.useState<ToothNumberingSystem>(
    clinic.toothNumberingSystem,
  );
  const [currency, setCurrency] = React.useState(clinic.currency);
  const [timezone, setTimezone] = React.useState(clinic.timezone);
  const [dateFormat, setDateFormat] = React.useState<DateFormatOption>(
    clinic.settings.dateFormat ?? 'DD/MM/YYYY',
  );

  React.useEffect(() => {
    setName(clinic.name);
    setPhone(clinic.phone ?? '');
    setEmail(clinic.email ?? '');
    setAddress(clinic.address ?? '');
    setLicenseNumber(clinic.licenseNumber ?? '');
    setToothNumberingSystem(clinic.toothNumberingSystem);
    setCurrency(clinic.currency);
    setTimezone(clinic.timezone);
    setDateFormat(clinic.settings.dateFormat ?? 'DD/MM/YYYY');
  }, [clinic]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSaving(true);
    try {
      const updated = await clinicApi.updateClinic({
        name: name.trim(),
        phone: phone.trim() || null,
        email: email.trim() || null,
        address: address.trim() || null,
        licenseNumber: licenseNumber.trim() || null,
        toothNumberingSystem,
        currency,
        timezone,
        settings: {
          ...clinic.settings,
          dateFormat,
        },
      });
      onUpdated(updated);
      toast({ title: 'Clinic settings saved', tone: 'success' });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save clinic profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Clinic Profile &amp; Clinical Preferences</CardTitle>
        <CardDescription>
          Practice contact details, dental charting notation, and regional formatting.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSave} className="space-y-6" noValidate>
          {errorMsg ? <AlertBanner tone="danger">{errorMsg}</AlertBanner> : null}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField id="clinic-name" label="Clinic name" required>
              <Input value={name} onChange={(e) => setName(e.target.value)} required />
            </FormField>

            <FormField id="clinic-license" label="Registration / license number">
              <Input
                value={licenseNumber}
                onChange={(e) => setLicenseNumber(e.target.value)}
                placeholder="DC-2026-0042"
              />
            </FormField>

            <FormField id="clinic-phone" label="Phone number">
              <Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </FormField>

            <FormField id="clinic-email" label="Public contact email">
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </FormField>

            <FormField id="clinic-address" label="Street address" className="md:col-span-2">
              <Input value={address} onChange={(e) => setAddress(e.target.value)} />
            </FormField>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium text-[var(--color-text-primary)]">
              Tooth numbering system
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {TOOTH_NUMBERING_SYSTEMS.map((sys) => {
                const selected = toothNumberingSystem === sys;
                return (
                  <button
                    key={sys}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setToothNumberingSystem(sys)}
                    className={`min-h-[68px] p-3 rounded-[var(--radius-control)] border text-left transition-colors ${
                      selected
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]'
                        : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-subtle)]'
                    }`}
                  >
                    <div className="font-semibold text-sm text-[var(--color-text-primary)]">
                      {sys}
                    </div>
                    <div className="text-xs text-[var(--color-text-secondary)] mt-1">
                      Molar 16 → {formatToothCode('16', sys)} · Incisor 21 →{' '}
                      {formatToothCode('21', sys)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField id="clinic-currency" label="Currency">
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-base rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text-primary)] border border-[var(--color-border)]"
              >
                {COMMON_CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField id="clinic-timezone" label="Timezone">
              <select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-base rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text-primary)] border border-[var(--color-border)]"
              >
                {COMMON_TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField id="clinic-date-format" label="Date format">
              <select
                value={dateFormat}
                onChange={(e) => setDateFormat(e.target.value as DateFormatOption)}
                className="w-full min-h-[44px] px-3.5 py-2 text-base rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text-primary)] border border-[var(--color-border)]"
              >
                {DATE_FORMATS.map((fmt) => (
                  <option key={fmt} value={fmt}>
                    {fmt}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <div className="flex justify-end">
            <Button type="submit" loading={saving}>
              Save clinic profile
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
