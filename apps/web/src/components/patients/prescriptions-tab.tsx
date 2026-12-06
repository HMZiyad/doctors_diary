'use client';

import * as React from 'react';
import type { PrescriptionRecord } from '@dental-crm/shared';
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
  SkeletonCard,
  useToast,
} from '@dental-crm/ui';
import { AlertTriangle, Pill, Plus, Printer, Trash2 } from 'lucide-react';
import { PrescriptionComposerSheet } from '@/components/patients/prescription-composer-sheet';
import { PrescriptionPrintSheet } from '@/components/patients/prescription-print-sheet';
import { prescriptionsApi } from '@/lib/api';

interface PrescriptionsTabProps {
  patientId: string;
  patientName: string;
  patientChartNumber: string;
  patientDob?: string | null;
  patientSex?: string | null;
  patientPhone?: string | null;
  patientAllergies: string[];
  clinicName: string;
  clinicPhone?: string | null;
  clinicAddress?: string | null;
  clinicLicense?: string | null;
  canWrite: boolean;
  autoOpenWrite?: boolean;
  onAutoOpenHandled?: () => void;
  refreshTrigger?: number;
}

export function PrescriptionsTab({
  patientId,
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
  canWrite,
  autoOpenWrite = false,
  onAutoOpenHandled,
  refreshTrigger = 0,
}: PrescriptionsTabProps) {
  const { toast } = useToast();
  const [items, setItems] = React.useState<PrescriptionRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [writeOpen, setWriteOpen] = React.useState(false);
  const [printRx, setPrintRx] = React.useState<PrescriptionRecord | null>(null);
  const [autoPrint, setAutoPrint] = React.useState(false);

  const loadPrescriptions = React.useCallback(async () => {
    setLoading(true);
    try {
      const data = await prescriptionsApi.listPatientPrescriptions(patientId);
      setItems(data);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  React.useEffect(() => {
    void loadPrescriptions();
  }, [loadPrescriptions, refreshTrigger]);

  React.useEffect(() => {
    if (autoOpenWrite && canWrite) {
      setWriteOpen(true);
      onAutoOpenHandled?.();
    }
  }, [autoOpenWrite, canWrite, onAutoOpenHandled]);

  const handleDelete = async (id: string) => {
    try {
      await prescriptionsApi.deletePrescription(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
      toast({ title: 'Prescription removed', tone: 'default' });
    } catch (err) {
      toast({
        title: 'Unable to remove prescription',
        description: err instanceof Error ? err.message : 'Error deleting Rx.',
        tone: 'danger',
      });
    }
  };

  if (loading) {
    return <SkeletonCard />;
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Pill className="h-5 w-5 text-[var(--color-primary)]" aria-hidden="true" />
              <span>Prescriptions ({items.length})</span>
            </CardTitle>
            <CardDescription>
              Electronic Rx writing with allergy cross-checking and printable clinic letterhead.
            </CardDescription>
          </div>
          {canWrite ? (
            <Button type="button" onClick={() => setWriteOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Write Prescription</span>
            </Button>
          ) : null}
        </CardHeader>
        <CardContent>
          {items.length === 0 ? (
            <EmptyState
              icon={<Pill className="h-6 w-6" aria-hidden="true" />}
              title="No prescriptions written yet"
              description="Write an antibiotic, analgesic, or oral rinse Rx using quick dental templates."
              action={
                canWrite ? (
                  <Button type="button" onClick={() => setWriteOpen(true)}>
                    Write First Rx
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="space-y-3">
              {items.map((rx) => (
                <div
                  key={rx.id}
                  className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold text-sm text-[var(--color-text-primary)]">
                          {rx.rxNumber}
                        </span>
                        <Badge tone="info">{new Date(rx.prescribedAt).toLocaleDateString()}</Badge>
                        {rx.allergyWarnings.length > 0 ? (
                          <Badge
                            tone="danger"
                            icon={<AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />}
                          >
                            {rx.allergyWarnings.length} allergy warning
                          </Badge>
                        ) : null}
                      </div>
                      {rx.diagnosis ? (
                        <p className="text-sm font-medium text-[var(--color-text-primary)] mt-1">
                          Dx: {rx.diagnosis}
                        </p>
                      ) : null}
                      <p className="text-xs text-[var(--color-text-secondary)]">
                        Prescribed by {rx.dentistName ?? 'Clinic Dentist'}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setAutoPrint(false);
                          setPrintRx(rx);
                        }}
                      >
                        <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Print Rx</span>
                      </Button>
                      {canWrite ? (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          aria-label={`Delete ${rx.rxNumber}`}
                          onClick={() => void handleDelete(rx.id)}
                        >
                          <Trash2
                            className="h-4 w-4 text-[var(--color-danger)]"
                            aria-hidden="true"
                          />
                        </Button>
                      ) : null}
                    </div>
                  </div>

                  {rx.allergyWarnings.length > 0 ? (
                    <AlertBanner tone="danger" title="Recorded Allergy Alert">
                      {rx.allergyWarnings.join(' ')}
                    </AlertBanner>
                  ) : null}

                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-[var(--color-border)] text-left text-xs text-[var(--color-text-secondary)]">
                          <th className="py-1.5 pr-3 font-medium">Medication</th>
                          <th className="py-1.5 pr-3 font-medium">Dosage</th>
                          <th className="py-1.5 pr-3 font-medium">Frequency</th>
                          <th className="py-1.5 pr-3 font-medium">Duration</th>
                          <th className="py-1.5 font-medium">Instructions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rx.items.map((item, idx) => (
                          <tr key={idx} className="border-b border-[var(--color-border)]/50">
                            <td className="py-1.5 pr-3 font-medium">{item.drugName}</td>
                            <td className="py-1.5 pr-3">{item.dosage}</td>
                            <td className="py-1.5 pr-3">{item.frequency}</td>
                            <td className="py-1.5 pr-3">{item.duration}</td>
                            <td className="py-1.5 text-xs text-[var(--color-text-secondary)]">
                              {item.instructions || '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {rx.notes ? (
                    <p className="text-xs text-[var(--color-text-secondary)]">Notes: {rx.notes}</p>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <PrescriptionComposerSheet
        open={writeOpen}
        onOpenChange={setWriteOpen}
        patient={{
          id: patientId,
          name: patientName,
          chartNumber: patientChartNumber,
          dob: patientDob,
          sex: patientSex,
          phone: patientPhone,
          allergies: patientAllergies,
        }}
        onSaved={(created, meta) => {
          setItems((prev) => [created, ...prev]);
          if (meta.printAfterSave) {
            setAutoPrint(true);
            setPrintRx(created);
          }
        }}
      />

      <PrescriptionPrintSheet
        rx={printRx}
        autoPrint={autoPrint}
        onClose={() => {
          setPrintRx(null);
          setAutoPrint(false);
        }}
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
    </div>
  );
}
