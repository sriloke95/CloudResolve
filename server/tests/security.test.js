import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { beforeAll, afterAll, test, expect } from 'vitest'
import { MongoMemoryReplSet } from 'mongodb-memory-server-core'
import mongoose from 'mongoose'
import request from 'supertest'
import { randomBytes, createHash } from 'node:crypto'
import jwt from 'jsonwebtoken'
import cookie from 'cookie'
import app from '../app.js'
import User from '../models/User.js'
import { Session } from '../models/workflow.js'
import Incident from '../models/Incident.js'
import { challenge, sessionHeaders } from './cookies.js'

const api = request(app)
const password = randomBytes(16).toString('hex')
const path = '/api/incidents'
const sample = {
  title: 'Private outage',
  description: 'Internal',
  category: 'API',
  severity: 'High',
  service: 'Billing',
}
const credentials = (name) => ({ name, email: name + '@example.org', password })
let db, anon
async function signup(name, role = 'Reporter') {
  const res = await api
    .post('/api/auth/register')
    .set(anon)
    .send(credentials(name))
    .expect(201)
  expect(res.body.data.user.role).toBe('Reporter')
  expect(res.body.data.token).toBeUndefined()
  const id = res.body.data.user._id
  if (role !== 'Reporter') await User.updateOne({ _id: id }, { role })
  return { id, headers: sessionHeaders(res), res }
}
const renew = (headers) => api.post('/api/auth/refresh').set(headers)
beforeAll(async () => {
  process.env.JWT_SECRET = randomBytes(48).toString('hex')
  db = await MongoMemoryReplSet.create({ replSet: { count: 1 } })
  await mongoose.connect(db.getUri('security'))
  await Promise.all([User.init(), Session.init(), Incident.init()])
  anon = await challenge(api)
}, 180000)
afterAll(async () => {
  await mongoose.disconnect()
  await db?.stop()
})

test('CSRF protects login, refresh and mutations, including foreign origins', async () => {
  await api.post('/api/auth/register').send(credentials('test')).expect(403)
  await api
    .post('/api/auth/login')
    .set(anon)
    .set('Origin', 'https://invalid.example')
    .expect(403)
  await api
    .post('/api/auth/register')
    .set(anon)
    .send({ ...credentials('test'), role: 'Admin' })
    .expect(400)
  const { headers } = await signup('csrf')
  await renew({ Cookie: headers.Cookie }).expect(403)
  await api
    .post(path)
    .set(headers)
    .set('X-CSRF-Token', anon['X-CSRF-Token'])
    .send(sample)
    .expect(403)
  await api.post('/api/auth/logout').set({ Cookie: headers.Cookie }).expect(403)
  await api.get(path).set(headers).expect(200)
})

