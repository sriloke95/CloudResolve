import { startWorker } from './worker.js'
import mongoose from 'mongoose'
import { connectDatabase } from './database.js'
import app from './website.js'
import {
  Session,
  Category,
  Comment,
  AuditLog,
  Notification,
  NotificationJob,
} from './models/workflow.js'
import User from './models/User.js'
import Incident from './models/Incident.js'

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)
  throw new Error('Set JWT_SECRET to at least 32 random characters')
try {
  await connectDatabase(process.env.MONGODB_URI)
  await Promise.all([
    User.init(),
    Incident.init(),
    Session.init(),
    AuditLog.init(),
    Notification.init(),
    NotificationJob.init(),
    Category.init(),
    Comment.init(),
  ])
  const hello = await mongoose.connection.db.admin().command({ hello: 1 })
  if (!hello.setName && hello.msg !== 'isdbgrid')
    throw new Error('MongoDB replica set required')
  startWorker()
  const port = Number(process.env.PORT || 5000)
  await new Promise((resolve, reject) => {
    app
      .listen(port, process.env.HOST || '127.0.0.1', resolve)
      .once('error', reject)
  })
  console.log('CloudResolve listening on port', port)
} catch {
  console.error(
    'Startup failed. Check MongoDB replica set, access, indexes and mail settings.',
  )
  process.exit(1)
}
