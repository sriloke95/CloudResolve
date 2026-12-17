import { access } from 'node:fs/promises'
import { randomBytes } from 'node:crypto'
import bcrypt from 'bcrypt'
import mongoose from 'mongoose'
import { MongoMemoryReplSet } from 'mongodb-memory-server-core'
import { connectDatabase } from '../database.js'
import User from '../models/User.js'
import { Category } from '../models/workflow.js'

// Never provision review accounts in a configured database.
await access(new URL('../../client/dist/index.html', import.meta.url)).catch(
  () => {
    throw new Error('Build the client first with npm run build in client/')
  },
)
const db = await MongoMemoryReplSet.create({ replSet: { count: 1 } })
const password = randomBytes(16).toString('hex')
Object.assign(process.env, {
  MONGODB_URI: db.getUri('review'),
  JWT_SECRET: randomBytes(48).toString('hex'),
  HOST: '127.0.0.1',
  PORT: '5098',
  CLIENT_ORIGIN: 'http://localhost:5098',
  MAIL_MODE: 'preview',
})

async function stop() {
  await mongoose.disconnect()
  await db.stop()
  process.exit()
}
process.once('SIGINT', stop)
process.once('SIGTERM', stop)

try {
  await connectDatabase(process.env.MONGODB_URI)
  const [resolver] = await Promise.all(
    ['Resolver', 'Reporter', 'Admin'].map(async (role) =>
      User.create({
        role,
        name: {
          Resolver: 'Sam Rivera',
          Reporter: 'Alex Morgan',
          Admin: 'Jo Lee',
        }[role],
        email: role.toLowerCase() + '@example.org',
        passwordHash: await bcrypt.hash(password, 12),
      }),
    ),
  )
  await Category.create({
    name: 'API',
    department: 'Operations',
    resolver: resolver._id,
  })
  await import('../server.js')
  console.log('Open http://localhost:5098 after the listener starts.')
  console.log('reporter@example.org | resolver@example.org | admin@example.org')
  console.log('Temporary review password (all three accounts):', password)
} catch (err) {
  await mongoose.disconnect()
  await db.stop()
  throw err
}
