import { atomic } from '../activity.js'
import { AuditLog } from '../models/workflow.js'
import bcrypt from 'bcrypt'
import mongoose from 'mongoose'
import { connectDatabase } from '../database.js'
import User from '../models/User.js'

// Local operator command only. Never elevate a pre-existing self-registered identity.
let local
try {
  const [target, role, ...extra] = process.argv.slice(2)
  const {
    PROVISION_NAME: name,
    PROVISION_EMAIL: email,
    PROVISION_PASSWORD: password,
  } = process.env
  delete process.env.PROVISION_PASSWORD
  if (
    extra.length ||
    !['Admin', 'Resolver'].includes(role) ||
    !target ||
    !name?.trim() ||
    !email?.trim() ||
    !password ||
    password.trim().length < 12 ||
    Buffer.byteLength(password) > 72
  )
    throw new Error('Invalid settings')
  let uri = process.env.MONGODB_URI
  if (target === '--local') {
    const { startLocal } = await import('../local-database.js')
    local = await startLocal()
    uri = local.getUri('cloudresolve')
  }
  await connectDatabase(uri)
  if (target !== '--local' && mongoose.connection.name !== target)
    throw new Error('Wrong database')
  await User.init()
  const passwordHash = await bcrypt.hash(password, 12)
  await atomic(async () => {
    const account = await User.create({
      name,
      email,
      role,
      passwordHash,
    })
    await AuditLog.create({
      action: 'Operator provisioned',
      targetUser: account._id,
      field: 'role',
      after: role,
    })
  })
  console.log(role + ' account created')
} catch (error) {
  console.error(
    error.code === 11000
      ? 'Account already exists. No changes made.'
      : 'Provisioning failed. Check settings, target database and access.',
  )
  process.exitCode = 1
} finally {
  await mongoose.disconnect()
  await local?.stop({ doCleanup: false })
}
