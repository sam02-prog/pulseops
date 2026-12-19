import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

function formatTime(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function formatFull(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString();
}

export default function LatencyChart({ logs = [] }) {
  if (!logs.length) {
    return <div className="empty">No health logs yet. Run a check to see latency data.</div>;
  }

  const data = logs.map((log) => ({
    time: formatTime(log.checkedAt),
    fullTime: formatFull(log.checkedAt),
    latencyMs: log.latencyMs,
  }));

  return (
    <div className="chart-wrap">
      <ResponsiveContainer width="100%" height={260}>
        <LineChart data={data} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="time" tick={{ fontSize: 12 }} minTickGap={20} />
          <YAxis
            tick={{ fontSize: 12 }}
            label={{ value: 'ms', angle: -90, position: 'insideLeft' }}
          />
          <Tooltip
            labelFormatter={(_, payload) => payload?.[0]?.payload?.fullTime || ''}
            formatter={(value) => [`${value} ms`, 'Latency']}
          />
          <Line
            type="monotone"
            dataKey="latencyMs"
            stroke="#0d9488"
            strokeWidth={2}
            dot={{ r: 2 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
