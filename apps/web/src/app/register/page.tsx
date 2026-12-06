'use client';

import * as React from 'react';
import {
  DEFAULT_CHAIRS,
  DEFAULT_WORKING_HOURS,
  TOOTH_NUMBERING_SYSTEMS,
  WEEKDAYS,
  formatToothCode,
  registerClinicSchema,
  type ClinicChair,
  type RegisterClinicInput,
  type ToothNumberingSystem,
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
  FormField,
  Input,
  useToast,
} from '@dental-crm/ui';
import { ArrowLeft, ArrowRight, Check, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { authApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';

const WEEKDAY_LABELS: Record<(typeof WEEKDAYS)[number], string> = {
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday',
  sun: 'Sunday',
};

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

export default function RegisterPage() {
  const router = useRouter();
  const { applyAuthSuccess } = useAuth();
  const { toast } = useToast();

  const [step, setStep] = React.useState<1 | 2 | 3>(1);
  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});

  const [ownerName, setOwnerName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [clinicName, setClinicName] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [address, setAddress] = React.useState('');

  const [toothNumberingSystem, setToothNumberingSystem] =
    React.useState<ToothNumberingSystem>('FDI');
  const [currency, setCurrency] = React.useState('BDT');
  const [timezone, setTimezone] = React.useState('UTC');

  const [chairs, setChairs] = React.useState<ClinicChair[]>(DEFAULT_CHAIRS);
  const [workingHours, setWorkingHours] = React.useState<WorkingHours>(DEFAULT_WORKING_HOURS);

  const validateStepOne = (): boolean => {
    const errors: Record<string, string> = {};
    if (clinicName.trim().length < 2)
      errors['clinicName'] = 'Clinic name must be at least 2 characters';
    if (ownerName.trim().length < 2)
      errors['ownerName'] = 'Your name must be at least 2 characters';
    if (!email.includes('@')) errors['email'] = 'Please enter a valid email address';
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      errors['password'] = 'Use at least 8 characters with letters and at least one number';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const addChair = () => {
    setChairs((prev) => [
      ...prev,
      { id: `chair-${prev.length + 1}`, name: `Chair ${prev.length + 1}` },
    ]);
  };

  const removeChair = (idx: number) => {
    if (chairs.length <= 1) return;
    setChairs((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const payload: RegisterClinicInput = {
      ownerName,
      email,
      password,
      clinicName,
      ...(phone.trim() ? { phone: phone.trim() } : {}),
      ...(address.trim() ? { address: address.trim() } : {}),
      toothNumberingSystem,
      currency,
      timezone,
      chairs,
      workingHours,
    };

    const parsed = registerClinicSchema.safeParse(payload);
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Please review your clinic details.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await authApi.register(parsed.data);
      applyAuthSuccess(result);
      toast({
        title: `${result.clinic.name} is ready`,
        description: 'You can update team members, chairs, or 2FA anytime in Settings.',
        tone: 'success',
      });
      router.replace('/');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to complete registration.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="w-full max-w-2xl">
      <CardHeader className="space-y-2">
        <div className="flex items-center justify-between gap-4">
          <span className="text-xs font-semibold uppercase tracking-wide text-[var(--color-primary-dark)] dark:text-[var(--color-primary)]">
            Step {step} of 3 · Clinic setup
          </span>
          <Link
            href="/login"
            className="text-sm font-medium text-[var(--color-primary-dark)] dark:text-[var(--color-primary)] hover:underline"
          >
            Already have an account? Sign in
          </Link>
        </div>
        <CardTitle>
          {step === 1
            ? 'Tell us about you and your clinic'
            : step === 2
              ? 'Clinical & regional preferences'
              : 'Chairs and working hours'}
        </CardTitle>
        <CardDescription>
          {step === 1
            ? 'Create your owner account and clinic workspace.'
            : step === 2
              ? 'Choose how teeth, money, and appointment times appear across the app.'
              : 'Customize your treatment rooms and weekly schedule. You can edit this anytime.'}
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          {errorMsg ? <AlertBanner tone="danger">{errorMsg}</AlertBanner> : null}

          {step === 1 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                id="reg-clinic-name"
                label="Clinic name"
                required
                error={fieldErrors['clinicName']}
                className="md:col-span-2"
              >
                <Input
                  value={clinicName}
                  onChange={(e) => setClinicName(e.target.value)}
                  placeholder="SmileCare Dental Clinic"
                />
              </FormField>

              <FormField
                id="reg-owner-name"
                label="Your full name"
                required
                error={fieldErrors['ownerName']}
              >
                <Input
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="Dr. Karim Ahmed"
                />
              </FormField>

              <FormField
                id="reg-phone"
                label="Clinic phone"
                helpText="Optional, shown on patient receipts"
              >
                <Input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+880-1700-000100"
                />
              </FormField>

              <FormField id="reg-email" label="Work email" required error={fieldErrors['email']}>
                <Input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="owner@smilecare.com"
                />
              </FormField>

              <FormField
                id="reg-password"
                label="Password"
                required
                helpText="8+ chars with letters and at least 1 number"
                error={fieldErrors['password']}
              >
                <Input
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create a strong password"
                />
              </FormField>

              <FormField id="reg-address" label="Clinic address" className="md:col-span-2">
                <Input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="42 Lakeview Road, Dhanmondi"
                />
              </FormField>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="space-y-4">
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
                        onClick={() => setToothNumberingSystem(sys)}
                        aria-pressed={selected}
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
                          UR6 = {formatToothCode('16', sys)} · UL1 = {formatToothCode('21', sys)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField id="reg-currency" label="Currency" required>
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

                <FormField id="reg-timezone" label="Timezone" required>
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
              </div>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="space-y-5">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-[var(--color-text-primary)]">
                    Chairs / treatment rooms
                  </p>
                  <Button type="button" variant="secondary" size="sm" onClick={addChair}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add chair
                  </Button>
                </div>
                <div className="space-y-2">
                  {chairs.map((chair, idx) => (
                    <div key={chair.id} className="flex items-center gap-2">
                      <Input
                        aria-label={`Chair ${idx + 1} name`}
                        value={chair.name}
                        onChange={(e) =>
                          setChairs((prev) =>
                            prev.map((c, i) => (i === idx ? { ...c, name: e.target.value } : c)),
                          )
                        }
                      />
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
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-sm font-medium text-[var(--color-text-primary)]">
                  Weekly opening hours
                </p>
                <div className="space-y-2">
                  {WEEKDAYS.map((day) => {
                    const info = workingHours[day];
                    return (
                      <div
                        key={day}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--color-border)] px-3 py-2"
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
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : null}

          <div className="flex items-center justify-between pt-2">
            {step > 1 ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back
              </Button>
            ) : (
              <span />
            )}

            {step < 3 ? (
              <Button
                type="button"
                onClick={() => {
                  if (step === 1 && !validateStepOne()) return;
                  setStep((s) => (s === 1 ? 2 : 3));
                }}
              >
                Continue
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            ) : (
              <Button type="submit" loading={submitting}>
                <Check className="h-4 w-4" aria-hidden="true" />
                Finish setup
              </Button>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
