import { AuditLog, Notification, Session } from '../models/workflow.js'
import Incident from '../models/Incident.js'
import User from '../models/User.js'
import { find, scope } from './incidents.js'
import { fields, fail } from '../middleware/http.js'
import { atomic } from '../activity.js'

function events(filter) {
  return AuditLog.find(filter)
    .sort({ at: -1, _id: -1 })
    .populate('actor targetUser', 'name')
}
export async function timeline(req, res) {
  const issue = await find(req)
  res.json({ data: await events({ incident: issue._id }) })
}
export async function audit(req, res) {
  const query = req.query
  if (Object.keys(query).length)
    fields(query, ['q', 'action', 'from', 'to', 'page'])
  const filter = {}
  if (query.action) filter.action = query.action
  if (query.q) {
    const term = query.q.trim()
    if (term.length > 100) fail(400, 'Search too long')
    const match = new RegExp(RegExp.escape(term), 'i')
    const people = await User.find({ name: match }).distinct('_id')
    filter.$or = [
      { actor: { $in: people } },
      { targetUser: { $in: people } },
      { action: match },
      { field: match },
    ]
    if (/^[a-f0-9]{24}$/i.test(term))
      filter.$or.push({ incident: term }, { actor: term }, { targetUser: term })
    if (/^(INC-)?[a-f0-9]{6}$/i.test(term))
      filter.$or.push({
        $expr: {
          $regexMatch: {
            input: { $ifNull: [{ $toString: '$incident' }, ''] },
            regex: term.slice(-6) + '$',
            options: 'i',
          },
        },
      })
  }
  for (const key of ['from', 'to']) {
    if (!query[key]) continue
    const date = new Date(query[key])
    if (
      !Number.isFinite(+date) ||
      date.toISOString().slice(0, 10) !== query[key]
    )
      fail(400, 'Invalid date')
    filter.at ??= {}
    if (key === 'from') filter.at.$gte = date
    else filter.at.$lt = new Date(+date + 86400000)
  }
  if (filter.at?.$gte && filter.at?.$lt && filter.at.$gte >= filter.at.$lt)
    fail(400, 'Start date must precede the end of the selected range')
  const page = Number(query.page ?? 1)
  if (!Number.isInteger(page) || page < 1 || page > 100000)
    fail(400, 'Invalid page')
  const rows = await events(filter)
    .skip((page - 1) * 30)
    .limit(31)
  res.json({ data: { rows: rows.slice(0, 30), more: rows.length > 30 } })
}
export async function accounts(req, res) {
  res.json({
    data: await User.find().select('name email role active').sort({ name: 1 }),
  })
}
export async function role(req, res) {
  if (req.app.locals.publicDemo) fail(403, 'Roles are fixed in the public demo')
  const { role } = fields(req.body, ['role'])
  if (!User.schema.path('role').enumValues.includes(role))
    fail(400, 'Unknown role')
  if (req.user._id.equals(req.params.id))
    fail(403, 'Another administrator must change your role')
  const result = await atomic(async () => {
    const user = await User.findById(req.params.id)
    if (!user) fail(404, 'Account not found')
    const before = user.role
    if (before === role) return user
    if (
      before === 'Resolver' &&
      (await Incident.exists({
        assignedTo: user._id,
        archivedAt: null,
        status: { $nin: ['Closed', 'Resolved'] },
      }))
    )
      fail(409, 'Reassign active incidents first')
    user.role = role
    await user.save()
    await Session.updateMany(
      { user: user._id, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    )
    await AuditLog.create({
      actor: req.user._id,
      targetUser: user._id,
      action: 'Role changed',
      field: 'role',
      before,
      after: role,
    })
    return user
  })
  res.json({ data: result })
}

export async function inbox(req, res) {
  const recipient = req.user._id
  const items = await Notification.aggregate([
    { $match: { recipient } },
    { $set: { seen: { $ne: [{ $ifNull: ['$readAt', null] }, null] } } },
    { $sort: { seen: 1, createdAt: -1, _id: -1 } },
    { $limit: 50 },
    { $unset: ['seen', 'eventKey'] },
  ])
  const visible = await Incident.find({
    ...scope(req.user),
    _id: { $in: items.map((item) => item.incident) },
  }).distinct('_id')
  const links = new Set(visible.map(String))
  res.json({
    data: items.map((item) => ({
      ...item,
      accessible: links.has(String(item.incident)),
    })),
  })
}
export async function read(req, res) {
  const result = await Notification.updateOne(
    { _id: req.params.id, recipient: req.user._id },
    [{ $set: { readAt: { $ifNull: ['$readAt', '$$NOW'] } } }],
    { updatePipeline: true },
  )
  if (!result.matchedCount) fail(404, 'Notification not found')
  res.status(204).end()
}

export async function unread(req, res) {
  res.json({
    data: await Notification.countDocuments({
      recipient: req.user._id,
      readAt: null,
    }),
  })
}
