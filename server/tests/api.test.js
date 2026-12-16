import { beforeAll, afterAll, test, expect } from 'vitest'
import { MongoMemoryServer } from 'mongodb-memory-server-core'
import mongoose from 'mongoose'
import request from 'supertest'
import { randomBytes } from 'node:crypto'
import jwt from 'jsonwebtoken'
import bcrypt from 'bcrypt'
import app from '../app.js'
import User from '../models/User.js'
import Incident from '../models/Incident.js'
let db, owner, member, other
const password = randomBytes(12).toString('hex')
const account = (name) => ({ name, email: name + '@example.org', password })
const api = request(app)
const auth = (session) => ({ Authorization: 'Bearer ' + session.token })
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
    .send(account(name))
    .expect(201)
  expect(result.text).not.toContain('passwordHash')
  return result.body.data
}
beforeAll(async () => {
  process.env.JWT_SECRET = randomBytes(32).toString('hex')
  db = await MongoMemoryServer.create()
  await mongoose.connect(db.getUri('isolated'))
  await Promise.all([User.init(), Incident.init()])
  owner = await signup('Emma')
  member = await signup('Lee')
  other = await signup('Sam')
}, 180000)
afterAll(async () => {
  await mongoose.disconnect()
  await db?.stop()
}, 30000)
test('registration validation, duplicate, bcrypt storage', async () => {
  await api
    .post('/api/auth/register')
    .send({ ...account('emma'), email: ' EMMA@example.org ' })
    .expect(409)
  await api
    .post('/api/auth/register')
    .send({ ...account('Kai'), password: 'tiny' })
    .expect(400)
  const stored = await User.findById(owner.user._id).select('+passwordHash')
  expect(await bcrypt.compare(password, stored.passwordHash)).toBe(true)
})
test('login, current member, directory and invalid password', async () => {
  const result = await api
    .post('/api/auth/login')
    .send({ email: owner.user.email, password })
    .expect(200)
  expect(result.text).not.toContain('passwordHash')
  const me = await api
    .get('/api/auth/me')
    .set(auth(result.body.data))
    .expect(200)
  expect(me.body.data).toEqual(owner.user)
  const users = await api.get('/api/users').set(auth(owner)).expect(200)
  expect(users.body.data).toHaveLength(3)
  expect(users.text).not.toMatch(/passwordHash|email/)
  await api
    .post('/api/auth/login')
    .send({ email: owner.user.email, password: 'wrong' })
    .expect(401)
})
test('missing, invalid and expired JWT', async () => {
  await api.get(path).expect(401)
  await api.get(path).set('Authorization', 'Bearer bad').expect(401)
  const token = jwt.sign({ sub: owner.user._id }, process.env.JWT_SECRET, {
    expiresIn: -1,
  })
  await api.get(path).set(auth({ token })).expect(401)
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
test('assignment, permissions, history, resolution, reopening and deletion', async () => {
  const created = await api.post(path).set(auth(owner)).send(sample).expect(201)
  const url = path + '/' + created.body.data._id
  const patch = (who, data) => api.patch(url).set(auth(who)).send(data)
  await patch(owner, { assignedTo: member.user._id, severity: 'High' }).expect(
    200,
  )
  await patch(other, { status: 'Resolved' }).expect(403)
  await patch(member, { severity: 'Low' }).expect(403)
  await patch(member, { status: 'invalid' }).expect(400)
  await patch(member, { status: 'Resolved' }).expect(400)
  await patch(member, {
    status: 'Resolved',
    resolutionNotes: 'Recovered',
  }).expect(200)
  const read = await api.get(url).set(auth(other)).expect(200)
  expect(read.body.data.resolvedAt).toBeTruthy()
  expect(read.body.data.history.map((e) => e.field)).toEqual([
    'created',
    'assignedTo',
    'severity',
    'status',
    'resolutionNotes',
  ])
  expect(read.body.data.history.at(-1).actor._id).toBe(member.user._id)
  expect(
    (await patch(owner, { status: 'Open' })).body.data.resolvedAt,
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
    .send({ ...sample, title: 'Queue', severity: 'Low', service: 'Jobs' })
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
test('reporter may self-assign and the previous assignee loses access', async () => {
  const { read, update } = await fixture()
  await update(owner, { assignedTo: owner.user._id }).expect(200)
  const before = await read()
  expect(before.assignedTo.toString()).toBe(owner.user._id)
  expect(before.history.at(-1).field).toBe('assignedTo')
  await update(member, { status: 'In Progress' }).expect(403)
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
test('stale edits and deletion cannot overwrite a newer change', async () => {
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
    api.post('/api/auth/register').send({ ...account('Case'), email })
  const responses = await Promise.all([
    register('case@example.org'),
    register(' CASE@example.org '),
  ])
  expect(responses.map((r) => r.status).sort()).toEqual([201, 409])
  expect(await User.countDocuments({ email: 'case@example.org' })).toBe(1)
})
