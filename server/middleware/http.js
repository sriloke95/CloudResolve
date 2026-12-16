import jwt from 'jsonwebtoken'
import User from '../models/User.js'
import mongoose from 'mongoose'

export function fail(status, message) {
  throw Object.assign(new Error(message), { status, publicError: true })
}
export function fields(body, allowed) {
  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body) ||
    !Object.keys(body).length
  )
    fail(400, 'Expected a nonempty object')
  for (const [key, value] of Object.entries(body)) {
    if (!allowed.includes(key)) fail(400, 'Unsupported field')
    if (key === 'assignedTo' && value === null) continue
    if (typeof value !== 'string' || value.includes('\0'))
      fail(400, 'Invalid field type')
  }
  return body
}
export function checkId(id) {
  if (!mongoose.isObjectIdOrHexString(id)) fail(400, 'Invalid ID')
}
export async function authenticate(req, res, next) {
  const token = req.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1]
  let sub
  try {
    ;({ sub } = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ['HS256'],
    }))
  } catch {
    fail(401, 'Sign in again')
  }
  if (!mongoose.isObjectIdOrHexString(sub)) fail(401, 'Invalid session')
  req.user = await User.findById(sub).select('name email')
  if (!req.user) fail(401, 'Invalid session')
  next()
}
export function errors(err, req, res, next) {
  if (res.headersSent) return next(err)
  if (err.publicError)
    return res.status(err.status).json({ error: err.message })
  if (err.code === 11000)
    return res.status(409).json({ error: 'Email already registered' })
  if (err.name === 'VersionError')
    return res
      .status(409)
      .json({ error: 'Incident changed. Refresh and retry.' })
  if (err.type === 'entity.too.large')
    return res.status(413).json({ error: 'Request too large' })
  if (err.status === 415)
    return res.status(415).json({ error: 'Unsupported request encoding' })
  if (
    err.name === 'ValidationError' ||
    err.name === 'CastError' ||
    err.status === 400
  )
    return res
      .status(400)
      .json({ error: 'Check required fields and allowed values' })
  res.status(500).json({ error: 'Internal server error' })
}
