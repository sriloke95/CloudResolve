import { randomBytes } from 'node:crypto'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { MongoMemoryReplSet } from 'mongodb-memory-server-core'
import mongoose from 'mongoose'
import request from 'supertest'
import app from '../app.js'
import { seedDemo } from '../seed-demo.js'
import { Category } from '../models/workflow.js'
import Incident from '../models/Incident.js'
import User from '../models/User.js'
import { challenge, sessionHeaders } from './cookies.js'

let db
const api = request(app)
beforeAll(async () => {
  process.env.JWT_SECRET = randomBytes(48).toString('hex')
  db = await MongoMemoryReplSet.create({ replSet: { count: 1 } })
  await mongoose.connect(db.getUri('demo'))
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()))
  app.locals.publicDemo = true
  await seedDemo(db)
}, 180000)

afterAll(async () => {
  delete app.locals.publicDemo
  await mongoose.disconnect()
  await db?.stop()
}, 30000)

test('refuses a persistent replica member before writing anything', async () => {
  const info = db.servers[0].instanceInfo
  const persistent = {
    servers: [{ instanceInfo: { ...info, tmpDir: undefined } }],
  }
  await expect(seedDemo(persistent)).rejects.toThrow('disposable')
  expect(await User.countDocuments()).toBe(3)
})

test('demo reports belong to the reporter and follow the API route', async () => {
  const reporter = await User.findOne({ role: 'Reporter' })
  const resolver = await User.findOne({ role: 'Resolver' })
  const route = await Category.findOne({ name: 'API', resolver: resolver._id })
  expect(
    await Incident.countDocuments({
      categoryId: route._id,
      reportedBy: reporter._id,
      assignedTo: resolver._id,
      status: 'Assigned',
    }),
  ).toBe(3)
})

test('all demo logins work and even the admin cannot promote a reporter', async () => {
  let auth
  for (const role of ['Admin', 'Resolver', 'Reporter']) {
    const result = await api
      .post('/api/auth/login')
      .set(await challenge(api))
      .send({
        email: role.toLowerCase() + '@example.org',
        password: 'CloudDemo24!',
      })
      .expect(200)
    expect(result.body.data.user.role).toBe(role)
    if (role === 'Admin') auth = sessionHeaders(result)
  }
  const reporter = await User.findOne({ role: 'Reporter' })
  await api
    .patch('/api/admin/users/' + reporter.id + '/role')
    .set(auth)
    .send({ role: 'Admin' })
    .expect(403)
  expect((await User.findById(reporter.id)).role).toBe('Reporter')
}, 30000)
