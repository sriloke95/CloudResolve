import { beforeAll, afterAll, test, expect } from 'vitest'
import { MongoMemoryReplSet } from 'mongodb-memory-server-core'
import mongoose from 'mongoose'
import request from 'supertest'
import { randomBytes } from 'node:crypto'
import { sessionHeaders, challenge } from './cookies.js'
import bcrypt from 'bcrypt'
import app from '../app.js'
import User from '../models/User.js'
import Incident from '../models/Incident.js'
let db, owner, member, other, anonymous
const password = randomBytes(12).toString('hex')
const account = (name) => ({ name, email: name + '@example.org', password })
const api = request(app)
const auth = (session) => session.headers
const path = '/api/incidents'
const sample = {
  title: 'Checkout [503]',
  description: 'Synthetic timeout',
  service: 'Billing',
  category: 'API',
  severity: 'Critical',
}
async function signup(name) {
  const result = await api
    .post('/api/auth/register')
    .set(anonymous)
    .send(account(name))
    .expect(201)
  expect(result.text).not.toContain('passwordHash')
  return { ...result.body.data, headers: sessionHeaders(result) }
}
beforeAll(async () => {
  process.env.JWT_SECRET = randomBytes(32).toString('hex')
  db = await MongoMemoryReplSet.create({ replSet: { count: 1 } })
  await mongoose.connect(db.getUri('isolated'))
  await Promise.all([User.init(), Incident.init()])
  anonymous = await challenge(api)
  owner = await signup('Emma')
  member = await signup('Lee')
  other = await signup('Sam')
  await User.updateOne({ _id: owner.user._id }, { role: 'Admin' })
  await User.updateOne({ _id: member.user._id }, { role: 'Resolver' })
  owner.user.role = 'Admin'
}, 180000)
afterAll(async () => {
  await mongoose.disconnect()
  await db?.stop()
}, 30000)
test('registration validation, duplicate, bcrypt storage', async () => {
  await api
    .post('/api/auth/register')
    .set(anonymous)
    .send({ ...account('emma'), email: ' EMMA@example.org ' })
    .expect(409)
  await api
    .post('/api/auth/register')
    .set(anonymous)
    .send({ ...account('Kai'), password: 'tiny' })
    .expect(400)
  const stored = await User.findById(owner.user._id).select('+passwordHash')
  expect(await bcrypt.compare(password, stored.passwordHash)).toBe(true)
})
test('login, current member, directory and invalid password', async () => {
  const result = await api
    .post('/api/auth/login')
    .set(anonymous)
    .send({ email: owner.user.email, password })
    .expect(200)
  expect(result.text).not.toContain('passwordHash')
  const me = await api
    .get('/api/auth/me')
    .set(sessionHeaders(result))
    .expect(200)
  expect(me.body.data).toMatchObject(owner.user)
  const users = await api.get('/api/users').set(auth(owner)).expect(200)
  expect(users.body.data).toHaveLength(1)
  expect(users.text).not.toMatch(/passwordHash|email/)
  await api
    .post('/api/auth/login')
    .set(anonymous)
    .send({ email: owner.user.email, password: 'wrong' })
    .expect(401)
})
test('missing, malformed and legacy bearer credentials', async () => {
  await api.get(path).expect(401)
  await api.get(path).set('Authorization', 'Bearer bad').expect(401)
  await api.get(path).set('Cookie', '__Host-cr-access=invalid').expect(401)
})
test('health, invalid IDs and missing incident', async () => {
  await api.get('/api/health').expect(200)
  await api
    .get(path + '/bad')
    .set(auth(owner))
    .expect(400)
  await api
    .get(path + '/' + owner.user._id)
    .set(auth(owner))
    .expect(404)
})
test('invalid creation fields and missing assignee', async () => {
  for (const patch of [
    { title: '' },
    { severity: 'Bad' },
    { reportedBy: member.user._id },
    { assignedTo: new mongoose.Types.ObjectId().toString() },
    { service: { $ne: null } },
  ]) {
    await api
      .post(path)
      .set(auth(owner))
      .send({ ...sample, ...patch })
      .expect(400)
  }
})
test('assignment, permissions, history, resolution, reopening and archiving', async () => {
  const created = await api.post(path).set(auth(owner)).send(sample).expect(201)
  const url = path + '/' + created.body.data._id
  const patch = (who, data) => api.patch(url).set(auth(who)).send(data)
  await patch(owner, { assignedTo: member.user._id, severity: 'High' }).expect(
    200,
  )
  await patch(other, { status: 'Resolved' }).expect(404)
  await patch(member, { severity: 'Low' }).expect(403)
  await patch(member, { status: 'invalid' }).expect(400)
  await patch(member, { status: 'Resolved' }).expect(400)
  await patch(member, { status: 'In Progress' }).expect(200)
  await patch(member, {
    status: 'Resolved',
    resolutionNotes: 'Recovered',
  }).expect(200)
  const read = await api.get(url).set(auth(member)).expect(200)
  expect(read.body.data.resolvedAt).toBeTruthy()
  expect(read.body.data.history.map((e) => e.field)).toEqual([
    'created',
    'assignedTo',
    'severity',
    'status',
    'status',
    'status',
    'resolutionNotes',
  ])
  expect(read.body.data.history.at(-1).actor._id).toBe(member.user._id)
  expect(
    (await patch(owner, { status: 'Reopened' })).body.data.resolvedAt,
  ).toBeNull()
  await api.delete(url).set(auth(member)).expect(403)
  await api.delete(url).set(auth(owner)).expect(204)
  await api.get(url).set(auth(owner)).expect(404)
})
test('literal search, combined filters, sorting and dashboard counts', async () => {
  const first = await api.post(path).set(auth(owner)).send(sample).expect(201)
  const second = await api
    .post(path)
    .set(auth(owner))
    .send({
      ...sample,
      title: 'Queue',
      severity: 'Low',
      service: 'Jobs',
      assignedTo: member.user._id,
    })
    .expect(201)
  await api
    .patch(path + '/' + second.body.data._id)
    .set(auth(owner))
    .send({ status: 'In Progress' })
    .expect(200)
  const list = async (query) =>
    (await api.get(path).set(auth(owner)).query(query).expect(200)).body.data
  expect(await list({ q: '[503]' })).toHaveLength(1)
  expect(await list({ q: 'test' })).toEqual([])
  expect(await list({ q: '.*' })).toEqual([])
  expect(
    await list({
      q: 'TIMEOUT',
      service: 'Billing',
      severity: 'Critical',
      status: 'Open',
    }),
  ).toHaveLength(1)
  expect((await list({ sort: 'oldest' }))[0]._id).toBe(first.body.data._id)
  const stats = await api
    .get('/api/dashboard/stats')
    .set(auth(owner))
    .expect(200)
  expect(stats.body.data).toMatchObject({
    total: 2,
    status: { Open: 1, 'In Progress': 1, Resolved: 0 },
    severity: { Critical: 1, Low: 1 },
  })
  expect(stats.body.data.recent[0]._id).toBe(second.body.data._id)
})

