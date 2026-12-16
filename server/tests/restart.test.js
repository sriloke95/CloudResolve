import { test, expect } from 'vitest'
import { MongoMemoryServer } from 'mongodb-memory-server-core'
import mongoose from 'mongoose'
import { randomBytes } from 'node:crypto'
import request from 'supertest'
import app from '../app.js'
import { connectDatabase } from '../database.js'

test('incident and authenticated access survive a MongoDB process restart', async () => {
  process.env.JWT_SECRET = randomBytes(48).toString('hex')
  const db = await MongoMemoryServer.create({
    instance: { storageEngine: 'wiredTiger' },
  })
  const api = request(app)
  try {
    await connectDatabase(db.getUri('restart_test'))
    const account = await api
      .post('/api/auth/register')
      .send({
        name: 'Synthetic QA',
        email: 'qa@example.org',
        password: randomBytes(16).toString('hex'),
      })
      .expect(201)
    const headers = { Authorization: 'Bearer ' + account.body.data.token }
    const result = await api
      .post('/api/incidents')
      .set(headers)
      .send({
        title: 'Restart check',
        description: 'Synthetic test',
        service: 'Billing',
        category: 'API',
        severity: 'Low',
      })
      .expect(201)
    await mongoose.disconnect()
    await db.stop({ doCleanup: false })
    await api.get('/api/health').expect(503)
    await db.start(true)
    await connectDatabase(db.getUri('restart_test'))
    expect(await mongoose.connection.db.collection('users').countDocuments()).toBe(1)
    expect(await mongoose.connection.db.collection('incidents').countDocuments()).toBe(1)
    const restored = await api
      .get('/api/incidents/' + result.body.data._id)
      .set(headers)
      .expect(200)
    expect(restored.body.data).toEqual(result.body.data)
  } finally {
    await mongoose.disconnect()
    await db.stop()
  }
}, 180000)
