import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { DashboardResponse } from '../../shared/dashboard';
import { compactCount, count, day, rate } from './format';

type Point = DashboardResponse['dailyTrend'][number];
type Metric = 'requests' | 'errorRate';

export default function Trend({ points, metric, onMetricChange }: {
  points: Point[];
  metric: Metric;
  onMetricChange: (metric: Metric) => void;
}) {
  const isRate = metric === 'errorRate';
  const pointsWithData = points.some(point => point[metric] !== null);
  return (
    <section className="card chart-card" aria-labelledby="trend-title">
      <div className="section-head">
        <div>
          <h2 id="trend-title">Daily trend</h2>
          <p>{isRate ? 'Share of observed requests that failed each day' : 'Requests recorded each day in the selected scope'}</p>
        </div>
        <div className="segments" aria-label="Trend metric">
          <button type="button" aria-pressed={!isRate} onClick={() => onMetricChange('requests')}>Requests</button>
          <button type="button" aria-pressed={isRate} onClick={() => onMetricChange('errorRate')}>Error rate</button>
        </div>
      </div>
      {pointsWithData ? (
        <div className="chart" aria-label={isRate ? 'Daily request error rate chart' : 'Daily request volume chart'}>
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <AreaChart data={points} margin={{ top: 12, right: 12, bottom: 4, left: 0 }}>
              <CartesianGrid vertical={false} stroke="#e7ebf3" />
              <XAxis dataKey="date" tickFormatter={day} minTickGap={28} tickLine={false} axisLine={false}
                tick={{ fill: '#566580', fontSize: 12 }} tickMargin={9} />
              <YAxis tickFormatter={isRate ? rate : compactCount} tickLine={false} axisLine={false}
                tick={{ fill: '#566580', fontSize: 12 }} width={53} tickMargin={6} />
              <Tooltip
                labelFormatter={value => {
                  const point = points.find(entry => entry.date === value);
                  return point ? `${day(point.date)} · ${point.observed}/${point.expected} services` : '';
                }}
                formatter={value => [typeof value === 'number' ? (isRate ? rate(value) : count(value)) : 'Unavailable',
                  isRate ? 'Error rate' : 'Requests']}
                contentStyle={{ borderRadius: 12, borderColor: '#dce3ef' }}
              />
              {points.filter(point => point.observed > 0 && point.observed < point.expected).map(point => (
                <ReferenceLine key={point.date} x={point.date} stroke="#b97417"
                  strokeWidth={2} strokeDasharray="4 4" />
              ))}
              <Area type="linear" dataKey={metric} stroke="#5046df" fill="#eceaff" strokeWidth={2.5}
                dot={points.length < 4} connectNulls={false} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : <p className="empty-chart">This metric is unavailable for the selected filters.</p>}
      {points.some(point => point.observed < point.expected) && (
        <p className="chart-note">Incomplete days have a dashed marker. Days without observations appear as gaps.</p>
      )}
    </section>
  );
}
