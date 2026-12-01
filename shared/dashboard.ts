export interface Filters {
  service?: string;
  startDate?: string;
  endDate?: string;
}

export interface Metrics {
  requests: number | null;
  errors: number | null;
  errorRate: number | null;
  observed: number;
  expected: number;
}

export interface QualityIssue {
  kind: 'invalid' | 'duplicate' | 'conflict' | 'missing' | 'latency' | 'cost';
  date?: string;
  service?: string;
  count: number;
}

export interface DashboardResponse {
  meta: {
    services: string[];
    startDate: string | null;
    endDate: string | null;
  };
  filters: Filters;
  kpis: Metrics;
  dailyTrend: (Metrics & { date: string })[];
  services: (Metrics & { service: string; medianDailyP95: number | null; latencyObservations: number })[];
  quality: {
    raw: number;
    usable: number;
    normalized: number;
    excluded: number;
    issues: QualityIssue[];
  };
  insights: {
    service: string;
    previousStart: string;
    previousEnd: string;
    currentStart: string;
    currentEnd: string;
    previousRate: number;
    currentRate: number;
    additionalErrors: number;
  }[];
}
