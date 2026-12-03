'use client';

import * as React from 'react';
import {
  PATIENT_SEX_OPTIONS,
  REFERRAL_SOURCES,
  createPatientSchema,
  type DuplicatePatientMatch,
  type PatientDetail,
  type PatientSex,
  type ReferralSource,
} from '@dental-crm/shared';
import { AlertBanner, Button, FormField, Input, ResponsiveSheet, useToast } from '@dental-crm/ui';
import Link from 'next/link';
import { patientsApi } from '@/lib/api';

interface PatientFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialPatient?: PatientDetail | null;
  onSaved: (patient: PatientDetail) => void;
}

export function PatientFormSheet({
  open,
  onOpenChange,
  initialPatient,
  onSaved,
}: PatientFormSheetProps) {
  const { toast } = useToast();
  const isEditing = Boolean(initialPatient);

  const [name, setName] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [dob, setDob] = React.useState('');
  const [sex, setSex] = React.useState<string>('');
  const [email, setEmail] = React.useState('');
  const [address, setAddress] = React.useState('');
  const [occupation, setOccupation] = React.useState('');
  const [referralSource, setReferralSource] = React.useState<string>('');
  const [emergencyName, setEmergencyName] = React.useState('');
  const [emergencyRelation, setEmergencyRelation] = React.useState('');
  const [emergencyPhone, setEmergencyPhone] = React.useState('');
  const [guardianName, setGuardianName] = React.useState('');
  const [guardianPhone, setGuardianPhone] = React.useState('');
  const [tagsText, setTagsText] = React.useState('');
  const [notes, setNotes] = React.useState('');

  const [saving, setSaving] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [duplicates, setDuplicates] = React.useState<DuplicatePatientMatch[]>([]);

  React.useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setDuplicates([]);
    if (initialPatient) {
      setName(initialPatient.name);
      setPhone(initialPatient.phone);
      setDob(initialPatient.dob ?? '');
      setSex(initialPatient.sex ?? '');
      setEmail(initialPatient.email ?? '');
      setAddress(initialPatient.address ?? '');
      setOccupation(initialPatient.occupation ?? '');
      setReferralSource(initialPatient.referralSource ?? '');
      setEmergencyName(initialPatient.emergencyContact?.name ?? '');
      setEmergencyRelation(initialPatient.emergencyContact?.relationship ?? '');
      setEmergencyPhone(initialPatient.emergencyContact?.phone ?? '');
      setGuardianName(initialPatient.guardianName ?? '');
      setGuardianPhone(initialPatient.guardianPhone ?? '');
      setTagsText(initialPatient.tags.join(', '));
      setNotes(initialPatient.notes ?? '');
    } else {
      setName('');
      setPhone('');
      setDob('');
      setSex('');
      setEmail('');
      setAddress('');
      setOccupation('');
      setReferralSource('');
      setEmergencyName('');
      setEmergencyRelation('');
      setEmergencyPhone('');
      setGuardianName('');
      setGuardianPhone('');
      setTagsText('');
      setNotes('');
    }
  }, [open, initialPatient]);

  React.useEffect(() => {
    if (!open) return;
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 6 && name.trim().length < 3) {
      setDuplicates([]);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const matches = await patientsApi.checkDuplicates({
          ...(digits.length >= 6 ? { phone: phone.trim() } : {}),
          ...(name.trim().length >= 3 ? { name: name.trim() } : {}),
          ...(dob ? { dob } : {}),
          ...(initialPatient ? { excludeId: initialPatient.id } : {}),
        });
        if (active) setDuplicates(matches);
      } catch {
        if (active) setDuplicates([]);
      }
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, phone, name, dob, initialPatient]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const tags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const emergencyContact =
      emergencyName.trim() && emergencyPhone.trim()
        ? {
            name: emergencyName.trim(),
            relationship: emergencyRelation.trim(),
            phone: emergencyPhone.trim(),
          }
        : null;

    const payload = {
      name: name.trim(),
      phone: phone.trim(),
      dob: dob.trim() || null,
      sex: (sex || null) as PatientSex | null,
      email: email.trim() || null,
      address: address.trim() || null,
      occupation: occupation.trim() || null,
      referralSource: (referralSource || null) as ReferralSource | null,
      emergencyContact,
      guardianName: guardianName.trim() || null,
      guardianPhone: guardianPhone.trim() || null,
      tags,
      notes: notes.trim() || null,
    };

    const parsed = createPatientSchema.safeParse(payload);
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Please check the highlighted fields.');
      return;
    }

    setSaving(true);
    try {
      const saved = initialPatient
        ? await patientsApi.update(initialPatient.id, parsed.data)
        : await patientsApi.create(parsed.data);
      toast({
        title: initialPatient
          ? `Updated ${saved.name}`
          : `${saved.name} (${saved.chartNumber}) added`,
        tone: 'success',
      });
      onSaved(saved);
      onOpenChange(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save patient record.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={isEditing ? `Edit ${initialPatient?.name}` : 'New patient'}
      description={
        isEditing
          ? 'Update demographics, contact details, and tags.'
          : 'A chart number is generated automatically when you save.'
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {errorMsg ? <AlertBanner tone="danger">{errorMsg}</AlertBanner> : null}

        {duplicates.length > 0 ? (
          <AlertBanner tone="warning" title="Possible existing patient">
            <ul className="space-y-1 mt-1">
              {duplicates.map((d) => (
                <li key={d.id}>
                  <Link
                    href={`/patients/${d.id}`}
                    onClick={() => onOpenChange(false)}
                    className="font-medium underline"
                  >
                    {d.name} ({d.chartNumber})
                  </Link>{' '}
                  — {d.phone} ({d.matchReason})
                </li>
              ))}
            </ul>
          </AlertBanner>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField id="pt-name" label="Full name" required className="sm:col-span-2">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ayesha Khan"
              required
            />
          </FormField>

          <FormField id="pt-phone" label="Phone number" required>
            <Input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+8801711001001"
              required
            />
          </FormField>

          <FormField id="pt-dob" label="Date of birth">
            <Input type="date" value={dob} onChange={(e) => setDob(e.target.value)} />
          </FormField>

          <FormField id="pt-sex" label="Sex">
            <select
              value={sex}
              onChange={(e) => setSex(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 text-base rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text-primary)] border border-[var(--color-border)] capitalize"
            >
              <option value="">Select…</option>
              {PATIENT_SEX_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </FormField>

          <FormField id="pt-email" label="Email">
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ayesha@example.com"
            />
          </FormField>

          <FormField id="pt-occupation" label="Occupation">
            <Input value={occupation} onChange={(e) => setOccupation(e.target.value)} />
          </FormField>

          <FormField id="pt-referral" label="Referral source">
            <select
              value={referralSource}
              onChange={(e) => setReferralSource(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 text-base rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text-primary)] border border-[var(--color-border)] capitalize"
            >
              <option value="">Select…</option>
              {REFERRAL_SOURCES.map((src) => (
                <option key={src} value={src}>
                  {src.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </FormField>

          <FormField id="pt-address" label="Address" className="sm:col-span-2">
            <Input value={address} onChange={(e) => setAddress(e.target.value)} />
          </FormField>

          <FormField
            id="pt-tags"
            label="Tags"
            helpText="Comma-separated (e.g. VIP, Anxious, Orthodontic)"
            className="sm:col-span-2"
          >
            <Input
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="VIP, Regular"
            />
          </FormField>
        </div>

        <div className="border-t border-[var(--color-border)] pt-4 space-y-3">
          <p className="text-sm font-semibold text-[var(--color-text-primary)]">
            Emergency contact &amp; guardian
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField id="pt-em-name" label="Emergency contact">
              <Input
                value={emergencyName}
                onChange={(e) => setEmergencyName(e.target.value)}
                placeholder="Name"
              />
            </FormField>
            <FormField id="pt-em-rel" label="Relationship">
              <Input
                value={emergencyRelation}
                onChange={(e) => setEmergencyRelation(e.target.value)}
                placeholder="Spouse / Parent"
              />
            </FormField>
            <FormField id="pt-em-phone" label="Emergency phone">
              <Input
                type="tel"
                value={emergencyPhone}
                onChange={(e) => setEmergencyPhone(e.target.value)}
                placeholder="+880..."
              />
            </FormField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField id="pt-guard-name" label="Guardian name (for minors)">
              <Input value={guardianName} onChange={(e) => setGuardianName(e.target.value)} />
            </FormField>
            <FormField id="pt-guard-phone" label="Guardian phone">
              <Input
                type="tel"
                value={guardianPhone}
                onChange={(e) => setGuardianPhone(e.target.value)}
              />
            </FormField>
          </div>
        </div>

        <FormField id="pt-notes" label="General notes">
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3.5 py-2 text-base rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text-primary)] border border-[var(--color-border)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus-ring)]"
            placeholder="Scheduling preferences or reception notes…"
          />
        </FormField>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            {isEditing ? 'Save changes' : 'Create patient'}
          </Button>
        </div>
      </form>
    </ResponsiveSheet>
  );
}
