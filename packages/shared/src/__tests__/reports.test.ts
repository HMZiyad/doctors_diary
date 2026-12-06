import { describe, expect, it } from 'vitest';
import { reportExportQuerySchema, reportsFilterSchema } from '../reports';

describe('reports shared schemas', () => {
  it('defaults filter preset to month and validates YYYY-MM-DD ranges', () => {
    const parsed = reportsFilterSchema.parse({});
    expect(parsed.preset).toBe('month');

    const custom = reportsFilterSchema.parse({
      preset: 'custom',
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
      groupBy: 'day',
    });
    expect(custom.dateFrom).toBe('2026-12-01');
    expect(custom.groupBy).toBe('day');
  });

  it('rejects reversed date ranges and invalid export datasets', () => {
    expect(() =>
      reportsFilterSchema.parse({
        preset: 'custom',
        dateFrom: '2026-12-15',
        dateTo: '2026-12-01',
      }),
    ).toThrow(/on or before end date/i);

    expect(() =>
      reportExportQuerySchema.parse({
        dataset: 'invalid_set',
      }),
    ).toThrow();
  });
});
