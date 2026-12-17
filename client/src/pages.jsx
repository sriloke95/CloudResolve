import { EventList } from './Activity'
import { Discussion, Deadline } from './Workflow'
import React, { useContext, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  Layers,
  Inbox,
  ChevronRight,
  ClipboardCheck,
  UserRoundCheck,
  Timer,
  CheckCircle2,
  TriangleAlert,
  Plus,
  ArrowRight,
  Archive,
  Pencil,
} from 'lucide-react'

import {
  api,
  versionCheck,
  Directory,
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
  Critical: '#c53842',
  High: '#e58b23',
  Medium: '#3777c0',
  Low: '#899aaf',
  Open: '#3b82ce',
  Assigned: '#44b4c7',
  Closed: '#8496a9',
  Reopened: '#c54249',
  'In Progress': '#eba84a',
  Resolved: '#0b8877',
}
const work = {
  Admin: {
    heading: 'Operations overview',
    description:
      'Monitor team workload and catch incidents that need intervention.',
    title: 'Needs attention',
    queue: 'Needs attention',
    empty: 'No overdue or unassigned incidents.',
    Icon: TriangleAlert,
  },
  Resolver: {
    heading: 'My workload',
    description:
      'Start with your nearest deadlines, then review recent changes.',
    title: 'Assigned to me',
    queue: 'My active work',
    empty: 'You have no active assignments.',
    Icon: UserRoundCheck,
  },
  Reporter: {
    heading: 'My reports',
    description: 'Track your incidents and confirm fixes from the team.',
    title: 'Ready for review',
    queue: 'Awaiting review',
    empty: 'No fixes are waiting for your review.',
    Icon: ClipboardCheck,
  },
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
    return (
      <div className="empty">
        <Inbox />
        <p>No incidents to show.</p>
      </div>
    )
  return (
    <table aria-label="Incidents">
      <thead>
        <tr>
          {[
            'Incident',
            'Priority',
            'Severity',
            'Status',
            'Assigned to',
            'Due',
          ].map((h) => (
            <th scope="col" key={h}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {items.map((i) => (
          <tr key={i._id}>
            <td>
              <Link to={'/incidents/' + i._id}>{i.title}</Link>
              <small>
                {code(i._id)} &middot; {i.service}
              </small>
            </td>
            <td>
              <Badge value={i.priority} />
            </td>
            <td>
              <Badge value={i.severity} />
            </td>
            <td>
              <Badge value={i.status} />
            </td>
            <td className="assignee">
              {i.assignedTo ? (
                <>
                  <span aria-hidden="true">
                    {i.assignedTo.name.slice(0, 1).toUpperCase()}
                  </span>
                  {i.assignedTo.name}
                </>
              ) : (
                'Unassigned'
              )}
            </td>
            <td>
              <Deadline issue={i} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
function Focus({ items, info, count }) {
  return (
    <section className="panel focus-panel">
      <div className="panel-head">
        <h2>
          {info.title} <span className="count">{count}</span>
        </h2>
        <Link to="/incidents?queue=focus">
          View queue <ArrowRight />
        </Link>
      </div>
      {!items.length ? (
        <div className="empty">
          <CheckCircle2 />
          <p>{info.empty}</p>
        </div>
      ) : (
        <ul>
          {items.map((i) => (
            <li key={i._id}>
              <Link to={'/incidents/' + i._id}>
                <Badge value={i.priority} />
                <div>
                  <strong>{i.title}</strong>
                  <small>
                    {code(i._id)} &middot; {i.service}
                  </small>
                </div>
                <div className="urgency">
                  {i.status === 'Resolved' ? (
                    'Review fix'
                  ) : !i.assignedTo ? (
                    'Unassigned'
                  ) : (
                    <Deadline issue={i} compact />
                  )}
                </div>
                <ChevronRight />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
export function Dashboard() {
  const { user } = useContext(Session)
  const info = work[user.role]
  return (
    <>
      <Heading title={info.heading} description={info.description}>
        <Create />
      </Heading>
      <Load path="/dashboard/stats">
        {({ status, severity, total, recent, attention, attentionCount }) => (
          <div className="dash">
            <section className="metrics panel" aria-label="Incident totals">
              {[
                [Layers, 'All incidents', total, ''],
                [info.Icon, info.queue, attentionCount, 'queue=focus'],
                [
                  Timer,
                  'In progress',
                  status['In Progress'],
                  'status=In+Progress',
                ],
                [CheckCircle2, 'Resolved', status.Resolved, 'status=Resolved'],
              ].map(([Icon, label, count, query]) => (
                <Link
                  key={label}
                  to={'/incidents' + (query ? '?' + query : '')}
                >
                  <span>
                    <Icon />
                  </span>
                  <div>
                    {label}
                    <strong>{count}</strong>
                  </div>
                </Link>
              ))}
            </section>
            <div className="insights">
              <Focus items={attention} info={info} count={attentionCount} />
              <React.Suspense
                fallback={
                  <p role="status" className="loading">
                    Loading chart...
                  </p>
                }
              >
                <Chart
                  colors={colors}
                  status={status}
                  severity={severity}
                  total={total}
                />
              </React.Suspense>
            </div>
            <section className="panel records">
              <div className="panel-head">
                <h2>Recent incidents</h2>
                <Link to="/incidents">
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
  const { user } = useContext(Session)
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
      <section className="panel records">
        <div className="filters list-filters">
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
          {filter('queue', [
            ['', 'All records'],
            ['focus', work[user.role].queue],
            ['overdue', 'Overdue'],
            ['unassigned', 'Unassigned'],
          ])}
          {filter('priority', [['', 'All priorities'], 'P1', 'P2', 'P3', 'P4'])}
          {filter('severity', [['', 'All severities'], ...levels])}
          {filter('status', [['', 'All statuses'], ...states])}
          <Load path="/services">
            {(items) => filter('service', [['', 'All services'], ...items])}
          </Load>
          {filter('sort', [
            ['', 'Newest first'],
            ['oldest', 'Oldest first'],
          ])}
          <button onClick={() => set({})}>Clear filters</button>
        </div>
        <Load path={'/incidents?' + params}>
          {(items) => (
            <>
              <div className="result-count" role="status">
                {items.length} {items.length === 1 ? 'incident' : 'incidents'}
              </div>
              <Rows items={items} />
            </>
          )}
        </Load>
      </section>
    </>
  )
}
export function RecordPage({ edit }) {
  const { id } = useParams()
  return (
    <Load key={edit ? 'edit' : 'detail'} path={'/incidents/' + id}>
      {(issue) => (
        <Directory>
          {(users) =>
            edit ? (
              <IncidentForm issue={issue} users={users} />
            ) : (
              <Detail issue={issue} users={users} />
            )
          }
        </Directory>
      )}
    </Load>
  )
}
function Detail({ issue: i, users }) {
  const [revision, setRevision] = useState(0)
  const { user, notify } = useContext(Session),
    nav = useNavigate(),
    dialog = useRef()
  const admin = user.role === 'Admin'
  const owner = user._id === i.reportedBy?._id
  const [busy, set] = useState(false)
  async function remove() {
    set(true)
    try {
      await api.delete('/incidents/' + i._id, versionCheck(i))
      notify('Incident archived')
      nav('/incidents', { replace: true })
    } catch (err) {
      dialog.current.close()
      notify(err.message)
      set(false)
    }
  }
  function describe(event) {
    const value = (v) =>
      ['assignedTo', 'created'].includes(event.field)
        ? [...users, i.assignedTo].find((u) => u?._id === v)?.name ||
          (v ? 'Previous resolver' : 'Unassigned')
        : event.field === 'dueAt' && v
          ? stamp(v)
          : v || 'None'
    if (event.field === 'created')
      return (
        'reported the incident' +
        (event.after ? ' and assigned it to ' + value(event.after) : '')
      )
    return (
      'changed ' +
      ({
        assignedTo: 'assignee',
        dueAt: 'deadline',
        resolutionNotes: 'resolution notes',
      }[event.field] || event.field) +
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
          {(admin ||
            owner ||
            (!['Resolved', 'Closed'].includes(i.status) &&
              user.role === 'Resolver' &&
              user._id === i.assignedTo?._id)) && (
            <Link className="primary" to="edit">
              <Pencil />
              Edit incident
            </Link>
          )}
          {admin && (
            <button
              className="danger"
              onClick={() => dialog.current.showModal()}
            >
              <Archive />
              Archive
            </button>
          )}
        </div>
      </Heading>
      <div className="detail-layout">
        <div>
          <article className="panel">
            <div className="actions">
              <Badge value={i.priority} />
              <Badge value={i.severity} />
              <Badge value={i.status} />
            </div>
            <h2 className="mt-6">Description</h2>
            <p className="whitespace-pre-wrap">{i.description}</p>
            <dl>
              {Object.entries({
                Due: <Deadline issue={i} />,
                ...(i.escalatedAt ? { Escalated: stamp(i.escalatedAt) } : {}),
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
          <Discussion
            key={i._id}
            id={i._id}
            revision={revision}
            onPosted={() => setRevision((n) => n + 1)}
          />
        </div>
        <section className="panel history">
          <h2>Activity history</h2>
          <Load key={revision} path={'/incidents/' + i._id + '/timeline'}>
            {(rows) => (
              <>
                <EventList rows={rows} />
                {!rows.some((row) => row.action === 'Created') && (
                  <>
                    <h3>Legacy history</h3>
                    <ol>
                      {[...i.history].reverse().map((e, index) => (
                        <li key={index}>
                          <strong>{e.actor?.name}</strong> {describe(e)}
                          <small>{stamp(e.at)}</small>
                        </li>
                      ))}
                    </ol>
                  </>
                )}
              </>
            )}
          </Load>
        </section>
      </div>

      <dialog ref={dialog} className="panel" aria-label="Archive incident">
        <h2>Archive this incident?</h2>
        <p>This hides {i.title} from active lists and keeps its history.</p>
        <div className="actions justify-end mt-6">
          <button disabled={busy} onClick={() => dialog.current.close()}>
            Cancel
          </button>
          <button className="danger" disabled={busy} onClick={remove}>
            Confirm archive
          </button>
        </div>
      </dialog>
    </>
  )
}
