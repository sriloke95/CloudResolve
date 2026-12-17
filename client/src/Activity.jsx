import React, { useContext, useState, useEffect } from 'react'
import { Link, NavLink, useLocation, useSearchParams } from 'react-router-dom'
import { Bell } from 'lucide-react'
import { api, code, Heading, Load, Select, Session, stamp } from './shared'

function fieldName(key) {
  return (
    {
      assignedTo: 'Assignee',
      resolutionNotes: 'Resolution notes',
      dueAt: 'Deadline',
      archivedAt: 'Archive date',
      escalatedAt: 'Escalated at',
    }[key] || key[0].toUpperCase() + key.slice(1)
  )
}
function valueFor(field, value) {
  if (!value) return 'None'
  return field.endsWith('At') ? stamp(value) : value
}
export function EventList({ rows, admin = false }) {
  const initial = admin ? [] : rows.filter((row) => row.action === 'Created')
  const changes = admin ? rows : rows.filter((row) => row.action !== 'Created')
  return (
    <ol className={admin ? 'audit-list' : 'timeline'}>
      {changes.map((event) => {
        const actor =
          event.actor?.name ||
          (event.action === 'Login failed' ? 'Unknown' : 'System')
        const showStatus =
          event.field === 'status' && event.action === 'Updated'
        return (
          <li key={event._id}>
            <div>
              <strong>{actor}</strong> &middot; {event.action}
              {event.targetUser && ' / ' + event.targetUser.name}
              {admin && event.incident && (
                <span title={event.incident}>
                  {' '}
                  &middot; {code(event.incident)}
                </span>
              )}
            </div>
            <small>{stamp(event.at)}</small>
            {event.field && (
              <details>
                <summary>
                  {fieldName(event.field)}
                  {showStatus && (
                    <>
                      {' '}
                      &middot; {event.before} &rarr; {event.after}
                    </>
                  )}
                </summary>
                <div className="whitespace-pre-wrap">
                  Before &middot; {valueFor(event.field, event.before)}
                  <br />
                  After &middot; {valueFor(event.field, event.after)}
                </div>
              </details>
            )}
          </li>
        )
      })}
      {initial.length > 0 && (
        <li>
          <strong>{initial[0].actor?.name || 'System'}</strong> &middot; Created
          incident
          <small>{stamp(initial[0].at)}</small>
          <details>
            <summary>Original report</summary>
            <div>
              {initial
                .filter((item) => item.field && item.after)
                .map((item) => (
                  <p key={item._id}>
                    <b>{fieldName(item.field)}</b> &middot;{' '}
                    {valueFor(item.field, item.after)}
                  </p>
                ))}
            </div>
          </details>
        </li>
      )}
    </ol>
  )
}
export function Audit() {
  const [params, set] = useSearchParams()
  const [reset, resetForm] = useState(0)
  const page = Number(params.get('page') || 1)
  function move(delta) {
    const next = new URLSearchParams(params)
    next.set('page', page + delta)
    set(next)
  }
  function search(e) {
    e.preventDefault()
    set(
      new URLSearchParams(
        [...new FormData(e.currentTarget)].filter(([, value]) => value),
      ),
    )
  }
  return (
    <>
      <Heading
        title="Audit log"
        description="Search by person, action, field or incident ID. Date filters use UTC."
      />
      <section className="panel">
        <form
          className="filters"
          onSubmit={search}
          key={params.toString() + ':' + reset}
        >
          <label>
            Search
            <input
              type="search"
              name="q"
              defaultValue={params.get('q') || ''}
              maxLength={100}
            />
          </label>
          <Select
            name="action"
            label="Action"
            defaultValue={params.get('action') || ''}
            options={[
              ['', 'All actions'],
              'Created',
              'Updated',
              'Comment added',
              'Escalated',
              'Archived',
              'Registered',
              'Login',
              'Login failed',
              'Role changed',
              'Operator provisioned',
            ]}
          />
          <label>
            From
            <input
              type="date"
              name="from"
              defaultValue={params.get('from') || ''}
            />
          </label>
          <label>
            Through
            <input
              type="date"
              name="to"
              defaultValue={params.get('to') || ''}
            />
          </label>
          <button className="primary">Search events</button>
          <button
            type="button"
            onClick={() => {
              set({})
              resetForm((n) => n + 1)
            }}
          >
            Reset
          </button>
        </form>
        <Load path={'/admin/audit?' + params}>
          {({ rows, more }) => (
            <>
              {rows.length ? (
                <EventList rows={rows} admin />
              ) : (
                <p role="status">No events found.</p>
              )}
              <div className="actions mt-4">
                <button disabled={page <= 1} onClick={() => move(-1)}>
                  Previous
                </button>
                Page {page}
                <button disabled={!more} onClick={() => move(1)}>
                  Next
                </button>
              </div>
            </>
          )}
        </Load>
      </section>
    </>
  )
}
function Account({ account }) {
  const { user, notify } = useContext(Session)
  const [role, set] = useState(account.role)
  const [saved, save] = useState(account.role)
  const [error, report] = useState('')
  const [busy, wait] = useState(false)
  async function update(e) {
    e.preventDefault()
    wait(true)
    report('')
    try {
      await api.patch('/admin/users/' + account._id + '/role', { role })
      save(role)
      notify('Role updated')
    } catch (err) {
      report(err.message)
    } finally {
      wait(false)
    }
  }
  return (
    <form className="py-4" onSubmit={update}>
      <div className="filters">
        <div className="flex-1 break-words">
          <span className="person" aria-hidden="true">
            {account.name[0].toUpperCase()}
          </span>
          <div>
            <strong>{account.name}</strong>
            <small>{account.email}</small>
          </div>
        </div>
        {account._id === user._id ? (
          <span>Admin · You</span>
        ) : (
          <>
            <Select
              label={'Role for ' + account.name}
              value={role}
              disabled={busy}
              options={['Reporter', 'Resolver', 'Admin']}
              onChange={(e) => set(e.target.value)}
            />
            <button disabled={busy || saved === role}>Save role</button>
          </>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
    </form>
  )
}
export function Accounts() {
  return (
    <>
      <Heading
        title="User roles"
        description="Verify the account owner before granting access. Changing a role signs that user out."
      />
      <section className="panel accounts">
        <Load path="/admin/users">
          {(users) =>
            users.map((account) => (
              <Account key={account._id} account={account} />
            ))
          }
        </Load>
      </section>
    </>
  )
}
export function InboxLink() {
  const [count, set] = useState(0)
  const { pathname } = useLocation()
  useEffect(() => {
    let live = true
    async function poll() {
      try {
        const n = await api.get('/notifications/unread')
        if (live) set(n)
      } catch {
        /* Inbox shows retry controls. */
      }
    }
    poll()
    const timer = setInterval(poll, 30000)
    window.addEventListener('inbox-read', poll)
    return () => {
      live = false
      clearInterval(timer)
      window.removeEventListener('inbox-read', poll)
    }
  }, [pathname])
  return (
    <NavLink to="/notifications">
      <Bell />
      Notifications{count > 0 && <strong> ({count})</strong>}
    </NavLink>
  )
}
export function Inbox() {
  const [unread, filter] = useState(false)
  const [revision, set] = useState(0)
  const [error, report] = useState('')
  async function mark(id) {
    try {
      await api.patch('/notifications/' + id + '/read')
      window.dispatchEvent(new Event('inbox-read'))
      report('')
      set((i) => i + 1)
    } catch (err) {
      report(err.message)
    }
  }
  return (
    <>
      <Heading
        title="Notifications"
        description="Up to 50 updates, unread first."
      >
        <div className="inbox-controls">
          <button aria-pressed={unread} onClick={() => filter(!unread)}>
            Unread only
          </button>
          <button onClick={() => set((i) => i + 1)}>Refresh</button>
        </div>
      </Heading>
      <section className="panel">
        {error && <p role="alert">{error}</p>}
        <Load path="/notifications" key={revision}>
          {(items) => {
            const notes = unread ? items.filter((n) => !n.readAt) : items
            return notes.length ? (
              <ul className="inbox">
                {notes.map((note) => (
                  <li
                    key={note._id}
                    className="flex flex-wrap items-center justify-between py-4 gap-2"
                  >
                    <div>
                      {note.accessible ? (
                        <Link to={'/incidents/' + note.incident}>
                          {note.message}
                        </Link>
                      ) : (
                        note.message
                      )}
                      <small>{stamp(note.createdAt)}</small>
                    </div>
                    {note.readAt ? (
                      <span>Read</span>
                    ) : (
                      <button onClick={() => mark(note._id)}>Mark read</button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p>
                {unread ? 'No unread notifications.' : 'No notifications yet.'}
              </p>
            )
          }}
        </Load>
      </section>
    </>
  )
}
