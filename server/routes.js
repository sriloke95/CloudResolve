import { Router } from 'express'
import { register, login, users } from './controllers/auth.js'
import { authenticate, checkId } from './middleware/http.js'
import * as incidents from './controllers/incidents.js'
const api = Router()
api.post('/auth/register', register)
api.post('/auth/login', login)
api.use(authenticate)
api.get('/auth/me', (req, res) => res.json({ data: req.user }))
api.get('/users', users)
api.get('/dashboard/stats', incidents.stats)
api.route('/incidents').get(incidents.list).post(incidents.create)
api.param('id', (req, res, next, id) => {
  checkId(id)
  next()
})
api
  .route('/incidents/:id')
  .get(incidents.detail)
  .patch(incidents.edit)
  .delete(incidents.remove)
export default api
