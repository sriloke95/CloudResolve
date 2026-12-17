import { randomBytes, createHmac, timingSafeEqual } from 'node:crypto'
import cookie from 'cookie'
import { fail } from './http.js'

export const flags = {
  httpOnly: true,
  secure: true,
  sameSite: 'strict',
  path: '/',
}
export const cookies = (req) => cookie.parse(req.headers.cookie || '')
export const lifetime = 7 * 24 * 60 * 60 * 1000

export function allowedOrigin(origin) {
  return (
    !origin ||
    origin ===
      (process.env.CLIENT_ORIGIN ||
        process.env.RENDER_EXTERNAL_URL ||
        'http://localhost:5173')
  )
}

function proof(nonce) {
  return createHmac('sha256', process.env.JWT_SECRET)
    .update('csrf:' + nonce)
    .digest('hex')
}

export function csrfToken(req, res, renew = false) {
  let nonce = cookies(req)['__Host-cr-csrf']
  if (renew || !/^[a-f0-9]{64}$/.test(nonce)) {
    nonce = randomBytes(32).toString('hex')
    res.cookie('__Host-cr-csrf', nonce, { ...flags, maxAge: lifetime })
  }
  return proof(nonce)
}

export function protect(req, res, next) {
  res.set('Cache-Control', 'no-store')
  if (!allowedOrigin(req.get('origin'))) fail(403, 'Unexpected request origin')
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next()
  const nonce = cookies(req)['__Host-cr-csrf']
  const token = req.get('X-CSRF-Token')
  if (
    !nonce ||
    !/^[a-f0-9]{64}$/.test(token) ||
    !timingSafeEqual(Buffer.from(token), Buffer.from(proof(nonce)))
  )
    fail(403, 'Security check failed. Reload the page and retry.')
  next()
}

// Fixed window per client. Limit the map lifetime for a single-server deployment.
const attempts = new Map()
const windowMs = 15 * 60 * 1000
setInterval(() => {
  for (const [key, bucket] of attempts)
    if (bucket.until <= Date.now()) attempts.delete(key)
}, windowMs).unref()
export function limitSignIn(req, res, next) {
  const key = req.ip
  const now = Date.now()
  let bucket = attempts.get(key)
  if (!bucket || bucket.until <= now) {
    bucket = { count: 0, until: now + windowMs }
    attempts.set(key, bucket)
  }
  if (++bucket.count > 20) {
    res.set('Retry-After', String(Math.ceil((bucket.until - now) / 1000)))
    fail(429, 'Too many attempts. Try again later.')
  }
  next()
}
