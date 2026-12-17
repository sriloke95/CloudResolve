import { atomic, record, snapshot } from '../activity.js'
import { routeFor, verifyMember } from './routing.js'
import { change, deadline, customDeadline } from './workflow.js'
import { Comment } from '../models/workflow.js'
import Incident from '../models/Incident.js'
import { fields, fail } from '../middleware/http.js'

const editable = [
  'title',
  'description',
  'service',
  'category',
  'severity',
  'assignedTo',
  'priority',
  'dueAt',
]
const progress = ['status', 'resolutionNotes']
const members = { path: 'reportedBy assignedTo', select: 'name' }
// Detect changes since the form was opened. Mongoose covers races during save.
function checkVersion(req, issue) {
  const expected = req.get('If-Match')
  if (expected !== undefined && expected !== '"' + issue.__v + '"')
    fail(412, 'This incident changed. Refresh to review the latest version.')
}
export function scope(user) {
  const visible = { archivedAt: null }
  if (user.role === 'Admin') return visible
  if (user.role === 'Resolver')
    return {
      ...visible,
      $or: [{ reportedBy: user._id }, { assignedTo: user._id }],
    }
  return { ...visible, reportedBy: user._id }
}
export async function find(req) {
  const issue = await Incident.findOne({
    ...scope(req.user),
    _id: req.params.id,
  })
  if (!issue) fail(404, 'Incident not found')
  return issue
}
async function present(issue) {
  return issue.populate([members, { path: 'history.actor', select: 'name' }])
}
export async function create(req, res) {
  const data = fields(req.body, editable)
  if (
    (data.assignedTo !== undefined || data.dueAt !== undefined) &&
    req.user.role !== 'Admin'
  )
    fail(403, 'Only administrators can override assignment or deadlines')
  const issue = await atomic(async () => {
    await verifyMember(data.assignedTo)
    const rule = await routeFor(data.category)
    const assignedTo =
      data.assignedTo === undefined ? rule.assignedTo : data.assignedTo
    const dueAt =
      data.dueAt === undefined
        ? deadline(data.priority ?? 'P3')
        : customDeadline(data.dueAt)
    const actor = req.user._id
    const issue = await Incident.create({
      ...data,
      ...rule,
      assignedTo,
      dueAt,
      status: assignedTo ? 'Assigned' : 'Open',
      reportedBy: actor,
      history: [{ actor, field: 'created', after: assignedTo?.toString() }],
    })
    await record(issue, actor, 'Created')
    return issue
  })
  res.status(201).json({ data: await present(issue) })
}
export async function detail(req, res) {
  const issue = await find(req)
  res.set('ETag', '"' + issue.__v + '"').json({ data: await present(issue) })
}
export async function edit(req, res) {
  const issue = await atomic(async () => {
    const issue = await find(req)
    const patch = fields(req.body, [...editable, ...progress])
    checkVersion(req, issue)
    const before = snapshot(issue)
    await change(issue, patch, req.user)
    await issue.save()
    await record(issue, req.user._id, 'Updated', before)
    return issue
  })
  res.json({ data: await present(issue) })
}
export async function remove(req, res) {
  await atomic(async () => {
    const issue = await find(req)
    checkVersion(req, issue)
    const before = snapshot(issue)
    issue.archivedAt = new Date()
    await issue.save()
    await record(issue, req.user._id, 'Archived', before)
  })
  res.sendStatus(204)
}
// Always combine this filter with scope(user), including when a client supplies a queue.
function focusFilter(user) {
  if (user.role === 'Reporter') return { status: 'Resolved' }
  const active = { status: { $nin: ['Resolved', 'Closed'] } }
  if (user.role === 'Resolver') return { ...active, assignedTo: user._id }
  return {
    ...active,
    $or: [{ assignedTo: null }, { dueAt: { $lt: new Date() } }],
  }
}
export async function services(req, res) {
  const names = await Incident.distinct('service', scope(req.user))
  res.json({ data: names.sort((a, b) => a.localeCompare(b)) })
}
export async function list(req, res) {
  const query = req.query
  if (Object.keys(query).length)
    fields(query, [
      'q',
      'status',
      'priority',
      'severity',
      'service',
      'sort',
      'queue',
    ])
  const filter = {}
  for (const key of ['status', 'priority', 'severity', 'service']) {
    if (!query[key]) continue
    if (
      key !== 'service' &&
      !Incident.schema.path(key).enumValues.includes(query[key])
    )
      fail(400, 'Invalid filter')
    filter[key] = query[key]
  }
  if (query.queue === 'overdue') {
    filter.dueAt = { $lt: new Date() }
    filter.$and = [{ status: { $nin: ['Resolved', 'Closed'] } }]
  } else if (query.queue === 'focus') filter.$and = [focusFilter(req.user)]
  else if (query.queue === 'unassigned') filter.assignedTo = null
  else if (query.queue !== undefined) fail(400, 'Unknown queue')
  if (query.q) {
    if (query.q.length > 150) fail(400, 'Search too long')
    const literal = new RegExp(RegExp.escape(query.q), 'i')
    filter.$or = [{ title: literal }, { description: literal }]
  }
  const sort = query.sort ?? 'newest'
  if (!['oldest', 'newest'].includes(sort)) fail(400, 'Invalid sort')
  const direction = sort === 'oldest' ? 1 : -1
  res.json({
    data: await Incident.find({ $and: [scope(req.user), filter] })
      .select('-history')
      .populate(members)
      .sort({ createdAt: direction, _id: direction }),
  })
}
export async function stats(req, res) {
  const groups = await Incident.aggregate([
    { $match: scope(req.user) },
    {
      $group: {
        _id: { status: '$status', severity: '$severity' },
        count: { $sum: 1 },
      },
    },
  ])
  const counts = (key) =>
    Object.fromEntries(
      Incident.schema.path(key).enumValues.map((value) => [value, 0]),
    )
  const status = counts('status'),
    severity = counts('severity')
  let total = 0
  for (const { _id, count } of groups) {
    status[_id.status] += count
    severity[_id.severity] += count
    total += count
  }
  const recent = await Incident.find(scope(req.user))
    .sort({ createdAt: -1, _id: -1 })
    .limit(5)
    .select('-history')
    .populate(members)
  const focus = { $and: [scope(req.user), focusFilter(req.user)] }
  const [attention, attentionCount] = await Promise.all([
    Incident.find(focus)
      .sort(
        req.user.role === 'Reporter'
          ? { resolvedAt: -1, _id: -1 }
          : { dueAt: 1, _id: 1 },
      )
      .limit(4)
      .select('title priority status service dueAt assignedTo'),
    Incident.countDocuments(focus),
  ])
  res.json({
    data: { total, status, severity, recent, attention, attentionCount },
  })
}

export async function comments(req, res) {
  const issue = await find(req)
  const data = await Comment.find({ incident: issue._id })
    .sort({ createdAt: 1, _id: 1 })
    .populate('author', 'name')
  res.json({ data })
}
export async function comment(req, res) {
  const data = await atomic(async () => {
    const issue = await find(req)
    const { body } = fields(req.body, ['body'])
    const data = await Comment.create({
      incident: issue._id,
      author: req.user._id,
      body,
    })
    await record(issue, req.user._id, 'Comment added', snapshot(issue))
    return data
  })
  res.status(201).json({ data: await data.populate('author', 'name') })
}
