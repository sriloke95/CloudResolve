import * as activity from './controllers/activity.js'
import { categories, configure } from './controllers/routing.js'
import { Router } from 'express'
import { register, login, users } from './controllers/auth.js'
import {
  authenticate,
  adminOnly,
  refresh,
  logout,
  hasSessionCookies,
} from './controllers/sessions.js'
import { limitSignIn, csrfToken } from './middleware/security.js'
import { checkId } from './middleware/http.js'
import * as incidents from './controllers/incidents.js'
const api = Router()
api.get('/auth/csrf', (req, res) => {
  res.set('X-Session-Present', hasSessionCookies(req) ? '1' : '0')
  res.json({ data: csrfToken(req, res) })
})
api.post('/auth/refresh', refresh)
api.post('/auth/logout', logout)
api.post('/auth/register', limitSignIn, register)
api.post('/auth/login', limitSignIn, login)
api.use(authenticate)
api.get('/auth/me', (req, res) => res.json({ data: req.user }))
api.get('/categories', categories)
api.put('/categories', adminOnly, configure)
api.get('/users', adminOnly, users)
api.get('/services', incidents.services)
api.get('/dashboard/stats', incidents.stats)
api.route('/incidents').get(incidents.list).post(incidents.create)
api.param('id', (req, res, next, id) => {
  checkId(id)
  next()
})
api.get('/notifications/unread', activity.unread)
api.get('/notifications', activity.inbox)
api.patch('/notifications/:id/read', activity.read)
api.get('/admin/audit', adminOnly, activity.audit)
api.get('/admin/users', adminOnly, activity.accounts)
api.patch('/admin/users/:id/role', adminOnly, activity.role)
api.get('/incidents/:id/timeline', activity.timeline)
api
  .route('/incidents/:id/comments')
  .get(incidents.comments)
  .post(incidents.comment)
api
  .route('/incidents/:id')
  .get(incidents.detail)
  .patch(incidents.edit)
  .delete(adminOnly, incidents.remove)
export default api
