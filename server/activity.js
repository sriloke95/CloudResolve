import mongoose from 'mongoose'
import User from './models/User.js'
import { AuditLog, Notification, NotificationJob } from './models/workflow.js'

// Propagate the transaction to all Mongoose operations in the callback.
mongoose.set('transactionAsyncLocalStorage', true)
export const atomic = (work) =>
  mongoose.connection.transaction(work, {
    writeConcern: { w: 'majority', j: true },
  })

const tracked = [
  'title',
  'description',
  'service',
  'category',
  'priority',
  'severity',
  'assignedTo',
  'status',
  'dueAt',
  'resolutionNotes',
  'archivedAt',
  'escalatedAt',
]
const display = (value) =>
  value instanceof Date
    ? value.toISOString()
    : value == null
      ? null
      : String(value)
export function snapshot(issue) {
  return Object.fromEntries(tracked.map((key) => [key, display(issue[key])]))
}

export async function notify(issue, recipients, message, eventId) {
  const unique = new Set(recipients.filter(Boolean).map(String))
  for (const recipient of unique) {
    const note = await Notification.create({
      incident: issue._id,
      recipient,
      message,
      eventKey: eventId + ':' + recipient,
    })
    await NotificationJob.create({ notification: note._id })
  }
}
export async function record(issue, actor, action, before = {}) {
  const current = snapshot(issue)
  const fields = tracked.filter((key) => current[key] !== (before[key] ?? null))
  if (!fields.length && action === 'Updated') return
  const rows = fields.length
    ? fields.map((field) => ({
        field,
        before: before[field] ?? null,
        after: current[field],
      }))
    : [{}]
  const events = await AuditLog.insertMany(
    rows.map((row) => ({ ...row, actor, incident: issue._id, action })),
  )
  const recipients = [issue.assignedTo, issue.reportedBy].filter(
    (id) => id && String(id) !== String(actor),
  )
  if (
    action === 'Escalated' ||
    (!issue.assignedTo &&
      (action === 'Created' ||
        fields.includes('assignedTo') ||
        (fields.includes('status') && issue.status === 'Reopened')))
  ) {
    const admins = await User.find({ role: 'Admin', active: true }).select(
      '_id',
    )
    recipients.push(...admins.map((u) => u._id))
  }
  const code = 'INC-' + issue.id.slice(-6).toUpperCase()
  let summary = action
  if (action === 'Updated')
    summary = fields.includes('assignedTo')
      ? 'Assignment changed'
      : fields.includes('status')
        ? 'Status changed'
        : fields.includes('priority')
          ? 'Priority changed'
          : 'Details updated'
  if (action === 'Created' && issue.assignedTo) summary = 'New assignment'
  if (action === 'Escalated') summary = 'Overdue and escalated'
  await notify(
    issue,
    recipients,
    code + ' · ' + summary + ' · ' + issue.status + ' · ' + issue.priority,
    events[0].id,
  )
}
