import mongoose from 'mongoose'
import { prepare } from './backfill.js'

const args = process.argv.slice(2)
const apply = args.length === 2 && args[0] === '--apply'
const connection = mongoose.createConnection()
try {
  if (args.length && !apply) throw new Error('Expected --apply <database>')
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI missing')
  await connection.openUri(process.env.MONGODB_URI, {
    autoIndex: false,
    autoCreate: false,
    serverSelectionTimeoutMS: 10000,
  })
  if (apply && (!args[1] || args[1] !== connection.name))
    throw new Error('Database name mismatch')
  console.log(
    apply ? 'Updated' : 'Preview only',
    await prepare(connection, apply),
  )
} catch (error) {
  const safe = [
    'Expected ',
    'MONGODB_URI missing',
    'Database name mismatch',
    'Invalid existing value',
    'Apply requires',
  ]
  console.error(
    safe.some((prefix) => error.message.startsWith(prefix))
      ? error.message
      : 'Migration failed. Check database connectivity, privileges and indexes.',
  )
  process.exitCode = 1
} finally {
  await connection.close()
}