async function fixture() {
  const {
    body: { data },
  } = await api
    .post(path)
    .set(auth(owner))
    .send({ ...sample, assignedTo: member.user._id })
    .expect(201)
  const url = path + '/' + data._id
  return {
    read: () => Incident.findById(data._id).lean(),
    update: (actor, body) => api.patch(url).set(auth(actor)).send(body),
    url,
  }
}
test('admin can unassign and the previous assignee loses visibility', async () => {
  const { read, update } = await fixture()
  await update(owner, { assignedTo: owner.user._id }).expect(400)
  await update(owner, { assignedTo: null }).expect(200)
  const before = await read()
  expect(before.assignedTo).toBeNull()
  expect(before.history.at(-2).field).toBe('assignedTo')
  await update(member, { status: 'In Progress' }).expect(404)
  expect(await read()).toEqual(before)
})
test('assignee can start work without notes but cannot resolve with missing or blank notes', async () => {
  const { read, update } = await fixture()
  await update(member, { status: 'In Progress' }).expect(200)
  const before = await read()
  expect(before.history.map((event) => event.field)).toEqual([
    'created',
    'status',
  ])
  for (const resolutionNotes of [undefined, '', '   ']) {
    await update(member, { status: 'Resolved', resolutionNotes }).expect(400)
    expect(await read()).toEqual(before)
  }
})
test('mixed authorized and forbidden fields cannot partially change status or history', async () => {
  const { read, update } = await fixture()
  const before = await read()
  await update(member, {
    status: 'Resolved',
    resolutionNotes: 'done',
    assignedTo: other.user._id,
  }).expect(403)
  await update(owner, { history: [], reportedBy: member.user._id }).expect(400)
  expect(await read()).toEqual(before)
})
test('simultaneous edits with the same version commit only one change', async () => {
  const { read, update, url } = await fixture()
  const version = (await read()).__v
  const titles = ['Gateway timeout', 'Checkout failure']
  const results = await Promise.all(
    titles.map((title) =>
      update(owner, { title }).set('If-Match', '"' + version + '"'),
    ),
  )
  expect(results.map((r) => r.status).sort()).toEqual([200, 412])
  const winner = titles[results.findIndex((r) => r.status === 200)]
  expect((await read()).title).toBe(winner)
  const timeline = await api
    .get(url + '/timeline')
    .set(auth(owner))
    .expect(200)
  const edits = timeline.body.data.filter(
    (e) => e.field === 'title' && e.action === 'Updated',
  )
  expect(edits.map((e) => e.after)).toEqual([winner])
})
test('stale edits and archiving cannot overwrite a newer change', async () => {
  const { read, update, url } = await fixture()
  const version = (await read()).__v
  await update(member, { status: 'In Progress' }).expect(200)
  const before = await read()
  await update(owner, { status: 'Open', title: 'out of date' })
    .set('If-Match', '"' + version + '"')
    .expect(412)
  await api
    .delete(url)
    .set(auth(owner))
    .set('If-Match', '"' + version + '"')
    .expect(412)
  expect(await read()).toEqual(before)
  await update(owner, { severity: 'Low' })
    .set('If-Match', '"' + before.__v + '"')
    .expect(200)
})
test('malformed, oversized and unsupported JSON return safe client errors', async () => {
  for (const [type, body, status] of [
    ['application/json', '{', 400],
    ['application/json', JSON.stringify({ title: 'x'.repeat(66000) }), 413],
    ['application/json; charset=iso-8859-1', '{}', 415],
  ]) {
    const result = await api
      .post(path)
      .set(auth(owner))
      .set('Content-Type', type)
      .send(body)
      .expect(status)
    expect(Object.keys(result.body)).toEqual(['error'])
  }
})
test('unrecognized or repeated filters are rejected', async () => {
  for (const suffix of [
    '?status=Unknown',
    '?sort=up',
    '?q=x&q=y',
    '?service=Billing&unsupported=true',
    '?q=' + 'x'.repeat(151),
  ])
    await api
      .get(path + suffix)
      .set(auth(owner))
      .expect(400)
})
test('concurrent equivalent email registrations produce only one account', async () => {
  const register = (email) =>
    api
      .post('/api/auth/register')
      .set(anonymous)
      .send({ ...account('Case'), email })
  const responses = await Promise.all([
    register('case@example.org'),
    register(' CASE@example.org '),
  ])
  expect(responses.map((r) => r.status).sort()).toEqual([201, 409])
  expect(await User.countDocuments({ email: 'case@example.org' })).toBe(1)
})

