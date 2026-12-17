import { atomic } from '../activity.js'
import { AuditLog } from '../models/workflow.js'
import { createHash, randomUUID } from 'node:crypto'
import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'
import { Session } from '../models/workflow.js'
import User from '../models/User.js'
import { cookies, flags, lifetime, csrfToken } from '../middleware/security.js'
import { fail } from '../middleware/http.js'

const accessName = '__Host-cr-access'
const refreshName = '__Host-cr-refresh'
const accessMs = 15 * 60 * 1000
const hash = (raw) => createHash('sha256').update(raw).digest('hex')
const invalid = () => fail(401, 'Sign in again')

export function hasSessionCookies(req) {
  const jar = cookies(req)
  return Boolean(jar[accessName] || jar[refreshName])
}
function sign(user, sid, audience, expires) {
  return jwt.sign(
    { sid: String(sid), exp: Math.floor(expires / 1000) },
    process.env.JWT_SECRET,
    {
      subject: user.id,
      algorithm: 'HS256',
      audience,
      jwtid: randomUUID(),
    },
  )
}
function verify(raw, audience) {
  try {
    const claims = jwt.verify(raw, process.env.JWT_SECRET, {
      algorithms: ['HS256'],
      audience,
    })
    if (
      mongoose.isObjectIdOrHexString(claims.sub) &&
      mongoose.isObjectIdOrHexString(claims.sid) &&
      claims.exp
    )
      return claims
  } catch {
    /* Expired or malformed cookies carry no authority. */
  }
}
const live = ({ sid, sub }) => ({
  _id: sid,
  user: sub,
  revokedAt: null,
  expiresAt: { $gt: new Date() },
})
async function profile(id) {
  const user = await User.findById(id).select('name email role active')
  if (!user?.active) invalid()
  return user
}
export async function authenticate(req, res, next) {
  const claims = verify(cookies(req)[accessName], 'access')
  if (!claims || !(await Session.exists(live(claims)))) invalid()
  req.user = await profile(claims.sub)
  next()
}
export function adminOnly(req, res, next) {
  if (req.user.role !== 'Admin') fail(403, 'Administrator access required')
  next()
}
function issueCookies(res, user, sid, refresh, expiresAt) {
  const until = Math.min(+expiresAt, Date.now() + accessMs)
  res.cookie(accessName, sign(user, sid, 'access', until), {
    ...flags,
    expires: new Date(until),
  })
  res.cookie(refreshName, refresh, { ...flags, expires: expiresAt })
}
export async function begin(req, res, user, status) {
  const sid = new mongoose.Types.ObjectId()
  const expiresAt = new Date(Date.now() + lifetime)
  const refresh = sign(user, sid, 'refresh', +expiresAt)
  await atomic(async () => {
    if (status === 201) await user.save()
    await Session.create({
      _id: sid,
      family: sid,
      user: user._id,
      tokenHash: hash(refresh),
      expiresAt,
    })
    if (status === 201)
      await AuditLog.create({
        actor: user._id,
        targetUser: user._id,
        action: 'Registered',
        field: 'role',
        after: user.role,
      })
    await AuditLog.create({ action: 'Login', actor: user._id })
  })
  issueCookies(res, user, sid, refresh, expiresAt)
  const { _id, name, email, role } = user
  res.status(status).json({
    data: {
      user: { _id, name, email, role },
      csrf: csrfToken(req, res, true),
    },
  })
}
async function revoke({ sid, sub }) {
  await Session.updateOne(
    { _id: sid, user: sub, revokedAt: null },
    { $set: { revokedAt: new Date() } },
  )
}
export async function refresh(req, res) {
  const raw = cookies(req)[refreshName]
  const claims = verify(raw, 'refresh')
  if (!claims) invalid()
  const user = await profile(claims.sub)
  const expiresAt = new Date(claims.exp * 1000)
  const next = sign(user, claims.sid, 'refresh', +expiresAt)
  // A single conditional write rotates the entire family, even on standalone MongoDB.
  const result = await Session.updateOne(
    { ...live(claims), tokenHash: hash(raw) },
    { $set: { tokenHash: hash(next), usedAt: new Date() } },
  )
  if (!result.matchedCount) {
    await revoke(claims)
    invalid()
  }
  issueCookies(res, user, claims.sid, next, expiresAt)
  res.status(204).end()
}
export async function logout(req, res) {
  const jar = cookies(req)
  const claims =
    verify(jar[refreshName], 'refresh') || verify(jar[accessName], 'access')
  if (claims) await revoke(claims)
  for (const name of [accessName, refreshName, '__Host-cr-csrf'])
    res.clearCookie(name, flags)
  res.status(204).end()
}
