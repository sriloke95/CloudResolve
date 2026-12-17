import express from 'express'
import { fileURLToPath } from 'node:url'
import api from './app.js'

const website = express()
const dist = fileURLToPath(new URL('../client/dist/', import.meta.url))
website.disable('x-powered-by')
website.use((req, res, next) => {
  if (req.path === '/api' || req.path.startsWith('/api/')) return api(req, res, next)
  next()
})
website.use(express.static(dist))
website.get('/{*path}', (req, res) => res.sendFile('index.html', { root: dist }))
export default website
