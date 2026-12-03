'use client';

import * as React from 'react';
import {
  ADULT_FDI_TEETH,
  PRIMARY_FDI_TEETH,
  formatToothCode,
  type FdiToothCode,
  type ToothNumberingSystem,
  type ToothStateSummary,
  type ToothSurface,
  type ToothVisualCategory,
} from '@dental-crm/shared';
import { cn } from '@dental-crm/ui';

export type DentitionMode = 'adult' | 'primary' | 'mixed';
export type ToothViewMode = 'crown' | 'root';

const CATEGORY_STYLES: Record<
  ToothVisualCategory,
  { stroke: string; fill: string; badgeText?: string; badgeColor?: string; dashed?: boolean }
> = {
  healthy: { stroke: 'var(--color-border)', fill: 'var(--color-surface)' },
  condition_existing: {
    stroke: 'var(--color-danger)',
    fill: 'var(--color-danger-soft)',
    badgeText: '!',
    badgeColor: 'var(--color-danger)',
  },
  restoration_existing: {
    stroke: 'var(--color-info)',
    fill: 'var(--color-info-soft)',
    badgeText: 'R',
    badgeColor: 'var(--color-info)',
  },
  planned: {
    stroke: 'var(--color-warning)',
    fill: 'var(--color-warning-soft)',
    badgeText: '•',
    badgeColor: 'var(--color-warning)',
    dashed: true,
  },
  completed: {
    stroke: 'var(--color-success)',
    fill: 'var(--color-success-soft)',
    badgeText: '✓',
    badgeColor: 'var(--color-success)',
  },
  missing: {
    stroke: 'var(--color-text-secondary)',
    fill: 'var(--color-surface-subtle)',
    badgeText: '✕',
    badgeColor: 'var(--color-text-secondary)',
  },
};

function surfaceFill(summary: ToothStateSummary | undefined, surface: ToothSurface): string {
  const entries = summary?.surfaces[surface] ?? summary?.surfaces['ALL'];
  if (!entries || entries.length === 0) return 'transparent';
  const latest = entries[entries.length - 1];
  if (!latest) return 'transparent';
  if (latest.status === 'planned') return 'rgba(224, 161, 0, 0.45)';
  if (latest.status === 'completed') return 'rgba(46, 158, 107, 0.45)';
  if (latest.entryType === 'condition') return 'rgba(214, 69, 69, 0.45)';
  return 'rgba(59, 130, 196, 0.45)';
}

function ToothTile({
  toothCode,
  isUpper,
  numberingSystem,
  viewMode,
  summary,
  selected,
  onSelect,
}: {
  toothCode: FdiToothCode;
  isUpper: boolean;
  numberingSystem: ToothNumberingSystem;
  viewMode: ToothViewMode;
  summary: ToothStateSummary | undefined;
  selected: boolean;
  onSelect: (code: FdiToothCode) => void;
}) {
  const category = summary?.visualCategory ?? 'healthy';
  const style = CATEGORY_STYLES[category];
  const displayLabel = formatToothCode(toothCode, numberingSystem);
  const count = summary?.activeEntries.length ?? 0;

  return (
    <button
      type="button"
      onClick={() => onSelect(toothCode)}
      aria-pressed={selected}
      aria-label={`Tooth ${displayLabel} (FDI ${toothCode}): ${category.replace('_', ' ')}${count > 0 ? `, ${count} entries` : ''}`}
      className={cn(
        'group flex flex-col items-center gap-1 p-1.5 rounded-[var(--radius-control)] min-w-[44px] min-h-[44px] border transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-focus-ring)]',
        selected
          ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] ring-2 ring-[var(--color-primary)]'
          : 'border-transparent hover:bg-[var(--color-surface-subtle)]',
      )}
    >
      {isUpper ? (
        <span className="text-[11px] font-semibold tabular-nums text-[var(--color-text-primary)]">
          {displayLabel}
        </span>
      ) : null}

      <svg viewBox="0 0 40 52" className="w-9 h-11 shrink-0" aria-hidden="true">
        {/* Optional root silhouette when Root View is active */}
        {viewMode === 'root' ? (
          isUpper ? (
            <path
              d="M12 20 L15 3 L20 16 L25 3 L28 20 Z"
              fill="none"
              stroke={style.stroke}
              strokeWidth="1.5"
              strokeDasharray={style.dashed ? '3 2' : undefined}
            />
          ) : (
            <path
              d="M12 32 L15 49 L20 36 L25 49 L28 32 Z"
              fill="none"
              stroke={style.stroke}
              strokeWidth="1.5"
              strokeDasharray={style.dashed ? '3 2' : undefined}
            />
          )
        ) : null}

        {/* Crown 5-surface diagram */}
        <g
          transform={
            viewMode === 'root'
              ? isUpper
                ? 'translate(0, 14)'
                : 'translate(0, -2)'
              : 'translate(0, 8)'
          }
        >
          <rect
            x="4"
            y="2"
            width="32"
            height="32"
            rx="7"
            fill={style.fill}
            stroke={selected ? 'var(--color-primary)' : style.stroke}
            strokeWidth={selected ? '2.5' : '1.75'}
            strokeDasharray={style.dashed ? '4 2' : undefined}
          />
          {/* Surface overlays: B (top), L (bottom), M (left), D (right), O/I (center) */}
          <polygon points="6,4 34,4 27,11 13,11" fill={surfaceFill(summary, 'B')} />
          <polygon points="6,32 34,32 27,25 13,25" fill={surfaceFill(summary, 'L')} />
          <polygon points="6,4 13,11 13,25 6,32" fill={surfaceFill(summary, 'M')} />
          <polygon points="34,4 27,11 27,25 34,32" fill={surfaceFill(summary, 'D')} />
          <rect
            x="13"
            y="11"
            width="14"
            height="14"
            rx="3"
            fill={
              surfaceFill(summary, 'O') !== 'transparent'
                ? surfaceFill(summary, 'O')
                : surfaceFill(summary, 'I')
            }
            stroke={style.stroke}
            strokeWidth="0.9"
          />
          {summary?.isMissing ? (
            <path
              d="M8 6 L32 30 M32 6 L8 30"
              stroke="var(--color-text-secondary)"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          ) : null}
        </g>

        {/* Non-color status symbol badge */}
        {style.badgeText ? (
          <g>
            <circle cx="33" cy="8" r="6" fill={style.badgeColor ?? 'var(--color-primary)'} />
            <text x="33" y="11" textAnchor="middle" fontSize="8" fontWeight="bold" fill="#ffffff">
              {style.badgeText}
            </text>
          </g>
        ) : null}
      </svg>

      {!isUpper ? (
        <span className="text-[11px] font-semibold tabular-nums text-[var(--color-text-primary)]">
          {displayLabel}
        </span>
      ) : null}
    </button>
  );
}

