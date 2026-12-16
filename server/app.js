import express from 'express'
import cors from 'cors'
import mongoose from 'mongoose'
import api from './routes.js'
import { errors } from './middleware/http.js'

const app = express()
app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }))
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
