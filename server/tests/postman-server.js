import mongoose from 'mongoose'
import { randomBytes } from 'node:crypto'
import { MongoMemoryServer } from 'mongodb-memory-server-core'
import app from '../app.js'

process.env.JWT_SECRET = randomBytes(48).toString('hex')
const db = await MongoMemoryServer.create()
await mongoose.connect(db.getUri('postman_only'))
const server = app.listen(5099, '127.0.0.1', () =>
  console.log('Postman fixture listening on 5099 for 15 minutes'),
)
async function stop() {
  server.close()
  await mongoose.disconnect()
  await db.stop()
}
process.once('SIGINT', stop)
setTimeout(stop, 900000).unref()
