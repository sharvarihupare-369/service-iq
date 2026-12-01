import type { DashboardResponse, QualityIssue } from '../../shared/dashboard.js';

interface Observation {
  date: string;
  service: string;
  region: string;
  requests: number;
  errors: number;
  p95_ms: number | null;
  cost_usd: number;
}

export function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function shiftDate(date: string, offset: number): string {
  const day = new Date(date);
  day.setUTCDate(day.getUTCDate() + offset);
  return day.toISOString().split('T')[0];
}

export function datesBetween(start: string, end: string): string[] {
  const dates: string[] = [];
  for (let date = start; date <= end; date = shiftDate(date, 1)) {
    dates.push(date);
    if (date === end) break;
  }
  return dates;
}

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

function parseObservation(value: unknown): Observation | null {
  if (typeof value !== 'object' || value === null) return null;
  const { date, service, region, requests, errors, p95_ms, cost_usd } = value as Record<string, unknown>;
  if (!isDate(date) || typeof service !== 'string' || !service.trim() ||
      typeof region !== 'string' || !region.trim() || !isCount(requests) ||
      !isCount(errors) || errors > requests || typeof cost_usd !== 'number' ||
      !Number.isFinite(cost_usd) || (p95_ms !== null && !isCount(p95_ms))) return null;
  return { date, service, region, requests, errors, p95_ms, cost_usd };
}

export function processData(raw: unknown) {
  if (!Array.isArray(raw)) throw new Error('The usage dataset must be an array.');
  const groups = new Map<string, Observation[]>();
  const signatures = new Set<string>();
  const issues: QualityIssue[] = [];
  let normalized = 0;
  let excluded = 0;

  for (const value of raw) {
    const row = parseObservation(value);
    if (!row) {
      excluded++;
      issues.push({ kind: 'invalid', count: 1 });
      continue;
    }
    const signature = JSON.stringify(row);
    const service = row.service.trim().toLowerCase();
    if (service !== row.service) normalized++;
    row.service = service;
    const { date, region } = row;
    if (signatures.has(signature)) {
      excluded++;
      issues.push({ kind: 'duplicate', date, service, count: 1 });
      continue;
    }
    signatures.add(signature);
    const key = JSON.stringify([date, service, region]);
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }

  const records: Observation[] = [];
  const expectedServices = new Set<string>();
  const dates: string[] = [];
  for (const group of groups.values()) {
    const [row] = group;
    const { date, service } = row;
    expectedServices.add(service);
    dates.push(date);
    // A casing-only variation with identical measurements is also an exact duplicate after normalization.
    const distinct = new Set(group.map(item => JSON.stringify(item)));
    if (distinct.size > 1) {
      excluded += group.length;
      issues.push({ kind: 'conflict', date, service, count: group.length });
      continue;
    }
    if (group.length > 1) {
      excluded += group.length - 1;
      issues.push({ kind: 'duplicate', date, service, count: group.length - 1 });
    }
    records.push(row);
    if (row.p95_ms === null) issues.push({ kind: 'latency', date, service, count: 1 });
    if (row.cost_usd < 0) issues.push({ kind: 'cost', date, service, count: 1 });
  }

  dates.sort();
  const meta: DashboardResponse['meta'] = {
    services: [...expectedServices].sort(),
    startDate: dates[0] ?? null,
    endDate: dates.at(-1) ?? null,
  };
  if (meta.startDate && meta.endDate) {
    const observed = new Set(records.map(row => JSON.stringify([row.date, row.service])));
    const conflicts = new Set(issues.filter(issue => issue.kind === 'conflict')
      .map(issue => JSON.stringify([issue.date, issue.service])));
    for (const date of datesBetween(meta.startDate, meta.endDate)) {
      for (const service of meta.services) {
        const key = JSON.stringify([date, service]);
        if (!observed.has(key) && !conflicts.has(key)) issues.push({ kind: 'missing', date, service, count: 1 });
      }
    }
  }
  return { records, meta, quality: { raw: raw.length, usable: records.length, normalized, excluded, issues } };
}

export type Dataset = ReturnType<typeof processData>;
