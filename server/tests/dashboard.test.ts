import { describe, expect, it } from 'vitest';
import { datesBetween, isDate, processData } from '../src/data.js';
import { buildDashboard } from '../src/dashboard.js';

const row = {
  date: '2026-10-01', service: 'example', region: 'test-region',
  requests: 100, errors: 10, p95_ms: 80, cost_usd: 4,
};

describe('usage processing', () => {
  it('normalizes casing, excludes duplicates and conflicts, and retains null latency', () => {
    const conflict = { ...row, date: '2026-10-02' };
    const data = processData([
      { ...row, service: 'Example', p95_ms: null },
      { ...row, service: 'Example', p95_ms: null },
      conflict, { ...conflict, service: 'Example', requests: 200 },
    ]);
    expect(data.meta.services).toEqual(['example']);
    expect(data.quality).toMatchObject({ raw: 4, usable: 1, normalized: 3, excluded: 3 });
    expect(data.quality.issues.map(issue => issue.kind)).toEqual(
      expect.arrayContaining(['duplicate', 'conflict', 'latency']),
    );
    const dashboard = buildDashboard(data);
    expect(dashboard.kpis).toMatchObject({ requests: 100, observed: 1, expected: 2 });
    expect(dashboard.dailyTrend[1]).toMatchObject({ requests: null, observed: 0 });
    expect(dashboard.services[0].medianDailyP95).toBeNull();
  });

  it('weights error rates and applies service and inclusive date filters', () => {
    const data = processData([
      row,
      { ...row, date: '2026-10-02', requests: 900, errors: 18 },
      { ...row, service: 'other', requests: 100, errors: 100 },
    ]);
    expect(buildDashboard(data, { service: 'example' }).kpis.errorRate).toBeCloseTo(0.028);
    const result = buildDashboard(data, { service: 'example', startDate: '2026-10-02', endDate: '2026-10-02' });
    expect(result.kpis).toMatchObject({ requests: 900, errors: 18, errorRate: 0.02, expected: 1 });
    expect(result.dailyTrend.map(point => point.date)).toEqual(['2026-10-02']);
  });

  it('distinguishes zero counts from empty results and validates real calendar dates', () => {
    expect(isDate('2026-02-30')).toBe(false);
    expect(buildDashboard(processData([])).kpis).toEqual({
      requests: null, errors: null, errorRate: null, observed: 0, expected: 0,
    });
    const data = processData([{ ...row, requests: 0, errors: 0 }, { ...row, requests: -1 }]);
    expect(data.quality.excluded).toBe(1);
    expect(buildDashboard(data).kpis).toMatchObject({ requests: 0, errors: 0, errorRate: null });
    expect(buildDashboard(data, { startDate: '2026-11-01' }).dailyTrend).toEqual([]);
  });

  it('reports material week-over-week degradation only with complete, comparable windows', () => {
    const dates = datesBetween('2026-10-01', '2026-10-14');
    const rows = dates.map((date, index) => ({ ...row, date, requests: 1_000, errors: index < 7 ? 10 : 40 }));
    const result = buildDashboard(processData(rows));
    expect(result.insights).toEqual([{
      service: 'example', previousStart: '2026-10-01', previousEnd: '2026-10-07',
      currentStart: '2026-10-08', currentEnd: '2026-10-14',
      previousRate: 0.01, currentRate: 0.04, additionalErrors: 210,
    }]);
    expect(buildDashboard(processData(rows.filter((_, index) => index !== 4))).insights).toEqual([]);
    expect(buildDashboard(processData(rows), { endDate: '2026-10-13' }).insights).toEqual([]);
    expect(buildDashboard(processData(rows.map(sample => ({ ...sample, requests: 100 })))).insights).toEqual([]);
  });
});
