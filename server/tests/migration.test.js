import { test, expect } from 'vitest'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import mongoose from 'mongoose'
import { MongoMemoryReplSet } from 'mongodb-memory-server-core'
import { prepare } from '../scripts/backfill.js'
import User from '../models/User.js'
import Incident from '../models/Incident.js'
import { Session, AuditLog, Comment } from '../models/workflow.js'

test('rejects invalid roles, priorities, malformed hashes and unexpected audit fields', async () => {
  expect(new User().role).toBe('Reporter')
  for (const [record, field] of [
    [new User({ role: 'Owner' }), 'role'],
    [new Incident({ priority: 'P0' }), 'priority'],
    [new Session({ tokenHash: 'raw' }), 'tokenHash'],
    [new Comment({ body: ' ' }), 'body'],
  ]) {
    await expect(record.validate()).rejects.toHaveProperty('errors.' + field)
  }
  expect(() => new AuditLog({ password: 'example' })).toThrow()
})

test('preview is read-only, apply preserves legacy records and can be repeated', async () => {
  const repl = await MongoMemoryReplSet.create({ replSet: { count: 1 } })
  const conn = mongoose.createConnection()
  try {
    await conn.openUri(repl.getUri('rehearsal'), {
      autoIndex: false,
      autoCreate: false,
    })
    await expect(prepare(conn)).rejects.toThrow(/missing/)
    const users = conn.db.collection('users')
    const incidents = conn.db.collection('incidents')
    const id = () => new mongoose.Types.ObjectId()
    const reporter = {
      _id: id(),
      name: 'Test',
      email: 'test@example.org',
      passwordHash: 'synthetic',
    }
    const resolver = {
      _id: id(),
      email: 'admin@example.org',
      role: 'Admin',
      active: false,
    }
    const legacy = {
      _id: id(),
      status: 'Open',
      reportedBy: reporter._id,
      assignedTo: resolver._id,
      category: 'API',
      severity: 'High',
      history: [{ field: 'created', actor: reporter._id }],
      __v: 5,
      updatedAt: new Date(),
    }
    await users.insertMany([reporter, resolver])
    await incidents.insertMany([
      legacy,
      { _id: id(), priority: 'P1', status: 'Resolved' },
    ])
    const expected = {
      'users.role': 1,
      'users.active': 1,
      'incidents.priority': 1,
    }
    expect(await prepare(conn)).toEqual(expected)
    const cli = (...args) =>
      promisify(execFile)(process.execPath, ['scripts/prepare.js', ...args], {
        env: { ...process.env, MONGODB_URI: repl.getUri('rehearsal') },
      })
    expect((await cli()).stdout).toContain('Preview only')
    await expect(cli('--apply', 'other')).rejects.toMatchObject({ code: 1 })
    expect(await incidents.findOne({ _id: legacy._id })).toEqual(legacy)
    expect(await users.findOne({ _id: reporter._id })).toEqual(reporter)
    expect(await conn.db.listCollections().toArray()).toHaveLength(2)
    // Force the last update to fail after both user writes, then verify rollback.
    await conn.db.command({
      collMod: 'incidents',
      validator: { priority: { $ne: 'P3' } },
    })
    await expect(prepare(conn, true)).rejects.toMatchObject({ code: 121 })
    expect(await users.findOne({ _id: reporter._id })).toEqual(reporter)
    expect(await incidents.findOne({ _id: legacy._id })).toEqual(legacy)
    await conn.db.command({ collMod: 'incidents', validator: {} })
    expect(await prepare(conn, true)).toEqual(expected)
    expect((await cli('--apply', 'rehearsal')).stdout).toContain('Updated')
    expect(await prepare(conn, true)).toEqual({
      'users.role': 0,
      'users.active': 0,
      'incidents.priority': 0,
    })
    expect(await incidents.findOne({ _id: legacy._id })).toEqual({
      ...legacy,
      priority: 'P3',
    })
    expect(await users.findOne({ _id: reporter._id })).toEqual({
      ...reporter,
      role: 'Reporter',
      active: true,
    })
    expect(await users.findOne({ _id: resolver._id })).toEqual(resolver)
    expect(await incidents.countDocuments({ priority: 'P1' })).toBe(1)
    expect(await conn.db.listCollections().toArray()).toHaveLength(8)
    expect(await conn.db.collection('sessions').indexes()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ expireAfterSeconds: 0 }),
      ]),
    )
    await users.insertOne({ role: 'Unknown', email: 'invalid@example.org' })
    await expect(prepare(conn, true)).rejects.toThrow(/Invalid existing/)
    expect(await users.countDocuments({ active: { $exists: false } })).toBe(1)
  } finally {
    await conn.close()
    await repl.stop()
  }
}, 60000)