test('access expiry, refresh hash rotation, audience separation and replay revocation', async () => {
  const { headers, res } = await signup('rotation')
  for (const value of res.headers['set-cookie']) {
    expect(value).toContain('HttpOnly')
    expect(value).toContain('Secure')
    expect(value).toContain('SameSite=Strict')
  }
  const jar = cookie.parse(headers.Cookie)
  const access = jwt.verify(jar['__Host-cr-access'], process.env.JWT_SECRET)
  expect(access.exp - access.iat).toBe(900)
  const raw = jar['__Host-cr-refresh']
  const row = await Session.findById(access.sid).select('+tokenHash')
  expect(row.tokenHash).toBe(createHash('sha256').update(raw).digest('hex'))
  const expired = jwt.sign(
    { ...access, exp: access.iat - 1 },
    process.env.JWT_SECRET,
  )
  for (const token of [expired, raw])
    await api
      .get(path)
      .set('Cookie', '__Host-cr-access=' + token)
      .expect(401)
  const next = sessionHeaders(await renew(headers).expect(204), headers)
  expect(cookie.parse(next.Cookie)['__Host-cr-refresh']).not.toBe(raw)
  await api.get(path).set(next).expect(200)
  await renew(headers).expect(401)
  await api.get(path).set(next).expect(401)
  await renew(next).expect(401)
})
test('concurrent rotations accept one token and revoke the compromised family', async () => {
  const { headers } = await signup('parallel')
  const results = await Promise.all([renew(headers), renew(headers)])
  expect(results.map((r) => r.status).sort()).toEqual([204, 401])
  const issued = sessionHeaders(
    results.find((r) => r.status === 204),
    headers,
  )
  await api.get(path).set(issued).expect(401)
})
test('logout works after access expiry and leaves a separate login intact', async () => {
  const { headers } = await signup('logout')
  const second = sessionHeaders(
    await api
      .post('/api/auth/login')
      .set(anon)
      .send({ email: 'logout@example.org', password })
      .expect(200),
  )
  const noAccess = {
    ...headers,
    Cookie: headers.Cookie.split('; ')
      .filter((v) => !v.startsWith('__Host-cr-access='))
      .join('; '),
  }
  const result = await api.post('/api/auth/logout').set(noAccess).expect(204)
  expect(result.headers['set-cookie']).toHaveLength(3)
  await renew(headers).expect(401)
  await api.get(path).set(headers).expect(401)
  await api.get(path).set(second).expect(200)
})
test('membership, role changes, filters, aggregates and archives enforce record visibility', async () => {
  const reporter = await signup('owner')
  const stranger = await signup('stranger')
  const resolver = await signup('resolver', 'Resolver')
  const admin = await signup('admin', 'Admin')
  const create = (user, data) =>
    api
      .post(path)
      .set(user.headers)
      .send({ ...sample, ...data })
  const incident = (await create(reporter, {}).expect(201)).body.data
  const url = path + '/' + incident._id
  const patch = (user, data) => api.patch(url).set(user.headers).send(data)
  for (const user of [stranger, resolver]) {
    await api.get(url).set(user.headers).expect(404)
    await patch(user, { title: 'not allowed' }).expect(404)
    await api.get('/api/users').set(user.headers).expect(403)
    expect(
      (await api.get(path + '?q=Private').set(user.headers)).body.data,
    ).toEqual([])
    expect(
      (await api.get('/api/dashboard/stats').set(user.headers)).body.data,
    ).toMatchObject({ total: 0, recent: [] })
  }
  await create(reporter, { assignedTo: resolver.id }).expect(403)
  await patch(reporter, { assignedTo: resolver.id }).expect(403)
  await patch(reporter, { status: 'In Progress' }).expect(403)
  await patch(reporter, { title: 'Corrected' }).expect(200)
  await patch(admin, { assignedTo: resolver.id }).expect(200)
  await patch(resolver, { status: 'In Progress' }).expect(200)
  await api.delete(url).set(reporter.headers).expect(403)
  await User.updateOne({ _id: resolver.id }, { role: 'Reporter' })
  await api.get(url).set(resolver.headers).expect(404)
  await User.updateOne({ _id: reporter.id }, { active: false })
  await api.get(path).set(reporter.headers).expect(401)
  await renew(reporter.headers).expect(401)
  await api.delete(url).set(admin.headers).expect(204)
  await api.get(url).set(admin.headers).expect(404)
  expect((await Incident.findById(incident._id)).archivedAt).toBeTruthy()
  expect(
    (await api.get('/api/dashboard/stats').set(admin.headers)).body.data.total,
  ).toBe(0)
}, 15000)
test('operator provisioning creates a new account without promoting existing identities', async () => {
  const email = 'provision@example.org'
  const run = (role) =>
    promisify(execFile)(
      process.execPath,
      ['scripts/provision.js', 'security', role],
      {
        env: {
          ...process.env,
          MONGODB_URI: db.getUri('security'),
          PROVISION_NAME: 'Ops',
          PROVISION_EMAIL: email,
          PROVISION_PASSWORD: password,
        },
      },
    )
  await run('Resolver')
  await expect(run('Admin')).rejects.toMatchObject({ code: 1 })
  const login = await api
    .post('/api/auth/login')
    .set(anon)
    .send({ email, password })
    .expect(200)
  expect(login.body.data.user.role).toBe('Resolver')
}, 15000)
test('excess sign-in attempts are throttled with a retry delay', async () => {
  let response
  for (let i = 0; i < 21; i++) {
    response = await api
      .post('/api/auth/login')
      .set(anon)
      .send({ email: 'missing@example.org', password })
    if (response.status === 429) break
    expect(response.status).toBe(401)
  }
  expect(response.status).toBe(429)
  expect(Number(response.headers['retry-after'])).toBeGreaterThan(0)
})
