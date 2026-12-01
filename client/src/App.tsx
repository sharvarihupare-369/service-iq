import { lazy, Suspense, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity, AlertCircle, BarChart3, CalendarDays, ChevronDown, Layers3, TriangleAlert } from 'lucide-react';
import type { DashboardResponse, Filters, QualityIssue } from '../../shared/dashboard';
import { count, day, period, rate } from './format';

const Trend = lazy(() => import('./Trend'));
const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '');

async function fetchDashboard(filters: Filters, signal: AbortSignal): Promise<DashboardResponse> {
  const params = new URLSearchParams();
  if (filters.service) params.set('service', filters.service);
  if (filters.startDate) params.set('startDate', filters.startDate);
  if (filters.endDate) params.set('endDate', filters.endDate);
  const response = await fetch(`${apiBaseUrl}/api/dashboard?${params}`, { signal });
  if (!response.ok) throw new Error('ServiceIQ could not retrieve dashboard data.');
  return response.json();
}

const issueDescriptions: Record<QualityIssue['kind'], string> = {
  invalid: 'Invalid rows excluded',
  duplicate: 'Duplicate rows removed',
  conflict: 'Conflicting rows excluded',
  missing: 'Missing service observation',
  latency: 'Latency unavailable',
  cost: 'Negative cost needs billing context',
};

