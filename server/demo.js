import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { MongoMemoryServer } from 'mongodb-memory-server-core'

// Only the disposable Render demo uses this process-local database.
const db = await MongoMemoryServer.create({
  binary: process.platform === 'linux' ? {
    version: '8.0.16',
    downloadDir: fileURLToPath(new URL('./.mongo-bin/', import.meta.url)),
  } : {},
  instance: { ip: '127.0.0.1', args: ['--wiredTigerCacheSizeGB', '0.25'] },
})
process.env.MONGODB_URI = db.getUri('demo')
process.env.JWT_SECRET = randomBytes(48).toString('hex')
process.env.HOST = '0.0.0.0'
await import('./server.js')
