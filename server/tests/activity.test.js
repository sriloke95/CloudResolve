import { beforeAll, beforeEach, afterAll, test, expect, vi } from 'vitest'
import { MongoMemoryReplSet } from 'mongodb-memory-server-core'
import mongoose from 'mongoose'
import { randomBytes } from 'node:crypto'
import request from 'supertest'
import app from '../app.js'
import { challenge, sessionHeaders } from './cookies.js'
import User from '../models/User.js'
import Incident from '../models/Incident.js'
import { AuditLog, Notification, NotificationJob } from '../models/workflow.js'
import { escalate, deliverOne, mailer } from '../worker.js'

const api = request(app)
const base = '/api/incidents'
const sample = {
  title: 'Offline',
  description: 'private test description',
  category: 'Compute',
  severity: 'High',
  service: 'Gateway',
}
let db, admin, reporter, resolver, third
const password = randomBytes(18).toString('hex')
async function account(name, role) {
  const res = await api
    .post('/api/auth/register')
    .set(await challenge(api))
    .send({ name, email: name + '@example.org', password })
    .expect(201)
  const id = res.body.data.user._id
  if (role) await User.updateOne({ _id: id }, { role })
  return { id, auth: sessionHeaders(res) }
}
beforeAll(async () => {
  process.env.JWT_SECRET = randomBytes(48).toString('hex')
  db = await MongoMemoryReplSet.create({ replSet: { count: 1 } })
  await mongoose.connect(db.getUri('activity'))
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()))
  admin = await account('Admin', 'Admin')
  reporter = await account('Reporter')
  resolver = await account('Assigned', 'Resolver')
  third = await account('Observer')
  await api
    .put('/api/categories')
    .set(admin.auth)
    .send({ name: 'Compute', department: 'Ops', assignedTo: resolver.id })
    .expect(200)
}, 180000)
beforeEach(async () => {
  await NotificationJob.deleteMany({})
  await Notification.deleteMany({})
  await Incident.deleteMany({})
})
afterAll(async () => {
  await mongoose.disconnect()
  await db?.stop()
}, 30000)

