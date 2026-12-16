import React from 'react'
import { Link } from 'react-router-dom'
import { PieChart, Pie, Tooltip, ResponsiveContainer } from 'recharts'
export default function Chart({ name, counts, total, colors }) {
  const data = Object.entries(counts).map(([name, value]) => ({
    name,
    value,
    fill: colors[name],
  }))
  return (
    <section className="panel">
      <h2>Incidents by {name}</h2>
      <div className="chart">
        <div className="relative h-44 min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={total ? data : [{ value: 1, fill: '#303947' }]}
                dataKey="value"
                innerRadius="66%"
                outerRadius="93%"
                stroke="#141c28"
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
