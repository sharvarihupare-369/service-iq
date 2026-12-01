import type { DashboardResponse, Filters, Metrics } from '../../shared/dashboard.js';
import { datesBetween, type Dataset } from './data.js';
import { findInsights } from './insights.js';

type Rows = Dataset['records'];

export function summarize(rows: Rows, expected: number): Metrics {
  const requests = rows.reduce((sum, row) => sum + row.requests, 0);
  const errors = rows.reduce((sum, row) => sum + row.errors, 0);
  return {
    requests: rows.length ? requests : null,
    errors: rows.length ? errors : null,
    errorRate: requests ? errors / requests : null,
    observed: new Set(rows.map(row => JSON.stringify([row.date, row.service]))).size,
    expected,
  };
}

export function buildDashboard(dataset: Dataset, filters: Filters = {}): DashboardResponse {
  const { meta, quality } = dataset;
  const start = filters.startDate && meta.startDate && filters.startDate > meta.startDate
    ? filters.startDate : meta.startDate;
  const end = filters.endDate && meta.endDate && filters.endDate < meta.endDate
    ? filters.endDate : meta.endDate;
  const dates = start && end ? datesBetween(start, end) : [];
  const serviceNames = filters.service ? [filters.service] : meta.services;
  const rows = dataset.records.filter(row => start && end && row.date >= start && row.date <= end &&
    (!filters.service || row.service === filters.service));

  const services = serviceNames.map(service => {
    const serviceRows = rows.filter(row => row.service === service);
    const values = serviceRows.flatMap(row => row.p95_ms === null ? [] : [row.p95_ms]).sort((a, b) => a - b);
    const middle = Math.floor(values.length / 2);
    const medianDailyP95 = !values.length ? null : values.length % 2 ? values[middle] :
      (values[middle - 1] + values[middle]) / 2;
    return { service, ...summarize(serviceRows, dates.length), medianDailyP95, latencyObservations: values.length };
  }).sort((a, b) => (b.errors ?? -1) - (a.errors ?? -1) || a.service.localeCompare(b.service));

  return {
    meta,
    filters,
    kpis: summarize(rows, serviceNames.length * dates.length),
    dailyTrend: dates.map(date => ({ date, ...summarize(rows.filter(row => row.date === date), serviceNames.length) })),
    services,
    quality: {
      ...quality,
      issues: quality.issues.filter(issue =>
        (!issue.service || !filters.service || issue.service === filters.service) &&
        (!issue.date || ((!filters.startDate || issue.date >= filters.startDate) &&
          (!filters.endDate || issue.date <= filters.endDate)))),
    },
    insights: findInsights(rows, serviceNames, dates),
  };
}