export function OdontogramChart({
  dentition,
  numberingSystem,
  viewMode,
  teethState,
  selectedTeeth,
  onToggleTooth,
}: {
  dentition: DentitionMode;
  numberingSystem: ToothNumberingSystem;
  viewMode: ToothViewMode;
  teethState: Record<string, ToothStateSummary>;
  selectedTeeth: readonly FdiToothCode[];
  onToggleTooth: (toothCode: FdiToothCode) => void;
}) {
  const upperAdult = ADULT_FDI_TEETH.slice(0, 16);
  const lowerAdult = ADULT_FDI_TEETH.slice(16, 32);
  const upperPrimary = PRIMARY_FDI_TEETH.slice(0, 10);
  const lowerPrimary = PRIMARY_FDI_TEETH.slice(10, 20);

  const renderArchRow = (codes: readonly FdiToothCode[], isUpper: boolean, label: string) => (
    <div className="space-y-1">
      <p className="text-xs font-medium text-[var(--color-text-secondary)] px-1">{label}</p>
      <div className="overflow-x-auto pb-1">
        <div className="inline-flex items-center gap-0.5 min-w-max mx-auto">
          {codes.map((code, idx) => (
            <React.Fragment key={code}>
              {idx === codes.length / 2 ? (
                <div
                  className="w-px h-12 bg-[var(--color-border)] mx-1.5 shrink-0"
                  aria-hidden="true"
                />
              ) : null}
              <ToothTile
                toothCode={code}
                isUpper={isUpper}
                numberingSystem={numberingSystem}
                viewMode={viewMode}
                summary={teethState[code]}
                selected={selectedTeeth.includes(code)}
                onSelect={onToggleTooth}
              />
            </React.Fragment>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {dentition === 'adult' || dentition === 'mixed'
        ? renderArchRow(upperAdult, true, 'Upper Arch (Permanent)')
        : null}
      {dentition === 'primary' || dentition === 'mixed'
        ? renderArchRow(upperPrimary, true, 'Upper Arch (Primary)')
        : null}

      <div className="border-t border-dashed border-[var(--color-border)] my-2" />

      {dentition === 'primary' || dentition === 'mixed'
        ? renderArchRow(lowerPrimary, false, 'Lower Arch (Primary)')
        : null}
      {dentition === 'adult' || dentition === 'mixed'
        ? renderArchRow(lowerAdult, false, 'Lower Arch (Permanent)')
        : null}
    </div>
  );
}
