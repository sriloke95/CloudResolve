import React, { useState } from 'react'
import { api, Heading, Load, Select, stamp } from './shared'

export function Deadline({ issue, compact = false }) {
  if (!issue.dueAt) return <span>No deadline</span>
  const late =
    !['Closed', 'Resolved'].includes(issue.status) &&
    Date.parse(issue.dueAt) < Date.now()
  return (
    <time
      title={stamp(issue.dueAt)}
      dateTime={issue.dueAt}
      className={late ? 'late' : ''}
    >
      {late && <span className="overdue">Overdue </span>}
      {compact
        ? new Date(issue.dueAt).toLocaleString('en-GB', {
            day: 'numeric',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
          })
        : stamp(issue.dueAt)}
    </time>
  )
}

export function Discussion({ id, revision, onPosted }) {
  const path = '/incidents/' + id + '/comments'
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function post(e) {
    e.preventDefault()
    const form = e.currentTarget
    const body = form.elements.body.value.trim()
    if (!body) return setError('Enter a comment first.')
    setBusy(true)
    setError('')
    try {
      await api.post(path, { body })
      form.reset()
      onPosted()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="panel mt-5 discussion">
      <h2>Discussion</h2>
      <Load key={revision} path={path}>
        {(items) =>
          items.length ? (
            <ol>
              {items.map((item) => (
                <li key={item._id}>
                  <strong>{item.author?.name}</strong>{' '}
                  <small>{stamp(item.createdAt)}</small>
                  <p className="whitespace-pre-wrap break-words">{item.body}</p>
                </li>
              ))}
            </ol>
          ) : (
            <p>No comments yet.</p>
          )
        }
      </Load>
      <form onSubmit={post} className="grid gap-3 mt-4">
        <label>
          Add a comment
          <textarea name="body" maxLength={4000} required disabled={busy} />
        </label>
        {error && <p role="alert">{error}</p>}
        <button disabled={busy} className="primary justify-self-start">
          {busy ? 'Posting…' : 'Post comment'}
        </button>
      </form>
    </section>
  )
}

export function Routing({ users }) {
  const [revision, update] = useState(0)
  const [selected, select] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save(e) {
    e.preventDefault()
    const form = e.currentTarget
    const data = Object.fromEntries(new FormData(form))
    if (!data.assignedTo) data.assignedTo = null
    setBusy(true)
    setError('')
    try {
      await api.put('/categories', data)
      select(null)
      update((n) => n + 1)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <Heading
        title="Routing rules"
        description="Route new reports by category. Existing assignments stay in place."
      />
      <form
        key={revision + '-' + selected?.name}
        className="panel grid gap-4 md:grid-cols-2"
        onSubmit={save}
      >
        <label>
          Category
          <input
            required
            name="name"
            maxLength={80}
            defaultValue={selected?.name}
            readOnly={!!selected}
          />
        </label>
        <label>
          Department
          <input
            required
            name="department"
            maxLength={80}
            defaultValue={selected?.department}
          />
        </label>
        <Select
          label="Responsible resolver"
          name="assignedTo"
          defaultValue={selected?.resolver?._id || ''}
          options={[
            ['', 'Leave open for admin review'],
            ...users.map((u) => [u._id, u.name]),
          ]}
        />
        <div className="actions self-end">
          <button disabled={busy} className="primary">
            Save rule
          </button>
          {selected && (
            <button type="button" onClick={() => select(null)}>
              Cancel
            </button>
          )}
        </div>
        {error && <p role="alert">{error}</p>}
      </form>
      <section className="panel mt-5 rules">
        <h2>Categories</h2>
        {revision > 0 && <p role="status">Rule saved</p>}
        <Load key={revision} path="/categories">
          {(rules) =>
            rules.length ? (
              <ul>
                {rules.map((rule) => (
                  <li key={rule.name} className="actions justify-between py-3">
                    <div>
                      <strong>{rule.name}</strong>
                      <small>
                        {rule.department} ·{' '}
                        {rule.resolver?.name || 'Admin review'}
                      </small>
                    </div>
                    <button
                      onClick={() => {
                        select(rule)
                        setError('')
                      }}
                      aria-label={'Edit ' + rule.name}
                    >
                      Edit
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p>No rules yet. New reports will stay open for review.</p>
            )
          }
        </Load>
      </section>
    </>
  )
}

export function CategoryInput({ issue, admin }) {
  const [name, setName] = useState(issue?.category || '')
  if (issue && !admin) return <p>Category · {issue.category}</p>
  return (
    <div>
      <label>
        Category
        <input
          name="category"
          required
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
          list="categories"
        />
      </label>
      <Load path="/categories">
        {(rules) => {
          const match = rules.find(
            (r) =>
              r.name.toLowerCase() ===
              name.trim().replace(/\s+/g, ' ').toLowerCase(),
          )
          const resolver = admin ? match?.resolver?.name : match?.resolver
          return (
            <>
              <datalist id="categories">
                {[
                  ...new Set([
                    ...rules.map((r) => r.name),
                    'Application',
                    'Infrastructure',
                    'Database',
                    'Network',
                    'API',
                  ]),
                ].map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
              {name.trim() && (
                <small role="status">
                  {resolver
                    ? 'Default route · ' + match.department + ' / ' + resolver
                    : 'No active route · Admin review'}
                </small>
              )}
            </>
          )
        }}
      </Load>
    </div>
  )
}
