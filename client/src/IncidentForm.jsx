import { Clock3 } from 'lucide-react'
import { CategoryInput, Deadline } from './Workflow'
import React, { useState, useContext } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, Session, Select, levels, Heading, versionCheck } from './shared'

export default function IncidentForm({ issue, users }) {
  const { user, notify } = useContext(Session)
  const navigate = useNavigate()
  const admin = user.role === 'Admin'
  const resolver =
    user.role === 'Resolver' && issue?.assignedTo?._id === user._id
  const reporter = admin || !issue || issue.reportedBy?._id === user._id
  const finished = ['Resolved', 'Closed'].includes(issue?.status)
  const next = {
    Open: 'Assigned',
    Assigned: 'In Progress',
    'In Progress': 'Resolved',
    Reopened: 'Assigned',
  }[issue?.status]
  const choices = finished
    ? issue.status === 'Resolved'
      ? ['Closed', 'Reopened']
      : ['Reopened']
    : next && issue.assignedTo
      ? [next]
      : []
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')

  const back = issue ? '/incidents/' + issue._id : '/incidents'
  if (!reporter && (!resolver || finished))
    return (
      <p role="alert">Only the reporter or assignee can edit this incident.</p>
    )
  async function submit(e) {
    e.preventDefault()
    if (busy) return
    const data = Object.fromEntries(new FormData(e.currentTarget))
    if (data.assignedTo === 'auto') delete data.assignedTo
    if (data.dueAt) data.dueAt = new Date(data.dueAt).toISOString()
    else delete data.dueAt
    if (data.status === issue?.status) delete data.status
    if (
      issue &&
      data.resolutionNotes === issue.resolutionNotes &&
      data.status !== 'Resolved'
    )
      delete data.resolutionNotes
    if (!Object.keys(data).length)
      return setError('Choose a change before saving.')
    for (const key of Object.keys(data)) {
      data[key] = data[key].trim()
      if (!data[key] && !['assignedTo', 'resolutionNotes'].includes(key))
        return setError('Required fields cannot contain only spaces.')
    }
    if (data.status === 'Resolved' && !data.resolutionNotes)
      return setError('Add resolution notes before resolving.')
    if (data.assignedTo === '') data.assignedTo = null
    if (issue && data.assignedTo === (issue.assignedTo?._id ?? null))
      delete data.assignedTo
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
          finished
            ? 'Confirm the resolution or reopen the incident.'
            : reporter
              ? 'Describe the impact and affected service.'
              : 'Update progress and record the resolution.'
        }
      />
      <div className="form-layout">
        <form className="panel" onSubmit={submit}>
          <fieldset disabled={busy} className="grid gap-5 sm:grid-cols-2">
            {reporter && !finished && (
              <>
                <h2 className="sm:col-span-2">Incident details</h2>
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
                <h2 className="sm:col-span-2">Impact and routing</h2>
                <label>
                  Affected service
                  <input
                    name="service"
                    required
                    maxLength={100}
                    defaultValue={issue?.service}
                  />
                </label>
                <CategoryInput issue={issue} admin={admin} />
                {(!issue || admin) && (
                  <Select
                    label="Priority"
                    name="priority"
                    defaultValue={issue?.priority || 'P3'}
                    options={[
                      ['P1', 'P1 - Critical (4 h)'],
                      ['P2', 'P2 - High (8 h)'],
                      ['P3', 'P3 - Medium (24 h)'],
                      ['P4', 'P4 - Low (72 h)'],
                    ]}
                  />
                )}
                {admin && (
                  <label>
                    Override deadline (local time)
                    <input type="datetime-local" name="dueAt" />
                    {issue && (
                      <small>
                        Current: <Deadline issue={issue} />
                      </small>
                    )}
                  </label>
                )}
                <Select
                  label="Severity"
                  name="severity"
                  options={levels}
                  defaultValue={issue?.severity || 'Medium'}
                />
                {admin && (
                  <Select
                    label="Assigned to"
                    name="assignedTo"
                    defaultValue={issue ? issue.assignedTo?._id || '' : 'auto'}
                    options={[
                      ...(!issue ? [['auto', 'Use category rule']] : []),
                      ['', 'Unassigned'],
                      ...(issue?.assignedTo &&
                      !users.some((u) => u._id === issue.assignedTo._id)
                        ? [
                            [
                              issue.assignedTo._id,
                              issue.assignedTo.name + ' (previous assignment)',
                            ],
                          ]
                        : []),
                      ...users.map((u) => [u._id, u.name]),
                    ]}
                  />
                )}
              </>
            )}
            {issue && (finished || admin || resolver) && choices.length > 0 && (
              <>
                <Select
                  label="Status"
                  name="status"
                  defaultValue={issue.status}
                  options={[issue.status, ...choices]}
                />
                {!finished && issue.status === 'In Progress' && (
                  <label className="sm:col-span-2">
                    Resolution notes
                    <textarea
                      name="resolutionNotes"
                      placeholder="Required when resolved"
                      maxLength={4000}
                      defaultValue={issue.resolutionNotes}
                    />
                  </label>
                )}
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
        <section className="form-guide">
          <h2>
            <Clock3 />
            {finished
              ? 'Review the fix'
              : issue
                ? 'Current incident'
                : 'Resolution targets'}
          </h2>
          {issue ? (
            <>
              <p>
                <strong>{issue.title}</strong>
                <br />
                {issue.status} &middot; {issue.priority}
              </p>
              {finished ? (
                <p>{issue.resolutionNotes}</p>
              ) : (
                <p>
                  Due <Deadline issue={issue} />
                </p>
              )}
            </>
          ) : (
            <>
              <p>
                Severity describes the impact. Priority sets the deadline from
                the time you submit the report.
              </p>
              <ul>
                {['4 hours', '8 hours', '24 hours', '72 hours'].map(
                  (time, i) => (
                    <li key={time}>
                      <strong>P{i + 1}</strong>
                      {time}
                    </li>
                  ),
                )}
              </ul>
              <p>
                Reports without a matching resolver go to an administrator for
                review.
              </p>
            </>
          )}
        </section>
      </div>
    </>
  )
}
