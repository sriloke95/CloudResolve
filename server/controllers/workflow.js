import User from '../models/User.js'
import { fail } from '../middleware/http.js'
import { routeFor, verifyMember } from './routing.js'

export const targets = { P1: 4, P2: 8, P3: 24, P4: 72 }
export function deadline(priority, start = new Date()) {
  if (!Object.hasOwn(targets, priority)) fail(400, 'Invalid priority')
  return new Date(+start + targets[priority] * 3600000)
}
export function customDeadline(value) {
  const date = new Date(value)
  if (
    !Number.isFinite(+date) ||
    date.toISOString() !== value ||
    +date <= Date.now()
  )
    fail(400, 'Choose a future deadline in UTC')
  return date
}
const transitions = {
  // Legacy records may already have a resolver while still marked Open.
  Open: ['Assigned'],
  Assigned: ['In Progress'],
  'In Progress': ['Resolved'],
  Resolved: ['Closed', 'Reopened'],
  Closed: ['Reopened'],
  Reopened: ['Assigned'],
}
const completed = (status) => ['Resolved', 'Closed'].includes(status)
export async function change(issue, patch, user) {
  const admin = user.role === 'Admin'
  const reporter = issue.reportedBy.equals(user._id)
  const resolver =
    user.role === 'Resolver' && issue.assignedTo?.equals(user._id)
  const old = issue.status
  const next = patch.status ?? old
  for (const key of Object.keys(patch)) {
    if (admin) continue
    const allowed =
      key === 'status'
        ? ['Closed', 'Reopened'].includes(next)
          ? reporter
          : resolver
        : key === 'resolutionNotes'
          ? resolver
          : ['title', 'description', 'service', 'severity'].includes(key) &&
            reporter
    if (!allowed) fail(403, 'This change requires additional permissions')
  }
  if (next !== old && !transitions[old].includes(next))
    fail(400, 'Invalid status transition')
  if (completed(old) && Object.keys(patch).some((key) => key !== 'status'))
    fail(400, 'Reopen this incident before editing')
  if (
    patch.resolutionNotes !== undefined &&
    !['In Progress', 'Resolved'].includes(next)
  )
    fail(400, 'Start work before adding notes')
  const changes = { ...patch }
  if (
    patch.category !== undefined &&
    patch.category.trim() !== issue.category
  ) {
    const rule = await routeFor(patch.category)
    Object.assign(changes, rule)
    if (patch.assignedTo !== undefined) changes.assignedTo = patch.assignedTo
  }
  if (changes.assignedTo !== undefined) {
    await verifyMember(changes.assignedTo)
    if (next !== old)
      fail(400, 'Save assignment changes separately from status changes')
    if (
      String(changes.assignedTo) !== String(issue.assignedTo) ||
      old === 'Reopened' ||
      old === 'Open'
    )
      changes.status = changes.assignedTo ? 'Assigned' : 'Open'
  }
  if (next === 'Reopened' && old !== next) {
    const rule = await routeFor(issue.category)
    const valid =
      issue.assignedTo &&
      (await User.exists({
        _id: issue.assignedTo,
        role: 'Resolver',
        active: true,
      }))
    changes.assignedTo = valid ? valid._id : rule.assignedTo
    changes.resolutionNotes = ''
    issue.reopenedAt = new Date()
    changes.dueAt = deadline(issue.priority, issue.reopenedAt)
  }
  if (next !== old && ['Assigned', 'In Progress', 'Resolved'].includes(next)) {
    if (!issue.assignedTo) fail(400, 'Assign an active resolver first')
    await verifyMember(issue.assignedTo)
  }
  if (patch.priority !== undefined && patch.priority !== issue.priority)
    changes.dueAt = deadline(
      patch.priority,
      issue.reopenedAt ?? issue.createdAt,
    )
  if (patch.dueAt !== undefined) changes.dueAt = customDeadline(patch.dueAt)
  if (changes.dueAt) issue.escalatedAt = undefined
  const tracked = [
    'assignedTo',
    'category',
    'priority',
    'dueAt',
    'severity',
    'status',
    'resolutionNotes',
  ]
  for (const [field, value] of Object.entries(changes)) {
    const display = (val) =>
      val instanceof Date ? val.toISOString() : String(val ?? '')
    const before = display(issue[field])
    issue.set(field, value)
    const after = display(issue[field])
    if (before !== after && tracked.includes(field))
      issue.history.push({ actor: user._id, field, before, after })
  }
}
