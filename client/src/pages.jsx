import React, { useContext, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  Layers,
  CircleDot,
  Timer,
  CheckCircle2,
  TriangleAlert,
  Plus,
  ArrowRight,
  Trash2,
  Pencil,
} from 'lucide-react'

import {
  api,
  versionCheck,
  Session,
  Load,
  Heading,
  Select,
  Badge,
  levels,
  states,
  stamp,
  code,
} from './shared'
import IncidentForm from './IncidentForm'

const Chart = React.lazy(() => import('./Chart'))
const colors = {
  Critical: '#ff7587',
  High: '#fdad64',
  Medium: '#a494ff',
  Low: '#64d8df',
  Open: '#64b5ff',
  'In Progress': '#ffc564',
  Resolved: '#46d4a1',
}
function Create() {
  return (
    <Link className="primary" to="/new">
      <Plus />
      New incident
    </Link>
  )
}
function Rows({ items }) {
  if (!items.length)
    return <p className="py-8 text-center">No incidents to show.</p>
  return (
    <table>
      <thead>
        <tr>
          {[
            'Incident',
            'Service',
            'Severity',
            'Status',
            'Assigned to',
            'Created',
          ].map((h) => (
            <th key={h}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {items.map((i) => (
          <tr key={i._id}>
            <td>
              <Link to={'/incidents/' + i._id}>{i.title}</Link>
              <small>{code(i._id)}</small>
            </td>
            <td>{i.service}</td>
            <td>
              <Badge value={i.severity} />
            </td>
            <td>
              <Badge value={i.status} />
            </td>
            <td>{i.assignedTo?.name || 'Unassigned'}</td>
            <td>{stamp(i.createdAt)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
export function Dashboard() {
  return (
    <>
      <Heading title="Dashboard" description="Team incident overview">
        <Create />
      </Heading>
      <Load path="/dashboard/stats">
        {({ status, severity, total, recent }) => (
          <div className="grid gap-5">
            <div className="metrics">
              {['Total incidents', ...states, 'Critical'].map((name, i) => {
                const Icon = [
                  Layers,
                  CircleDot,
                  Timer,
                  CheckCircle2,
                  TriangleAlert,
                ][i]
                return (
                  <Link
                    className="panel"
                    key={name}
                    to={
                      '/incidents' +
                      (i
                        ? '?' +
                          (i === 4 ? 'severity' : 'status') +
                          '=' +
                          encodeURIComponent(name)
                        : '')
                    }
                  >
                    <Icon style={{ color: colors[name] || '#a494ff' }} />
                    {name}
                    <strong>
                      {i === 0
                        ? total
                        : i === 4
                          ? severity.Critical
                          : status[name]}
                    </strong>
                  </Link>
                )
              })}
            </div>
            <div className="grid xl:grid-cols-2 gap-5">
              <React.Suspense fallback={<p>Loading charts…</p>}>
                <Chart
                  colors={colors}
                  name="severity"
                  counts={severity}
                  total={total}
                />
                <Chart
                  colors={colors}
                  name="status"
                  counts={status}
                  total={total}
                />
              </React.Suspense>
            </div>
            <section className="panel">
              <div className="actions justify-between">
                <h2>Recent incidents</h2>
                <Link className="actions" to="/incidents">
                  View all <ArrowRight />
                </Link>
              </div>
              <Rows items={recent} />
            </section>
          </div>
        )}
      </Load>
    </>
  )
}
export function All() {
  const [params, set] = useSearchParams()
  function change(key, value) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    set(next, { replace: true })
  }
  function filter(key, values) {
    return (
      <Select
        label={key === 'sort' ? 'Order' : key[0].toUpperCase() + key.slice(1)}
        value={params.get(key) || ''}
        onChange={(e) => change(key, e.target.value)}
        options={values}
      />
    )
  }
  return (
    <>
      <Heading
        title="All incidents"
        description="Search, prioritize and track reported issues."
      >
        <Create />
      </Heading>
      <section className="panel">
        <div className="filters">
          <label>
            Search
            <input
              type="search"
              placeholder="Title or description"
              maxLength={150}
              value={params.get('q') || ''}
              onChange={(e) => change('q', e.target.value)}
            />
          </label>
          {filter('severity', [['', 'All severities'], ...levels])}
          {filter('status', [['', 'All statuses'], ...states])}
          <Load path="/incidents">
            {(items) =>
              filter('service', [
                ['', 'All services'],
                ...new Set(items.map((i) => i.service)),
              ])
            }
          </Load>
          {filter('sort', [
            ['', 'Newest first'],
            ['oldest', 'Oldest first'],
          ])}
          <button onClick={() => set({})}>Clear filters</button>
        </div>
        <Load path={'/incidents?' + params}>
          {(items) => <Rows items={items} />}
        </Load>
      </section>
    </>
  )
}
export function RecordPage({ edit }) {
  const { id } = useParams()
  return (
    <Load path={'/incidents/' + id}>
      {(issue) => (
        <Load path="/users">
          {(users) =>
            edit ? (
              <IncidentForm issue={issue} users={users} />
            ) : (
              <Detail issue={issue} users={users} />
            )
          }
        </Load>
      )}
    </Load>
  )
}
function Detail({ issue: i, users }) {
  const { user, notify } = useContext(Session),
    nav = useNavigate(),
    dialog = useRef()
  const owner = user._id === i.reportedBy?._id
  const [busy, set] = useState(false)
  async function remove() {
    set(true)
    try {
      await api.delete('/incidents/' + i._id, versionCheck(i))
      notify('Incident deleted')
      nav('/incidents', { replace: true })
    } catch (err) {
      dialog.current.close()
      notify(err.message)
      set(false)
    }
  }
  function describe(event) {
    const value = (v) =>
      event.field === 'assignedTo'
        ? users.find((u) => u._id === v)?.name || 'Unassigned'
        : v || 'None'
    if (event.field === 'created')
      return (
        'reported the incident' +
        (event.after
          ? ' and assigned it to ' +
            users.find((u) => u._id === event.after)?.name
          : '')
      )
    return (
      'changed ' +
      ({ assignedTo: 'assignee', resolutionNotes: 'resolution notes' }[
        event.field
      ] || event.field) +
      ' from ' +
      value(event.before) +
      ' to ' +
      value(event.after)
    )
  }
  return (
    <>
      <Link to="/incidents">← All incidents</Link>
      <Heading title={i.title} description={code(i._id)}>
        <div className="actions">
          {(owner || user._id === i.assignedTo?._id) && (
            <Link className="primary" to="edit">
              <Pencil />
              Edit incident
            </Link>
          )}
          {owner && (
            <button
              className="danger"
              onClick={() => dialog.current.showModal()}
            >
              <Trash2 />
              Delete
            </button>
          )}
        </div>
      </Heading>
      <div className="grid gap-5 lg:grid-cols-2 items-start">
        <article className="panel">
          <div className="actions">
            <Badge value={i.severity} />
            <Badge value={i.status} />
          </div>
          <h2 className="mt-6">Description</h2>
          <p className="whitespace-pre-wrap">{i.description}</p>
          <dl>
            {Object.entries({
              Service: i.service,
              Category: i.category,
              'Reported by': i.reportedBy?.name,
              'Assigned to': i.assignedTo?.name || 'Unassigned',
              Created: stamp(i.createdAt),
              Updated: stamp(i.updatedAt),
              Resolved: i.resolvedAt ? stamp(i.resolvedAt) : '—',
            }).map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <h2>Resolution notes</h2>
          <p className="whitespace-pre-wrap">
            {i.resolutionNotes || 'No notes yet.'}
          </p>
        </article>
        <section className="panel">
          <h2>Activity history</h2>
          <ol>
            {[...i.history].reverse().map((e, index) => (
              <li key={index}>
                <strong>{e.actor?.name}</strong> {describe(e)}
                <small>{stamp(e.at)}</small>
              </li>
            ))}
          </ol>
        </section>
      </div>
      <dialog ref={dialog} className="panel" aria-label="Delete incident">
        <h2>Delete this incident?</h2>
        <p>This permanently removes {i.title} and its history.</p>
        <div className="actions justify-end mt-6">
          <button disabled={busy} onClick={() => dialog.current.close()}>
            Cancel
          </button>
          <button className="danger" disabled={busy} onClick={remove}>
            Confirm delete
          </button>
        </div>
      </dialog>
    </>
  )
}
