'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import type { PrescriptionRecord } from '@dental-crm/shared';
import { Button, ResponsiveSheet } from '@dental-crm/ui';
import { Printer } from 'lucide-react';

export interface PrescriptionLetterheadProps {
  rx: PrescriptionRecord;
  patientName: string;
  patientChartNumber: string;
  patientDob?: string | null;
  patientSex?: string | null;
  patientPhone?: string | null;
  patientAllergies?: readonly string[];
  clinicName: string;
  clinicPhone?: string | null;
  clinicAddress?: string | null;
  clinicLicense?: string | null;
}

export interface PrescriptionPrintSheetProps {
  rx: PrescriptionRecord | null;
  onClose: () => void;
  autoPrint?: boolean;
  patientName: string;
  patientChartNumber: string;
  patientDob?: string | null;
  patientSex?: string | null;
  patientPhone?: string | null;
  patientAllergies?: readonly string[];
  clinicName: string;
  clinicPhone?: string | null;
  clinicAddress?: string | null;
  clinicLicense?: string | null;
}

function formatAgeYears(dob: string | null | undefined): string | null {
  if (!dob) return null;
  const birth = new Date(`${dob}T00:00:00Z`);
  if (Number.isNaN(birth.getTime())) return null;
  const now = new Date();
  let age = now.getUTCFullYear() - birth.getUTCFullYear();
  const monthDiff = now.getUTCMonth() - birth.getUTCMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getUTCDate() < birth.getUTCDate())) {
    age--;
  }
  return age >= 0 ? `${age} yrs` : null;
}

/**
 * Clinic letterhead view shared between screen preview and the print-only portal.
 */
