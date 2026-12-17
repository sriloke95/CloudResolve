import express from 'express'
import { protect, allowedOrigin } from './middleware/security.js'
import cors from 'cors'
import mongoose from 'mongoose'
import api from './routes.js'
import { errors } from './middleware/http.js'

const app = express()
app.disable('x-powered-by')
if (process.env.TRUST_PROXY_HOPS === '1') app.set('trust proxy', 1)
app.use(
  cors({
    origin: (origin, done) => done(null, allowedOrigin(origin)),
    credentials: true,
    exposedHeaders: ['X-Session-Present'],
  }),
)
app.use(
  '/api',
  (req, res, next) => {
    if (app.locals.seeding)
      return res.status(503).json({ error: 'Demo starting' })
    next()
  },
  protect,
)
app.use(express.json({ limit: '64kb' }))
app.get('/api/health', (req, res) => {
  if (mongoose.connection.readyState !== 1)
    return res.status(503).json({ error: 'Database unavailable' })
  res.json({ data: { status: 'ok' } })
})

app.use('/api', api)
app.use((req, res) => res.status(404).json({ error: 'Route not found' }))
app.use(errors)
export default app
