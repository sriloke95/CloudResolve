import { startLocal } from './local-database.js'
const db = await startLocal()
process.env.MONGODB_URI = db.getUri('cloudresolve')
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, async () => {
    await db.stop({ doCleanup: false })
    process.exit()
  })
await import('./server.js')
