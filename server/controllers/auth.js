import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import User from '../models/User.js'
import { fields, fail } from '../middleware/http.js'

function session(user) {
  const { _id, name, email } = user
  const token = jwt.sign({}, process.env.JWT_SECRET, {
    subject: user.id,
    expiresIn: '2h',
    algorithm: 'HS256',
  })
  return { data: { user: { _id, name, email }, token } }
}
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
  await user.save()
  res.status(201).json(session(user))
}
export async function login(req, res) {
  const { email, password } = credentials(req, false)
  const user = await User.findOne({ email }).select('+passwordHash')
  if (!user || !(await bcrypt.compare(password, user.passwordHash)))
    fail(401, 'Invalid credentials')
  res.json(session(user))
}
export async function users(req, res) {
  res.json({ data: await User.find().select('name').sort({ name: 1 }) })
}
