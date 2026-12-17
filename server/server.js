import { connectDatabase } from './database.js'
import app from './website.js'
import User from './models/User.js'
import Incident from './models/Incident.js'

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)
  throw new Error('Set JWT_SECRET to at least 32 random characters')
try {
  await connectDatabase(process.env.MONGODB_URI)
  await Promise.all([User.init(), Incident.init()])
  const port = Number(process.env.PORT || 5000)
  app.listen(port, process.env.HOST || '127.0.0.1', () => console.log('CloudResolve listening on port', port))
} catch {
  console.error('Startup failed. Check MongoDB URI, access and indexes.')
  process.exit(1)
}
