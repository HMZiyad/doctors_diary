'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  APPOINTMENT_STATUS_LABELS,
  CONSENT_TEMPLATES,
  formatMoney,
  type ConsentType,
  type PortalSummaryDto,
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
  FormField,
  Input,
  ResponsiveSheet,
  SkeletonCard,
  useToast,
} from '@dental-crm/ui';
import {
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  FileText,
  LogOut,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { SignaturePad } from '@/components/patients/signature-pad';
import { getPortalToken, portalApi, setPortalToken } from '@/lib/api';

type PortalView = 'home' | 'plans' | 'wizard' | 'aftercare' | 'messages';

export default function PatientPortalPage() {
  const { toast } = useToast();
  const [token, setTokenState] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [summary, setSummary] = React.useState<PortalSummaryDto | null>(null);
  const [activeView, setActiveView] = React.useState<PortalView>('home');

  // OTP Auth State
  const [clinicSlug, setClinicSlug] = React.useState('smilecare');
  const [identifier, setIdentifier] = React.useState('+8801711001001');
  const [otpRequested, setOtpRequested] = React.useState(false);
  const [devPreviewCode, setDevPreviewCode] = React.useState<string | null>(null);
  const [otpCode, setOtpCode] = React.useState('');
  const [authBusy, setAuthBusy] = React.useState(false);
  const [authError, setAuthError] = React.useState<string | null>(null);

  // Booking Sheet
  const [bookOpen, setBookOpen] = React.useState(false);
  const [bookDate, setBookDate] = React.useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return d.toISOString().slice(0, 10);
  });
  const [bookTime, setBookTime] = React.useState('10:00');
  const [bookDentistId, setBookDentistId] = React.useState('');
  const [bookReason, setBookReason] = React.useState('Routine Checkup & Cleaning');
  const [bookingBusy, setBookingBusy] = React.useState(false);

  // Pre-visit Intake & Consent Wizard
  const [wizardStep, setWizardStep] = React.useState<1 | 2>(1);
  const [allergiesText, setAllergiesText] = React.useState('');
  const [conditionsText, setConditionsText] = React.useState('');
  const [medicationsText, setMedicationsText] = React.useState('');
  const [intakeNotes, setIntakeNotes] = React.useState('');
  const [consentType, setConsentType] = React.useState<ConsentType>('general_intake');
  const [consentSigner, setConsentSigner] = React.useState('');
  const [consentSig, setConsentSig] = React.useState<string | null>(null);
  const [wizardBusy, setWizardBusy] = React.useState(false);

  // Plan approval modal
  const [approvingPlanId, setApprovingPlanId] = React.useState<string | null>(null);
  const [planSigner, setPlanSigner] = React.useState('');
  const [planSig, setPlanSig] = React.useState<string | null>(null);
  const [planBusy, setPlanBusy] = React.useState(false);

  // Shared file preview
  const [previewTitle, setPreviewTitle] = React.useState('');
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);

  // Message composer
  const [msgBody, setMsgBody] = React.useState('');
  const [msgBusy, setMsgBusy] = React.useState(false);

  const loadSummary = React.useCallback(async () => {
    setLoading(true);
    try {
      const data = await portalApi.getSummary();
      setSummary(data);
      setAllergiesText(data.medicalHistory?.allergies.join(', ') ?? '');
      setConditionsText(data.medicalHistory?.conditions.join(', ') ?? '');
      setMedicationsText(data.medicalHistory?.medications.join(', ') ?? '');
      setIntakeNotes(data.medicalHistory?.notes ?? '');
      if (!consentSigner) setConsentSigner(data.patient.name);
      if (!planSigner) setPlanSigner(data.patient.name);
      if (data.practitioners[0] && !bookDentistId) setBookDentistId(data.practitioners[0].id);
    } catch {
      setPortalToken(null);
      setTokenState(null);
      setSummary(null);
    } finally {
      setLoading(false);
    }
  }, [consentSigner, planSigner, bookDentistId]);

  React.useEffect(() => {
    const stored = getPortalToken();
    if (!stored) {
      setLoading(false);
      return;
    }
    setTokenState(stored);
    void loadSummary();
  }, [loadSummary]);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await portalApi.requestOtp({
        clinicSlug: clinicSlug.trim(),
        identifier: identifier.trim(),
      });
      setOtpRequested(true);
      setDevPreviewCode(res.devPreviewCode ?? null);
      if (res.devPreviewCode) setOtpCode(res.devPreviewCode);
      toast({ title: 'Verification code sent', tone: 'success' });
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to send verification code.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await portalApi.verifyOtp({
        clinicSlug: clinicSlug.trim(),
        identifier: identifier.trim(),
        code: otpCode.trim(),
      });
      setPortalToken(res.portalToken);
      setTokenState(res.portalToken);
      await loadSummary();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    await portalApi.logout().catch(() => undefined);
    setPortalToken(null);
    setTokenState(null);
    setSummary(null);
    setOtpRequested(false);
    setOtpCode('');
    setDevPreviewCode(null);
  };

  const handleBookVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBookingBusy(true);
    try {
      const startsAt = new Date(`${bookDate}T${bookTime}:00.000Z`).toISOString();
      await portalApi.bookAppointment({
        startsAt,
        durationMin: 30,
        dentistId: bookDentistId || null,
        appointmentType: 'regular',
        reason: bookReason.trim(),
      });
      setBookOpen(false);
      toast({
        title: 'Appointment requested!',
        description: 'Your visit is booked.',
        tone: 'success',
      });
      await loadSummary();
    } catch (err) {
      toast({
        title: 'Could not book slot',
        description: err instanceof Error ? err.message : 'Please try another time.',
        tone: 'danger',
      });
    } finally {
      setBookingBusy(false);
    }
  };

  const handleConfirmVisit = async (id: string) => {
    try {
      await portalApi.confirmAppointment(id);
      toast({ title: 'Appointment confirmed', tone: 'success' });
      await loadSummary();
    } catch (err) {
      toast({
        title: 'Unable to confirm',
        description: err instanceof Error ? err.message : 'Please call the clinic.',
        tone: 'danger',
      });
    }
  };

  const handleCancelVisit = async (id: string) => {
    try {
      await portalApi.cancelAppointment(id, { reason: 'Cancelled by patient in portal' });
      toast({ title: 'Appointment cancelled', tone: 'default' });
      await loadSummary();
    } catch (err) {
      toast({
        title: 'Unable to cancel',
        description: err instanceof Error ? err.message : 'Please call the clinic.',
        tone: 'danger',
      });
    }
  };

  const handleSaveIntake = async (e: React.FormEvent) => {
    e.preventDefault();
    setWizardBusy(true);
    try {
      const splitCsv = (s: string) =>
        s
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean);
      await portalApi.submitIntake({
        allergies: splitCsv(allergiesText),
        conditions: splitCsv(conditionsText),
        medications: splitCsv(medicationsText),
        habits: [],
        physicianConsultRequired: false,
        notes: intakeNotes.trim() || null,
      });
      toast({ title: 'Medical intake saved', tone: 'success' });
      setWizardStep(2);
      await loadSummary();
    } catch (err) {
      toast({
        title: 'Unable to save intake',
        description: err instanceof Error ? err.message : 'Please check your entries.',
        tone: 'danger',
      });
    } finally {
      setWizardBusy(false);
    }
  };

  const handleSignConsent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consentSig) {
      toast({ title: 'Please draw your signature first', tone: 'danger' });
      return;
    }
    const tmpl = CONSENT_TEMPLATES.find((t) => t.type === consentType);
    setWizardBusy(true);
    try {
      await portalApi.signConsent({
        consentType,
        title: tmpl?.title ?? 'Patient Consent Form',
        signedByName: consentSigner.trim(),
        signatureDataUrl: consentSig,
      });
      toast({ title: 'Consent signed & filed', tone: 'success' });
      setConsentSig(null);
      setWizardStep(1);
      setActiveView('home');
      await loadSummary();
    } catch (err) {
      toast({
        title: 'Unable to save consent',
        description: err instanceof Error ? err.message : 'Please try again.',
        tone: 'danger',
      });
    } finally {
      setWizardBusy(false);
    }
  };

  const handleApprovePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approvingPlanId || !planSig) {
      toast({ title: 'Please draw your signature to approve', tone: 'danger' });
      return;
    }
    setPlanBusy(true);
    try {
      await portalApi.approvePlan(approvingPlanId, {
        signedByName: planSigner.trim(),
        signatureDataUrl: planSig,
      });
      setApprovingPlanId(null);
      setPlanSig(null);
      toast({ title: 'Treatment plan approved!', tone: 'success' });
      await loadSummary();
    } catch (err) {
      toast({
        title: 'Approval failed',
        description: err instanceof Error ? err.message : 'Unable to approve plan.',
        tone: 'danger',
      });
    } finally {
      setPlanBusy(false);
    }
  };

  const handleSendPortalMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgBody.trim()) return;
    setMsgBusy(true);
    try {
      await portalApi.sendMessage({ body: msgBody.trim() });
      setMsgBody('');
      toast({ title: 'Message sent to clinic', tone: 'success' });
      await loadSummary();
    } catch (err) {
      toast({
        title: 'Send failed',
        description: err instanceof Error ? err.message : 'Unable to send message.',
        tone: 'danger',
      });
    } finally {
      setMsgBusy(false);
    }
  };

  const handleOpenSharedFile = async (fileId: string, filename: string) => {
    try {
      const url = await portalApi.fetchSharedFileBlobUrl(fileId);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewTitle(filename);
      setPreviewUrl(url);
    } catch {
      toast({ title: 'Unable to open file', tone: 'danger' });
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--color-bg)] flex items-center justify-center p-4">
        <div className="w-full max-w-md space-y-4">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </div>
    );
  }

  if (!token || !summary) {
    return (
      <div className="min-h-screen bg-[var(--color-bg)] flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="space-y-2">
            <div className="flex items-center gap-2.5">
              <span className="h-9 w-9 rounded-[var(--radius-control)] bg-[var(--color-primary-dark)] dark:bg-[var(--color-primary)] text-white dark:text-[#0b1820] flex items-center justify-center font-bold">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="text-sm font-semibold text-[var(--color-text-secondary)]">
                Patient Portal
              </span>
            </div>
            <CardTitle>Access your dental visits &amp; care</CardTitle>
            <CardDescription>
              Sign in with a one-time 6-digit code — no password needed.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {authError ? <AlertBanner tone="danger">{authError}</AlertBanner> : null}

            {!otpRequested ? (
              <form onSubmit={(e) => void handleRequestOtp(e)} className="space-y-4">
                <FormField
                  id="portal-clinic"
                  label="Clinic Code"
                  required
                  helpText="Demo clinic code: smilecare"
                >
                  <Input
                    value={clinicSlug}
                    onChange={(e) => setClinicSlug(e.target.value)}
                    placeholder="smilecare"
                  />
                </FormField>
                <FormField
                  id="portal-identifier"
                  label="Phone Number or Email"
                  required
                  helpText="Demo patients: +8801711001001 (Ayesha) or +8801711001003 (Sadia)"
                >
                  <Input
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="+8801711001001"
                  />
                </FormField>
                <Button type="submit" size="lg" className="w-full" loading={authBusy}>
                  Send 6-Digit Code
                </Button>
              </form>
            ) : (
              <form onSubmit={(e) => void handleVerifyOtp(e)} className="space-y-4">
                {devPreviewCode ? (
                  <AlertBanner tone="info" title="Dev Verification Code">
                    Your 6-digit code is <strong>{devPreviewCode}</strong> (also emailed if patient
                    email exists).
                  </AlertBanner>
                ) : null}
                <FormField id="portal-otp" label="6-Digit Code" required>
                  <Input
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="123456"
                  />
                </FormField>
                <Button type="submit" size="lg" className="w-full" loading={authBusy}>
                  Verify &amp; Open Portal
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="w-full"
                  onClick={() => {
                    setOtpRequested(false);
                    setDevPreviewCode(null);
                  }}
                >
                  Use another phone or email
                </Button>
              </form>
            )}

            <div className="border-t border-[var(--color-border)] pt-3 text-center">
              <Link
                href="/login"
                className="text-sm font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-primary-dark)] hover:underline"
              >
                Staff member? Sign in here
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const firstName = summary.patient.name.split(' ')[0] ?? summary.patient.name;
  const currency = summary.clinic.currency;
  const nextAppt = summary.nextAppointment;
  const selectedConsentTemplate = CONSENT_TEMPLATES.find((t) => t.type === consentType);

  return (
    <div className="min-h-screen bg-[var(--color-bg)]">
      <header className="sticky top-0 z-20 border-b border-[var(--color-border)] bg-[var(--color-surface)]/95 backdrop-blur">
        <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[var(--color-text-primary)] truncate">
              {summary.clinic.name}
            </p>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Patient Portal · {summary.patient.chartNumber}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Sign out of Patient Portal"
            onClick={() => void handleLogout()}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Sign out</span>
          </Button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-6 space-y-6 pb-16">
        {/* Friendly Personalized Greeting */}
        <section className="space-y-1">
          <h1 className="text-2xl font-semibold text-[var(--color-text-primary)]">
            Hi {firstName},
          </h1>
          <p className="text-base text-[var(--color-text-secondary)]">
            {nextAppt
              ? `your next visit is on ${new Date(nextAppt.startsAt).toLocaleString([], {
                  weekday: 'long',
                  month: 'short',
                  day: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit',
                })}.`
              : 'you have no upcoming dental visit scheduled right now.'}
          </p>
        </section>

        {/* Portal View Navigation Pills */}
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['home', 'Overview'],
              ['plans', `Plans & Billing (${summary.invoices.length})`],
              ['wizard', 'Pre-Visit Forms'],
              ['aftercare', `Aftercare & Rx (${summary.prescriptions.length})`],
              ['messages', `Messages (${summary.messages.length})`],
            ] as const
          ).map(([key, label]) => (
            <Button
              key={key}
              type="button"
              size="sm"
              variant={activeView === key ? 'primary' : 'secondary'}
              onClick={() => setActiveView(key)}
            >
              {label}
            </Button>
          ))}
        </div>

        {activeView === 'home' ? (
          <div className="space-y-4">
            {/* Next Appointment & Balance Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Calendar className="h-5 w-5 text-[var(--color-primary)]" aria-hidden="true" />
                    <span>Next Appointment</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {nextAppt ? (
                    <>
                      <div>
                        <p className="font-medium text-sm text-[var(--color-text-primary)]">
                          {nextAppt.title ?? 'Dental Visit'}
                        </p>
                        <p className="text-xs text-[var(--color-text-secondary)]">
                          {new Date(nextAppt.startsAt).toLocaleString()} ·{' '}
                          {nextAppt.dentistName ?? 'Clinic Dentist'}
                        </p>
                      </div>
                      <Badge tone={nextAppt.status === 'confirmed' ? 'success' : 'info'}>
                        {APPOINTMENT_STATUS_LABELS[nextAppt.status]}
                      </Badge>
                      <div className="flex flex-wrap gap-2 pt-1">
                        {nextAppt.status === 'booked' ? (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => void handleConfirmVisit(nextAppt.id)}
                          >
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                            <span>Confirm</span>
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => void handleCancelVisit(nextAppt.id)}
                        >
                          <XCircle className="h-4 w-4" aria-hidden="true" />
                          <span>Cancel Visit</span>
                        </Button>
                      </div>
                    </>
                  ) : (
                    <div className="space-y-3">
                      <p className="text-sm text-[var(--color-text-secondary)]">
                        Ready for a checkup or cleaning? Pick a time slot online.
                      </p>
                      <Button
                        type="button"
                        size="lg"
                        className="w-full"
                        onClick={() => setBookOpen(true)}
                      >
                        Book Appointment
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <CreditCard
                      className="h-5 w-5 text-[var(--color-primary)]"
                      aria-hidden="true"
                    />
                    <span>Account Balance</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-2xl font-bold tabular-nums text-[var(--color-text-primary)]">
                    {formatMoney(summary.totalBalanceDue, currency)}
                  </p>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    {summary.invoices.length} invoice{summary.invoices.length === 1 ? '' : 's'} on
                    file · {summary.treatmentPlans.filter((p) => p.status === 'presented').length}{' '}
                    plan(s) awaiting approval
                  </p>
                  <Button
                    type="button"
                    size="lg"
                    variant="secondary"
                    className="w-full"
                    onClick={() => setActiveView('plans')}
                  >
                    View Invoices &amp; Plans
                  </Button>
                </CardContent>
              </Card>
            </div>

            {/* Big Touch-Friendly Quick Actions */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Button type="button" size="lg" className="h-14" onClick={() => setBookOpen(true)}>
                <Calendar className="h-5 w-5" aria-hidden="true" />
                <span>Book New Visit</span>
              </Button>
              <Button
                type="button"
                size="lg"
                variant="secondary"
                className="h-14"
                onClick={() => setActiveView('wizard')}
              >
                <ClipboardCheck className="h-5 w-5" aria-hidden="true" />
                <span>Pre-Visit Consent</span>
              </Button>
              <Button
                type="button"
                size="lg"
                variant="secondary"
                className="h-14"
                onClick={() => setActiveView('messages')}
              >
                <MessageSquare className="h-5 w-5" aria-hidden="true" />
                <span>Message Clinic</span>
              </Button>
            </div>
          </div>
        ) : null}

        {activeView === 'plans' ? (
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Treatment Plans</CardTitle>
                <CardDescription>Review and approve recommended dental care.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {summary.treatmentPlans.length === 0 ? (
                  <p className="text-sm text-[var(--color-text-secondary)]">No plans shared yet.</p>
                ) : (
                  summary.treatmentPlans.map((plan) => (
                    <div
                      key={plan.id}
                      className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-3.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-sm">{plan.title}</p>
                          <p className="text-xs text-[var(--color-text-secondary)]">
                            {plan.items.length} procedure(s) · Total{' '}
                            {formatMoney(plan.totalEstimate, currency)}
                          </p>
                        </div>
                        <Badge tone={plan.status === 'accepted' ? 'success' : 'info'}>
                          {plan.status}
                        </Badge>
                      </div>
                      {plan.status === 'presented' ? (
                        <Button type="button" size="sm" onClick={() => setApprovingPlanId(plan.id)}>
                          Approve &amp; Sign Plan
                        </Button>
                      ) : null}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Invoices &amp; Balances</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {summary.invoices.length === 0 ? (
                  <p className="text-sm text-[var(--color-text-secondary)]">No invoices yet.</p>
                ) : (
                  summary.invoices.map((inv) => (
                    <div
                      key={inv.id}
                      className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--color-border)] p-3 text-sm"
                    >
                      <div>
                        <p className="font-medium font-mono">{inv.invoiceNumber}</p>
                        <p className="text-xs text-[var(--color-text-secondary)]">
                          Total {formatMoney(inv.total, currency)} · Paid{' '}
                          {formatMoney(inv.amountPaid, currency)}
                        </p>
                      </div>
                      <div className="text-right">
                        <Badge tone={inv.balanceDue > 0 ? 'warning' : 'success'}>
                          {inv.balanceDue > 0
                            ? `Due ${formatMoney(inv.balanceDue, currency)}`
                            : 'Paid'}
                        </Badge>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        ) : null}

        {activeView === 'wizard' ? (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <ShieldCheck
                      className="h-5 w-5 text-[var(--color-primary)]"
                      aria-hidden="true"
                    />
                    <span>Pre-Visit Intake &amp; Consent Wizard</span>
                  </CardTitle>
                  <CardDescription>
                    Step {wizardStep} of 2 · Complete before arriving to save waiting-room time.
                  </CardDescription>
                </div>
                <Badge tone="info">Step {wizardStep}/2</Badge>
              </div>
              <div className="h-2 w-full rounded-full bg-[var(--color-surface-subtle)] overflow-hidden mt-2">
                <div
                  className="h-full bg-[var(--color-primary)] transition-all"
                  style={{ width: wizardStep === 1 ? '50%' : '100%' }}
                />
              </div>
            </CardHeader>
            <CardContent>
              {wizardStep === 1 ? (
                <form onSubmit={(e) => void handleSaveIntake(e)} className="space-y-4">
                  <FormField
                    id="intake-allergies"
                    label="Allergies (comma separated)"
                    helpText="e.g. Penicillin, Latex, Lidocaine (leave blank if none)"
                  >
                    <Input
                      value={allergiesText}
                      onChange={(e) => setAllergiesText(e.target.value)}
                      placeholder="None known"
                    />
                  </FormField>
                  <FormField id="intake-conditions" label="Medical Conditions (comma separated)">
                    <Input
                      value={conditionsText}
                      onChange={(e) => setConditionsText(e.target.value)}
                      placeholder="e.g. Hypertension, Diabetes"
                    />
                  </FormField>
                  <FormField id="intake-meds" label="Current Medications">
                    <Input
                      value={medicationsText}
                      onChange={(e) => setMedicationsText(e.target.value)}
                    />
                  </FormField>
                  <FormField id="intake-notes" label="Additional Notes for Dentist">
                    <Input value={intakeNotes} onChange={(e) => setIntakeNotes(e.target.value)} />
                  </FormField>
                  <div className="flex justify-between gap-2">
                    <Button type="button" variant="secondary" onClick={() => setWizardStep(2)}>
                      Skip to Consent →
                    </Button>
                    <Button type="submit" loading={wizardBusy}>
                      Save &amp; Continue to Step 2
                    </Button>
                  </div>
                </form>
              ) : (
                <form onSubmit={(e) => void handleSignConsent(e)} className="space-y-4">
                  <FormField id="consent-kind" label="Consent Form">
                    <select
                      value={consentType}
                      onChange={(e) => setConsentType(e.target.value as ConsentType)}
                      className="min-h-[44px] w-full rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
                    >
                      {CONSENT_TEMPLATES.map((t) => (
                        <option key={t.type} value={t.type}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </FormField>
                  {selectedConsentTemplate ? (
                    <div className="rounded-[var(--radius-control)] bg-[var(--color-surface-subtle)] p-3 text-xs text-[var(--color-text-secondary)]">
                      <p className="font-semibold text-[var(--color-text-primary)] mb-1">
                        {selectedConsentTemplate.title}
                      </p>
                      <p>{selectedConsentTemplate.body}</p>
                    </div>
                  ) : null}
                  <FormField id="consent-signer" label="Full Legal Name" required>
                    <Input
                      value={consentSigner}
                      onChange={(e) => setConsentSigner(e.target.value)}
                    />
                  </FormField>
                  <div className="space-y-1.5">
                    <span className="text-sm font-medium text-[var(--color-text-primary)]">
                      Draw Signature
                    </span>
                    <SignaturePad onChange={setConsentSig} />
                  </div>
                  <div className="flex justify-between gap-2">
                    <Button type="button" variant="secondary" onClick={() => setWizardStep(1)}>
                      ← Back to Intake
                    </Button>
                    <Button type="submit" loading={wizardBusy}>
                      Sign &amp; Submit Consent
                    </Button>
                  </div>
                </form>
              )}
            </CardContent>
          </Card>
        ) : null}

        {activeView === 'aftercare' ? (
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Prescriptions</CardTitle>
                <CardDescription>Medications prescribed by your dentist.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {summary.prescriptions.length === 0 ? (
                  <p className="text-sm text-[var(--color-text-secondary)]">
                    No prescriptions issued yet.
                  </p>
                ) : (
                  summary.prescriptions.map((rx) => (
                    <div
                      key={rx.id}
                      className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-sm">{rx.rxNumber}</span>
                        <span className="text-xs text-[var(--color-text-secondary)]">
                          {new Date(rx.prescribedAt).toLocaleDateString()} ·{' '}
                          {rx.dentistName ?? 'Dentist'}
                        </span>
                      </div>
                      {rx.diagnosis ? (
                        <p className="text-xs font-medium text-[var(--color-text-primary)]">
                          Dx: {rx.diagnosis}
                        </p>
                      ) : null}
                      <ul className="space-y-1 text-sm">
                        {rx.items.map((it, idx) => (
                          <li key={idx} className="text-[var(--color-text-primary)]">
                            <strong>{it.drugName}</strong> ({it.dosage}) — {it.frequency} ·{' '}
                            {it.duration}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Post-Treatment Instructions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {summary.postOpInstructions.length === 0 ? (
                  <p className="text-sm text-[var(--color-text-secondary)]">
                    No aftercare notes recorded yet.
                  </p>
                ) : (
                  summary.postOpInstructions.map((item) => (
                    <div
                      key={item.visitId}
                      className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-3.5 space-y-1"
                    >
                      <p className="text-xs text-[var(--color-text-secondary)]">
                        {new Date(item.visitDate).toLocaleDateString()} ·{' '}
                        {item.dentistName ?? 'Clinic Dentist'}
                      </p>
                      {item.treatmentSummary ? (
                        <p className="font-semibold text-sm">{item.treatmentSummary}</p>
                      ) : null}
                      <p className="text-sm text-[var(--color-text-primary)]">
                        {item.postOpInstructions}
                      </p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <FileText className="h-5 w-5 text-[var(--color-primary)]" aria-hidden="true" />
                  <span>Shared X-Rays &amp; Documents</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {summary.sharedFiles.length === 0 ? (
                  <p className="text-sm text-[var(--color-text-secondary)]">
                    No images or documents shared yet.
                  </p>
                ) : (
                  summary.sharedFiles.map((file) => (
                    <div
                      key={file.id}
                      className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--color-border)] p-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{file.filename}</p>
                        <p className="text-xs text-[var(--color-text-secondary)] uppercase">
                          {file.kind} · {Math.round(file.size / 1024)} KB
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => void handleOpenSharedFile(file.id, file.filename)}
                      >
                        View
                      </Button>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        ) : null}

        {activeView === 'messages' ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Clinic Messages</CardTitle>
              <CardDescription>
                Two-way messages directly with {summary.clinic.name}.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={(e) => void handleSendPortalMessage(e)} className="flex gap-2">
                <Input
                  value={msgBody}
                  onChange={(e) => setMsgBody(e.target.value)}
                  placeholder="Ask a question or request a reschedule…"
                />
                <Button type="submit" loading={msgBusy}>
                  Send
                </Button>
              </form>

              <div className="space-y-2">
                {summary.messages.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-3 text-sm"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <Badge tone={m.direction === 'inbound' ? 'info' : 'neutral'}>
                        {m.direction === 'inbound' ? 'You' : summary.clinic.name}
                      </Badge>
                      <span className="text-xs text-[var(--color-text-secondary)]">
                        {new Date(m.sentAt).toLocaleString()}
                      </span>
                    </div>
                    <p>{m.body}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        ) : null}
      </main>

      {/* Book Visit Sheet */}
      <ResponsiveSheet
        open={bookOpen}
        onOpenChange={setBookOpen}
        title="Book an Appointment"
        description="Choose a convenient date, dentist, and reason."
      >
        <form onSubmit={(e) => void handleBookVisit(e)} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <FormField id="pbook-date" label="Date" required>
              <Input type="date" value={bookDate} onChange={(e) => setBookDate(e.target.value)} />
            </FormField>
            <FormField id="pbook-time" label="Time (UTC)" required>
              <Input type="time" value={bookTime} onChange={(e) => setBookTime(e.target.value)} />
            </FormField>
          </div>
          {summary.practitioners.length > 0 ? (
            <FormField id="pbook-doc" label="Preferred Dentist">
              <select
                value={bookDentistId}
                onChange={(e) => setBookDentistId(e.target.value)}
                className="min-h-[44px] w-full rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
              >
                {summary.practitioners.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </FormField>
          ) : null}
          <FormField id="pbook-reason" label="Reason for Visit" required>
            <Input value={bookReason} onChange={(e) => setBookReason(e.target.value)} />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setBookOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={bookingBusy}>
              Confirm Booking
            </Button>
          </div>
        </form>
      </ResponsiveSheet>

      {/* Approve Plan Sheet */}
      <ResponsiveSheet
        open={Boolean(approvingPlanId)}
        onOpenChange={(open) => {
          if (!open) {
            setApprovingPlanId(null);
            setPlanSig(null);
          }
        }}
        title="Approve Treatment Plan"
        description="Type your name and sign to accept this treatment estimate."
      >
        <form onSubmit={(e) => void handleApprovePlan(e)} className="space-y-4">
          <FormField id="pplan-signer" label="Full Name" required>
            <Input value={planSigner} onChange={(e) => setPlanSigner(e.target.value)} />
          </FormField>
          <SignaturePad onChange={setPlanSig} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setApprovingPlanId(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={planBusy}>
              Approve Plan
            </Button>
          </div>
        </form>
      </ResponsiveSheet>

      {/* Shared File Viewer Sheet */}
      <ResponsiveSheet
        open={Boolean(previewUrl)}
        onOpenChange={(open) => {
          if (!open && previewUrl) {
            URL.revokeObjectURL(previewUrl);
            setPreviewUrl(null);
          }
        }}
        title={previewTitle || 'Shared File'}
      >
        {previewUrl ? (
          <iframe
            src={previewUrl}
            title={previewTitle}
            className="w-full h-[65vh] rounded border"
          />
        ) : null}
      </ResponsiveSheet>
    </div>
  );
}
