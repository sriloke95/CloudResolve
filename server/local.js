import { MongoMemoryServer } from 'mongodb-memory-server-core'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
const dbPath = resolve('.local-db')
await mkdir(dbPath, { recursive: true })
const db = await MongoMemoryServer.create({
  instance: { dbPath, ip: '127.0.0.1', storageEngine: 'wiredTiger' },
})
process.env.MONGODB_URI = db.getUri('cloudresolve')
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, async () => {
    await db.stop({ doCleanup: false })
    process.exit()
  })
await import('./server.js')
