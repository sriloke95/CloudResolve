import React, { useState, useContext } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  api,
  Session,
  Select,
  levels,
  states,
  Heading,
  versionCheck,
} from './shared'

export default function IncidentForm({ issue, users }) {
  const { user, notify } = useContext(Session)
  const navigate = useNavigate()
  const reporter = !issue || issue.reportedBy?._id === user._id
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')

  const back = issue ? '/incidents/' + issue._id : '/incidents'
  if (!reporter && issue.assignedTo?._id !== user._id)
    return (
      <p role="alert">Only the reporter or assignee can edit this incident.</p>
    )
  async function submit(e) {
    e.preventDefault()
    if (busy) return
    const data = Object.fromEntries(new FormData(e.currentTarget))
    for (const key of Object.keys(data)) {
      data[key] = data[key].trim()
      if (!data[key] && !['assignedTo', 'resolutionNotes'].includes(key))
        return setError('Required fields cannot contain only spaces.')
    }
    if (data.status === 'Resolved' && !data.resolutionNotes)
      return setError('Add resolution notes before resolving.')
    if (data.assignedTo === '') data.assignedTo = null
    setBusy(true)
    setError('')
    try {
      const saved = issue
        ? await api.patch(back, data, versionCheck(issue))
        : await api.post('/incidents', data)
      notify(issue ? 'Changes saved' : 'Incident created')
      navigate('/incidents/' + saved._id, { replace: true })
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }
  return (
    <>
      <Heading
        title={issue ? 'Edit incident' : 'New incident'}
        description={
          reporter
            ? 'Describe the impact and assign a team member.'
            : 'Update progress and record the resolution.'
        }
      />
      <form className="panel max-w-3xl" onSubmit={submit}>
        <fieldset disabled={busy} className="grid gap-5 sm:grid-cols-2">
          {reporter && (
            <>
              <label className="sm:col-span-2">
                Title
                <input
                  name="title"
                  defaultValue={issue?.title}
                  required
                  maxLength={150}
                  placeholder="Brief summary of the issue"
                />
              </label>
              <label className="sm:col-span-2">
                Description
                <textarea
                  name="description"
                  required
                  maxLength={5000}
                  defaultValue={issue?.description}
                  placeholder="What happened and who is affected?"
                />
              </label>
              <label>
                Affected service
                <input
                  name="service"
                  required
                  maxLength={100}
                  defaultValue={issue?.service}
                />
              </label>
              <label>
                Category
                <input
                  name="category"
                  required
                  maxLength={80}
                  list="categories"
                  defaultValue={issue?.category}
                />
              </label>
              <datalist id="categories">
                {[
                  'Application',
                  'Infrastructure',
                  'Database',
                  'Network',
                  'API',
                ].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </datalist>
              <Select
                label="Severity"
                name="severity"
                options={levels}
                defaultValue={issue?.severity || 'Medium'}
              />
              <Select
                label="Assigned to"
                name="assignedTo"
                defaultValue={issue?.assignedTo?._id || ''}
                options={[
                  ['', 'Unassigned'],
                  ...users.map((u) => [u._id, u.name]),
                ]}
              />
            </>
          )}
          {issue && (
            <>
              <Select
                label="Status"
                name="status"
                defaultValue={issue.status}
                options={states}
              />
              <label className="sm:col-span-2">
                Resolution notes
                <textarea
                  name="resolutionNotes"
                  placeholder="Required when resolved"
                  maxLength={4000}
                  defaultValue={issue.resolutionNotes}
                />
              </label>
            </>
          )}
          {error && (
            <p role="alert" className="sm:col-span-2">
              {error}
            </p>
          )}
          <div className="actions sm:col-span-2 justify-end">
            {!busy && <Link to={back}>Cancel</Link>}
            <button className="primary">
              {busy ? 'Saving…' : issue ? 'Save changes' : 'Create incident'}
            </button>
          </div>
        </fieldset>
      </form>
    </>
  )
}
