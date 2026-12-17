import { AuditLog } from '../models/workflow.js'
import bcrypt from 'bcrypt'
import { begin } from './sessions.js'
import User from '../models/User.js'
import { fields, fail } from '../middleware/http.js'

function credentials(req, register) {
  const { name, email, password } = fields(
    req.body,
    register ? ['name', 'email', 'password'] : ['email', 'password'],
  )
  if (!email?.trim() || !password || Buffer.byteLength(password) > 72)
    fail(400, 'Email and password required (maximum 72 password bytes)')
  return { name, email: email.trim().toLowerCase(), password }
}
export async function register(req, res) {
  const { name, email, password } = credentials(req, true)
  if (!name?.trim() || password.trim().length < 8)
    fail(400, 'Provide a name and at least 8 password characters')
  const user = new User({
    name,
    email,
    passwordHash: await bcrypt.hash(password, 12),
  })
  await begin(req, res, user, 201)
}
export async function login(req, res) {
  const { email, password } = credentials(req, false)
  const user = await User.findOne({ email }).select('+passwordHash')
  if (!user?.active || !(await bcrypt.compare(password, user.passwordHash))) {
    await AuditLog.create({ action: 'Login failed', targetUser: user?._id })
    fail(401, 'Invalid credentials')
  }
  await begin(req, res, user, 200)
}
export async function users(req, res) {
  res.json({
    data: await User.find({ role: 'Resolver', active: true })
      .select('name')
      .sort({ name: 1 }),
  })
}