export default function App() {
  const [service, setService] = useState('');
  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [metric, setMetric] = useState<'requests' | 'errorRate'>('requests');
  const baseline = useQuery({
    queryKey: ['dashboard', '', '', ''],
    queryFn: ({ signal }) => fetchDashboard({}, signal),
  });
  const bounds = baseline.data?.meta;
  const displayedStart = startDate || bounds?.startDate || '';
  const displayedEnd = endDate || bounds?.endDate || '';
  const invalidRange = Boolean(displayedStart && displayedEnd && displayedStart > displayedEnd);
  const filtered = useQuery({
    queryKey: ['dashboard', service, startDate, endDate],
    queryFn: ({ signal }) => fetchDashboard({ service, startDate, endDate }, signal),
    enabled: Boolean(service || startDate || endDate) && !invalidRange,
  });
  const query = service || startDate || endDate ? filtered : baseline;
  const data = query.data;
  const availablePeriod = bounds?.startDate && bounds.endDate
    ? period(bounds.startDate, bounds.endDate) : null;
  const scope = data?.filters.service ?? 'All services';
  const matches = data?.services.filter(row => row.service.includes(search.trim().toLowerCase())) ?? [];
  const hasRecords = Boolean(data?.kpis.observed);

  function resetFilters() {
    setService('');
    setSearch('');
    setStartDate('');
    setEndDate('');
  }

  return (
    <>
      <header className="topbar">
        <div className="shell brand-row">
          <span className="brand-mark"><Activity size={21} aria-hidden="true" /></span>
          <span className="brand">ServiceIQ</span>
          <span className="brand-divider" aria-hidden="true" />
          <span className="workspace-label">Operations dashboard</span>
        </div>
      </header>
      <main className="shell">
        <div className="intro">
          <div>
            <h1>Operations overview</h1>
            <p>Monitor demand, error rates, and the services that need attention.</p>
          </div>
          {availablePeriod && <span className="period"><CalendarDays size={17} aria-hidden="true" />{availablePeriod}</span>}
        </div>

        <section className="card toolbar" aria-label="Dashboard filters">
          <label>Service
            <span className="select-wrap">
              <select value={service} onChange={event => setService(event.target.value)} disabled={!bounds}>
                <option value="">All Services</option>
                {bounds?.services.map(name => <option key={name} value={name}>{name}</option>)}
              </select>
              <ChevronDown size={16} aria-hidden="true" />
            </span>
          </label>
          <label>Start date
            <input type="date" value={displayedStart} disabled={!bounds}
              onChange={event => setStartDate(event.target.value)} aria-invalid={invalidRange} />
          </label>
          <label>End date
            <input type="date" value={displayedEnd} disabled={!bounds}
              onChange={event => setEndDate(event.target.value)} aria-invalid={invalidRange} />
          </label>
          <button className="reset" type="button" onClick={resetFilters} disabled={!service && !search && !startDate && !endDate}>
            Reset filters
          </button>
          {invalidRange && <p className="filter-error" role="alert">Start date must be on or before end date.</p>}
        </section>

        {query.isError && <section className="card status" role="alert">
          <AlertCircle size={22} aria-hidden="true" />
          <div><h2>Dashboard unavailable</h2><p>Check that the API is running and try again.</p></div>
          <button className="primary" type="button" onClick={() => void query.refetch()}>Retry</button>
        </section>}
        {query.isFetching && <p className="update-state" role="status">{bounds ? 'Updating dashboard…' : 'Loading service data…'}</p>}

        {data && !query.isError && !invalidRange && (
          <div className="results" aria-busy={query.isFetching}>
            <section className="kpi-grid" aria-label={`Key metrics for ${scope}`}>
              <article className="card kpi">
                <div className="kpi-label"><span className="metric-icon"><BarChart3 size={18} aria-hidden="true" /></span><h2>Observed requests</h2></div>
                <p className="metric-value">{count(data.kpis.requests)}</p>
                <p className="metric-context">{data.kpis.observed} of {data.kpis.expected} service-days observed</p>
              </article>
              <article className="card kpi">
                <div className="kpi-label"><span className="metric-icon amber"><Activity size={18} aria-hidden="true" /></span><h2>Request error rate</h2></div>
                <p className="metric-value">{rate(data.kpis.errorRate)}</p>
                <p className="metric-context">Share of observed requests with errors</p>
              </article>
              <article className="card kpi">
                <div className="kpi-label"><span className="metric-icon rose"><AlertCircle size={18} aria-hidden="true" /></span><h2>Reported errors</h2></div>
                <p className="metric-value">{count(data.kpis.errors)}</p>
                <p className="metric-context">Errors across the selected period</p>
              </article>
            </section>

            {hasRecords ? (
              <>
                {data.insights.length > 0 && <section className="card insights" aria-labelledby="insight-title">
                  <div className="insight-heading"><TriangleAlert size={19} aria-hidden="true" /><h2 id="insight-title">Worth investigating</h2></div>
                  {data.insights.map(insight => <div className="insight" key={insight.service}>
                    <p><strong>{insight.service}</strong> error rate rose from {rate(insight.previousRate)} to <strong>{rate(insight.currentRate)}</strong>.</p>
                    <p>{period(insight.previousStart, insight.previousEnd)} vs. {period(insight.currentStart, insight.currentEnd)} · {count(insight.additionalErrors)} more errors than expected at the prior rate.</p>
                  </div>)}
                </section>}
                <Suspense fallback={<p className="card empty-chart" role="status">Loading daily trend…</p>}>
                  <Trend points={data.dailyTrend} metric={metric} onMetricChange={setMetric} />
                </Suspense>
                <section className="card table-card" aria-labelledby="breakdown-title">
                  <div className="section-head">
                    <div><h2 id="breakdown-title">Service breakdown</h2><p>Sorted by reported errors, highest first.</p></div>
                    <label className="table-search">Find a service
                      <input type="search" placeholder="Search services" value={search}
                        onChange={event => setSearch(event.target.value)} />
                    </label>
                  </div>
                  {matches.length ? <div className="table-scroll" tabIndex={0} role="region" aria-label="Service metrics">
                    <table>
                      <thead><tr>
                        <th scope="col">Service</th><th scope="col">Requests</th><th scope="col">Errors</th>
                        <th scope="col">Error rate</th><th scope="col">Median daily p95</th><th scope="col">Observed days</th>
                      </tr></thead>
                      <tbody>{matches.map(row => <tr key={row.service}>
                        <th scope="row"><Layers3 size={15} aria-hidden="true" />{row.service}</th>
                        <td>{count(row.requests)}</td><td>{count(row.errors)}</td><td>{rate(row.errorRate)}</td>
                        <td title={`${row.latencyObservations} daily latency observations`}>
                          {row.medianDailyP95 === null ? '—' : `${row.medianDailyP95.toLocaleString('en-US')} ms`}
                        </td>
                        <td className={row.observed < row.expected ? 'partial' : undefined}>{row.observed} / {row.expected}</td>
                      </tr>)}</tbody>
                    </table>
                  </div> : <p className="empty-chart">No services match your search.</p>}
                </section>
              </>
            ) : <section className="card status"><div><h2>No usage observations</h2><p>Choose a different service or date range to see results.</p></div></section>}

            <section className="quality" aria-labelledby="quality-title">
              <AlertCircle size={18} aria-hidden="true" />
              <div>
                <h2 id="quality-title">Data quality</h2>
                <p>{data.quality.usable} of {data.quality.raw} source rows used · {data.quality.normalized} service name normalized · {data.quality.excluded} rows excluded across the dataset.</p>
                {data.quality.issues.length > 0 && <details>
                  <summary>View issues in this selection</summary>
                  <ul>{data.quality.issues.map((issue, index) => <li key={index}>
                    {issue.date && `${day(issue.date)} · `}{issue.service && `${issue.service} · `}
                    {issueDescriptions[issue.kind]}{issue.count > 1 && ` (${issue.count})`}
                  </li>)}</ul>
                </details>}
              </div>
            </section>
          </div>
        )}
      </main>
    </>
  );
}