test('account events exclude credentials and changing a role revokes existing sessions', async () => {
  const path = '/api/admin/users/' + third.id + '/role'
  await api.patch(path).set(reporter.auth).send({ role: 'Admin' }).expect(403)
  await api
    .patch('/api/admin/users/' + admin.id + '/role')
    .set(admin.auth)
    .send({ role: 'Reporter' })
    .expect(403)
  await api.patch(path).set(admin.auth).send({ role: 'Resolver' }).expect(200)
  await api.get(base).set(third.auth).expect(401)
  await api
    .post('/api/auth/login')
    .set(await challenge(api))
    .send({ email: 'observer@example.org', password: 'wrong' })
    .expect(401)
  const log = await AuditLog.findOne({ action: 'Role changed' })
  expect(String(log.actor)).toBe(admin.id)
  expect(log.before).toBe('Reporter')
  expect(log.after).toBe('Resolver')
  expect(await AuditLog.countDocuments({ action: 'Login' })).toBe(4)
  expect(await AuditLog.countDocuments({ action: 'Login failed' })).toBe(1)
  const dump = JSON.stringify(await AuditLog.find())
  expect(dump).not.toContain(password)
  expect(dump).not.toMatch(/passwordHash|@example.org|tokenHash/)
})
test('audit events cannot be edited, replaced or removed through the model', async () => {
  const row = await AuditLog.findOne()
  row.action = 'Tampered'
  await expect(row.save()).rejects.toThrow(/append-only/)
  await expect(
    AuditLog.updateOne({}, { $set: { action: 'tampered' } }),
  ).rejects.toThrow(/append-only/)
  await expect(AuditLog.deleteMany({})).rejects.toThrow(/append-only/)
  await expect(row.deleteOne()).rejects.toThrow(/append-only/)
  await expect(
    AuditLog.bulkWrite([{ deleteOne: { filter: {} } }]),
  ).rejects.toThrow(/append-only/)
})
test('failed audit insert rolls back the entire incident write', async () => {
  const failure = vi
    .spyOn(AuditLog, 'insertMany')
    .mockRejectedValueOnce(new Error('simulated failure'))
  try {
    await api.post(base).set(reporter.auth).send(sample).expect(500)
  } finally {
    failure.mockRestore()
  }
  expect(await Incident.countDocuments()).toBe(0)
  expect(await Notification.countDocuments()).toBe(0)
})
test('scoped timeline, searchable admin audit and private notifications', async () => {
  const issue = (
    await api.post(base).set(reporter.auth).send(sample).expect(201)
  ).body.data
  const url = base + '/' + issue._id
  await api.patch(url).set(admin.auth).send({ priority: 'P1' }).expect(200)
  await api
    .patch(url)
    .set(resolver.auth)
    .send({ status: 'In Progress' })
    .expect(200)
  await api
    .post(url + '/comments')
    .set(resolver.auth)
    .send({ body: 'Investigating' })
    .expect(201)
  await api.get('/api/admin/audit').set(reporter.auth).expect(403)
  const timeline = (
    await api
      .get(url + '/timeline')
      .set(reporter.auth)
      .expect(200)
  ).body.data
  expect(timeline).toContainEqual(
    expect.objectContaining({ field: 'priority', before: 'P3', after: 'P1' }),
  )
  expect(timeline).toContainEqual(
    expect.objectContaining({
      field: 'assignedTo',
      before: null,
      after: resolver.id,
    }),
  )
  expect(timeline).toContainEqual(
    expect.objectContaining({
      field: 'status',
      before: 'Assigned',
      after: 'In Progress',
    }),
  )
  const audit = await api
    .get('/api/admin/audit')
    .set(admin.auth)
    .query({ q: 'INC-' + issue._id.slice(-6), action: 'Updated' })
    .expect(200)
  expect(audit.body.data.rows.length).toBeGreaterThan(0)
  expect(
    audit.body.data.rows.every(
      (r) => r.incident === issue._id && r.action === 'Updated',
    ),
  ).toBe(true)
  await api.get('/api/admin/audit?from=bad').set(admin.auth).expect(400)
  const notes = (
    await api.get('/api/notifications').set(reporter.auth).expect(200)
  ).body.data
  expect(notes).toHaveLength(3)
  const read = '/api/notifications/' + notes[0]._id + '/read'
  await api.patch(read).set(resolver.auth).expect(404)
  await api.patch(read).set(reporter.auth).expect(204)
  expect(
    (await api.get('/api/notifications/unread').set(reporter.auth)).body.data,
  ).toBe(2)
  const assigned = await Notification.findOne({
    recipient: resolver.id,
    message: /New assignment/,
  })
  expect(assigned.message).toMatch(/New assignment/)
  await api.patch(url).set(admin.auth).send({ assignedTo: null }).expect(200)
  await api
    .get(url + '/timeline')
    .set(resolver.auth)
    .expect(404)
  await api.delete(url).set(admin.auth).expect(204)
  expect(
    await AuditLog.countDocuments({ incident: issue._id, action: 'Archived' }),
  ).toBe(1)
})
test('revoked access cancels queued mail and preview creates a local MIME message', async () => {
  const issue = (
    await api.post(base).set(reporter.auth).send(sample).expect(201)
  ).body.data
  await api
    .delete(base + '/' + issue._id)
    .set(admin.auth)
    .expect(204)
  const mail = mailer({})
  const preview = await mail.send({
    id: 'fixture',
    message: 'Local delivery check',
    to: 'local@example.org',
  })
  expect(preview.message.toString()).toContain('Local delivery check')
  expect(() => mailer({ MAIL_MODE: 'smtp' })).toThrow()
  const send = vi.fn()
  while (await deliverOne({ send })) {}
  expect(send).not.toHaveBeenCalled()
  expect(
    await NotificationJob.countDocuments({ state: 'cancelled' }),
  ).toBeGreaterThan(0)
})
test('two workers escalate once, notify all parties and retry mail with backoff', async () => {
  const issue = (
    await api.post(base).set(reporter.auth).send(sample).expect(201)
  ).body.data
  const now = new Date()
  await Incident.updateOne(
    { _id: issue._id },
    { dueAt: new Date(+now - 60000) },
  )
  const counts = await Promise.all([escalate(now), escalate(now)])
  expect(counts[0] + counts[1]).toBe(1)
  expect(await escalate(now)).toBe(0)
  expect(
    await AuditLog.countDocuments({ incident: issue._id, action: 'Escalated' }),
  ).toBe(1)
  const recipients = await Notification.find({
    incident: issue._id,
    message: /Overdue/,
  }).distinct('recipient')
  expect(recipients.map(String).sort()).toEqual(
    [admin.id, reporter.id, resolver.id].sort(),
  )
  const send = vi
    .fn()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue({})
  const start = new Date()
  while (await deliverOne({ send }, start)) {}
  expect(await NotificationJob.countDocuments({ state: 'pending' })).toBe(1)
  expect(await deliverOne({ send }, new Date(+start + 61000))).toBe(true)
  expect(await NotificationJob.countDocuments({ state: 'sent' })).toBe(4)
  expect(send.mock.calls[0][0].id).toBe(send.mock.calls.at(-1)[0].id)
  expect(JSON.stringify(send.mock.calls)).not.toContain(sample.description)
}, 15000)

test('preview jobs never send and exhausted retries stop', async () => {
  await api.post(base).set(reporter.auth).send(sample).expect(201)
  expect(await deliverOne(mailer({}))).toBe(true)
  expect(await NotificationJob.countDocuments({ state: 'previewed' })).toBe(1)
  await api.post(base).set(reporter.auth).send(sample).expect(201)
  const send = vi.fn().mockRejectedValue(new Error('unavailable'))
  for (let i = 0; i < 6; i++)
    await deliverOne({ send }, new Date(Date.now() + i * 3600000))
  expect(send).toHaveBeenCalledTimes(5)
  expect(await NotificationJob.countDocuments({ state: 'failed' })).toBe(1)
})

test('inbox keeps unread first and shows newest updates even after 50 reads', async () => {
  const incident = new mongoose.Types.ObjectId()
  const recipient = reporter.id
  const notes = Array.from({ length: 53 }, (_, i) => ({
    incident,
    recipient,
    message: 'Update ' + i,
    eventKey: 'order-' + i,
    createdAt: new Date(1700000000000 + i),
    readAt: i ? new Date(1710000000000 + i) : null,
  }))
  await Notification.insertMany(notes)
  const path = '/api/notifications'
  const {
    body: { data },
  } = await api.get(path).set(reporter.auth).expect(200)
  expect(data).toHaveLength(50)
  expect(data[0].message).toBe('Update 0')
  expect(data[1].message).toBe('Update 52')
  expect(data[49].message).toBe('Update 4')
  await api
    .patch(path + '/' + data[1]._id + '/read')
    .set(reporter.auth)
    .expect(204)
  expect((await Notification.findById(data[1]._id)).readAt).toEqual(
    notes[52].readAt,
  )
})