const rules = '/api/categories'
const configure = (who, name, id) =>
  api
    .put(rules)
    .set(auth(who))
    .send({ name, department: 'Operations', assignedTo: id })
const report = (category, extra = {}) =>
  api
    .post(path)
    .set(auth(other))
    .send({ ...sample, category, ...extra })
const modify = (url, who, body) => api.patch(url).set(auth(who)).send(body)
test('admin-only routing normalizes category names and falls back for unavailable resolvers', async () => {
  await configure(other, 'Network', member.user._id).expect(403)
  await configure(owner, 'Network', owner.user._id).expect(400)
  await configure(owner, 'Network', member.user._id).expect(200)
  await configure(owner, ' network ', member.user._id).expect(200)
  const ruleset = await api.get(rules).set(auth(other)).expect(200)
  expect(ruleset.body.data.filter((r) => r.name === 'Network')).toHaveLength(1)
  expect(ruleset.text).not.toContain(member.user._id)
  const assigned = await report('NETWORK').expect(201)
  expect(assigned.body.data).toMatchObject({
    category: 'Network',
    status: 'Assigned',
    assignedTo: { _id: member.user._id },
  })
  await User.updateOne({ _id: member.user._id }, { active: false })
  try {
    const fallback = await report('network').expect(201)
    expect(fallback.body.data).toMatchObject({
      status: 'Open',
      assignedTo: null,
    })
  } finally {
    await User.updateOne({ _id: member.user._id }, { active: true })
  }
  await configure(owner, 'Network', null).expect(200)
  expect((await report('Network')).body.data.status).toBe('Open')
})
test('all resolution targets, priority filtering and admin deadline overrides', async () => {
  for (const [priority, hours] of Object.entries({
    P1: 4,
    P2: 8,
    P3: 24,
    P4: 72,
  })) {
    const before = Date.now()
    const issue = (await report('Unknown', { priority }).expect(201)).body.data
    const base = Date.parse(issue.dueAt) - hours * 3600000
    expect(base).toBeGreaterThanOrEqual(before)
    expect(base).toBeLessThanOrEqual(Date.now())
  }
  await report('Test', { priority: 'P7' }).expect(400)
  const filtered = await api
    .get(path)
    .set(auth(other))
    .query({ priority: 'P4' })
    .expect(200)
  expect(filtered.body.data).toHaveLength(1)
  const url = path + '/' + filtered.body.data[0]._id
  const dueAt = new Date(Date.now() + 3600000).toISOString()
  await modify(url, other, { priority: 'P1' }).expect(403)
  await modify(url, other, { dueAt }).expect(403)
  await modify(url, owner, { dueAt: 'yesterday' }).expect(400)
  await modify(url, owner, { dueAt: new Date(0).toISOString() }).expect(400)
  const result = await modify(url, owner, { dueAt, priority: 'P1' }).expect(200)
  expect(result.body.data).toMatchObject({ dueAt, priority: 'P1' })
})
test('reporter confirms, reopens and resolver accepts the new cycle', async () => {
  const issue = (await report('Unmapped')).body.data
  const url = path + '/' + issue._id
  const patch = (who, status, extra = {}) =>
    modify(url, who, { status, ...extra })
  await patch(owner, 'In Progress').expect(400)
  await modify(url, owner, { assignedTo: member.user._id }).expect(200)
  await patch(member, 'Resolved', { resolutionNotes: 'skip' }).expect(400)
  await patch(member, 'In Progress').expect(200)
  await patch(other, 'Closed').expect(400)
  const resolved = await patch(member, 'Resolved', {
    resolutionNotes: 'Fixed',
  }).expect(200)
  await patch(member, 'Closed').expect(403)
  const closed = await patch(other, 'Closed').expect(200)
  expect(closed.body.data.resolvedAt).toEqual(resolved.body.data.resolvedAt)
  await modify(url, other, { title: 'closed edit' }).expect(400)
  const reopened = await patch(other, 'Reopened').expect(200)
  expect(reopened.body.data).toMatchObject({
    status: 'Reopened',
    resolutionNotes: '',
    resolvedAt: null,
  })
  expect(Date.parse(reopened.body.data.dueAt)).toBeGreaterThan(
    Date.parse(issue.dueAt),
  )
  await patch(member, 'Assigned').expect(200)
  await patch(member, 'In Progress').expect(200)
})
test('comments follow reassignment, visibility and archive restrictions', async () => {
  const second = await signup('Riley')
  await User.updateOne({ _id: second.user._id }, { role: 'Resolver' })
  const issue = (await report('Unknown')).body.data
  const url = path + '/' + issue._id
  const read = (who) => api.get(url + '/comments').set(auth(who))
  const post = (who, body) =>
    api
      .post(url + '/comments')
      .set(auth(who))
      .send(body)
  await read(member).expect(404)
  await post(member, { body: 'hidden' }).expect(404)
  await post(other, { body: '  ' }).expect(400)
  await post(other, { body: 'x'.repeat(4001) }).expect(400)
  await post(other, { body: 'example', author: owner.user._id }).expect(400)
  await post(other, { body: 'Please check' }).expect(201)
  await modify(url, owner, { assignedTo: member.user._id }).expect(200)
  await post(member, { body: 'Investigating' }).expect(201)
  await modify(url, owner, { assignedTo: second.user._id }).expect(200)
  await read(member).expect(404)
  const thread = (await read(second).expect(200)).body.data
  expect(thread.map((c) => c.author._id)).toEqual([
    other.user._id,
    member.user._id,
  ])
  await api.delete(url).set(auth(owner)).expect(204)
  await read(owner).expect(404)
  await post(other, { body: 'archived' }).expect(404)
})

