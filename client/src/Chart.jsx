import React from 'react'
import { Link } from 'react-router-dom'
import { PieChart, Pie, Tooltip, ResponsiveContainer } from 'recharts'
export default function Chart({ status, severity, total, colors }) {
  const [name, set] = React.useState('status')
  const counts = name === 'status' ? status : severity
  const data = Object.entries(counts).map(([name, value]) => ({
    name,
    value,
    fill: colors[name],
  }))
  return (
    <section className="panel breakdown">
      <div className="panel-head">
        <h2>Breakdown</h2>
        <select
          aria-label="Group incidents by"
          value={name}
          onChange={(e) => set(e.target.value)}
        >
          <option value="status">Status</option>
          <option value="severity">Severity</option>
        </select>
      </div>
      <div className="chart">
        <div className="donut relative h-44 min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart aria-label={'Incident distribution by ' + name}>
              <Pie
                data={total ? data : [{ value: 1, fill: '#e2e9ee' }]}
                dataKey="value"
                innerRadius="74%"
                outerRadius="93%"
                stroke="#ffffff"
                strokeWidth={3}
                isAnimationActive={false}
              />
              {total > 0 && (
                <Tooltip
                  content={({ payload }) =>
                    payload?.length ? (
                      <b className="tip">
                        {payload[0].name} · {payload[0].value}
                      </b>
                    ) : null
                  }
                />
              )}
            </PieChart>
          </ResponsiveContainer>
          <div className="center">
            {total}
            <small>Total</small>
          </div>
        </div>
        <div>
          {data.map((d) => (
            <Link
              className="legend"
              key={d.name}
              to={'/incidents?' + name + '=' + encodeURIComponent(d.name)}
            >
              <i style={{ background: d.fill }} />
              {d.name}
              <b>{d.value}</b>
            </Link>
          ))}
        </div>
      </div>
    </section>
  )
}
