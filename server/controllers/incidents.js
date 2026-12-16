import Incident from '../models/Incident.js'
import User from '../models/User.js'
import { fields, fail, checkId } from '../middleware/http.js'

const editable = [
  'title',
  'description',
  'service',
  'category',
  'severity',
  'assignedTo',
]
const progress = ['status', 'resolutionNotes']
const members = { path: 'reportedBy assignedTo', select: 'name' }
// Detect changes since the form was opened. Mongoose covers races during save.
function checkVersion(req, issue) {
  const expected = req.get('If-Match')
  if (expected !== undefined && expected !== '"' + issue.__v + '"')
    fail(412, 'This incident changed. Refresh to review the latest version.')
}
async function find(id) {
  const issue = await Incident.findById(id)
  if (!issue) fail(404, 'Incident not found')
  return issue
}
async function verifyMember(id) {
  if (id === null || id === undefined) return
  checkId(id)
  if (!(await User.exists({ _id: id }))) fail(400, 'Unknown assignee')
}
async function present(issue) {
  return issue.populate([members, { path: 'history.actor', select: 'name' }])
}
export async function create(req, res) {
  const data = fields(req.body, editable)
  await verifyMember(data.assignedTo)
  const actor = req.user._id
  const issue = await Incident.create({
    ...data,
    reportedBy: actor,
    history: [{ actor, field: 'created', after: data.assignedTo ?? undefined }],
  })
  res.status(201).json({ data: await present(issue) })
}
export async function detail(req, res) {
  const issue = await find(req.params.id)
  res.set('ETag', '"' + issue.__v + '"').json({ data: await present(issue) })
}
export async function edit(req, res) {
  const issue = await find(req.params.id)
  const actor = req.user._id
  const reporter = issue.reportedBy.equals(actor)
  if (!reporter && !issue.assignedTo?.equals(actor))
    fail(403, 'Cannot edit this incident')
  const patch = fields(req.body, [...editable, ...progress])
  if (!reporter && Object.keys(patch).some((key) => !progress.includes(key)))
    fail(403, 'Assignees can only update progress')
  checkVersion(req, issue)
  await verifyMember(patch.assignedTo)
  for (const [field, value] of Object.entries(patch)) {
    const before = String(issue[field] ?? '')
    issue.set(field, value)
    const after = String(issue[field] ?? '')
    if (
      before !== after &&
      ['severity', 'assignedTo', ...progress].includes(field)
    )
      issue.history.push({ actor, field, before, after })
  }
  await issue.save()
  res.json({ data: await present(issue) })
}
export async function remove(req, res) {
  const issue = await find(req.params.id)
  if (!issue.reportedBy.equals(req.user._id))
    fail(403, 'Only the reporter can delete')
  checkVersion(req, issue)
  const result = await Incident.deleteOne({ _id: issue._id, __v: issue.__v })
  if (!result.deletedCount) fail(409, 'Refresh and retry')
  res.sendStatus(204)
}
export async function list(req, res) {
  const query = req.query
  if (Object.keys(query).length)
    fields(query, ['q', 'status', 'severity', 'service', 'sort'])
  const filter = {}
  for (const key of ['status', 'severity', 'service']) {
    if (!query[key]) continue
    if (
      key !== 'service' &&
      !Incident.schema.path(key).enumValues.includes(query[key])
    )
      fail(400, 'Invalid filter')
    filter[key] = query[key]
  }
  if (query.q) {
    if (query.q.length > 150) fail(400, 'Search too long')
    const literal = new RegExp(RegExp.escape(query.q), 'i')
    filter.$or = [{ title: literal }, { description: literal }]
  }
  const sort = query.sort ?? 'newest'
  if (!['oldest', 'newest'].includes(sort)) fail(400, 'Invalid sort')
  const direction = sort === 'oldest' ? 1 : -1
  res.json({
    data: await Incident.find(filter)
      .select('-history')
      .populate(members)
      .sort({ createdAt: direction, _id: direction }),
  })
}
export async function stats(req, res) {
  const groups = await Incident.aggregate([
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
  const recent = await Incident.find()
    .sort({ createdAt: -1, _id: -1 })
    .limit(5)
    .select('-history')
    .populate(members)
  res.json({ data: { total, status, severity, recent } })
}