test('overdue queue excludes completed records and respects ownership and filters', async () => {
  const issue = (await report('Deadline queue')).body.data
  const url = path + '/' + issue._id
  await Incident.updateOne({ _id: issue._id }, { dueAt: new Date(0) })
  const queue = (who) =>
    api
      .get(path)
      .set(auth(who))
      .query({ queue: 'overdue', q: 'Checkout', status: 'Open' })
  expect(
    (await queue(other).expect(200)).body.data.map((i) => i._id),
  ).toContain(issue._id)
  expect((await queue(member).expect(200)).body.data).toEqual([])
  await Incident.updateOne({ _id: issue._id }, { status: 'Resolved' })
  const resolved = await api
    .get(path)
    .set(auth(other))
    .query({ queue: 'overdue', status: 'Resolved' })
    .expect(200)
  expect(resolved.body.data).toEqual([])
  await api.get(path).set(auth(other)).query({ queue: 'invalid' }).expect(400)
  await modify(url, other, { status: 'Reopened' }).expect(200)
  const unassigned = await api
    .get(path)
    .set(auth(other))
    .query({ queue: 'unassigned' })
    .expect(200)
  expect(unassigned.body.data.map((i) => i._id)).toContain(issue._id)
})
test('legacy open assignments require a verified resolver before acceptance', async () => {
  const issue = (await report('Old service')).body.data
  const url = path + '/' + issue._id
  await modify(url, owner, { status: 'Assigned' }).expect(400)
  await Incident.updateOne({ _id: issue._id }, { assignedTo: member.user._id })
  await modify(url, member, { status: 'Assigned' }).expect(200)
  await modify(url, member, { status: 'In Progress' }).expect(200)
})

