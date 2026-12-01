import type { DashboardResponse } from '../../shared/dashboard.js';
import type { Dataset } from './data.js';

const DAYS_PER_WINDOW = 7;
const MIN_REQUESTS = 1_000;
const MIN_RATE_INCREASE = 0.005;
const MIN_ADDITIONAL_ERRORS = 100;

export function findInsights(
  rows: Dataset['records'], serviceNames: string[], dates: string[],
): DashboardResponse['insights'] {
  const insights: DashboardResponse['insights'] = [];
  if (dates.length < DAYS_PER_WINDOW * 2) return insights;

  const current = dates.slice(-DAYS_PER_WINDOW);
  const previous = dates.slice(-DAYS_PER_WINDOW * 2, -DAYS_PER_WINDOW);
  const windowMetrics = (service: string, window: string[]) => {
    const samples = rows.filter(row => row.service === service && window.includes(row.date));
    const requests = samples.reduce((sum, row) => sum + row.requests, 0);
    if (new Set(samples.map(row => row.date)).size !== DAYS_PER_WINDOW || requests < MIN_REQUESTS) return null;
    const errors = samples.reduce((sum, row) => sum + row.errors, 0);
    return { requests, errors, rate: errors / requests };
  };

  for (const service of serviceNames) {
    const before = windowMetrics(service, previous);
    const after = windowMetrics(service, current);
    if (!before || !after) continue;
    const additionalErrors = Math.round(after.errors - after.requests * before.rate);
    if (after.rate - before.rate < MIN_RATE_INCREASE || additionalErrors < MIN_ADDITIONAL_ERRORS) continue;

    insights.push({
      service,
      previousStart: previous[0],
      previousEnd: previous[DAYS_PER_WINDOW - 1],
      currentStart: current[0],
      currentEnd: current[DAYS_PER_WINDOW - 1],
      previousRate: before.rate,
      currentRate: after.rate,
      additionalErrors,
    });
  }
  return insights.sort((a, b) => b.additionalErrors - a.additionalErrors);
}