export function PrescriptionLetterhead({
  rx,
  patientName,
  patientChartNumber,
  patientDob,
  patientSex,
  patientPhone,
  patientAllergies,
  clinicName,
  clinicPhone,
  clinicAddress,
  clinicLicense,
}: PrescriptionLetterheadProps) {
  const ageLabel = formatAgeYears(patientDob);
  const sexLabel = patientSex ? patientSex.replace(/_/g, ' ') : null;
  const patientMeta = [ageLabel, sexLabel, patientPhone].filter(Boolean).join(' · ');

  return (
    <div className="rounded-[var(--radius-control)] border border-slate-200 p-6 space-y-5 bg-white text-slate-900 print:border-0 print:p-0 print:rounded-none">
      {/* Clinic Letterhead */}
      <div className="border-b-2 border-slate-800 pb-4 flex items-start justify-between gap-4">
        <div className="space-y-0.5">
          <h2 className="text-xl font-bold tracking-tight text-slate-900">{clinicName}</h2>
          {clinicAddress ? <p className="text-xs text-slate-600">{clinicAddress}</p> : null}
          <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-600">
            {clinicPhone ? <span>Tel: {clinicPhone}</span> : null}
            {clinicLicense ? <span>Reg / License: {clinicLicense}</span> : null}
          </div>
        </div>
        <div className="text-right text-xs space-y-0.5 shrink-0">
          <p className="uppercase tracking-wider text-[10px] font-semibold text-slate-500">
            Prescription
          </p>
          <p className="font-mono font-bold text-sm text-slate-900">{rx.rxNumber}</p>
          <p className="text-slate-600">
            {new Date(rx.prescribedAt).toLocaleDateString(undefined, {
              year: 'numeric',
              month: 'short',
              day: 'numeric',
            })}
          </p>
        </div>
      </div>

      {/* Patient Summary Box */}
      <div className="rounded bg-slate-50 border border-slate-200 p-3 text-sm grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div>
          <span className="text-xs uppercase tracking-wide text-slate-500 block">Patient</span>
          <p className="font-semibold text-slate-900">
            {patientName}{' '}
            <span className="font-mono text-xs font-normal text-slate-600">
              ({patientChartNumber})
            </span>
          </p>
          {patientMeta ? <p className="text-xs text-slate-600 mt-0.5">{patientMeta}</p> : null}
        </div>
        <div className="space-y-1">
          {rx.diagnosis ? (
            <div>
              <span className="text-xs uppercase tracking-wide text-slate-500 block">
                Diagnosis / Indication
              </span>
              <p className="text-sm font-medium text-slate-900">{rx.diagnosis}</p>
            </div>
          ) : null}
          {patientAllergies && patientAllergies.length > 0 ? (
            <p className="text-xs text-red-700 font-medium">
              Known allergies: {patientAllergies.join(', ')}
            </p>
          ) : null}
        </div>
      </div>

      {/* Rx Items */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 border-b border-slate-200 pb-1">
          <span className="text-2xl font-serif font-bold leading-none text-slate-900">℞</span>
          <span className="text-xs uppercase tracking-wider font-semibold text-slate-500">
            Medications ({rx.items.length})
          </span>
        </div>

        <ol className="list-decimal pl-5 space-y-3 text-sm">
          {rx.items.map((item, idx) => (
            <li key={idx} className="pl-1">
              <div className="font-semibold text-slate-900">
                {item.drugName} — {item.dosage}
              </div>
              <div className="text-xs text-slate-700 mt-0.5">
                <span className="font-medium">Sig:</span> {item.frequency} for {item.duration}
                {item.instructions ? ` · ${item.instructions}` : ''}
              </div>
            </li>
          ))}
        </ol>
      </div>

      {/* Clinical Advice */}
      {rx.notes ? (
        <div className="border-t border-slate-200 pt-3 text-xs text-slate-700">
          <strong className="text-slate-900">Doctor&apos;s Advice / Precautions:</strong> {rx.notes}
        </div>
      ) : null}

      {/* Signature Footer */}
      <div className="pt-8 flex items-end justify-between gap-4 text-xs text-slate-600">
        <div>
          <p className="text-[11px] text-slate-500">
            Generated from {clinicName} · Keep out of reach of children.
          </p>
        </div>
        <div className="text-center border-t border-slate-400 pt-1.5 px-6 min-w-[180px]">
          <p className="font-medium text-slate-900">{rx.dentistName ?? 'Attending Dentist'}</p>
          <p className="text-[11px] text-slate-500">Signature &amp; Stamp</p>
        </div>
      </div>
    </div>
  );
}

/**
 * Displays a crisp prescription preview dialog and isolates print output to the clinic letterhead.
 */
export function PrescriptionPrintSheet({
  rx,
  onClose,
  autoPrint = false,
  patientName,
  patientChartNumber,
  patientDob,
  patientSex,
  patientPhone,
  patientAllergies,
  clinicName,
  clinicPhone,
  clinicAddress,
  clinicLicense,
}: PrescriptionPrintSheetProps) {
  const [mounted, setMounted] = React.useState(false);
  const autoPrintedIdRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  React.useEffect(() => {
    if (!rx) {
      autoPrintedIdRef.current = null;
      return;
    }
    if (!autoPrint || !mounted || autoPrintedIdRef.current === rx.id) return;
    autoPrintedIdRef.current = rx.id;
    const timer = window.setTimeout(() => {
      window.print();
    }, 120);
    return () => window.clearTimeout(timer);
  }, [rx, autoPrint, mounted]);

  const letterhead = rx ? (
    <PrescriptionLetterhead
      rx={rx}
      patientName={patientName}
      patientChartNumber={patientChartNumber}
      patientDob={patientDob}
      patientSex={patientSex}
      patientPhone={patientPhone}
      patientAllergies={patientAllergies}
      clinicName={clinicName}
      clinicPhone={clinicPhone}
      clinicAddress={clinicAddress}
      clinicLicense={clinicLicense}
    />
  ) : null;

  return (
    <>
      <ResponsiveSheet
        open={Boolean(rx)}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        desktopMode="dialog"
        size="lg"
        title={rx ? `Prescription ${rx.rxNumber}` : 'Prescription'}
        description={`Clinic letterhead ready to print or save as PDF for ${patientName}.`}
        footer={
          <div className="flex items-center justify-end gap-2 print:hidden">
            <Button type="button" variant="secondary" onClick={onClose}>
              Close
            </Button>
            <Button type="button" onClick={() => window.print()}>
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span>Print / Save PDF</span>
            </Button>
          </div>
        }
      >
        {letterhead}
      </ResponsiveSheet>

      {mounted && rx
        ? createPortal(<div className="rx-print-portal">{letterhead}</div>, document.body)
        : null}
    </>
  );
}