test('dashboard queues and service options respect each role and record scope', async () => {
  const create = async (who, service, assignedTo) =>
    (
      await api
        .post(path)
        .set(auth(who))
        .send({ ...sample, service, assignedTo })
        .expect(201)
    ).body.data
  const unassigned = await create(other, 'Review only')
  const active = await create(owner, 'Resolver only', member.user._id)
  const pastDue = await create(owner, 'Overdue fixture', member.user._id)
  await Incident.updateOne({ _id: pastDue._id }, { dueAt: new Date(0) })
  const resolved = await create(other, 'Waiting for acceptance')
  const url = path + '/' + resolved._id
  await modify(url, owner, { assignedTo: member.user._id }).expect(200)
  await modify(url, member, { status: 'In Progress' }).expect(200)
  await modify(url, member, {
    status: 'Resolved',
    resolutionNotes: 'Restored',
  }).expect(200)
  for (const [who, include, exclude] of [
    [other, [resolved], [active, pastDue, unassigned]],
    [member, [active, pastDue], [unassigned, resolved]],
    [owner, [unassigned, pastDue], [active, resolved]],
  ]) {
    const stats = (
      await api.get('/api/dashboard/stats').set(auth(who)).expect(200)
    ).body.data
    const queue = (
      await api
        .get(path + '?queue=focus')
        .set(auth(who))
        .expect(200)
    ).body.data
    const ids = queue.map((i) => i._id)
    expect(stats.attentionCount).toBe(ids.length)
    expect(stats.attention.length).toBeLessThanOrEqual(4)
    for (const i of stats.attention) expect(ids).toContain(i._id)
    for (const i of include) expect(ids).toContain(i._id)
    for (const i of exclude) expect(ids).not.toContain(i._id)
  }
  const options = (await api.get('/api/services').set(auth(other)).expect(200))
    .body.data
  expect(options).toContain('Review only')
  expect(options).not.toContain('Resolver only')
})
